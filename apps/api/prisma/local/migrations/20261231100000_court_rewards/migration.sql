ALTER TABLE "LoyaltyReward" ADD COLUMN "courtBookingEnabled" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN "courtMinutes" INTEGER NOT NULL DEFAULT 0,
 ADD COLUMN "courtIds" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "LoyaltyReward" ADD CONSTRAINT "LoyaltyReward_court_booking_valid" CHECK (NOT "courtBookingEnabled" OR (type='COURT_TIME' AND "courtMinutes" IN (60,90,120,150,180)));
ALTER TABLE "LoyaltyRedemption" ADD COLUMN "requestHash" TEXT, ADD COLUMN "bookingId" TEXT;
CREATE UNIQUE INDEX "LoyaltyRedemption_bookingId_key" ON "LoyaltyRedemption"("bookingId");
ALTER TABLE "LoyaltyRedemption" ADD CONSTRAINT "LoyaltyRedemption_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"(id) ON DELETE RESTRICT ON UPDATE CASCADE;
