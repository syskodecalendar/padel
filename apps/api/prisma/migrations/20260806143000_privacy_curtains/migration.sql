-- AlterTable
ALTER TABLE "Court" ADD COLUMN "privacyCurtainsAvailable" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN "privacyCurtainsRequested" BOOLEAN NOT NULL DEFAULT false;
