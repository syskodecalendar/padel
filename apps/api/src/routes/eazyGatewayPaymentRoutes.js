import express from "express";
import rateLimit from "express-rate-limit";
import { createRouter } from "../createRouter.js";
import { requireAuth } from "../middleware/auth.js";
import { parseOrThrow } from "../utils/parseRequest.js";
import { eazyGatewayInitSchema } from "@padel/shared-types";
import {
  getFrontendReturnUrl,
  initCheckout,
  processGatewayCallback
} from "../payments/services/paymentOrchestrator.js";
import { findPaymentByTrackId } from "../payments/repositories/paymentRepository.js";
import { getIdempotentResponse, storeIdempotentResponse } from "../services/idempotencyService.js";
import { HttpError } from "../errors/httpError.js";

function mapEazyInitError(error) {
  const message = String(error?.message ?? "");
  const gatewayCause = String(error?.gatewayError?.cause ?? "");
  const isInvalidCreds = /invalid credentials/i.test(message)
    || /invalid credentials/i.test(gatewayCause);
  if (error?.code === "EAZY_GATEWAY_API_ERROR" && isInvalidCreds) {
    const isProd = (process.env.NODE_ENV ?? "").toLowerCase() === "production";
    throw new HttpError(
      503,
      isProd
        ? "Credit card payments are temporarily unavailable. Please use Benefit or BenefitPay."
        : "Eazy MPGS API password is wrong. In Merchant Admin go to Admin → Integration Settings and copy Password 1 (API password) into EAZY_GATEWAY_API_PASSWORD. This is not the operator portal login password.",
      "EAZY_GATEWAY_INVALID_CREDENTIALS"
    );
  }
  throw error;
}

const router = createRouter();

const callbackLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { code: "RATE_LIMITED", error: "Too many callback requests" }
});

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

router.post("/init", requireAuth, async (req, res) => {
  const body = parseOrThrow(eazyGatewayInitSchema, req.body ?? {});
  const bookingId = body.bookingId;
  const paymentId = body.paymentId;
  const idempotencyKey = req.header("x-idempotency-key");
  const clubId = req.user?.clubId ?? null;
  const operation = "payment:eazy-gateway:init";
  if (idempotencyKey) {
    const prev = await getIdempotentResponse({ operation, key: idempotencyKey, clubId });
    if (prev?.responseJson) return res.status(prev.statusCode ?? 200).json(prev.responseJson);
  }

  let result;
  try {
    result = await initCheckout({
      bookingId,
      paymentId,
      actorUserId: req.user.id,
      correlationId: req.requestId,
      ipAddress: clientIp(req)
    });
  } catch (error) {
    mapEazyInitError(error);
  }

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

function parseReturnQuery(req) {
  const q = req.query ?? {};
  return {
    trackId: String(q.trackId ?? q.trackid ?? ""),
    resultIndicator: String(q.resultIndicator ?? ""),
    sessionId: String(q["session.id"] ?? q.sessionId ?? ""),
    outcome: String(q.outcome ?? "")
  };
}

/** MPGS HCO returns the customer browser to returnUrl with resultIndicator. */
router.get("/return", callbackLimiter, async (req, res) => {
  const { trackId, resultIndicator, sessionId } = parseReturnQuery(req);
  let outcome = "failed";
  let payment = null;

  if (trackId) {
    try {
      const prePayment = await findPaymentByTrackId(trackId);
      const provider = prePayment?.provider === "APPLE_PAY" ? "APPLE_PAY" : "EAZY_GATEWAY";
      const callbackBody = {
        trackId,
        resultIndicator,
        "session.id": sessionId || undefined,
        sessionId: sessionId || undefined
      };
      const result = await processGatewayCallback({
        provider,
        body: callbackBody,
        isErrorPath: false,
        correlationId: req.requestId,
        ipAddress: clientIp(req)
      });
      payment = result.payment;
      outcome = result.duplicate ? "success" : result.outcome;
    } catch {
      outcome = "failed";
    }
  }

  const extra = redirectExtras(payment);
  const safeOutcome = normalizeBrowserOutcome(outcome);
  const returnProvider = payment?.provider === "APPLE_PAY" ? "APPLE_PAY" : "EAZY_GATEWAY";
  return res.redirect(302, getFrontendReturnUrl(trackId, safeOutcome, returnProvider, extra));
});

export default router;
