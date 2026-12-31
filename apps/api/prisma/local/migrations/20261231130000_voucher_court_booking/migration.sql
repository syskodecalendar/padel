ALTER TABLE "LoyaltyRedemption" ADD COLUMN "bookingRequestKey" TEXT, ADD COLUMN "bookingRequestHash" TEXT;
CREATE UNIQUE INDEX "LoyaltyRedemption_accountId_bookingRequestKey_key" ON "LoyaltyRedemption"("accountId", "bookingRequestKey");
