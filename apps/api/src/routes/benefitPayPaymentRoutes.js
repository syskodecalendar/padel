import { createRouter } from "../createRouter.js";
import { prisma } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { parseOrThrow } from "../utils/parseRequest.js";
import { benefitPaySessionSchema, benefitPayVerifySchema } from "@padel/shared-types";
import { initCheckout, verifyAndFinalize } from "../payments/services/paymentOrchestrator.js";
import { getIdempotentResponse, storeIdempotentResponse } from "../services/idempotencyService.js";

const router = createRouter();

function clientIp(req) {
  const forwardedFor = req.headers["x-forwarded-for"];
  return (Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor?.split(",")[0]?.trim())
    || req.ip
    || req.socket?.remoteAddress
    || "unknown";
}

async function resolveIdempotencyClubId(req, bookingId, paymentId) {
  if (req.user?.clubId) return req.user.clubId;
  if (paymentId) {
    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
      select: { clubId: true }
    });
    return payment?.clubId ?? null;
  }
  if (!bookingId) return null;
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { clubId: true }
  });
  return booking?.clubId ?? null;
}

router.post("/session", requireAuth, async (req, res) => {
  const body = parseOrThrow(benefitPaySessionSchema, req.body ?? {});
  const bookingId = body.bookingId;
  const paymentId = body.paymentId;
  const idempotencyKey = req.header("x-idempotency-key");
  const clubId = await resolveIdempotencyClubId(req, bookingId, paymentId);
  // v2: base64 SDK session hash (5 quoted fields incl. transactionCurrency=BHD)
  const operation = "payment:benefit-pay:session:v3";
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
      referenceNumber: result.payment.referenceNumber ?? result.payment.id,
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

router.post("/verify", requireAuth, async (req, res) => {
  const body = parseOrThrow(benefitPayVerifySchema, req.body ?? {});
  const idempotencyKey = req.header("x-idempotency-key");
  const clubId = await resolveIdempotencyClubId(req, body.bookingId, body.paymentId);
  const operation = "payment:benefit-pay:verify";
  if (idempotencyKey) {
    const prev = await getIdempotentResponse({ operation, key: idempotencyKey, clubId });
    if (prev?.responseJson) return res.status(prev.statusCode ?? 200).json(prev.responseJson);
  }

  const result = await verifyAndFinalize({
    bookingId: body.bookingId,
    paymentId: body.paymentId,
    actorUserId: req.user.id,
    correlationId: req.requestId,
    ipAddress: clientIp(req)
  });

  const payload = {
    outcome: result.outcome,
    duplicate: result.duplicate,
    retryable: result.retryable ?? false,
    status: result.payment?.status,
    lifecycleStatus: result.payment?.lifecycleStatus,
    referenceNumber: result.payment?.referenceNumber,
    paymentId: result.payment?.id,
    bookingId: result.payment?.bookingId,
    paymentProvider: result.payment?.provider
  };

  await storeIdempotentResponse({
    operation,
    key: idempotencyKey,
    clubId,
    responseJson: payload,
    statusCode: 200
  });
  res.json(payload);
});

export default router;
