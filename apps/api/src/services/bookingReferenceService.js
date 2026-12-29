import { HttpError } from "../errors/httpError.js";

export function formatBookingDateKey(date = new Date()) {
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const year = String(date.getUTCFullYear()).slice(-2);
  return `${day}${month}${year}`;
}

export function buildBookingId(dateKey, sequence) {
  return `BKNG-${dateKey}-${String(sequence).padStart(4, "0")}`;
}

export async function allocateBookingId(tx, referenceDate = new Date()) {
  const dateKey = formatBookingDateKey(referenceDate);
  const prefix = `BKNG-${dateKey}-`;
  const latest = await tx.booking.findFirst({
    where: { id: { startsWith: prefix } },
    orderBy: { id: "desc" },
    select: { id: true }
  });

  const sequence = latest ? Number(latest.id.slice(prefix.length)) + 1 : 1;
  if (!Number.isFinite(sequence) || sequence < 1 || sequence > 9999) {
    throw HttpError.conflict("Booking sequence exhausted for the day", "BOOKING_SEQUENCE_EXHAUSTED");
  }

  return buildBookingId(dateKey, sequence);
}
