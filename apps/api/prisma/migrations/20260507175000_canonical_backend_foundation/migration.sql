CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "Booking"
  ADD CONSTRAINT "booking_time_order_chk" CHECK ("endTime" > "startTime"),
  ADD CONSTRAINT "booking_duration_positive_chk" CHECK ("durationMinutes" > 0);

ALTER TABLE "Equipment"
  ADD CONSTRAINT "equipment_total_nonnegative_chk" CHECK ("quantityTotal" >= 0),
  ADD CONSTRAINT "equipment_reserved_nonnegative_chk" CHECK ("quantityReserved" >= 0),
  ADD CONSTRAINT "equipment_reserved_lte_total_chk" CHECK ("quantityReserved" <= "quantityTotal");

CREATE UNIQUE INDEX IF NOT EXISTS "slot_template_unique_window_idx"
  ON "CourtSlotTemplate" ("courtId", "dayOfWeek", "startLocalTime", "endLocalTime");

CREATE UNIQUE INDEX IF NOT EXISTS "slot_block_unique_active_idx"
  ON "SlotBlock" ("slotTemplateId", "blockDate")
  WHERE "releasedAt" IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "idempotency_scope_unique_idx"
  ON "IdempotencyKey" ("clubId", "operation", "idempotencyKey");

CREATE INDEX IF NOT EXISTS "booking_club_court_date_start_idx"
  ON "Booking" ("clubId", "courtId", "bookingDate", "startTime");

CREATE INDEX IF NOT EXISTS "booking_club_member_created_idx"
  ON "Booking" ("clubId", "userId", "createdAt" DESC);

CREATE INDEX IF NOT EXISTS "booking_active_partial_idx"
  ON "Booking" ("clubId", "courtId", "startTime")
  WHERE "status" IN ('CONFIRMED', 'COMPLETED');

CREATE INDEX IF NOT EXISTS "slot_block_club_date_court_idx"
  ON "SlotBlock" ("clubId", "blockDate", "courtId")
  WHERE "releasedAt" IS NULL;

CREATE INDEX IF NOT EXISTS "payment_club_status_created_idx"
  ON "Payment" ("clubId", "status", "createdAt" DESC);

CREATE INDEX IF NOT EXISTS "notification_club_read_created_idx"
  ON "Notification" ("clubId", "isRead", "createdAt" DESC);

CREATE INDEX IF NOT EXISTS "audit_club_created_idx"
  ON "AuditLog" ("clubId", "createdAt" DESC);

DO $$
BEGIN
  ALTER TABLE "Booking"
    ADD CONSTRAINT "booking_no_overlap_excl"
    EXCLUDE USING gist (
      "courtId" WITH =,
      tsrange("startTime", "endTime", '[)') WITH &&
    )
    WHERE ("status" IN ('CONFIRMED', 'COMPLETED'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
