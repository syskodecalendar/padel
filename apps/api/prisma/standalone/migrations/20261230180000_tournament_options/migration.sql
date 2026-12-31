-- Preserve existing doubles, cash/free fee policies, player ratings and entries.
ALTER TABLE "TournamentPlayerLevel" ADD COLUMN "levelCode" TEXT;
ALTER TABLE "TournamentCategory"
 ADD COLUMN "playType" TEXT NOT NULL DEFAULT 'DOUBLES',
 ADD COLUMN "entryMode" TEXT NOT NULL DEFAULT 'BHD',
 ADD COLUMN "entryPoints" INTEGER NOT NULL DEFAULT 0,
 ADD COLUMN "allowedLevelCodes" JSONB NOT NULL DEFAULT '[]',
 ADD COLUMN "prizeDefinitions" JSONB NOT NULL DEFAULT '[]';
UPDATE "TournamentCategory" SET "entryMode"='FREE' WHERE "entryFeeFils"=0;
ALTER TABLE "TournamentCategory" ALTER COLUMN "entryMode" SET DEFAULT 'FREE';
ALTER TABLE "TournamentCategory" ADD CONSTRAINT "TournamentCategory_entry_policy" CHECK (
 "playType" IN ('SINGLES','DOUBLES') AND
 (("entryMode"='FREE' AND "entryFeeFils"=0 AND "entryPoints"=0) OR
  ("entryMode"='BHD' AND "entryFeeFils">0 AND "entryPoints"=0) OR
  ("entryMode"='POINTS' AND "entryFeeFils"=0 AND "entryPoints">0) OR
  ("entryMode"='MIXED' AND "entryFeeFils">0 AND "entryPoints">0)));
ALTER TABLE "TournamentEntry" ALTER COLUMN "partnerId" DROP NOT NULL,
 ADD COLUMN "entryType" TEXT NOT NULL DEFAULT 'REGULAR',
 ADD COLUMN "waiverReason" TEXT NOT NULL DEFAULT '',
 ADD COLUMN "pointsCost" INTEGER NOT NULL DEFAULT 0,
 ADD COLUMN "pointsPaid" INTEGER NOT NULL DEFAULT 0,
 ADD COLUMN "pointsRefunded" INTEGER NOT NULL DEFAULT 0,
 ADD COLUMN "cashPaidFils" INTEGER NOT NULL DEFAULT 0;
UPDATE "TournamentEntry" SET "cashPaidFils"="amountFils" WHERE "paymentStatus" IN ('CONFIRMED','REFUND_DUE','REFUNDED');
ALTER TABLE "TournamentEntry" ADD CONSTRAINT "TournamentEntry_points_valid" CHECK ("pointsCost">=0 AND "pointsPaid">=0 AND "pointsPaid"<="pointsCost" AND "pointsRefunded">=0 AND "pointsRefunded"<="pointsPaid" AND "cashPaidFils">=0 AND "cashPaidFils"<="amountFils");
CREATE TABLE "TournamentPrizeAward" (
 "id" TEXT NOT NULL PRIMARY KEY,
 "categoryId" TEXT NOT NULL REFERENCES "TournamentCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "entryId" TEXT NOT NULL REFERENCES "TournamentEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "prizeKey" TEXT NOT NULL,
 "publicationVersion" INTEGER NOT NULL,
 "snapshot" JSONB NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'PENDING',
 "reference" TEXT NOT NULL DEFAULT '',
 "reason" TEXT NOT NULL DEFAULT '',
 "fulfilledById" TEXT,
 "fulfilledAt" TIMESTAMP(3),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "TournamentPrizeAward_categoryId_entryId_prizeKey_publicatio_key" ON "TournamentPrizeAward"("categoryId","entryId","prizeKey","publicationVersion");

ALTER TABLE "TournamentEntry" ADD COLUMN "paymentSplit" TEXT NOT NULL DEFAULT 'LEGACY_CAPTAIN';
ALTER TABLE "TournamentEntry" ALTER COLUMN "paymentSplit" SET DEFAULT 'EACH_PLAYER';
CREATE TABLE "TournamentEntryPayment" (
 "id" TEXT NOT NULL PRIMARY KEY,
 "entryId" TEXT NOT NULL REFERENCES "TournamentEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "amountFils" INTEGER NOT NULL DEFAULT 0,
 "pointsCost" INTEGER NOT NULL DEFAULT 0,
 "cashPaidFils" INTEGER NOT NULL DEFAULT 0,
 "pointsPaid" INTEGER NOT NULL DEFAULT 0,
 "pointsRefunded" INTEGER NOT NULL DEFAULT 0,
 "paymentReference" TEXT NOT NULL DEFAULT '',
 CONSTRAINT "TournamentEntryPayment_amounts" CHECK ("amountFils">=0 AND "pointsCost">=0 AND "cashPaidFils">=0 AND "cashPaidFils"<="amountFils" AND "pointsPaid">=0 AND "pointsPaid"<="pointsCost" AND "pointsRefunded">=0 AND "pointsRefunded"<="pointsPaid")
);
CREATE UNIQUE INDEX "TournamentEntryPayment_entryId_userId_key" ON "TournamentEntryPayment"("entryId","userId");
-- Historical entries retain their original whole-entry captain payment policy.
INSERT INTO "TournamentEntryPayment" ("id","entryId","userId","amountFils","cashPaidFils","paymentReference")
 SELECT id||':legacy-payment',id,"captainId","amountFils","cashPaidFils",coalesce("paymentReference",'') FROM "TournamentEntry";
