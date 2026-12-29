ALTER TABLE "Equipment" ADD COLUMN "code" TEXT;

CREATE UNIQUE INDEX "Equipment_clubId_code_key" ON "Equipment"("clubId", "code");
