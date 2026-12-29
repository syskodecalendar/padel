-- Rename equipment rent rate from hourly to per-session (flat for 60/90/120 min bookings).
ALTER TABLE "Equipment" RENAME COLUMN "hourlyRateMinor" TO "sessionRateMinor";
