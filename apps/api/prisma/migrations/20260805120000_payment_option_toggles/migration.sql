-- AlterTable: add per-method payment toggles
ALTER TABLE "ClubSettings" ADD COLUMN "paymentCashOnArrivalEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "ClubSettings" ADD COLUMN "paymentBenefitGatewayEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "ClubSettings" ADD COLUMN "paymentBenefitPayEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "ClubSettings" ADD COLUMN "paymentEazyGatewayEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "ClubSettings" ADD COLUMN "paymentApplePayEnabled" BOOLEAN NOT NULL DEFAULT true;

-- Backfill from cashOnlyPayments: cash only → cash on, all online off
UPDATE "ClubSettings"
SET
  "paymentCashOnArrivalEnabled" = true,
  "paymentBenefitGatewayEnabled" = false,
  "paymentBenefitPayEnabled" = false,
  "paymentEazyGatewayEnabled" = false,
  "paymentApplePayEnabled" = false
WHERE "cashOnlyPayments" = true;

-- Drop coarse cash-only flag
ALTER TABLE "ClubSettings" DROP COLUMN "cashOnlyPayments";
