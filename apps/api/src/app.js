import "dotenv/config";
import "./patchAsyncRouter.js";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import authRoutes from "./routes/authRoutes.js";
import bookingRoutes from "./routes/bookingRoutes.js";
import coachRoutes from "./routes/coachRoutes.js";
import courtRoutes from "./routes/courtRoutes.js";
import equipmentRoutes from "./routes/equipmentRoutes.js";
import fileRoutes from "./routes/fileRoutes.js";
import adminBootstrapRoutes from "./routes/adminBootstrapRoutes.js";
import guestRoutes from "./routes/guestRoutes.js";
import memberRoutes from "./routes/memberRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import offersRoutes from "./routes/offersRoutes.js";
import adminManagementRoutes from "./routes/adminManagementRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import benefitPaymentRoutes from "./routes/benefitPaymentRoutes.js";
import benefitGatewayPaymentRoutes from "./routes/benefitGatewayPaymentRoutes.js";
import benefitPayPaymentRoutes from "./routes/benefitPayPaymentRoutes.js";
import eazyGatewayPaymentRoutes from "./routes/eazyGatewayPaymentRoutes.js";
import applePayPaymentRoutes from "./routes/applePayPaymentRoutes.js";
import { isBenefitGatewayEnabled } from "./payments/config/benefitGatewayConfig.js";
import { isBenefitPayEnabled } from "./payments/config/benefitPayConfig.js";
import { isEazyGatewayEnabled } from "./payments/config/eazyGatewayConfig.js";
import partnerEnquiryRoutes from "./routes/partnerEnquiryRoutes.js";
import aboutFacilityRoutes from "./routes/aboutFacilityRoutes.js";
import reportRoutes from "./routes/reportRoutes.js";
import scheduleRoutes from "./routes/scheduleRoutes.js";
import settingsRoutes from "./routes/settingsRoutes.js";
import { attachCurrentUser } from "./middleware/auth.js";
import { verifyCsrfOrigin } from "./middleware/csrf.js";
import { verifyRequiredSecrets } from "./middleware/envGuard.js";
import { attachRequestId } from "./middleware/requestId.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { notFoundHandler } from "./middleware/notFoundHandler.js";
import { MAX_UPLOAD_JSON_BODY, maxUploadMegabytes } from "./utils/uploadLimits.js";
import mobileRoutes from "./routes/mobileRoutes.js";
import { mobileTransport } from "./middleware/mobileTransport.js";
import { mountAdminFrontend } from "./adminFrontend.js";
import growthAdminRoutes from "./routes/growthAdminRoutes.js";

const app = express();
app.set("trust proxy", 1);
verifyRequiredSecrets();

app.use(
  cors({
    origin: process.env.FRONTEND_URL
      ? process.env.FRONTEND_URL.split(",").map((s) => s.trim()).filter(Boolean)
      : true,
    credentials: true
  })
);
app.use(express.json({
  limit: MAX_UPLOAD_JSON_BODY,
  strict: true
}));
app.use((err, req, res, next) => {
  if (err?.type === "entity.too.large") {
    return res.status(413).json({
      code: "PAYLOAD_TOO_LARGE",
      error: `Request body too large for file upload (max ${maxUploadMegabytes()}MB file after encoding)`
    });
  }
  return next(err);
});
app.use(cookieParser());
app.use(attachRequestId);
app.use("/api/mobile/v1", mobileTransport);
app.use(attachCurrentUser);
app.use(verifyCsrfOrigin);
app.use((req, res, next) => {
  const originalJson = res.json.bind(res);
  res.json = (payload) => {
    try {
      return originalJson(
        JSON.parse(
          JSON.stringify(payload, (key, value) => {
            if (req.isMobileApi && ["passwordHash", "refreshTokenHash", "codeHash"].includes(key)) return undefined;
            return typeof value === "bigint" ? value.toString() : value;
          })
        )
      );
    } catch (error) {
      next(error);
    }
  };
  next();
});

app.use((req, res, next) => {
  const startedAt = Date.now();
  const startedIso = new Date().toISOString();
  const requestId = req.requestId ?? "n/a";
  const forwardedFor = req.headers["x-forwarded-for"];
  const ip =
    (Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor?.split(",")[0]?.trim()) ||
    req.ip ||
    req.socket?.remoteAddress ||
    "unknown";
  const userAgent = req.headers["user-agent"] ?? "unknown";

  res.on("finish", () => {
    const durationMs = Date.now() - startedAt;
    console.log(
      `[${startedIso}] [req:${requestId}] ${req.method} ${req.originalUrl} -> ${res.statusCode} ${durationMs}ms | ip=${ip} | ua="${userAgent}"`
    );
  });

  next();
});

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "padel-api",
    timestamp: new Date().toISOString(),
    benefitConfigured: isBenefitGatewayEnabled() || isBenefitPayEnabled(),
    eazyConfigured: isEazyGatewayEnabled()
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/mobile/v1", mobileRoutes);
app.use("/api/courts", courtRoutes);
app.use("/api/equipment", equipmentRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/members", memberRoutes);
app.use("/api/guests", guestRoutes);
app.use("/api/coaches", coachRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/payments/benefit-gateway", benefitGatewayPaymentRoutes);
app.use("/api/payments/eazy-gateway", eazyGatewayPaymentRoutes);
app.use("/api/payments/apple-pay", applePayPaymentRoutes);
app.use("/api/payments/benefit-pay", benefitPayPaymentRoutes);
app.use("/api/payments/benefit", benefitPaymentRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/schedule", scheduleRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/offers", offersRoutes);
app.use("/api/admin-management", adminManagementRoutes);
app.use("/api/partner-enquiries", partnerEnquiryRoutes);
app.use("/api/about-facilities", aboutFacilityRoutes);
app.use("/api/files", fileRoutes);
app.use("/api/admin", adminBootstrapRoutes);
app.use("/api/admin/v1", growthAdminRoutes);

if (process.env.APP_PROFILE === "render-staging") mountAdminFrontend(app);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
