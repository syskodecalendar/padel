ALTER TABLE "Booking" DROP CONSTRAINT IF EXISTS "booking_no_overlap_excl";

ALTER TABLE "Booking"
  ADD CONSTRAINT "booking_no_overlap_excl"
  EXCLUDE USING gist (
    "courtId" WITH =,
    tsrange("startTime", "endTime", '[)') WITH &&
  )
  WHERE ("status" IN ('CONFIRMED', 'COMPLETED'));
