import { createRouter } from "../createRouter.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { requireReportAccess } from "../middleware/requireReportAccess.js";
import { parseReportQuery } from "../services/report/reportFilter.js";
import {
  getAuditReport,
  getBookingsReport,
  getCustomersReport,
  getOperationsReport,
  getOffersReport,
  getPaymentsReport,
  getReportDashboard,
  getRevenueReport,
  getUtilizationReport
} from "../services/report/reportService.js";
import { buildCourtWorkbook, buildMasterWorkbook, workbookToBuffer } from "../services/report/excelExportService.js";
import { getCachedReportDashboard } from "../services/report/reportDashboardCache.js";
import { prisma } from "../db.js";

const router = createRouter();
const admin = [requireAuth, requireRole(["CLUB_ADMIN"])];

function clubIdFromUser(user) {
  return user?.clubId ?? null;
}

router.get("/dashboard", ...admin, requireReportAccess("reports"), async (req, res, next) => {
  try {
    const clubId = clubIdFromUser(req.user);
    const filter = parseReportQuery(req.query);
    const data = await getCachedReportDashboard(clubId, filter, () => getReportDashboard(clubId, filter));
    res.json(data);
  } catch (e) {
    next(e);
  }
});

router.get("/bookings", ...admin, requireReportAccess("reports"), async (req, res, next) => {
  try {
    res.json(await getBookingsReport(clubIdFromUser(req.user), parseReportQuery(req.query)));
  } catch (e) {
    next(e);
  }
});

router.get("/revenue", ...admin, requireReportAccess("reports_financial"), async (req, res, next) => {
  try {
    const data = await getRevenueReport(clubIdFromUser(req.user), parseReportQuery(req.query));
    if (req.query.legacy === "1") {
      return res.json({
        totalRevenue: data.kpis.grossRevenue,
        transactions: data.dailyTrend.reduce((s, d) => s + 1, 0)
      });
    }
    res.json(data);
  } catch (e) {
    next(e);
  }
});

router.get("/payments", ...admin, requireReportAccess("reports_financial"), async (req, res, next) => {
  try {
    res.json(await getPaymentsReport(clubIdFromUser(req.user), parseReportQuery(req.query)));
  } catch (e) {
    next(e);
  }
});

router.get("/utilization", ...admin, requireReportAccess("reports"), async (req, res, next) => {
  try {
    const data = await getUtilizationReport(clubIdFromUser(req.user), parseReportQuery(req.query));
    if (req.query.legacy === "1") {
      return res.json({
        utilizationPercent: data.averageOccupancy,
        slots: data.courts.reduce((s, c) => s + c.slotTemplates, 0),
        bookings: data.courts.reduce((s, c) => s + c.bookings, 0)
      });
    }
    res.json(data);
  } catch (e) {
    next(e);
  }
});

router.get("/customers", ...admin, requireReportAccess("reports"), async (req, res, next) => {
  try {
    res.json(await getCustomersReport(clubIdFromUser(req.user), parseReportQuery(req.query)));
  } catch (e) {
    next(e);
  }
});

router.get("/operations", ...admin, requireReportAccess("reports"), async (req, res, next) => {
  try {
    res.json(await getOperationsReport(clubIdFromUser(req.user), parseReportQuery(req.query)));
  } catch (e) {
    next(e);
  }
});

router.get("/offers", ...admin, requireReportAccess("reports"), async (req, res, next) => {
  try {
    res.json(await getOffersReport(clubIdFromUser(req.user), parseReportQuery(req.query)));
  } catch (e) {
    next(e);
  }
});

router.get("/audit", ...admin, requireReportAccess("reports_audit"), async (req, res, next) => {
  try {
    res.json(await getAuditReport(clubIdFromUser(req.user), parseReportQuery(req.query)));
  } catch (e) {
    next(e);
  }
});

router.get("/export/court/:courtId", ...admin, requireReportAccess("reports_export"), async (req, res, next) => {
  try {
    const filter = parseReportQuery(req.query);
    const { workbook, filename } = await buildCourtWorkbook(
      clubIdFromUser(req.user),
      req.params.courtId,
      filter
    );
    const buf = await workbookToBuffer(workbook);
    res.setHeader("content-type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("content-disposition", `attachment; filename="${filename}"`);
    res.send(buf);
  } catch (e) {
    next(e);
  }
});

router.get("/export/master", ...admin, requireReportAccess("reports_export"), async (req, res, next) => {
  try {
    const filter = parseReportQuery(req.query);
    const workbook = await buildMasterWorkbook(clubIdFromUser(req.user), filter, filter.sheets);
    const buf = await workbookToBuffer(workbook);
    res.setHeader("content-type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("content-disposition", 'attachment; filename="Master_Report.xlsx"');
    res.send(buf);
  } catch (e) {
    next(e);
  }
});

router.post("/export/master", ...admin, requireReportAccess("reports_export"), async (req, res, next) => {
  try {
    const filter = parseReportQuery({ ...req.query, ...req.body });
    const sheets = filter.sheets.length ? filter.sheets : req.body?.sheets;
    const workbook = await buildMasterWorkbook(clubIdFromUser(req.user), filter, sheets);
    const buf = await workbookToBuffer(workbook);
    res.setHeader("content-type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("content-disposition", 'attachment; filename="Master_Report.xlsx"');
    res.send(buf);
  } catch (e) {
    next(e);
  }
});

router.post("/export/jobs", ...admin, requireReportAccess("reports_export"), async (req, res, next) => {
  try {
    const job = await prisma.reportExportJob.create({
      data: {
        clubId: clubIdFromUser(req.user),
        userId: req.user.id,
        jobType: req.body?.jobType ?? "master",
        filters: req.body?.filters ?? req.query ?? {},
        status: "PROCESSING"
      }
    });
    const filter = parseReportQuery(req.body?.filters ?? {});
    const workbook = await buildMasterWorkbook(clubIdFromUser(req.user), filter, filter.sheets);
    const buf = await workbookToBuffer(workbook);
    const fs = await import("fs/promises");
    const uploadRoot = process.env.UPLOAD_ROOT_DIR ?? "./uploads";
    const path = `exports/${job.id}.xlsx`;
    await fs.mkdir(`${uploadRoot}/exports`, { recursive: true });
    await fs.writeFile(`${uploadRoot}/${path}`, buf);
    await prisma.reportExportJob.update({
      where: { id: job.id },
      data: { status: "COMPLETED", filePath: path, completedAt: new Date() }
    });
    res.status(201).json({ jobId: job.id, status: "COMPLETED", downloadPath: `/api/reports/export/jobs/${job.id}` });
  } catch (e) {
    next(e);
  }
});

router.get("/export/jobs/:id", ...admin, requireReportAccess("reports_export"), async (req, res, next) => {
  try {
    const job = await prisma.reportExportJob.findUnique({ where: { id: req.params.id } });
    if (!job?.filePath) return res.status(404).json({ error: "Export not found" });
    const fs = await import("fs/promises");
    const uploadRoot = process.env.UPLOAD_ROOT_DIR ?? "./uploads";
    const buf = await fs.readFile(`${uploadRoot}/${job.filePath}`);
    res.setHeader("content-type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("content-disposition", `attachment; filename="export-${job.id}.xlsx"`);
    res.send(buf);
  } catch (e) {
    next(e);
  }
});

router.get("/export", ...admin, requireReportAccess("reports_export"), async (req, res, next) => {
  try {
    const filter = parseReportQuery(req.query);
    const workbook = await buildMasterWorkbook(clubIdFromUser(req.user), filter, ["Bookings"]);
    const buf = await workbookToBuffer(workbook);
    res.setHeader("content-type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("content-disposition", 'attachment; filename="bookings-export.xlsx"');
    res.send(buf);
  } catch (e) {
    next(e);
  }
});

export default router;
