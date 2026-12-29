import { reportQuerySchema } from "@padel/shared-types";

function toArray(value) {
  if (value == null || value === "") return [];
  return Array.isArray(value) ? value : String(value).split(",").map((s) => s.trim()).filter(Boolean);
}

export function parseReportQuery(rawQuery = {}) {
  const parsed = reportQuerySchema.safeParse(rawQuery);
  const q = parsed.success ? parsed.data : { page: 1, pageSize: 50 };
  const courtIds = toArray(q.courtIds);
  const bookingStatus = toArray(q.bookingStatus).map((s) => String(s).toUpperCase());
  const paymentStatus = toArray(q.paymentStatus).map((s) => String(s).toUpperCase());
  const paymentMethod = toArray(q.paymentMethod).map((s) => String(s).toUpperCase());
  const sheets = toArray(q.sheets);

  const from = q.from ? new Date(`${q.from}T00:00:00.000Z`) : null;
  const to = q.to ? new Date(`${q.to}T23:59:59.999Z`) : null;

  return {
    from,
    to,
    fromStr: q.from ?? null,
    toStr: q.to ?? null,
    courtIds,
    bookingStatus,
    paymentStatus,
    paymentMethod,
    search: q.search?.trim() || null,
    sort: q.sort ?? "startTime:desc",
    page: q.page,
    pageSize: q.pageSize,
    sheets,
    skip: (q.page - 1) * q.pageSize,
    take: q.pageSize
  };
}

export function buildBookingWhere(filter, clubId) {
  const where = {};
  if (clubId) where.clubId = clubId;
  if (filter.courtIds.length) where.courtId = { in: filter.courtIds };
  if (filter.bookingStatus.length) where.status = { in: filter.bookingStatus };
  if (filter.paymentStatus.length) where.paymentStatus = { in: filter.paymentStatus };
  if (filter.from || filter.to) {
    where.startTime = {
      ...(filter.from ? { gte: filter.from } : {}),
      ...(filter.to ? { lte: filter.to } : {})
    };
  }
  if (filter.search) {
    where.OR = [
      { id: { contains: filter.search, mode: "insensitive" } },
      { user: { fullName: { contains: filter.search, mode: "insensitive" } } },
      { user: { email: { contains: filter.search, mode: "insensitive" } } }
    ];
  }
  return where;
}

export function buildPaymentWhere(filter, clubId) {
  const where = {};
  if (clubId) where.clubId = clubId;
  if (filter.paymentStatus.length) where.status = { in: filter.paymentStatus };
  if (filter.paymentMethod.length) where.method = { in: filter.paymentMethod };
  if (filter.from || filter.to) {
    where.OR = [
      {
        paidAt: {
          ...(filter.from ? { gte: filter.from } : {}),
          ...(filter.to ? { lte: filter.to } : {})
        }
      },
      {
        paidAt: null,
        createdAt: {
          ...(filter.from ? { gte: filter.from } : {}),
          ...(filter.to ? { lte: filter.to } : {})
        }
      }
    ];
  }
  if (filter.courtIds.length) {
    where.booking = { courtId: { in: filter.courtIds } };
  }
  return where;
}

export function parseSort(sort, allowed) {
  const [field, dir] = String(sort ?? "createdAt:desc").split(":");
  const direction = dir === "asc" ? "asc" : "desc";
  if (!allowed.includes(field)) return { createdAt: "desc" };
  return { [field]: direction };
}
