-- AlterTable
ALTER TABLE "Equipment" ADD COLUMN     "rentEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Equipment" ADD COLUMN     "saleEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Equipment" ADD COLUMN     "salePackSize" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "Equipment" ADD COLUMN     "salePackPriceMinor" BIGINT NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "BookingAddon" ADD COLUMN     "fulfillmentType" TEXT NOT NULL DEFAULT 'RENT';
ALTER TABLE "BookingAddon" ADD COLUMN     "packSize" INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE INDEX "BookingAddon_equipmentId_fulfillmentType_idx" ON "BookingAddon"("equipmentId", "fulfillmentType");
