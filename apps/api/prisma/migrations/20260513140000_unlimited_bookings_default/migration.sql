-- 0 = unlimited concurrent bookings per member; 0 = no cancellation lead time (until session starts)
ALTER TABLE "ClubSettings" ALTER COLUMN "maxActiveBookingsPerMember" SET DEFAULT 0;
ALTER TABLE "ClubSettings" ALTER COLUMN "cancellationCutoffMinutes" SET DEFAULT 0;

UPDATE "ClubSettings"
SET
  "maxActiveBookingsPerMember" = 0,
  "cancellationCutoffMinutes" = 0;
