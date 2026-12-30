-- Keep court and player reservations consistent across the two write paths.
CREATE OR REPLACE FUNCTION growth_lock_resources(keys text[]) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE resource text;
BEGIN
  FOR resource IN SELECT DISTINCT unnest(keys) ORDER BY 1 LOOP
    IF resource IS NOT NULL THEN
      PERFORM pg_advisory_xact_lock(hashtextextended(resource, 0));
    END IF;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION growth_check_booking() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE keys text[];
BEGIN
  keys := ARRAY['court:' || NEW."courtId", 'player:' || NEW."userId"];
  IF TG_OP = 'UPDATE' THEN keys := keys || ARRAY['court:' || OLD."courtId", 'player:' || OLD."userId"]; END IF;
  PERFORM growth_lock_resources(keys);
  IF NEW.status NOT IN ('CONFIRMED','COMPLETED') THEN RETURN NEW; END IF;
  IF EXISTS (
    SELECT 1 FROM "TournamentMatch" m
    JOIN "TournamentCategory" c ON c.id=m."categoryId"
    LEFT JOIN "TournamentEntry" a ON a.id=m."teamAId"
    LEFT JOIN "TournamentEntry" b ON b.id=m."teamBId"
    WHERE m.status <> 'CANCELLED' AND m."startsAt" < NEW."endTime" AND m."endsAt" > NEW."startTime"
    AND (m."courtId"=NEW."courtId" OR NEW."userId" IN (a."captainId",a."partnerId",b."captainId",b."partnerId"))
  ) THEN RAISE EXCEPTION 'GROWTH_SCHEDULE_CONFLICT: tournament court or player reservation' USING ERRCODE='23P01'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER growth_booking_reservation_guard BEFORE INSERT OR UPDATE OF "courtId","userId","startTime","endTime",status
ON "Booking" FOR EACH ROW EXECUTE FUNCTION growth_check_booking();

CREATE OR REPLACE FUNCTION growth_check_match() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE players text[]; keys text[]; rest_minutes int;
BEGIN
  SELECT array_agg(DISTINCT p) INTO players FROM (
    SELECT "captainId" p FROM "TournamentEntry" WHERE id IN (NEW."teamAId",NEW."teamBId")
    UNION SELECT "partnerId" FROM "TournamentEntry" WHERE id IN (NEW."teamAId",NEW."teamBId")
  ) roster;
  keys:=ARRAY['court:' || NEW."courtId"] || ARRAY(SELECT 'player:' || p FROM unnest(players) p);
  IF TG_OP='UPDATE' THEN keys:=keys || ARRAY['court:' || OLD."courtId"]; END IF;
  PERFORM growth_lock_resources(keys);
  IF NEW."courtId" IS NULL OR NEW.status='CANCELLED' THEN RETURN NEW; END IF;
  SELECT "minRestMinutes" INTO rest_minutes FROM "TournamentCategory" WHERE id=NEW."categoryId";
  IF EXISTS (
    SELECT 1 FROM "Booking" b WHERE b.status IN ('CONFIRMED','COMPLETED')
    AND b."startTime" < NEW."endsAt" AND b."endTime" > NEW."startsAt"
    AND (b."courtId"=NEW."courtId" OR b."userId"=ANY(players))
  ) THEN RAISE EXCEPTION 'GROWTH_SCHEDULE_CONFLICT: existing booking' USING ERRCODE='23P01'; END IF;
  IF EXISTS (
    SELECT 1 FROM "TournamentMatch" m
    JOIN "TournamentCategory" c ON c.id=m."categoryId"
    LEFT JOIN "TournamentEntry" a ON a.id=m."teamAId"
    LEFT JOIN "TournamentEntry" b ON b.id=m."teamBId"
    WHERE m.id<>NEW.id AND m.status<>'CANCELLED' AND m."startsAt" IS NOT NULL
    AND (
      m."courtId"=NEW."courtId" AND m."startsAt"<NEW."endsAt" AND m."endsAt">NEW."startsAt"
      OR ARRAY[a."captainId",a."partnerId",b."captainId",b."partnerId"] && players
      AND m."startsAt" < NEW."endsAt"+make_interval(mins=>greatest(rest_minutes,c."minRestMinutes"))
      AND m."endsAt" > NEW."startsAt"-make_interval(mins=>greatest(rest_minutes,c."minRestMinutes"))
    )
  ) THEN RAISE EXCEPTION 'GROWTH_SCHEDULE_CONFLICT: match or player rest interval' USING ERRCODE='23P01'; END IF;
  IF EXISTS (
    SELECT 1 FROM "SlotBlock" s LEFT JOIN "CourtSlotTemplate" t ON t.id=s."slotTemplateId"
    WHERE s."courtId"=NEW."courtId" AND s."releasedAt" IS NULL
    AND (s."blockDate"::date+coalesce(t."startLocalTime"::time,'00:00'::time)) < NEW."endsAt"
    AND (s."blockDate"::date+coalesce(t."endLocalTime"::time,'24:00'::time)) > NEW."startsAt"
  ) THEN RAISE EXCEPTION 'GROWTH_SCHEDULE_CONFLICT: maintenance block' USING ERRCODE='23P01'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER growth_match_reservation_guard BEFORE INSERT OR UPDATE OF "courtId","startsAt","endsAt","teamAId","teamBId",status
ON "TournamentMatch" FOR EACH ROW EXECUTE FUNCTION growth_check_match();

CREATE OR REPLACE FUNCTION growth_check_block() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE start_at timestamp; end_at timestamp;
BEGIN
  PERFORM growth_lock_resources(ARRAY['court:' || NEW."courtId"]);
  IF NEW."releasedAt" IS NOT NULL THEN RETURN NEW; END IF;
  SELECT NEW."blockDate"::date+"startLocalTime"::time,NEW."blockDate"::date+"endLocalTime"::time
  INTO start_at,end_at FROM "CourtSlotTemplate" WHERE id=NEW."slotTemplateId";
  start_at:=coalesce(start_at,NEW."blockDate"::date::timestamp);
  end_at:=coalesce(end_at,NEW."blockDate"::date::timestamp+interval '1 day');
  IF EXISTS(SELECT 1 FROM "TournamentMatch" WHERE "courtId"=NEW."courtId" AND status<>'CANCELLED' AND "startsAt"<end_at AND "endsAt">start_at)
  THEN RAISE EXCEPTION 'GROWTH_SCHEDULE_CONFLICT: tournament reservation' USING ERRCODE='23P01'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER growth_slot_block_guard BEFORE INSERT OR UPDATE ON "SlotBlock" FOR EACH ROW EXECUTE FUNCTION growth_check_block();

CREATE OR REPLACE FUNCTION growth_queue_booking() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE booking_id text;
BEGIN
  IF TG_TABLE_NAME='Booking' THEN booking_id:=NEW.id; ELSE booking_id:=NEW."bookingId"; END IF;
  IF booking_id IS NULL THEN RETURN NEW; END IF;
  INSERT INTO "GrowthJob" (id,"bookingId",revision,"updatedAt") VALUES (booking_id,booking_id,1,CURRENT_TIMESTAMP)
  ON CONFLICT ("bookingId") DO UPDATE SET revision="GrowthJob".revision+1,"updatedAt"=CURRENT_TIMESTAMP;
  RETURN NEW;
END $$;
CREATE TRIGGER growth_booking_queue AFTER INSERT OR UPDATE OF status,"paymentStatus","completedAt" ON "Booking" FOR EACH ROW EXECUTE FUNCTION growth_queue_booking();
CREATE TRIGGER growth_payment_queue AFTER INSERT OR UPDATE OF status ON "Payment" FOR EACH ROW EXECUTE FUNCTION growth_queue_booking();

CREATE OR REPLACE FUNCTION growth_immutable_ledger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Loyalty ledger is append-only; create a compensating entry'; END $$;
CREATE TRIGGER growth_ledger_immutable BEFORE UPDATE OR DELETE ON "LoyaltyLedger" FOR EACH ROW EXECUTE FUNCTION growth_immutable_ledger();

ALTER TABLE "LoyaltyLot" ADD CONSTRAINT "LoyaltyLot_nonnegative" CHECK ("remainingPoints">=0);
ALTER TABLE "LoyaltyAccount" ADD CONSTRAINT "LoyaltyAccount_debt_nonnegative" CHECK ("debtPoints">=0);
ALTER TABLE "LoyaltyReward" ADD CONSTRAINT "LoyaltyReward_amounts_valid" CHECK (stock>=0 AND "pointsCost">0 AND "valueFils">=0);
ALTER TABLE "TournamentCategory" ADD CONSTRAINT "TournamentCategory_limits_valid" CHECK (capacity>=2 AND capacity<=128 AND "entryFeeFils">=0);
ALTER TABLE "TournamentEntry" ADD CONSTRAINT "TournamentEntry_two_players" CHECK ("captainId"<>"partnerId");
ALTER TABLE "TournamentMatch" ADD CONSTRAINT "TournamentMatch_interval_valid" CHECK (
  "courtId" IS NULL AND "startsAt" IS NULL AND "endsAt" IS NULL
  OR "courtId" IS NOT NULL AND "startsAt" IS NOT NULL AND "endsAt" IS NOT NULL AND "endsAt">"startsAt"
);
ALTER TABLE "TournamentMatch" ADD CONSTRAINT "TournamentMatch_teamA_fkey" FOREIGN KEY ("teamAId") REFERENCES "TournamentEntry"(id) ON DELETE RESTRICT;
ALTER TABLE "TournamentMatch" ADD CONSTRAINT "TournamentMatch_teamB_fkey" FOREIGN KEY ("teamBId") REFERENCES "TournamentEntry"(id) ON DELETE RESTRICT;
ALTER TABLE "TournamentMatch" ADD CONSTRAINT "TournamentMatch_winner_fkey" FOREIGN KEY ("winnerId") REFERENCES "TournamentEntry"(id) ON DELETE RESTRICT;
