import { createRouter } from "../createRouter.js";
import authRoutes from "./authRoutes.js";
import courtRoutes from "./courtRoutes.js";
import bookingRoutes from "./bookingRoutes.js";
import equipmentRoutes from "./equipmentRoutes.js";
import notificationRoutes from "./notificationRoutes.js";
import offersRoutes from "./offersRoutes.js";
import paymentRoutes from "./paymentRoutes.js";
import settingsRoutes from "./settingsRoutes.js";
import aboutFacilityRoutes from "./aboutFacilityRoutes.js";
import fileRoutes from "./fileRoutes.js";
import growthMobileRoutes from "./growthMobileRoutes.js";

const router = createRouter();
router.use(growthMobileRoutes);

// Expose the customer contract explicitly. New administrative routes do not
// automatically become part of the mobile API.
function allow(routes) {
  return (req, res, next) => {
    const path = req.path.replace(/\/$/, "") || "/";
    if (routes.some(([method, pattern]) => req.method === method && pattern.test(path))) return next();
    return res.status(404).json({ code: "NOT_FOUND", error: "Mobile endpoint not found" });
  };
}

router.use("/auth", allow([
  ["GET", /^\/me$/], ["PATCH", /^\/me$/],
  ["POST", /^\/(login|refresh|logout|logout-all|change-password)$/],
  ["POST", /^\/register\/(send-otp|resend-otp|verify-otp|complete|verify)$/],
  ["POST", /^\/forgot-password\/(send-otp|verify-otp)$/],
  ["POST", /^\/reset-password(\/complete)?$/],
  ["POST", /^\/email-change\/(send-otp|verify)$/]
]), authRoutes);
router.use("/courts", allow([["GET", /^\/(availability|[^/]+\/(slots|slot-templates|rules))?$/]]), courtRoutes);
router.use("/bookings", allow([
  ["GET", /^\/(availability|day-fill|window-options)?$/], ["GET", /^\/[^/]+$/],
  ["POST", /^\/(quote|abandon)?$/],
  ["POST", /^\/[^/]+\/(cancel|reschedule|payment-intent|release-unpaid)$/]
]), bookingRoutes);
router.use("/equipment", allow([["GET", /^\/bookable$/]]), equipmentRoutes);
router.use("/notifications", allow([["GET", /^\/$/], ["PATCH", /^\/(read-all|[^/]+\/read)$/]]), notificationRoutes);
router.use("/offers", allow([["GET", /^\/applicable$/], ["POST", /^\/hints$/]]), offersRoutes);
router.use("/payments", allow([
  ["GET", /^\/(available-providers|invoices|status\/[^/]+)$/],
  ["POST", /^\/(create|checkout\/[^/]+\/cancel)$/]
]), paymentRoutes);
router.use("/settings", allow([["GET", /^\/public$/]]), settingsRoutes);
router.use("/about-facilities", allow([["GET", /^\/$/]]), aboutFacilityRoutes);
router.use("/files", allow([["GET", /^\/[^/]+(\/content)?$/]]), fileRoutes);

export default router;
