import { prisma } from "../db.js";

export async function resolveClubCurrencyCode(clubId, fallback = "USD") {
  if (!clubId) return fallback;
  const settings = await prisma.clubSettings.findUnique({ where: { clubId } });
  return settings?.currencyCode ?? fallback;
}

export function minorUnitsFromMajor(amount) {
  return BigInt(Math.round(Number(amount ?? 0) * 100));
}

export function majorUnitsFromMinor(minor) {
  return Number(minor ?? 0n) / 100;
}
