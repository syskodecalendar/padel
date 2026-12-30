-- Additive, independent club assessments; existing customers stay unrated.
CREATE TABLE "TournamentPlayerLevel" (
  "id" TEXT NOT NULL,
  "clubId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "level" DOUBLE PRECISION,
  "version" INTEGER NOT NULL DEFAULT 1,
  "assessedAt" TIMESTAMP(3) NOT NULL,
  "assessedById" TEXT NOT NULL,
  CONSTRAINT "TournamentPlayerLevel_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TournamentPlayerLevel_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "TournamentPlayerLevel_range" CHECK ("level" IS NULL OR ("level" >= 0 AND "level" <= 7))
);
CREATE UNIQUE INDEX "TournamentPlayerLevel_clubId_userId_key" ON "TournamentPlayerLevel"("clubId", "userId");
ALTER TABLE "TournamentCategory" ADD COLUMN "minLevel" DOUBLE PRECISION, ADD COLUMN "maxLevel" DOUBLE PRECISION;
ALTER TABLE "TournamentCategory" ADD CONSTRAINT "TournamentCategory_level_range" CHECK (("minLevel" IS NULL OR "minLevel" BETWEEN 0 AND 7) AND ("maxLevel" IS NULL OR "maxLevel" BETWEEN 0 AND 7) AND ("minLevel" IS NULL OR "maxLevel" IS NULL OR "minLevel" <= "maxLevel"));
