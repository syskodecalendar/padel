import { createRouter } from "../createRouter.js";
import { requireAuth } from "../middleware/auth.js";
import { parseOrThrow } from "../utils/parseRequest.js";
import { applePayInitSchema } from "@padel/shared-types";
import { initCheckout } from "../payments/services/paymentOrchestrator.js";
import { getIdempotentResponse, storeIdempotentResponse } from "../services/idempotencyService.js";
import { HttpError } from "../errors/httpError.js";

function mapApplePayInitError(error) {
  const message = String(error?.message ?? "");
  const gatewayCause = String(error?.gatewayError?.cause ?? "");
  const isInvalidCreds = /invalid credentials/i.test(message)
    || /invalid credentials/i.test(gatewayCause);
  if (error?.code === "EAZY_GATEWAY_API_ERROR" && isInvalidCreds) {
    const isProd = (process.env.NODE_ENV ?? "").toLowerCase() === "production";
    throw new HttpError(
      503,
      isProd
        ? "Apple Pay is temporarily unavailable. Please use another payment option."
        : "Eazy MPGS API password is wrong. Copy Password 1 from Merchant Admin → Integration Settings into EAZY_GATEWAY_API_PASSWORD.",
      "EAZY_GATEWAY_INVALID_CREDENTIALS"
    );
  }
  throw error;
}

const router = createRouter();

function clientIp(req) {
  const forwardedFor = req.headers["x-forwarded-for"];
  return (Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor?.split(",")[0]?.trim())
    || req.ip
    || req.socket?.remoteAddress
    || "unknown";
}

router.post("/init", requireAuth, async (req, res) => {
  const body = parseOrThrow(applePayInitSchema, req.body ?? {});
  const bookingId = body.bookingId;
  const paymentId = body.paymentId;
  const idempotencyKey = req.header("x-idempotency-key");
  const clubId = req.user?.clubId ?? null;
  const operation = "payment:apple-pay:init";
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
    mapApplePayInitError(error);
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

export default router;
