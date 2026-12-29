import test from "node:test";
import assert from "node:assert/strict";
import {
  aggregatePaymentAmounts,
  aggregateCancelledByCourt,
  statusCountsFromGroup,
  minorToNumber
} from "../src/services/report/reportMetrics.js";
import { getRevenueReport, getReportDashboard } from "../src/services/report/reportService.js";
import { parseReportQuery } from "../src/services/report/reportFilter.js";
import { prisma } from "../src/db.js";

test("aggregatePaymentAmounts counts only CONFIRMED in revenue buckets", () => {
  const payments = [
    {
      status: "CONFIRMED",
      amountMinor: 10000n,
      method: "ONLINE",
      paidAt: new Date("2026-05-01T12:00:00Z"),
      createdAt: new Date("2026-05-01T12:00:00Z"),
      booking: { courtId: "court-a" }
    },
    {
      status: "PENDING",
      amountMinor: 5000n,
      method: "ONLINE",
      paidAt: null,
      createdAt: new Date("2026-05-01T12:00:00Z"),
      booking: { courtId: "court-a" }
    },
    {
      status: "REFUNDED",
      amountMinor: 2000n,
      method: "ONLINE",
      paidAt: new Date("2026-05-02T12:00:00Z"),
      createdAt: new Date("2026-05-02T12:00:00Z"),
      booking: { courtId: "court-b" }
    }
  ];
  const agg = aggregatePaymentAmounts(payments);
  assert.equal(minorToNumber(agg.grossMinor), 100);
  assert.equal(minorToNumber(agg.refundMinor), 20);
  assert.equal(minorToNumber(agg.netMinor), 80);
  assert.equal(agg.byCourt["court-a"], 100);
  assert.equal(agg.byCourt["court-b"], undefined);
  assert.equal(agg.byMethod.ONLINE, 100);
});

test("aggregateCancelledByCourt sums booking totals not payments", () => {
  const cancelled = aggregateCancelledByCourt([
    { courtId: "c1", totalMinor: 15000n },
    { courtId: "c1", totalMinor: 5000n },
    { courtId: "c2", totalMinor: 3000n }
  ]);
  assert.equal(cancelled.valueByCourt.c1, 200);
  assert.equal(cancelled.countByCourt.c1, 2);
  assert.equal(cancelled.valueByCourt.c2, 30);
});

test("statusCountsFromGroup separates operational vs cancelled", () => {
  const s = statusCountsFromGroup([
    { status: "CONFIRMED", _count: { _all: 5 } },
    { status: "CANCELLED", _count: { _all: 2 } },
    { status: "COMPLETED", _count: { _all: 3 } }
  ]);
  assert.equal(s.confirmed, 5);
  assert.equal(s.cancelled, 2);
  assert.equal(s.completed, 3);
  assert.equal(s.operational, 8);
});

test("getRevenueReport exposes recognizedRevenue separate from cancelledValue", async () => {
  const admin = await prisma.user.findFirst({ where: { role: "CLUB_ADMIN" } });
  if (!admin?.clubId) {
    assert.ok(true, "skipped: no club admin");
    return;
  }
  const filter = parseReportQuery({
    from: "2020-01-01",
    to: "2030-12-31",
    page: 1,
    pageSize: 50
  });
  const report = await getRevenueReport(admin.clubId, filter);
  assert.ok("grossRevenue" in report.kpis);
  assert.ok("cancelledBookingValue" in report.kpis);
  assert.ok("cancelledBookingsCount" in report.kpis);
  if (report.courtRevenue.length > 0) {
    const row = report.courtRevenue[0];
    assert.ok("recognizedRevenue" in row);
    assert.ok("cancelledValue" in row);
    assert.ok("cancelledCount" in row);
    if (row.cancelledValue > 0) {
      assert.notEqual(row.recognizedRevenue, row.cancelledValue);
    }
  }
});

test("GET dashboard includes cancelled and refund breakdown fields", async () => {
  const admin = await prisma.user.findFirst({ where: { role: "CLUB_ADMIN" } });
  if (!admin?.clubId) {
    assert.ok(true, "skipped: no club admin");
    return;
  }
  const dash = await getReportDashboard(admin.clubId, parseReportQuery({}));
  assert.ok("todayCancelledBookings" in dash);
  assert.ok("cancelledBookingValueMtd" in dash);
  assert.ok("refundedRevenueMtd" in dash);
  assert.equal(typeof dash.todayRevenue, "number");
});
