CREATE TABLE IF NOT EXISTS "DailyBookingMetrics" (
  "id" TEXT PRIMARY KEY,
  "clubId" TEXT,
  "metricDate" DATE NOT NULL,
  "confirmedCount" INTEGER NOT NULL DEFAULT 0,
  "cancelledCount" INTEGER NOT NULL DEFAULT 0,
  "completedCount" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "DailyRevenueMetrics" (
  "id" TEXT PRIMARY KEY,
  "clubId" TEXT,
  "metricDate" DATE NOT NULL,
  "grossMinor" BIGINT NOT NULL DEFAULT 0,
  "refundMinor" BIGINT NOT NULL DEFAULT 0,
  "netMinor" BIGINT NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "InventoryLowStockSnapshot" (
  "id" TEXT PRIMARY KEY,
  "clubId" TEXT,
  "equipmentId" TEXT NOT NULL,
  "availableQty" INTEGER NOT NULL,
  "lowStockThreshold" INTEGER NOT NULL,
  "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "daily_booking_metrics_idx"
  ON "DailyBookingMetrics" ("clubId", "metricDate");

CREATE INDEX IF NOT EXISTS "daily_revenue_metrics_idx"
  ON "DailyRevenueMetrics" ("clubId", "metricDate");

CREATE INDEX IF NOT EXISTS "inventory_snapshot_idx"
  ON "InventoryLowStockSnapshot" ("clubId", "capturedAt" DESC);
