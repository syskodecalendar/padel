-- CreateEnum
CREATE TYPE "PaymentProvider" AS ENUM ('MOCK', 'BENEFIT_GATEWAY', 'BENEFIT_PAY');

-- AlterEnum PaymentMethod
ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'BENEFIT_GATEWAY';

-- AlterEnum PaymentLifecycleStatus
ALTER TYPE "PaymentLifecycleStatus" ADD VALUE IF NOT EXISTS 'PENDING';
ALTER TYPE "PaymentLifecycleStatus" ADD VALUE IF NOT EXISTS 'SUCCESS';
ALTER TYPE "PaymentLifecycleStatus" ADD VALUE IF NOT EXISTS 'COMPLETED';

-- AlterEnum PaymentLogDirection
ALTER TYPE "PaymentLogDirection" ADD VALUE IF NOT EXISTS 'CHECK_STATUS';

-- Add referenceNumber and gatewayMetadata
ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "referenceNumber" TEXT;
ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "gatewayMetadata" JSONB;

-- Migrate provider string to enum
ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "providerEnum" "PaymentProvider";

UPDATE "Payment" SET "providerEnum" = CASE
  WHEN "provider" = 'benefit' OR "gateway" = 'benefit' THEN 'BENEFIT_GATEWAY'::"PaymentProvider"
  WHEN "provider" = 'benefitpay' THEN 'BENEFIT_PAY'::"PaymentProvider"
  WHEN "provider" = 'mock' OR "provider" = 'cash' THEN 'MOCK'::"PaymentProvider"
  ELSE 'MOCK'::"PaymentProvider"
END
WHERE "providerEnum" IS NULL;

UPDATE "Payment" SET "gatewayMetadata" = "transactionMeta" WHERE "gatewayMetadata" IS NULL AND "transactionMeta" IS NOT NULL;

UPDATE "Payment" SET "referenceNumber" = "id" WHERE "referenceNumber" IS NULL AND "providerEnum" = 'BENEFIT_PAY';

ALTER TABLE "Payment" DROP COLUMN IF EXISTS "provider";
ALTER TABLE "Payment" RENAME COLUMN "providerEnum" TO "provider";
ALTER TABLE "Payment" ALTER COLUMN "provider" SET NOT NULL;
ALTER TABLE "Payment" ALTER COLUMN "provider" SET DEFAULT 'MOCK';

CREATE UNIQUE INDEX IF NOT EXISTS "Payment_referenceNumber_key" ON "Payment"("referenceNumber");
