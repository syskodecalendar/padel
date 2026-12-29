-- AlterTable
ALTER TABLE "Payment" ADD COLUMN "userId" TEXT;

-- Backfill from linked booking
UPDATE "Payment" p
SET "userId" = b."userId"
FROM "Booking" b
WHERE p."bookingId" = b.id
  AND p."userId" IS NULL
  AND b."userId" IS NOT NULL;

-- Backfill from checkout draft (pay-first online flow)
UPDATE "Payment" p
SET "userId" = NULLIF(p."gatewayMetadata"->'checkoutDraft'->>'userId', '')
WHERE p."userId" IS NULL
  AND NULLIF(p."gatewayMetadata"->'checkoutDraft'->>'userId', '') IS NOT NULL;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "Payment_userId_createdAt_idx" ON "Payment"("userId", "createdAt");
