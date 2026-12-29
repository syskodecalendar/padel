-- CreateTable
CREATE TABLE "AboutFacilityItem" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "imageFileId" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isPublished" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AboutFacilityItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AboutFacilityItem_clubId_isPublished_sortOrder_idx" ON "AboutFacilityItem"("clubId", "isPublished", "sortOrder");

-- AddForeignKey
ALTER TABLE "AboutFacilityItem" ADD CONSTRAINT "AboutFacilityItem_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "Club"("id") ON DELETE CASCADE ON UPDATE CASCADE;
