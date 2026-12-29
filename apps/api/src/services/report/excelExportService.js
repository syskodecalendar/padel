import ExcelJS from "exceljs";
import { prisma } from "../../db.js";
import {
  getAuditReport,
  getBookingsReport,
  getCustomersReport,
  getOperationsReport,
  getPaymentsReport,
  getReportDashboard,
  getRevenueReport,
  getUtilizationReport,
  getCourtReportData
} from "./reportService.js";
import { PAYMENT_RECOGNIZED, PAYMENT_REFUND_STATUSES, BOOKING_STATUS } from "./reportMetrics.js";

/** Brand-aligned palette (Admin Panel navy / gold) */
const COLORS = {
  navy: "FF102A43",
  navyMid: "FF243B53",
  gold: "FFFDC425",
  goldMuted: "FFFEF3C7",
  white: "FFFFFFFF",
  slate50: "FFF8FAFC",
  slate100: "FFF1F5F9",
  slate200: "FFE2E8F0",
  slate600: "FF475569"
};

const HEADER_FILL = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: COLORS.navy }
};

const HEADER_FONT = {
  color: { argb: COLORS.white },
  bold: true,
  size: 11,
  name: "Calibri"
};

const THIN_BORDER = {
  top: { style: "thin", color: { argb: COLORS.slate200 } },
  left: { style: "thin", color: { argb: COLORS.slate200 } },
  bottom: { style: "thin", color: { argb: COLORS.slate200 } },
  right: { style: "thin", color: { argb: COLORS.slate200 } }
};

/** @typedef {'sum' | 'avg' | 'weightedAvg' | 'none'} ColumnTotalKind */

/**
 * Whether a column should participate in an automatic footer total.
 * Percentages and rates must never be summed.
 */
function defaultTotalKindForHeader(header) {
  const h = String(header).toLowerCase();
  if (h.includes("%") || h.includes("occupancy") || h.includes("utilization") || h.includes("rate")) {
    return "none";
  }
  if (h.includes("count") || h.includes("#") || (h.includes("bookings") && !h.includes("id"))) {
    return "sum";
  }
  if (
    h.includes("bhd") ||
    h.includes("amount") ||
    h.includes("revenue") ||
    h.includes("spend") ||
    h.includes("refund") ||
    h.includes("gross") ||
    h.includes("net") ||
    h.includes("value")
  ) {
    return "sum";
  }
  return "none";
}

function formatForHeader(header) {
  const h = String(header).toLowerCase();
  if (
    h.includes("bhd") ||
    h.includes("amount") ||
    h.includes("revenue") ||
    h.includes("spend") ||
    h.includes("refund") ||
    h.includes("value") ||
    h.includes("gross") ||
    h.includes("net")
  ) {
    return "#,##0.000";
  }
  if (h.includes("occupancy") || h.includes("utilization") || h.endsWith("%")) {
    return "0.0%";
  }
  if (h.includes("bookings") && !h.includes("id")) {
    return "#,##0";
  }
  if (h.includes("time") || h.includes("paid at") || h.includes("start") || h.includes("last active") || h.includes("block date")) {
    return "dd mmm yyyy hh:mm";
  }
  if (h.includes("date")) {
    return "dd mmm yyyy";
  }
  if (h.includes("qty") || h.includes("quantity") || h.includes("count")) {
    return "#,##0";
  }
  return undefined;
}

function isNumericColumn(header) {
  const fmt = formatForHeader(header);
  return fmt && fmt !== "dd mmm yyyy" && fmt !== "dd mmm yyyy hh:mm";
}

function normalizeCellValue(raw, numFmt) {
  if (raw instanceof Date) return raw;
  if (numFmt === "0.0%" && typeof raw === "number") {
    return raw > 1 ? raw / 100 : raw;
  }
  return raw;
}

function styleHeaderRow(row, colCount) {
  row.height = 24;
  for (let c = 1; c <= colCount; c++) {
    const cell = row.getCell(c);
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = {
      top: { style: "medium", color: { argb: COLORS.navy } },
      left: { style: "thin", color: { argb: COLORS.navyMid } },
      bottom: { style: "medium", color: { argb: COLORS.navy } },
      right: { style: "thin", color: { argb: COLORS.navyMid } }
    };
  }
}

function styleDataCell(cell, { even, numFmt, align, bold = false }) {
  cell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: even ? COLORS.slate50 : COLORS.white }
  };
  cell.font = {
    name: "Calibri",
    size: 10,
    color: { argb: COLORS.slate600 },
    bold
  };
  cell.border = THIN_BORDER;
  cell.alignment = { vertical: "middle", horizontal: align ?? "left", wrapText: false };
  if (numFmt) cell.numFmt = numFmt;
}

function styleFooterCell(cell, { numFmt, align = "right" }) {
  cell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: COLORS.goldMuted }
  };
  cell.font = { bold: true, name: "Calibri", size: 10, color: { argb: COLORS.navy } };
  cell.border = THIN_BORDER;
  cell.alignment = { vertical: "middle", horizontal: align };
  if (numFmt) cell.numFmt = numFmt;
}

function autoWidth(sheet, colCount) {
  for (let c = 1; c <= colCount; c++) {
    const column = sheet.getColumn(c);
    let maxLen = 10;
    sheet.eachRow({ includeEmpty: false }, (row) => {
      const cell = row.getCell(c);
      let len = 10;
      if (cell.value != null) {
        if (cell.value instanceof Date) len = 18;
        else if (typeof cell.value === "number") len = 14;
        else len = String(cell.value).length;
      }
      if (len > maxLen) maxLen = len;
    });
    column.width = Math.min(Math.max(maxLen + 3, 12), 52);
  }
}

/**
 * @param {ColumnTotalKind[]} totalKinds
 * @param {string[]} headers
 * @param {unknown[][]} rows
 */
function computeColumnTotals(totalKinds, headers, rows) {
  const values = headers.map(() => null);
  for (let colIdx = 0; colIdx < headers.length; colIdx++) {
    const kind = totalKinds[colIdx];
    const header = headers[colIdx];
    if (kind === "none" || !rows.length) {
      values[colIdx] = null;
      continue;
    }
    if (kind === "sum") {
      let sum = 0;
      for (const rv of rows) {
        const v = rv[colIdx];
        if (typeof v === "number" && Number.isFinite(v)) sum += v;
      }
      values[colIdx] = sum;
      continue;
    }
    if (kind === "avg") {
      let sum = 0;
      let n = 0;
      for (const rv of rows) {
        const v = rv[colIdx];
        if (typeof v === "number" && Number.isFinite(v)) {
          sum += v;
          n += 1;
        }
      }
      values[colIdx] = n > 0 ? sum / n : null;
      continue;
    }
    if (kind === "weightedAvg") {
      const weightCol = colIdx - 1;
      if (weightCol < 0) {
        values[colIdx] = null;
        continue;
      }
      let weighted = 0;
      let weightSum = 0;
      for (const rv of rows) {
        const w = rv[weightCol];
        const v = rv[colIdx];
        if (typeof w === "number" && typeof v === "number" && w > 0) {
          weighted += v * w;
          weightSum += w;
        }
      }
      values[colIdx] = weightSum > 0 ? weighted / weightSum : null;
    }
  }
  return values;
}

/**
 * @param {import('exceljs').Workbook} workbook
 * @param {string} name
 * @param {string[]} headers
 * @param {unknown[][]} rows
 * @param {{
 *   totalKinds?: ColumnTotalKind[],
 *   footerRows?: { label: string, values: unknown[] }[],
 *   totalLabel?: string
 * }} [options]
 */
function addTableSheet(workbook, name, headers, rows, options = {}) {
  const sheet = workbook.addWorksheet(name.slice(0, 31), {
    properties: { defaultRowHeight: 20 },
    views: [{ state: "frozen", ySplit: 1, activeCell: "A2" }]
  });

  const colCount = headers.length;
  const colFormats = headers.map(formatForHeader);
  const totalKinds =
    options.totalKinds ?? headers.map((h) => defaultTotalKindForHeader(h));
  const numericCols = headers.map((h, i) => (isNumericColumn(h) ? i + 1 : null)).filter(Boolean);

  const headerRow = sheet.addRow(headers);
  styleHeaderRow(headerRow, colCount);

  rows.forEach((rowValues, idx) => {
    const row = sheet.addRow(rowValues);
    const even = idx % 2 === 0;
    for (let c = 1; c <= colCount; c++) {
      const cell = row.getCell(c);
      cell.value = normalizeCellValue(rowValues[c - 1], colFormats[c - 1]);
      const align = numericCols.includes(c) ? "right" : "left";
      styleDataCell(cell, { even, numFmt: colFormats[c - 1], align });
    }
  });

  const hasAutoTotals = totalKinds.some((k) => k !== "none");
  const hasFooterRows = (options.footerRows?.length ?? 0) > 0;

  if (hasAutoTotals && rows.length) {
    sheet.addRow([]);
    const totals = computeColumnTotals(totalKinds, headers, rows);
    const totalRow = sheet.addRow([]);
    totalRow.height = 22;
    const label = options.totalLabel ?? "Subtotal (detail rows)";
    styleFooterCell(totalRow.getCell(1), { align: "left" });
    totalRow.getCell(1).value = label;

    for (let c = 2; c <= colCount; c++) {
      const colIdx = c - 1;
      const cell = totalRow.getCell(c);
      const val = totals[colIdx];
      if (val == null) {
        cell.value = "—";
        styleFooterCell(cell, { align: "center" });
      } else {
        cell.value = normalizeCellValue(val, colFormats[colIdx]);
        styleFooterCell(cell, { numFmt: colFormats[colIdx], align: "right" });
      }
    }
  }

  if (hasFooterRows) {
    sheet.addRow([]);
    const sectionRow = sheet.addRow(["Report totals", ""]);
    styleFooterCell(sectionRow.getCell(1), { align: "left" });
    sectionRow.getCell(1).value = "Report totals (API metrics — not a sum of mixed statuses)";
    sheet.mergeCells(sectionRow.number, 1, sectionRow.number, Math.min(2, colCount));

    for (const fr of options.footerRows) {
      const row = sheet.addRow(new Array(colCount).fill(""));
      const labelCell = row.getCell(1);
      labelCell.value = fr.label;
      styleFooterCell(labelCell, { align: "left" });

      const primaryVal = fr.values?.[0];
      const valueCell = row.getCell(2);
      const fmt = typeof primaryVal === "number" ? formatForHeader(fr.label) : undefined;
      if (primaryVal == null || primaryVal === "—") {
        valueCell.value = "—";
        styleFooterCell(valueCell, { align: "left" });
      } else {
        valueCell.value = normalizeCellValue(primaryVal, fmt);
        styleFooterCell(valueCell, { numFmt: fmt, align: "left" });
      }

      if (fr.values && fr.values.length > 1) {
        for (let i = 1; i < fr.values.length && i + 1 < colCount; i++) {
          const cell = row.getCell(i + 2);
          const v = fr.values[i];
          cell.value = v == null ? "—" : normalizeCellValue(v, formatForHeader(headers[i + 1] ?? ""));
          styleFooterCell(cell, { numFmt: formatForHeader(headers[i + 1] ?? ""), align: "right" });
        }
      }
    }
  }

  if (rows.length) {
    const lastRow = sheet.rowCount;
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: Math.min(lastRow, rows.length + 1), column: colCount }
    };
  }

  autoWidth(sheet, colCount);
  return sheet;
}

/** Key-value metric sheet (no bogus totals). */
function addMetricSheet(workbook, name, metrics) {
  const headers = ["Metric", "Value"];
  const rows = metrics.map(([label, value]) => [label, value]);
  return addTableSheet(workbook, name, headers, rows, {
    totalKinds: ["none", "none"],
    totalLabel: undefined
  });
}

function sumBookingAmounts(items, predicate) {
  let sum = 0;
  for (const b of items) {
    if (!predicate(b)) continue;
    const amt = Number(b.totalAmount);
    if (Number.isFinite(amt)) sum += amt;
  }
  return sum;
}

function paymentStatusNorm(s) {
  return String(s ?? "").toUpperCase();
}

async function sheetSummary(workbook, clubId, filter) {
  const [dash, revenue] = await Promise.all([
    getReportDashboard(clubId, filter),
    getRevenueReport(clubId, filter)
  ]);

  const sheet = workbook.addWorksheet("Summary", {
    properties: { defaultRowHeight: 20 },
    views: [{ showGridLines: true }]
  });

  sheet.mergeCells("A1:D1");
  const titleCell = sheet.getCell("A1");
  titleCell.value = "Padel Tour Club — Report Summary";
  titleCell.font = { bold: true, size: 16, color: { argb: COLORS.white }, name: "Calibri" };
  titleCell.fill = HEADER_FILL;
  titleCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  sheet.getRow(1).height = 32;

  function applyMetaRow(rowNum, boldCols = []) {
    const row = sheet.getRow(rowNum);
    row.eachCell({ includeEmpty: true }, (cell, col) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.slate100 } };
      cell.font = {
        name: "Calibri",
        size: 10,
        color: { argb: COLORS.slate600 },
        bold: boldCols.includes(col)
      };
      cell.border = THIN_BORDER;
      cell.alignment = { vertical: "middle", horizontal: "left" };
    });
  }

  sheet.addRow(["Generated", new Date()]);
  applyMetaRow(2, [1]);
  sheet.getRow(2).getCell(2).numFmt = "dd mmm yyyy hh:mm";
  sheet.addRow(["Period from", filter.fromStr ?? "—", "Period to", filter.toStr ?? "—"]);
  applyMetaRow(3, [1, 3]);
  sheet.addRow([]);

  const metricHeaders = sheet.addRow(["Metric", "Value"]);
  styleHeaderRow(metricHeaders, 2);

  const periodLabel = filter.fromStr && filter.toStr ? `${filter.fromStr} – ${filter.toStr}` : "Selected period";

  const metrics = [
    ["— Period revenue (recognized payments only) —", ""],
    [`Recognized revenue (${periodLabel})`, revenue.kpis.grossRevenue],
    ["Refunded / reversed payments", revenue.kpis.refundAmount],
    ["Net revenue", revenue.kpis.netRevenue],
    ["Cancelled booking value (not revenue)", revenue.kpis.cancelledBookingValue],
    ["Cancelled bookings (count)", revenue.kpis.cancelledBookingsCount],
    ["Discounts (non-cancelled bookings)", revenue.kpis.discountAmount],
    ["", ""],
    ["— Today / MTD snapshot —", ""],
    ["Recognized revenue today (BHD)", dash.todayRevenue],
    ["Operational bookings today", dash.todayBookings],
    ["Cancelled bookings today", dash.todayCancelledBookings ?? 0],
    ["Cancelled booking value MTD (BHD)", dash.cancelledBookingValueMtd ?? 0],
    ["Refunded revenue MTD (BHD)", dash.refundedRevenueMtd ?? 0],
    ["Recognized revenue MTD (BHD)", dash.monthlyRevenue],
    ["Utilization today (confirmed slots)", dash.utilizationPercent != null ? dash.utilizationPercent / 100 : null],
    ["Available slots today", dash.availableSlotsToday],
    ["Total customers", dash.totalCustomers],
    ["Failed payments (MTD)", dash.failedPayments],
    ["Peak hour", dash.peakHourLabel],
    ["Top court", dash.topCourt?.name ?? "—"]
  ];

  metrics.forEach(([label, value], idx) => {
    const row = sheet.addRow([label, value]);
    const even = idx % 2 === 0;
    const labelCell = row.getCell(1);
    const valueCell = row.getCell(2);
    styleDataCell(labelCell, { even, align: "left", bold: String(label).startsWith("—") });
    const isNum = typeof value === "number";
    const isPct = String(label).toLowerCase().includes("utilization");
    const isSection = String(label).startsWith("—");
    if (isSection) {
      valueCell.value = "";
      return;
    }
    styleDataCell(valueCell, {
      even,
      align: isNum ? "right" : "left",
      numFmt: isPct ? "0.0%" : isNum && String(label).includes("BHD") ? "#,##0.000" : isNum ? "#,##0" : undefined
    });
  });

  sheet.getColumn(1).width = 36;
  sheet.getColumn(2).width = 22;
  return sheet;
}

function initWorkbook() {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Padel Club Management";
  workbook.company = "Padel Tour";
  workbook.created = new Date();
  workbook.modified = new Date();
  return workbook;
}

export async function buildMasterWorkbook(clubId, filter, sheetNames) {
  const workbook = initWorkbook();
  const all = new Set(
    sheetNames?.length
      ? sheetNames
      : ["Summary", "Bookings", "Revenue", "Payments", "Utilization", "Customers", "Operations", "Audit Logs"]
  );

  if (all.has("Summary")) await sheetSummary(workbook, clubId, filter);

  if (all.has("Bookings")) {
    const data = await getBookingsReport(clubId, { ...filter, page: 1, pageSize: 5000, skip: 0, take: 5000 });
    const items = data.items;
    const recognizedDetail = sumBookingAmounts(
      items,
      (b) => paymentStatusNorm(b.paymentStatus) === PAYMENT_RECOGNIZED
    );
    const cancelledDetail = sumBookingAmounts(
      items,
      (b) => String(b.status).toUpperCase() === BOOKING_STATUS.CANCELLED
    );

    addTableSheet(
      workbook,
      "Bookings",
      ["ID", "Court", "Member", "Start", "Status", "Payment", "Amount (BHD)"],
      items.map((b) => [
        b.id,
        b.courtName,
        b.memberName,
        b.startTime ? new Date(b.startTime) : b.startTime,
        b.status,
        b.paymentStatus,
        b.totalAmount
      ]),
      {
        totalKinds: ["none", "none", "none", "none", "none", "none", "none"],
        footerRows: [
          {
            label: "Recognized amount (payment CONFIRMED)",
            values: [recognizedDetail]
          },
          {
            label: "Cancelled booking value (status CANCELLED)",
            values: [cancelledDetail]
          },
          {
            label: "Confirmed bookings (count)",
            values: [data.kpis.confirmedBookings ?? 0]
          },
          {
            label: "Cancelled bookings (count)",
            values: [data.kpis.cancelledBookings ?? 0]
          },
          {
            label: "Completed bookings (count)",
            values: [data.kpis.completedBookings ?? 0]
          }
        ]
      }
    );
  }

  if (all.has("Revenue")) {
    const data = await getRevenueReport(clubId, filter);
    const k = data.kpis;
    addTableSheet(
      workbook,
      "Revenue",
      ["Court", "Recognized revenue (BHD)", "Cancelled value (BHD)", "Cancelled count"],
      data.courtRevenue.map((c) => [
        c.courtName,
        c.recognizedRevenue ?? c.revenue ?? 0,
        c.cancelledValue ?? 0,
        c.cancelledCount ?? 0
      ]),
      {
        totalKinds: ["none", "sum", "sum", "sum"],
        totalLabel: "Sum across courts (detail)",
        footerRows: [
          { label: "Period recognized revenue (payments CONFIRMED)", values: [k.grossRevenue] },
          { label: "Period refunded (payments REFUNDED/CANCELLED)", values: [k.refundAmount] },
          { label: "Period net revenue", values: [k.netRevenue] },
          { label: "Period cancelled booking value", values: [k.cancelledBookingValue] },
          { label: "Period cancelled bookings", values: [k.cancelledBookingsCount] }
        ]
      }
    );
  }

  if (all.has("Payments")) {
    const data = await getPaymentsReport(clubId, { ...filter, page: 1, pageSize: 5000, skip: 0, take: 5000 });
    const byStatus = Object.fromEntries(data.statusBreakdown.map((s) => [s.status, s]));
    const recognized = byStatus[PAYMENT_RECOGNIZED]?.amount ?? 0;
    const refunded = PAYMENT_REFUND_STATUSES.reduce((s, st) => s + (byStatus[st]?.amount ?? 0), 0);
    const pending = byStatus.PENDING?.amount ?? 0;
    const failed = byStatus.FAILED?.amount ?? 0;

    addTableSheet(
      workbook,
      "Payments",
      ["ID", "Booking", "Status", "Method", "Amount (BHD)", "Paid at"],
      data.items.map((p) => [
        p.id,
        p.bookingId,
        p.status,
        p.method,
        p.amount,
        p.paidAt ? new Date(p.paidAt) : p.paidAt
      ]),
      {
        totalKinds: ["none", "none", "none", "none", "none", "none"],
        footerRows: [
          { label: "Recognized (CONFIRMED payments only)", values: [recognized] },
          { label: "Refunded / reversed", values: [refunded] },
          { label: "Net recognized − refunded", values: [recognized - refunded] },
          { label: "Pending (not in revenue)", values: [pending] },
          { label: "Failed (not in revenue)", values: [failed] }
        ]
      }
    );
  }

  if (all.has("Utilization")) {
    const data = await getUtilizationReport(clubId, filter);
    const courts = data.courts ?? [];
    let totalBookings = 0;
    let weightedOcc = 0;
    for (const c of courts) {
      totalBookings += c.bookings ?? 0;
      weightedOcc += (c.occupancyPercent ?? 0) * (c.bookings ?? 0);
    }
    const avgOcc = totalBookings > 0 ? weightedOcc / totalBookings : data.averageOccupancy ?? 0;

    addTableSheet(
      workbook,
      "Utilization",
      ["Court", "Bookings", "Occupancy %"],
      courts.map((c) => [c.courtName, c.bookings, c.occupancyPercent]),
      {
        totalKinds: ["none", "sum", "weightedAvg"],
        totalLabel: "Across courts",
        footerRows: [
          { label: "Weighted avg occupancy %", values: [avgOcc] },
          { label: "Club average occupancy %", values: [data.averageOccupancy ?? avgOcc] }
        ]
      }
    );
  }

  if (all.has("Customers")) {
    const data = await getCustomersReport(clubId, { ...filter, page: 1, pageSize: 5000, skip: 0, take: 5000 });
    const totalSpend = data.items.reduce((s, c) => s + (Number(c.spend) || 0), 0);
    addTableSheet(
      workbook,
      "Customers",
      ["Name", "Email", "Bookings", "Recognized spend (BHD)", "Last active"],
      data.items.map((c) => [
        c.name,
        c.email,
        c.bookings,
        c.spend,
        c.lastActive ? new Date(c.lastActive) : c.lastActive
      ]),
      {
        totalKinds: ["none", "none", "sum", "sum", "none"],
        totalLabel: "Listed customers",
        footerRows: [
          { label: "Total recognized spend (listed rows)", values: [totalSpend] }
        ]
      }
    );
  }

  if (all.has("Operations")) {
    const data = await getOperationsReport(clubId, filter);
    addTableSheet(
      workbook,
      "Operations",
      ["Court", "Block date", "Reason"],
      data.slotBlocks.map((b) => [
        b.courtName,
        b.blockDate ? new Date(b.blockDate) : b.blockDate,
        b.reason ?? ""
      ]),
      { totalKinds: ["none", "none", "none"] }
    );
  }

  if (all.has("Audit Logs")) {
    const data = await getAuditReport(clubId, { ...filter, page: 1, pageSize: 5000, skip: 0, take: 5000 });
    addTableSheet(
      workbook,
      "Audit Logs",
      ["Time", "User", "Action", "Entity", "Entity ID"],
      data.items.map((a) => [
        a.createdAt ? new Date(a.createdAt) : a.createdAt,
        a.user,
        a.action,
        a.entityType,
        a.entityId
      ]),
      { totalKinds: ["none", "none", "none", "none", "none"] }
    );
  }

  const courts = await prisma.court.findMany({
    where: { clubId: clubId ?? undefined, isActive: true },
    select: { id: true, name: true }
  });

  for (const court of courts) {
    const sheetKey = `Court_${court.name.replace(/[^\w]/g, "_").slice(0, 20)}`;
    if (all.has(sheetKey) || all.has("AllCourts") || !sheetNames?.length) {
      const pack = await getCourtReportData(clubId, court.id, filter);
      const k = pack.revenue.kpis;
      addMetricSheet(workbook, sheetKey, [
        ["Court", court.name],
        ["Operational bookings", pack.bookings.kpis.operationalBookings ?? pack.bookings.kpis.totalBookings],
        ["Confirmed bookings", pack.bookings.kpis.confirmedBookings ?? 0],
        ["Cancelled bookings", pack.bookings.kpis.cancelledBookings ?? 0],
        ["Recognized revenue (BHD)", k.grossRevenue],
        ["Refunded (BHD)", k.refundAmount],
        ["Net revenue (BHD)", k.netRevenue],
        ["Cancelled booking value (BHD)", k.cancelledBookingValue ?? 0],
        ["Occupancy %", (pack.utilization.courts[0]?.occupancyPercent ?? 0) / 100]
      ]);
    }
  }

  return workbook;
}

export async function buildCourtWorkbook(clubId, courtId, filter) {
  const pack = await getCourtReportData(clubId, courtId, filter);
  const workbook = initWorkbook();
  const name = pack.court?.name?.replace(/[^\w]/g, "_") ?? "Court";
  const k = pack.revenue.kpis;

  await sheetSummary(workbook, clubId, filter);

  const bookingItems = pack.bookings.items;
  const recognizedDetail = sumBookingAmounts(
    bookingItems,
    (b) => paymentStatusNorm(b.paymentStatus) === PAYMENT_RECOGNIZED
  );
  const cancelledDetail = sumBookingAmounts(
    bookingItems,
    (b) => String(b.status).toUpperCase() === BOOKING_STATUS.CANCELLED
  );

  addTableSheet(
    workbook,
    `${name}_Bookings`,
    ["ID", "Member", "Start", "Status", "Payment", "Amount (BHD)"],
    bookingItems.map((b) => [
      b.id,
      b.memberName,
      b.startTime ? new Date(b.startTime) : b.startTime,
      b.status,
      b.paymentStatus,
      b.totalAmount
    ]),
    {
      totalKinds: ["none", "none", "none", "none", "none", "none"],
      footerRows: [
        { label: "Recognized (payment CONFIRMED)", values: [recognizedDetail] },
        { label: "Cancelled booking value", values: [cancelledDetail] },
        { label: "Period recognized (API)", values: [k.grossRevenue] }
      ]
    }
  );

  addMetricSheet(workbook, `${name}_Revenue`, [
    ["Recognized revenue (gross)", k.grossRevenue],
    ["Refunded", k.refundAmount],
    ["Net revenue", k.netRevenue],
    ["Cancelled booking value", k.cancelledBookingValue ?? 0],
    ["Cancelled bookings", pack.bookings.kpis.cancelledBookings ?? 0]
  ]);

  return { workbook, filename: `${name}_Report.xlsx` };
}

export async function workbookToBuffer(workbook) {
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
