import express from "express";
import rateLimit from "express-rate-limit";
import { createRouter } from "../createRouter.js";
import { requireAuth } from "../middleware/auth.js";
import { parseOrThrow } from "../utils/parseRequest.js";
import { benefitGatewayInitSchema, benefitPayVerifySchema } from "@padel/shared-types";
import {
  buildBenefitGatewayRedirectBody,
  getFrontendReturnUrl,
  initCheckout,
  processGatewayCallback,
  verifyAndFinalize
} from "../payments/services/paymentOrchestrator.js";
import { getIdempotentResponse, storeIdempotentResponse } from "../services/idempotencyService.js";
import { extractBenefitCallbackTrackId } from "../payments/gateways/BenefitGateway.js";
import { resolveFailedCallbackRedirect } from "../payments/services/benefitCallbackRedirect.js";

const router = createRouter();

const callbackLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { code: "RATE_LIMITED", error: "Too many callback requests" }
});

const urlencoded = express.urlencoded({ extended: true });

function clientIp(req) {
  const forwardedFor = req.headers["x-forwarded-for"];
  return (Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor?.split(",")[0]?.trim())
    || req.ip
    || req.socket?.remoteAddress
    || "unknown";
}

function redirectExtras(payment) {
  if (!payment) return {};
  return {
    bookingId: payment.bookingId ?? undefined,
    paymentId: payment.id ?? undefined
  };
}

function normalizeBrowserOutcome(outcome) {
  const value = String(outcome ?? "").toLowerCase();
  if (value === "success") return "success";
  if (value === "cancelled" || value === "canceled") return "cancelled";
  return "failed";
}

/**
 * When callback processing throws, still try to redirect with a usable trackId.
 * If the payment is already CONFIRMED, treat as success (avoids empty trackId + failed URL).
 */
async function redirectAfterCallbackFailure(req, res, body) {
  const fallback = await resolveFailedCallbackRedirect(body);
  return sendBenefitGatewayRedirect(res, fallback.trackId, fallback.outcome, fallback.payment);
}

function sendBenefitGatewayRedirect(res, trackId, outcome, payment) {
  const extra = redirectExtras(payment);
  return res
    .type("text/plain")
    .send(buildBenefitGatewayRedirectBody(trackId, outcome, "BENEFIT_GATEWAY", extra));
}

function parseBrowserReturnParams(req) {
  const trackId = req.query?.trackId
    ?? req.query?.trackid
    ?? req.body?.trackId
    ?? req.body?.trackid
    ?? "";
  const outcome = req.query?.outcome ?? req.body?.outcome ?? "success";
  const bookingId = req.query?.bookingId ?? req.body?.bookingId ?? "";
  const paymentId = req.query?.paymentId ?? req.body?.paymentId ?? "";
  return {
    trackId: String(trackId),
    outcome: String(outcome),
    bookingId: String(bookingId),
    paymentId: String(paymentId)
  };
}

/** BENEFIT follows REDIRECT= with GET or POST — must not point at static member-site nginx. */
function handleBrowserReturn(req, res) {
  const { trackId, outcome, bookingId, paymentId } = parseBrowserReturnParams(req);
  const safeOutcome = normalizeBrowserOutcome(outcome);
  const extra = {};
  if (bookingId) extra.bookingId = bookingId;
  if (paymentId) extra.paymentId = paymentId;
  return res.redirect(302, getFrontendReturnUrl(trackId, safeOutcome, "BENEFIT_GATEWAY", extra));
}

router.post("/init", requireAuth, async (req, res) => {
  const body = parseOrThrow(benefitGatewayInitSchema, req.body ?? {});
  const bookingId = body.bookingId;
  const paymentId = body.paymentId;
  const idempotencyKey = req.header("x-idempotency-key");
  const clubId = req.user?.clubId ?? null;
  const operation = "payment:benefit-gateway:init";
  if (idempotencyKey) {
    const prev = await getIdempotentResponse({ operation, key: idempotencyKey, clubId });
    if (prev?.responseJson) return res.status(prev.statusCode ?? 200).json(prev.responseJson);
  }

  const result = await initCheckout({
    bookingId,
    paymentId,
    actorUserId: req.user.id,
    correlationId: req.requestId,
    ipAddress: clientIp(req)
  });

  if (result.alreadyConfirmed) {
    const payload = {
      alreadyConfirmed: true,
      trackId: result.payment.trackId,
      referenceNumber: result.payment.referenceNumber,
      status: "CONFIRMED",
      paymentProvider: result.paymentProvider
    };
    await storeIdempotentResponse({ operation, key: idempotencyKey, clubId, responseJson: payload, statusCode: 200 });
    return res.json(payload);
  }

  await storeIdempotentResponse({
    operation,
    key: idempotencyKey,
    clubId,
    responseJson: result,
    statusCode: 200
  });
  res.json(result);
});

/** Complete half-finished finalize (booking linked, paidAt missing) or re-check gateway. */
router.post("/verify", requireAuth, async (req, res) => {
  const body = parseOrThrow(benefitPayVerifySchema, req.body ?? {});
  const result = await verifyAndFinalize({
    bookingId: body.bookingId,
    paymentId: body.paymentId,
    actorUserId: req.user.id,
    correlationId: req.requestId,
    ipAddress: clientIp(req)
  });
  res.json({
    outcome: result.outcome,
    duplicate: result.duplicate,
    retryable: result.retryable ?? false,
    status: result.payment?.status,
    lifecycleStatus: result.payment?.lifecycleStatus,
    trackId: result.payment?.trackId,
    paymentId: result.payment?.id,
    bookingId: result.payment?.bookingId,
    paymentProvider: result.payment?.provider
  });
});

router.get("/return", callbackLimiter, handleBrowserReturn);
router.post("/return", callbackLimiter, urlencoded, handleBrowserReturn);

router.post("/response", callbackLimiter, urlencoded, async (req, res) => {
  try {
    const { payment, duplicate, outcome } = await processGatewayCallback({
      provider: "BENEFIT_GATEWAY",
      body: req.body,
      isErrorPath: false,
      correlationId: req.requestId,
      ipAddress: clientIp(req)
    });
    const trackId = payment?.trackId
      ?? extractBenefitCallbackTrackId(req.body ?? {})
      ?? req.body?.trackid
      ?? req.body?.trackId
      ?? "";
    const redirectOutcome = duplicate ? "success" : outcome;
    return sendBenefitGatewayRedirect(res, trackId, redirectOutcome, payment);
  } catch (error) {
    console.error(
      `[${req.requestId ?? "no-request-id"}] benefit-gateway/response failed:`,
      error?.message ?? error
    );
    return redirectAfterCallbackFailure(req, res, req.body);
  }
});

router.post("/error", callbackLimiter, urlencoded, async (req, res) => {
  try {
    const { payment, outcome } = await processGatewayCallback({
      provider: "BENEFIT_GATEWAY",
      body: req.body,
      isErrorPath: true,
      correlationId: req.requestId,
      ipAddress: clientIp(req)
    });
    const trackId = payment?.trackId
      ?? extractBenefitCallbackTrackId(req.body ?? {})
      ?? req.body?.trackid
      ?? req.body?.trackId
      ?? "";
    return sendBenefitGatewayRedirect(res, trackId, outcome, payment);
  } catch (error) {
    console.error(
      `[${req.requestId ?? "no-request-id"}] benefit-gateway/error failed:`,
      error?.message ?? error
    );
    return redirectAfterCallbackFailure(req, res, req.body);
  }
});

export default router;
