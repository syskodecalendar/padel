-- CreateTable
CREATE TABLE "TournamentEvent" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "venue" TEXT NOT NULL DEFAULT '',
    "bannerUrl" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Bahrain',
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "registrationOpensAt" TIMESTAMP(3) NOT NULL,
    "registrationClosesAt" TIMESTAMP(3) NOT NULL,
    "rules" TEXT NOT NULL DEFAULT '',
    "refundPolicy" TEXT NOT NULL DEFAULT '',
    "prizes" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "announcement" TEXT NOT NULL DEFAULT '',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TournamentEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TournamentCategory" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 16,
    "entryFeeFils" INTEGER NOT NULL DEFAULT 0,
    "eligibility" TEXT NOT NULL DEFAULT '',
    "approvalRequired" BOOLEAN NOT NULL DEFAULT false,
    "waitlistEnabled" BOOLEAN NOT NULL DEFAULT true,
    "holdMinutes" INTEGER NOT NULL DEFAULT 60,
    "groupCount" INTEGER NOT NULL DEFAULT 2,
    "qualifiersPerGroup" INTEGER NOT NULL DEFAULT 2,
    "minRestMinutes" INTEGER NOT NULL DEFAULT 30,
    "scoreRules" JSONB NOT NULL,
    "tieBreakOrder" JSONB NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'REGISTRATION',
    "drawPublishedAt" TIMESTAMP(3),
    "winnersPublishedAt" TIMESTAMP(3),
    "placements" JSONB NOT NULL DEFAULT '[]',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TournamentCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TournamentEntry" (
    "id" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "captainId" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "teamName" TEXT NOT NULL,
    "roster" JSONB NOT NULL,
    "partnerStatus" TEXT NOT NULL DEFAULT 'INVITED',
    "approvalStatus" TEXT NOT NULL DEFAULT 'APPROVED',
    "paymentStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "status" TEXT NOT NULL DEFAULT 'HELD',
    "amountFils" INTEGER NOT NULL DEFAULT 0,
    "paymentMethod" TEXT,
    "paymentReference" TEXT,
    "holdExpiresAt" TIMESTAMP(3),
    "seed" INTEGER,
    "checkedInAt" TIMESTAMP(3),
    "termsAcceptedAt" TIMESTAMP(3),
    "partnerAcceptedAt" TIMESTAMP(3),
    "requestKey" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TournamentEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TournamentEntryPlayer" (
    "id" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "TournamentEntryPlayer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TournamentMatch" (
    "id" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "group" TEXT,
    "round" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "teamAId" TEXT,
    "teamBId" TEXT,
    "winnerId" TEXT,
    "nextMatchId" TEXT,
    "nextSlot" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "outcome" TEXT,
    "score" JSONB NOT NULL DEFAULT '[]',
    "courtId" TEXT,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "resultReason" TEXT NOT NULL DEFAULT '',
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TournamentMatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoyaltyProgram" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "rules" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "terms" TEXT NOT NULL DEFAULT '',
    "enabledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoyaltyProgram_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoyaltyRuleVersion" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL,
    "rules" JSONB NOT NULL,
    "effectiveAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoyaltyRuleVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoyaltyAccount" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "cardNumber" TEXT NOT NULL,
    "cardStatus" TEXT NOT NULL DEFAULT 'ACTIVE',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "debtPoints" INTEGER NOT NULL DEFAULT 0,
    "termsVersion" INTEGER NOT NULL,
    "birthday" TEXT,
    "referralCode" TEXT NOT NULL,
    "referredById" TEXT,
    "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoyaltyAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoyaltyLedger" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "points" INTEGER NOT NULL,
    "qualifyingPoints" INTEGER NOT NULL DEFAULT 0,
    "sourceKey" TEXT NOT NULL,
    "reference" TEXT,
    "reason" TEXT NOT NULL,
    "actorId" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "activityAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoyaltyLedger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoyaltyLot" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "ledgerId" TEXT NOT NULL,
    "remainingPoints" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoyaltyLot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoyaltyReward" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "type" TEXT NOT NULL DEFAULT 'VOUCHER',
    "pointsCost" INTEGER NOT NULL,
    "valueFils" INTEGER NOT NULL DEFAULT 0,
    "stock" INTEGER NOT NULL DEFAULT 0,
    "perMemberLimit" INTEGER NOT NULL DEFAULT 1,
    "validityDays" INTEGER NOT NULL DEFAULT 90,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "terms" TEXT NOT NULL DEFAULT '',
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoyaltyReward_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoyaltyRedemption" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "rewardId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "pointsCost" INTEGER NOT NULL,
    "rewardSnapshot" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ISSUED',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "requestKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoyaltyRedemption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoyaltyCampaign" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "bonusPoints" INTEGER NOT NULL DEFAULT 0,
    "multiplierBps" INTEGER NOT NULL DEFAULT 10000,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoyaltyCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GrowthJob" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GrowthJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TournamentEvent_clubId_status_startsAt_idx" ON "TournamentEvent"("clubId", "status", "startsAt");

-- CreateIndex
CREATE INDEX "TournamentCategory_eventId_status_idx" ON "TournamentCategory"("eventId", "status");

-- CreateIndex
CREATE INDEX "TournamentEntry_categoryId_status_createdAt_idx" ON "TournamentEntry"("categoryId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "TournamentEntry_partnerId_partnerStatus_idx" ON "TournamentEntry"("partnerId", "partnerStatus");

-- CreateIndex
CREATE UNIQUE INDEX "TournamentEntry_captainId_requestKey_key" ON "TournamentEntry"("captainId", "requestKey");

-- CreateIndex
CREATE INDEX "TournamentEntryPlayer_userId_idx" ON "TournamentEntryPlayer"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "TournamentEntryPlayer_categoryId_userId_key" ON "TournamentEntryPlayer"("categoryId", "userId");

-- CreateIndex
CREATE INDEX "TournamentMatch_courtId_startsAt_endsAt_idx" ON "TournamentMatch"("courtId", "startsAt", "endsAt");

-- CreateIndex
CREATE INDEX "TournamentMatch_categoryId_status_idx" ON "TournamentMatch"("categoryId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "TournamentMatch_categoryId_stage_round_position_key" ON "TournamentMatch"("categoryId", "stage", "round", "position");

-- CreateIndex
CREATE UNIQUE INDEX "LoyaltyProgram_clubId_key" ON "LoyaltyProgram"("clubId");

-- CreateIndex
CREATE INDEX "LoyaltyRuleVersion_clubId_effectiveAt_idx" ON "LoyaltyRuleVersion"("clubId", "effectiveAt");

-- CreateIndex
CREATE UNIQUE INDEX "LoyaltyRuleVersion_clubId_version_key" ON "LoyaltyRuleVersion"("clubId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "LoyaltyAccount_cardNumber_key" ON "LoyaltyAccount"("cardNumber");

-- CreateIndex
CREATE UNIQUE INDEX "LoyaltyAccount_referralCode_key" ON "LoyaltyAccount"("referralCode");

-- CreateIndex
CREATE INDEX "LoyaltyAccount_clubId_status_idx" ON "LoyaltyAccount"("clubId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "LoyaltyAccount_clubId_userId_key" ON "LoyaltyAccount"("clubId", "userId");

-- CreateIndex
CREATE INDEX "LoyaltyLedger_accountId_createdAt_idx" ON "LoyaltyLedger"("accountId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "LoyaltyLedger_accountId_sourceKey_key" ON "LoyaltyLedger"("accountId", "sourceKey");

-- CreateIndex
CREATE INDEX "LoyaltyLot_accountId_expiresAt_idx" ON "LoyaltyLot"("accountId", "expiresAt");

-- CreateIndex
CREATE INDEX "LoyaltyReward_clubId_isActive_idx" ON "LoyaltyReward"("clubId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "LoyaltyRedemption_code_key" ON "LoyaltyRedemption"("code");

-- CreateIndex
CREATE INDEX "LoyaltyRedemption_accountId_status_idx" ON "LoyaltyRedemption"("accountId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "LoyaltyRedemption_accountId_requestKey_key" ON "LoyaltyRedemption"("accountId", "requestKey");

-- CreateIndex
CREATE INDEX "LoyaltyCampaign_clubId_isActive_startsAt_endsAt_idx" ON "LoyaltyCampaign"("clubId", "isActive", "startsAt", "endsAt");

-- CreateIndex
CREATE UNIQUE INDEX "GrowthJob_bookingId_key" ON "GrowthJob"("bookingId");

-- AddForeignKey
ALTER TABLE "TournamentCategory" ADD CONSTRAINT "TournamentCategory_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "TournamentEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentEntry" ADD CONSTRAINT "TournamentEntry_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "TournamentCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentEntry" ADD CONSTRAINT "TournamentEntry_captainId_fkey" FOREIGN KEY ("captainId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentEntry" ADD CONSTRAINT "TournamentEntry_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentEntryPlayer" ADD CONSTRAINT "TournamentEntryPlayer_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "TournamentCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentEntryPlayer" ADD CONSTRAINT "TournamentEntryPlayer_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "TournamentEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentEntryPlayer" ADD CONSTRAINT "TournamentEntryPlayer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentMatch" ADD CONSTRAINT "TournamentMatch_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "TournamentCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoyaltyAccount" ADD CONSTRAINT "LoyaltyAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoyaltyLedger" ADD CONSTRAINT "LoyaltyLedger_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "LoyaltyAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoyaltyLot" ADD CONSTRAINT "LoyaltyLot_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "LoyaltyAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoyaltyLot" ADD CONSTRAINT "LoyaltyLot_ledgerId_fkey" FOREIGN KEY ("ledgerId") REFERENCES "LoyaltyLedger"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoyaltyRedemption" ADD CONSTRAINT "LoyaltyRedemption_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "LoyaltyAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoyaltyRedemption" ADD CONSTRAINT "LoyaltyRedemption_rewardId_fkey" FOREIGN KEY ("rewardId") REFERENCES "LoyaltyReward"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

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
