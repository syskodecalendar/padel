-- CreateEnum
CREATE TYPE "CourtPricingMode" AS ENUM ('HOURLY_LEGACY', 'DURATION_TIER');

-- AlterTable
ALTER TABLE "Court" ADD COLUMN "pricingMode" "CourtPricingMode" NOT NULL DEFAULT 'DURATION_TIER';
ALTER TABLE "Court" ADD COLUMN "allowedDurationMinutes" JSONB;

-- CreateTable
CREATE TABLE "CourtRateBand" (
    "id" TEXT NOT NULL,
    "courtId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "startLocalTime" TEXT NOT NULL,
    "endLocalTime" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourtRateBand_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourtRateTier" (
    "id" TEXT NOT NULL,
    "bandId" TEXT NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "priceMinor" BIGINT NOT NULL,
    "currencyCode" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourtRateTier_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CourtRateBand_courtId_isActive_idx" ON "CourtRateBand"("courtId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "CourtRateTier_bandId_durationMinutes_key" ON "CourtRateTier"("bandId", "durationMinutes");

-- AddForeignKey
ALTER TABLE "CourtRateBand" ADD CONSTRAINT "CourtRateBand_courtId_fkey" FOREIGN KEY ("courtId") REFERENCES "Court"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourtRateTier" ADD CONSTRAINT "CourtRateTier_bandId_fkey" FOREIGN KEY ("bandId") REFERENCES "CourtRateBand"("id") ON DELETE CASCADE ON UPDATE CASCADE;
