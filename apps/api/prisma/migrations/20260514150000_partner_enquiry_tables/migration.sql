-- CreateEnum
CREATE TYPE "PartnerEnquiryStatus" AS ENUM ('NEW', 'REVIEWED', 'CONTACTED', 'REJECTED');

-- CreateTable
CREATE TABLE "PartnerEnquiry" (
    "id" TEXT NOT NULL,
    "clubId" TEXT,
    "name" TEXT NOT NULL,
    "company" TEXT,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "sponsorshipGoal" TEXT NOT NULL,
    "status" "PartnerEnquiryStatus" NOT NULL DEFAULT 'NEW',
    "adminNotes" TEXT,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PartnerEnquiry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PartnerEnquiryUpdate" (
    "id" TEXT NOT NULL,
    "enquiryId" TEXT NOT NULL,
    "actorUserId" TEXT,
    "fromStatus" "PartnerEnquiryStatus",
    "toStatus" "PartnerEnquiryStatus",
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PartnerEnquiryUpdate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PartnerEnquiry_clubId_status_submittedAt_idx" ON "PartnerEnquiry"("clubId", "status", "submittedAt");

-- CreateIndex
CREATE INDEX "PartnerEnquiryUpdate_enquiryId_createdAt_idx" ON "PartnerEnquiryUpdate"("enquiryId", "createdAt");

-- AddForeignKey
ALTER TABLE "PartnerEnquiry" ADD CONSTRAINT "PartnerEnquiry_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "Club"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartnerEnquiryUpdate" ADD CONSTRAINT "PartnerEnquiryUpdate_enquiryId_fkey" FOREIGN KEY ("enquiryId") REFERENCES "PartnerEnquiry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartnerEnquiryUpdate" ADD CONSTRAINT "PartnerEnquiryUpdate_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
