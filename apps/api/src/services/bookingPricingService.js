import { prisma } from "../db.js";
import { HttpError } from "../errors/httpError.js";
import {
  availableSalePacksFromFreeUnits,
  equipmentAvailableQuantity,
  equipmentAvailableQuantityForWindow,
  equipmentPackSize,
  equipmentRentEnabled,
  equipmentSaleEnabled,
  listEquipmentAvailabilityForWindow,
  reservedQuantityForEquipmentInWindow
} from "./equipmentService.js";
import { resolveCourtPriceMinor } from "./courtPricingService.js";

function parseLocalTime(value) {
  const [hours, minutes] = String(value).split(":").map(Number);
  return hours * 60 + (minutes || 0);
}

const DAY_KEYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Club local calendar date from pseudo-UTC instants (`YYYY-MM-DDTHH:mm:00.000Z`). */
function calendarDateKeyFromBookingTime(startTime) {
  if (!startTime) return null;
  return new Date(startTime).toISOString().slice(0, 10);
}

function calendarDateKeyFromOfferDate(offerDate) {
  if (!offerDate) return null;
  return new Date(offerDate).toISOString().slice(0, 10);
}

function offerDateRangeIncludesBooking({ offer, startTime }) {
  const bookingDateKey = calendarDateKeyFromBookingTime(startTime ?? new Date());
  if (!bookingDateKey) return true;
  const fromKey = calendarDateKeyFromOfferDate(offer.activeFromDate);
  const toKey = calendarDateKeyFromOfferDate(offer.activeToDate);
  if (fromKey && bookingDateKey < fromKey) return false;
  if (toKey && bookingDateKey > toKey) return false;
  return true;
}

function localClockFromStartTime(startTime) {
  const date = new Date(startTime);
  const hours = String(date.getUTCHours()).padStart(2, "0");
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");
  return { dayOfWeek: date.getUTCDay(), hhmm: `${hours}:${minutes}` };
}

export function offerAppliesToBooking({ offer, courtId, startTime }) {
  if (!offer || offer.status !== "ACTIVE") return false;
  const bookingDate = startTime ? new Date(startTime) : new Date();
  if (!offerDateRangeIncludesBooking({ offer, startTime: bookingDate })) return false;
  if (Array.isArray(offer.daysOfWeek) && offer.daysOfWeek.length > 0) {
    const dayKey = DAY_KEYS[localClockFromStartTime(bookingDate).dayOfWeek];
    if (!offer.daysOfWeek.includes(dayKey)) return false;
  }
  if (Array.isArray(offer.courts) && offer.courts.length > 0) {
    if (!offer.courts.some((row) => row.courtId === courtId)) return false;
  }
  if (startTime && Array.isArray(offer.timeWindows) && offer.timeWindows.length > 0) {
    const { hhmm } = localClockFromStartTime(startTime);
    const minutes = parseLocalTime(hhmm);
    const inWindow = offer.timeWindows.some((window) => {
      const start = parseLocalTime(window.startTime);
      const end = parseLocalTime(window.endTime);
      return minutes >= start && minutes < end;
    });
    if (!inWindow) return false;
  }
  return true;
}

export function computeDiscountMinorForOffer(offer, subtotalMinor) {
  if (!offer) return 0n;
  let discountMinor = 0n;
  if (offer.discountType === "FLAT") {
    discountMinor = offer.discountValueMinor;
  } else if (offer.discountPercentBps > 0) {
    discountMinor = (subtotalMinor * BigInt(offer.discountPercentBps)) / 10000n;
  }
  if (discountMinor > subtotalMinor) return subtotalMinor;
  return discountMinor;
}

/** Ad-hoc admin percent discount applied to court subtotal only (same base as offers). */
export function computeDiscountMinorForPercent(percent, subtotalMinor) {
  const p = Math.max(0, Math.min(100, Math.trunc(Number(percent) || 0)));
  if (p <= 0 || subtotalMinor <= 0n) return 0n;
  const discountMinor = (subtotalMinor * BigInt(p)) / 100n;
  if (discountMinor > subtotalMinor) return subtotalMinor;
  return discountMinor;
}

export function serializeAppliedOffer(offer, discountMinor) {
  if (!offer) return null;
  return {
    id: offer.id,
    title: offer.title,
    discountType: offer.discountType,
    discountValueMinor: offer.discountValueMinor.toString(),
    discountPercentBps: offer.discountPercentBps,
    discountMinor: discountMinor.toString()
  };
}

export function resolveOfferHints({ offers, slots = [], courtIds = [], allClubCourtIds = [] }) {
  const resolvedCourtIds = courtIds.length > 0 ? courtIds : allClubCourtIds;
  if (!Array.isArray(offers) || offers.length === 0 || resolvedCourtIds.length === 0) {
    return { slotsWithOffers: [], courtsWithOffers: [] };
  }

  const slotsWithOffers = [];
  for (const slot of slots) {
    if (!slot?.startTimeIso || !slot.id) continue;
    const startTime = new Date(slot.startTimeIso);
    const courtsForSlot =
      Array.isArray(slot.courtIds) && slot.courtIds.length > 0
        ? slot.courtIds
        : resolvedCourtIds;
    const hasOffer = courtsForSlot.some((courtId) =>
      offers.some((offer) => offerAppliesToBooking({ offer, courtId, startTime }))
    );
    if (hasOffer) slotsWithOffers.push(slot.id);
  }

  const courtsWithOffers = [];
  if (slots.length === 1 && slots[0]?.startTimeIso && courtIds.length > 0) {
    const startTime = new Date(slots[0].startTimeIso);
    for (const courtId of courtIds) {
      if (offers.some((offer) => offerAppliesToBooking({ offer, courtId, startTime }))) {
        courtsWithOffers.push(courtId);
      }
    }
  }

  return { slotsWithOffers, courtsWithOffers };
}

export async function computeOfferHints({ clubId, slots = [], courtIds = [] }) {
  if (!clubId) {
    return { slotsWithOffers: [], courtsWithOffers: [] };
  }

  const offers = await prisma.offer.findMany({
    where: { clubId, status: "ACTIVE" },
    include: { timeWindows: true, courts: true }
  });

  if (offers.length === 0) {
    return { slotsWithOffers: [], courtsWithOffers: [] };
  }

  let allClubCourtIds = courtIds;
  if (allClubCourtIds.length === 0) {
    const courts = await prisma.court.findMany({
      where: { clubId, isActive: true },
      select: { id: true }
    });
    allClubCourtIds = courts.map((court) => court.id);
  }

  return resolveOfferHints({ offers, slots, courtIds, allClubCourtIds });
}

export async function findApplicableOffers({ clubId, courtId, startTime }) {
  if (!clubId || !courtId || !startTime) return [];

  const offers = await prisma.offer.findMany({
    where: {
      clubId,
      status: "ACTIVE"
    },
    include: {
      timeWindows: true,
      courts: true
    },
    orderBy: [{ priority: "desc" }, { createdAt: "desc" }]
  });

  return offers
    .filter((offer) => offerAppliesToBooking({ offer, courtId, startTime }))
    .sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      return b.createdAt.getTime() - a.createdAt.getTime();
    });
}

async function resolveOfferForQuote({ offerId, clubId, courtId, startTime, subtotalMinor }) {
  let offer = null;

  if (offerId) {
    offer = await prisma.offer.findUnique({
      where: { id: offerId },
      include: { timeWindows: true, courts: true }
    });
    if (!offer || !offerAppliesToBooking({ offer, courtId, startTime })) {
      offer = null;
    }
  } else {
    const applicable = await findApplicableOffers({ clubId, courtId, startTime });
    offer = applicable[0] ?? null;
  }

  const discountMinor = offer ? computeDiscountMinorForOffer(offer, subtotalMinor) : 0n;
  return {
    discountMinor,
    appliedOffer: serializeAppliedOffer(offer, discountMinor)
  };
}

async function resolveHourlyMinor({ courtId, startTime, court }) {
  const resolvedCourt = court ?? await prisma.court.findUnique({ where: { id: courtId } });
  if (!resolvedCourt) return null;

  const fallbackMinor = resolvedCourt.basePriceMinor > 0n
    ? resolvedCourt.basePriceMinor
    : BigInt(Math.round(Number(resolvedCourt.basePrice ?? 0) * 100));

  if (!startTime) return fallbackMinor;

  const { dayOfWeek, hhmm } = localClockFromStartTime(startTime);
  const instanceMinutes = parseLocalTime(hhmm);
  const templates = await prisma.courtSlotTemplate.findMany({
    where: { courtId, dayOfWeek, isActive: true }
  });
  const match = templates.find((template) => {
    const startMinutes = parseLocalTime(template.startLocalTime);
    const endMinutes = parseLocalTime(template.endLocalTime);
    return instanceMinutes >= startMinutes && instanceMinutes < endMinutes;
  });

  if (match?.priceMinor != null && match.priceMinor > 0n) return match.priceMinor;
  return fallbackMinor;
}

/** Flat per-session rent: qty × session rate (duration does not scale the charge). */
function addonLineTotalMinor({ quantity, unitRateMinor }) {
  const qty = BigInt(Math.max(0, Number(quantity) || 0));
  return qty * unitRateMinor;
}

function saleLineTotalMinor({ packs, unitRateMinor }) {
  return BigInt(Math.max(0, Number(packs) || 0)) * unitRateMinor;
}

export function addonFulfillmentType(item) {
  return String(item?.fulfillmentType ?? "RENT").toUpperCase() === "SALE" ? "SALE" : "RENT";
}

function toRateMinor(value) {
  if (typeof value === "bigint") return value;
  return BigInt(value ?? 0);
}

function demandByEquipmentId(addonItems = []) {
  const demand = new Map();
  for (const item of addonItems) {
    const qty = Number(item.quantity ?? 0);
    if (!item.equipmentId || qty <= 0) continue;
    const current = demand.get(item.equipmentId) ?? { rentQty: 0, salePacks: 0 };
    if (addonFulfillmentType(item) === "SALE") current.salePacks += qty;
    else current.rentQty += qty;
    demand.set(item.equipmentId, current);
  }
  return demand;
}

function freeUnitsForEquipment(eq, reservedByEquipmentId) {
  const reservedInWindow = reservedByEquipmentId?.get(eq.id);
  return reservedInWindow != null
    ? equipmentAvailableQuantityForWindow(eq, reservedInWindow)
    : equipmentAvailableQuantity(eq);
}

function validateEquipmentDemand(eq, demand, freeUnits) {
  const rentQty = Number(demand.rentQty ?? 0);
  const salePacks = Number(demand.salePacks ?? 0);
  const packSize = equipmentPackSize(eq);
  const saleUnits = salePacks * packSize;

  if (eq.status !== "ACTIVE") {
    return {
      code: "EQUIPMENT_INACTIVE",
      equipmentId: eq.id,
      name: eq.name,
      requestedQuantity: rentQty + salePacks,
      availableQuantity: freeUnits
    };
  }
  if (rentQty > 0 && !equipmentRentEnabled(eq)) {
    return {
      code: "EQUIPMENT_RENT_DISABLED",
      equipmentId: eq.id,
      name: eq.name,
      requestedQuantity: rentQty,
      availableQuantity: 0
    };
  }
  if (salePacks > 0 && !equipmentSaleEnabled(eq)) {
    return {
      code: "EQUIPMENT_SALE_DISABLED",
      equipmentId: eq.id,
      name: eq.name,
      requestedQuantity: salePacks,
      availableQuantity: 0
    };
  }
  if (rentQty + saleUnits > freeUnits) {
    return {
      code: "INSUFFICIENT_EQUIPMENT_STOCK",
      equipmentId: eq.id,
      name: eq.name,
      requestedQuantity: rentQty + saleUnits,
      availableQuantity: Math.max(0, freeUnits - saleUnits),
      availableRentQuantity: Math.max(0, freeUnits - saleUnits),
      availableSalePacks: availableSalePacksFromFreeUnits(Math.max(0, freeUnits - rentQty), packSize)
    };
  }
  return null;
}

export function buildAddonQuote({
  addonItems = [],
  equipmentById = new Map(),
  durationMinutes = 60,
  reservedByEquipmentId = null
}) {
  const addonLines = [];
  const addonIssues = [];
  let addonMinor = 0n;
  const demand = demandByEquipmentId(addonItems);
  const issueByEquipmentId = new Map();

  for (const [equipmentId, demandRow] of demand) {
    const eq = equipmentById.get(equipmentId);
    if (!eq) {
      const issue = {
        code: "EQUIPMENT_NOT_FOUND",
        equipmentId,
        requestedQuantity: demandRow.rentQty + demandRow.salePacks
      };
      issueByEquipmentId.set(equipmentId, issue);
      addonIssues.push(issue);
      continue;
    }
    const freeUnits = freeUnitsForEquipment(eq, reservedByEquipmentId);
    const issue = validateEquipmentDemand(eq, demandRow, freeUnits);
    if (issue) {
      issueByEquipmentId.set(equipmentId, issue);
      addonIssues.push(issue);
    }
  }

  for (const item of addonItems) {
    const qty = Number(item.quantity ?? 0);
    if (!item.equipmentId || qty <= 0) continue;
    if (issueByEquipmentId.has(item.equipmentId)) continue;

    const eq = equipmentById.get(item.equipmentId);
    const demandRow = demand.get(eq.id);
    const freeUnits = freeUnitsForEquipment(eq, reservedByEquipmentId);
    const packSize = equipmentPackSize(eq);
    const saleUnits = (demandRow?.salePacks ?? 0) * packSize;
    const fulfillmentType = addonFulfillmentType(item);

    if (fulfillmentType === "SALE") {
      const unitRateMinor = toRateMinor(eq.salePackPriceMinor);
      const lineTotalMinor = saleLineTotalMinor({ packs: qty, unitRateMinor });
      addonMinor += lineTotalMinor;
      addonLines.push({
        equipmentId: eq.id,
        name: eq.name,
        fulfillmentType: "SALE",
        packSize,
        quantity: qty,
        unitRateMinor: unitRateMinor.toString(),
        lineTotalMinor: lineTotalMinor.toString(),
        availableQuantity: availableSalePacksFromFreeUnits(
          Math.max(0, freeUnits - (demandRow?.rentQty ?? 0)),
          packSize
        )
      });
      continue;
    }

    const unitRateMinor = toRateMinor(eq.sessionRateMinor);
    const lineTotalMinor = addonLineTotalMinor({ quantity: qty, unitRateMinor });
    addonMinor += lineTotalMinor;
    addonLines.push({
      equipmentId: eq.id,
      name: eq.name,
      fulfillmentType: "RENT",
      packSize: 1,
      quantity: qty,
      unitRateMinor: unitRateMinor.toString(),
      lineTotalMinor: lineTotalMinor.toString(),
      availableQuantity: Math.max(0, freeUnits - saleUnits)
    });
  }

  return { addonLines, addonIssues, addonMinor };
}

export async function computeQuoteMinor({
  courtId,
  startTime,
  durationMinutes = 60,
  addonItems = [],
  offerId,
  adminDiscountPercent,
  excludeBookingId
}) {
  const court = await prisma.court.findUnique({
    where: { id: courtId },
    include: { bookingRule: true }
  });
  if (!court) return null;

  let subtotalMinor;
  if (court.pricingMode === "DURATION_TIER") {
    const tierPrice = await resolveCourtPriceMinor({ courtId, startTime, durationMinutes });
    subtotalMinor = tierPrice.priceMinor;
  } else {
    const hourlyMinor = await resolveHourlyMinor({ courtId, startTime, court });
    subtotalMinor = (hourlyMinor * BigInt(durationMinutes)) / 60n;
  }

  const clubId = court.clubId ?? process.env.DEFAULT_CLUB_ID ?? null;
  let addonAvailability = [];
  let reservedByEquipmentId = null;
  if (startTime) {
    const windowStart = new Date(startTime);
    const windowEnd = new Date(windowStart.getTime() + durationMinutes * 60000);
    addonAvailability = await listEquipmentAvailabilityForWindow({
      startTime: windowStart,
      endTime: windowEnd,
      excludeBookingId,
      clubId
    });
    reservedByEquipmentId = new Map(
      addonAvailability.map((row) => [row.equipmentId, row.reservedInWindow])
    );
  }

  const equipmentIds = [...new Set(
    addonItems
      .map((item) => item.equipmentId)
      .filter(Boolean)
  )];
  const equipmentRows = equipmentIds.length
    ? await prisma.equipment.findMany({ where: { id: { in: equipmentIds } } })
    : [];
  const equipmentById = new Map(equipmentRows.map((row) => [row.id, row]));

  const { addonLines, addonIssues, addonMinor } = buildAddonQuote({
    addonItems,
    equipmentById,
    durationMinutes,
    reservedByEquipmentId
  });

  let discountMinor = 0n;
  let appliedOffer = null;
  let resolvedOfferId = null;
  let appliedAdminDiscountPercent = null;

  if (adminDiscountPercent != null) {
    discountMinor = computeDiscountMinorForPercent(adminDiscountPercent, subtotalMinor);
    appliedAdminDiscountPercent = Math.trunc(Number(adminDiscountPercent));
  } else {
    const resolved = await resolveOfferForQuote({
      offerId,
      clubId,
      courtId,
      startTime,
      subtotalMinor
    });
    discountMinor = resolved.discountMinor;
    appliedOffer = resolved.appliedOffer;
    resolvedOfferId = appliedOffer?.id ?? null;
  }

  const totalMinor = subtotalMinor + addonMinor - discountMinor;
  return {
    court,
    currencyCode: court.currencyCode ?? "USD",
    subtotalMinor,
    addonMinor,
    discountMinor,
    appliedOffer,
    appliedAdminDiscountPercent,
    resolvedOfferId,
    totalMinor: totalMinor > 0n ? totalMinor : 0n,
    totalAmount: Number(totalMinor > 0n ? totalMinor : 0n) / 100,
    addonLines,
    addonIssues,
    addonAvailability
  };
}

export async function clearBookingAddons(tx, bookingId) {
  const saleLines = await tx.bookingAddon.findMany({
    where: { bookingId, fulfillmentType: "SALE" },
    select: { equipmentId: true, quantity: true, packSize: true }
  });
  for (const line of saleLines) {
    if (!line.equipmentId) continue;
    const units = Number(line.quantity ?? 0) * Math.max(1, Number(line.packSize ?? 1) || 1);
    if (units <= 0) continue;
    await tx.equipment.updateMany({
      where: { id: line.equipmentId },
      data: { quantityTotal: { increment: units } }
    });
  }
  await tx.bookingAddon.deleteMany({ where: { bookingId } });
}

function createStockError(equipment, qty, availableQuantity) {
  return HttpError.conflict(`Insufficient stock for ${equipment.name}`, "INSUFFICIENT_EQUIPMENT_STOCK", {
    equipmentId: equipment.id,
    name: equipment.name,
    requestedQuantity: qty,
    availableQuantity
  });
}

export async function persistBookingAddons(
  tx,
  bookingId,
  addonItems = [],
  durationMinutes = 60,
  { startTime, endTime, excludeBookingId } = {}
) {
  let windowStart = startTime ? new Date(startTime) : null;
  let windowEnd = endTime ? new Date(endTime) : null;
  if (!windowStart || !windowEnd) {
    const booking = await tx.booking.findUnique({ where: { id: bookingId } });
    if (!booking) {
      const error = new Error("Booking not found");
      error.statusCode = 404;
      throw error;
    }
    windowStart = booking.startTime;
    windowEnd = booking.endTime;
    excludeBookingId = excludeBookingId ?? bookingId;
  }

  const demand = demandByEquipmentId(addonItems);
  const lockedEquipment = new Map();

  for (const equipmentId of demand.keys()) {
    await tx.$queryRaw`SELECT id FROM "Equipment" WHERE id = ${equipmentId} FOR UPDATE`;
    const eq = await tx.equipment.findUnique({ where: { id: equipmentId } });
    if (!eq) {
      throw HttpError.notFound("Equipment not found", "EQUIPMENT_NOT_FOUND", {
        equipmentId
      });
    }
    const reservedInWindow = await reservedQuantityForEquipmentInWindow(
      eq.id,
      windowStart,
      windowEnd,
      excludeBookingId,
      tx
    );
    const freeUnits = equipmentAvailableQuantityForWindow(eq, reservedInWindow);
    const issue = validateEquipmentDemand(eq, demand.get(equipmentId), freeUnits);
    if (issue) {
      if (issue.code === "EQUIPMENT_INACTIVE") {
        throw HttpError.conflict(`Equipment ${eq.name} is not available`, "EQUIPMENT_INACTIVE", {
          equipmentId: eq.id
        });
      }
      if (issue.code === "EQUIPMENT_RENT_DISABLED") {
        throw HttpError.conflict(`Equipment ${eq.name} is not available for rent`, "EQUIPMENT_RENT_DISABLED", {
          equipmentId: eq.id
        });
      }
      if (issue.code === "EQUIPMENT_SALE_DISABLED") {
        throw HttpError.conflict(`Equipment ${eq.name} is not available for sale`, "EQUIPMENT_SALE_DISABLED", {
          equipmentId: eq.id
        });
      }
      throw createStockError(eq, issue.requestedQuantity, issue.availableQuantity);
    }

    const saleUnits = (demand.get(equipmentId).salePacks ?? 0) * equipmentPackSize(eq);
    if (saleUnits > 0) {
      const updated = await tx.equipment.updateMany({
        where: { id: eq.id, quantityTotal: { gte: saleUnits } },
        data: { quantityTotal: { decrement: saleUnits } }
      });
      if (updated.count !== 1) {
        throw createStockError(eq, saleUnits, freeUnits);
      }
    }
    lockedEquipment.set(eq.id, eq);
  }

  for (const item of addonItems) {
    const qty = Number(item.quantity ?? 0);
    if (!item.equipmentId || qty <= 0) continue;
    const eq = lockedEquipment.get(item.equipmentId);
    const fulfillmentType = addonFulfillmentType(item);

    if (fulfillmentType === "SALE") {
      const packSize = equipmentPackSize(eq);
      const unitRateMinor = toRateMinor(eq.salePackPriceMinor);
      const totalMinor = saleLineTotalMinor({ packs: qty, unitRateMinor });
      await tx.bookingAddon.create({
        data: {
          bookingId,
          equipmentId: eq.id,
          name: eq.name,
          fulfillmentType: "SALE",
          packSize,
          quantity: qty,
          durationMinutes: 0,
          unitRateMinor,
          totalMinor
        }
      });
      continue;
    }

    const unitRateMinor = toRateMinor(eq.sessionRateMinor);
    const totalMinor = addonLineTotalMinor({ quantity: qty, unitRateMinor });
    await tx.bookingAddon.create({
      data: {
        bookingId,
        equipmentId: eq.id,
        name: eq.name,
        fulfillmentType: "RENT",
        packSize: 1,
        quantity: qty,
        durationMinutes,
        unitRateMinor,
        totalMinor
      }
    });
  }
}
