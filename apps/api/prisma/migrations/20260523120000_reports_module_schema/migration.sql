-- BookingStatus: NO_SHOW
ALTER TYPE "BookingStatus" ADD VALUE IF NOT EXISTS 'NO_SHOW';

-- CustomerSource enum
DO $$ BEGIN
  CREATE TYPE "CustomerSource" AS ENUM ('INSTAGRAM', 'GOOGLE', 'REFERRAL', 'WALK_IN', 'WHATSAPP', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- PaymentMethod enum
DO $$ BEGIN
  CREATE TYPE "PaymentMethod" AS ENUM ('ONLINE', 'CASH_ON_ARRIVAL', 'CARD', 'BENEFIT_PAY', 'APPLE_PAY', 'GOOGLE_PAY', 'BANK_TRANSFER', 'CASH');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ReportExportJobStatus
DO $$ BEGIN
  CREATE TYPE "ReportExportJobStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "offerId" TEXT;
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "createdByUserId" TEXT;
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "customerSource" "CustomerSource";

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "customerSource" "CustomerSource";

ALTER TABLE "ClubSettings" ADD COLUMN IF NOT EXISTS "taxRateBps" INTEGER NOT NULL DEFAULT 0;

-- Payment.method: migrate text to enum when column exists as text
DO $$ BEGIN
  ALTER TABLE "Payment" ALTER COLUMN "method" TYPE "PaymentMethod" USING (
    CASE COALESCE("method"::text, '')
      WHEN 'CASH_ON_ARRIVAL' THEN 'CASH_ON_ARRIVAL'::"PaymentMethod"
      WHEN 'CARD' THEN 'CARD'::"PaymentMethod"
      WHEN 'CASH' THEN 'CASH'::"PaymentMethod"
      WHEN 'BANK_TRANSFER' THEN 'BANK_TRANSFER'::"PaymentMethod"
      WHEN 'BENEFIT_PAY' THEN 'BENEFIT_PAY'::"PaymentMethod"
      WHEN 'APPLE_PAY' THEN 'APPLE_PAY'::"PaymentMethod"
      WHEN 'GOOGLE_PAY' THEN 'GOOGLE_PAY'::"PaymentMethod"
      ELSE 'ONLINE'::"PaymentMethod"
    END
  );
EXCEPTION WHEN others THEN NULL;
END $$;

ALTER TABLE "Booking" DROP CONSTRAINT IF EXISTS "Booking_offerId_fkey";
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "Offer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Booking" DROP CONSTRAINT IF EXISTS "Booking_createdByUserId_fkey";
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "BookingAbandonment" (
  "id" TEXT NOT NULL,
  "clubId" TEXT,
  "sessionId" TEXT,
  "email" TEXT,
  "courtId" TEXT,
  "startTime" TIMESTAMP(3),
  "lastStep" TEXT,
  "payload" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BookingAbandonment_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "BookingAbandonment_clubId_createdAt_idx" ON "BookingAbandonment"("clubId", "createdAt");
CREATE INDEX IF NOT EXISTS "BookingAbandonment_email_createdAt_idx" ON "BookingAbandonment"("email", "createdAt");

CREATE TABLE IF NOT EXISTS "DailyBookingMetrics" (
  "id" TEXT NOT NULL,
  "clubId" TEXT,
  "metricDate" DATE NOT NULL,
  "confirmedCount" INTEGER NOT NULL DEFAULT 0,
  "cancelledCount" INTEGER NOT NULL DEFAULT 0,
  "completedCount" INTEGER NOT NULL DEFAULT 0,
  "noShowCount" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DailyBookingMetrics_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "DailyBookingMetrics_clubId_metricDate_key" ON "DailyBookingMetrics"("clubId", "metricDate");
CREATE INDEX IF NOT EXISTS "DailyBookingMetrics_clubId_metricDate_idx" ON "DailyBookingMetrics"("clubId", "metricDate");

CREATE TABLE IF NOT EXISTS "DailyRevenueMetrics" (
  "id" TEXT NOT NULL,
  "clubId" TEXT,
  "metricDate" DATE NOT NULL,
  "grossMinor" BIGINT NOT NULL DEFAULT 0,
  "refundMinor" BIGINT NOT NULL DEFAULT 0,
  "discountMinor" BIGINT NOT NULL DEFAULT 0,
  "netMinor" BIGINT NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DailyRevenueMetrics_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "DailyRevenueMetrics_clubId_metricDate_key" ON "DailyRevenueMetrics"("clubId", "metricDate");
CREATE INDEX IF NOT EXISTS "DailyRevenueMetrics_clubId_metricDate_idx" ON "DailyRevenueMetrics"("clubId", "metricDate");

CREATE TABLE IF NOT EXISTS "ReportExportJob" (
  "id" TEXT NOT NULL,
  "clubId" TEXT,
  "userId" TEXT,
  "jobType" TEXT NOT NULL,
  "status" "ReportExportJobStatus" NOT NULL DEFAULT 'PENDING',
  "filters" JSONB,
  "filePath" TEXT,
  "error" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "ReportExportJob_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "ReportExportJob_clubId_status_createdAt_idx" ON "ReportExportJob"("clubId", "status", "createdAt");
