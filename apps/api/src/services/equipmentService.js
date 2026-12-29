import { prisma } from "../db.js";
import { clubWallClockInstant } from "./bookingWindowService.js";
import { resolveClubTimezone } from "./report/timezoneReport.js";

const ACTIVE_BOOKING_STATUSES = ["CONFIRMED", "COMPLETED"];

function bookingWindowWhere(startTime, endTime, excludeBookingId) {
  const start = startTime instanceof Date ? startTime : new Date(startTime);
  const end = endTime instanceof Date ? endTime : new Date(endTime);
  return {
    status: { in: ACTIVE_BOOKING_STATUSES },
    startTime: { lt: end },
    endTime: { gt: start },
    ...(excludeBookingId ? { id: { not: excludeBookingId } } : {})
  };
}

/** Bookings with an active session at `now` (startTime <= now < endTime). */
export function ongoingBookingWhere(now = new Date()) {
  const instant = now instanceof Date ? now : new Date(now);
  return {
    status: { in: ACTIVE_BOOKING_STATUSES },
    startTime: { lte: instant },
    endTime: { gt: instant }
  };
}

/** Confirmed bookings that still hold equipment (session not ended yet). */
export function committedBookingWhere(now = new Date()) {
  const instant = now instanceof Date ? now : new Date(now);
  return {
    status: "CONFIRMED",
    endTime: { gt: instant }
  };
}

export function equipmentAvailableFromInUse(quantityTotal, quantityInUseNow) {
  return Math.max(0, Number(quantityTotal ?? 0) - Number(quantityInUseNow ?? 0));
}

/** @deprecated Use equipmentAvailableFromInUse with computed in-use. */
export function equipmentAvailableQuantity(equipment) {
  return equipmentAvailableFromInUse(equipment.quantityTotal, equipment.quantityReserved ?? 0);
}

export function equipmentAvailableQuantityForWindow(equipment, reservedInWindow) {
  return Math.max(0, Number(equipment.quantityTotal ?? 0) - Number(reservedInWindow ?? 0));
}

export function equipmentPackSize(equipment) {
  return Math.max(1, Number(equipment?.salePackSize ?? 1) || 1);
}

export function equipmentRentEnabled(equipment) {
  return equipment?.rentEnabled !== false;
}

export function equipmentSaleEnabled(equipment) {
  return Boolean(equipment?.saleEnabled);
}

export function availableSalePacksFromFreeUnits(freeUnits, packSize) {
  const size = Math.max(1, Number(packSize) || 1);
  return Math.floor(Math.max(0, Number(freeUnits) || 0) / size);
}

async function sumAddonQuantitiesByEquipment(equipmentIds, bookingWhere) {
  if (!equipmentIds?.length) return new Map();
  const rows = await prisma.bookingAddon.groupBy({
    by: ["equipmentId"],
    where: {
      equipmentId: { in: equipmentIds },
      fulfillmentType: "RENT",
      booking: bookingWhere
    },
    _sum: { quantity: true }
  });
  const totals = new Map();
  for (const row of rows) {
    if (!row.equipmentId) continue;
    totals.set(row.equipmentId, Number(row._sum.quantity ?? 0));
  }
  return totals;
}

export async function quantityInUseNowByEquipment(
  equipmentIds,
  now = new Date(),
  { timezone } = {}
) {
  if (!equipmentIds?.length) return new Map();
  const clubNow = timezone
    ? clubWallClockInstant(now, timezone)
    : (now instanceof Date ? now : new Date(now));
  return sumAddonQuantitiesByEquipment(equipmentIds, ongoingBookingWhere(clubNow));
}

/** Equipment checked out or reserved on confirmed bookings that have not ended. */
export async function quantityCommittedByEquipment(equipmentIds, now = new Date()) {
  return sumAddonQuantitiesByEquipment(equipmentIds, committedBookingWhere(now));
}

/** True when equipment is on a non-cancelled booking that has not ended yet. */
export async function equipmentHasCommittedAddons(equipmentId, now = new Date()) {
  const instant = now instanceof Date ? now : new Date(now);
  const count = await prisma.bookingAddon.count({
    where: {
      equipmentId,
      booking: {
        status: { not: "CANCELLED" },
        endTime: { gt: instant }
      }
    }
  });
  return count > 0;
}

export async function reservedQuantityForEquipmentInWindow(
  equipmentId,
  startTime,
  endTime,
  excludeBookingId = null,
  db = prisma
) {
  const rows = await db.bookingAddon.findMany({
    where: {
      equipmentId,
      fulfillmentType: "RENT",
      booking: bookingWindowWhere(startTime, endTime, excludeBookingId)
    },
    select: { quantity: true }
  });
  return rows.reduce((sum, row) => sum + Number(row.quantity ?? 0), 0);
}

export async function reservedQuantitiesByEquipmentForWindow({
  equipmentIds,
  startTime,
  endTime,
  excludeBookingId = null,
  db = prisma
}) {
  if (!equipmentIds?.length) return new Map();
  const rows = await db.bookingAddon.findMany({
    where: {
      equipmentId: { in: equipmentIds },
      fulfillmentType: "RENT",
      booking: bookingWindowWhere(startTime, endTime, excludeBookingId)
    },
    select: { equipmentId: true, quantity: true }
  });
  const totals = new Map();
  for (const row of rows) {
    totals.set(row.equipmentId, (totals.get(row.equipmentId) ?? 0) + Number(row.quantity ?? 0));
  }
  return totals;
}

/**
 * Per-item stock for a booking time window (any court).
 * Overlapping bookings without add-ons do not reduce availability.
 */
export async function listEquipmentAvailabilityForWindow({
  startTime,
  endTime,
  excludeBookingId = null,
  clubId = null
}) {
  const equipmentRows = await prisma.equipment.findMany({
    where: {
      status: "ACTIVE",
      ...(clubId ? { clubId } : {})
    },
    orderBy: { name: "asc" }
  });
  if (!equipmentRows.length) return [];

  const equipmentIds = equipmentRows.map((row) => row.id);
  const reservedByEquipmentId = await reservedQuantitiesByEquipmentForWindow({
    equipmentIds,
    startTime,
    endTime,
    excludeBookingId
  });

  return equipmentRows.map((eq) => {
    const reservedInWindow = reservedByEquipmentId.get(eq.id) ?? 0;
    const freeUnits = equipmentAvailableQuantityForWindow(eq, reservedInWindow);
    const packSize = equipmentPackSize(eq);
    const rentEnabled = equipmentRentEnabled(eq);
    const saleEnabled = equipmentSaleEnabled(eq);
    return {
      equipmentId: eq.id,
      name: eq.name,
      availableQuantity: rentEnabled ? freeUnits : 0,
      availableRentQuantity: rentEnabled ? freeUnits : 0,
      availableSalePacks: saleEnabled ? availableSalePacksFromFreeUnits(freeUnits, packSize) : 0,
      reservedInWindow,
      quantityTotal: eq.quantityTotal,
      sessionRateMinor: String(eq.sessionRateMinor),
      salePackPriceMinor: String(eq.salePackPriceMinor ?? 0n),
      salePackSize: packSize,
      rentEnabled,
      saleEnabled,
      currencyCode: eq.currencyCode
    };
  });
}

export async function loadLatestEquipmentImageIds(equipmentIds) {
  if (!equipmentIds.length) return new Map();
  const latestImages = await prisma.fileAsset.findMany({
    where: {
      ownerType: "EQUIPMENT_IMAGE",
      ownerId: { in: equipmentIds },
      deletedAt: null
    },
    orderBy: [{ ownerId: "asc" }, { createdAt: "desc" }],
    distinct: ["ownerId"],
    select: { id: true, ownerId: true }
  });
  return new Map(latestImages.map((file) => [file.ownerId, file.id]));
}

export function serializeEquipmentRow(item, imageFileId = null, quantityInUseNow = 0) {
  const inUse = Number(quantityInUseNow ?? 0);
  const available = equipmentAvailableFromInUse(item.quantityTotal, inUse);
  return {
    id: item.id,
    clubId: item.clubId,
    code: item.code,
    name: item.name,
    quantityTotal: item.quantityTotal,
    quantityInUseNow: inUse,
    quantityReserved: inUse,
    available,
    quantityAvailable: available,
    sessionRateMinor: String(item.sessionRateMinor),
    rentEnabled: equipmentRentEnabled(item),
    saleEnabled: equipmentSaleEnabled(item),
    salePackSize: equipmentPackSize(item),
    salePackPriceMinor: String(item.salePackPriceMinor ?? 0n),
    currencyCode: item.currencyCode,
    status: item.status,
    condition: item.condition,
    lowStockThreshold: item.lowStockThreshold,
    notes: item.notes,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    imageFileId
  };
}

export async function listEquipmentRows({ status, clubId, now = new Date() } = {}) {
  const where = {};
  if (status) where.status = status;
  if (clubId) where.clubId = clubId;

  const items = await prisma.equipment.findMany({
    where: Object.keys(where).length ? where : undefined,
    orderBy: { name: "asc" }
  });
  if (!items.length) return [];

  const equipmentIds = items.map((item) => item.id);
  const resolvedClubId = clubId ?? items[0]?.clubId ?? null;
  const timezone = await resolveClubTimezone(resolvedClubId);
  const [imageByOwnerId, inUseByEquipmentId] = await Promise.all([
    loadLatestEquipmentImageIds(equipmentIds),
    quantityInUseNowByEquipment(equipmentIds, now, { timezone })
  ]);

  return items.map((item) =>
    serializeEquipmentRow(
      item,
      imageByOwnerId.get(item.id) ?? null,
      inUseByEquipmentId.get(item.id) ?? 0
    )
  );
}
