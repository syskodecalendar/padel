import { Prisma } from "../generated/prisma/index.js";
import { ZodError } from "zod";
import { HttpError, isOperationalError } from "../errors/httpError.js";

const PRISMA_MESSAGES = {
  P2000: { status: 503, code: "DATABASE_UNAVAILABLE", message: "Database is temporarily unavailable" },
  P2001: { status: 404, code: "NOT_FOUND", message: "Related record was not found" },
  P2002: { status: 409, code: "UNIQUE_VIOLATION", message: "A record with this value already exists" },
  P2003: { status: 409, code: "FOREIGN_KEY_VIOLATION", message: "This item is still linked to other records and cannot be removed" },
  P2011: { status: 400, code: "NULL_CONSTRAINT", message: "A required field was missing" },
  P2014: { status: 409, code: "RELATION_VIOLATION", message: "The change violates a required relation" },
  P2021: { status: 503, code: "TABLE_NOT_FOUND", message: "Database schema is out of date" },
  P2022: { status: 503, code: "COLUMN_NOT_FOUND", message: "Database schema is out of date" },
  P2024: { status: 503, code: "DATABASE_TIMEOUT", message: "Database timed out; try again" },
  P2025: { status: 404, code: "NOT_FOUND", message: "Record not found" }
};

function mapZodError(error) {
  const mapped = new HttpError(400, "Request validation failed", "VALIDATION_ERROR", {
    details: error.flatten()
  });
  return mapped;
}

function mapPrismaError(error) {
  const preset = PRISMA_MESSAGES[error.code];
  if (preset) {
    return new HttpError(preset.status, preset.message, preset.code, {
      prismaCode: error.code
    });
  }
  const mapped = new HttpError(500, "Database operation failed", "DATABASE_ERROR", {
    prismaCode: error.code
  });
  return mapped;
}

function mapJsonSyntaxError(error) {
  if (error?.type === "entity.parse.failed") {
    return HttpError.badRequest("Malformed JSON in request body", "INVALID_JSON");
  }
  const status = error?.status ?? error?.statusCode;
  const message = String(error?.message ?? "");
  if (status === 400 && (/json/i.test(message) || error?.type === "entity.parse.failed")) {
    return HttpError.badRequest("Malformed JSON in request body", "INVALID_JSON");
  }
  if (error instanceof SyntaxError && /json/i.test(message)) {
    return HttpError.badRequest("Malformed JSON in request body", "INVALID_JSON");
  }
  return null;
}

function mapJwtError(error) {
  if (error?.name === "JsonWebTokenError") {
    return HttpError.unauthorized("Invalid or expired session", "INVALID_TOKEN");
  }
  if (error?.name === "TokenExpiredError") {
    return HttpError.unauthorized("Session expired", "SESSION_EXPIRED");
  }
  return null;
}

function mapRateLimitError(error) {
  if (error?.status === 429 || error?.statusCode === 429) {
    return new HttpError(429, "Too many requests; try again later", "RATE_LIMITED");
  }
  return null;
}

export function mapErrorForResponse(error) {
  if (/GROWTH_SCHEDULE_CONFLICT/.test(String(error?.message))) {
    return HttpError.conflict("The court or a player is already reserved for this time. Refresh availability.", "SCHEDULE_CONFLICT");
  }
  if (error instanceof HttpError) return error;

  const jsonErr = mapJsonSyntaxError(error);
  if (jsonErr) return jsonErr;

  if (isOperationalError(error)) {
    return new HttpError(
      error.statusCode,
      error.message ?? "Request failed",
      error.code ?? "REQUEST_FAILED",
      { ...error }
    );
  }
  if (error instanceof ZodError) return mapZodError(error);
  if (error instanceof Prisma.PrismaClientKnownRequestError) return mapPrismaError(error);
  if (error instanceof Prisma.PrismaClientValidationError) {
    return HttpError.badRequest("Invalid data sent to the database", "DATABASE_VALIDATION_ERROR");
  }
  if (error instanceof Prisma.PrismaClientInitializationError) {
    return new HttpError(503, "Database connection failed", "DATABASE_UNAVAILABLE");
  }
  if (error instanceof Prisma.PrismaClientRustPanicError) {
    return new HttpError(503, "Database engine error", "DATABASE_UNAVAILABLE");
  }

  const jwtErr = mapJwtError(error);
  if (jwtErr) return jwtErr;
  const rateErr = mapRateLimitError(error);
  if (rateErr) return rateErr;

  return error;
}

function clientPayload(mapped, isProd) {
  const body = {
    code: mapped.code ?? "INTERNAL_ERROR",
    error: mapped.message ?? "Unexpected error"
  };
  if (mapped.details) body.details = mapped.details;
  if (mapped.addonIssues) body.addonIssues = mapped.addonIssues;
  if (mapped.addonLines) body.addonLines = mapped.addonLines;
  if (mapped.equipmentId) body.equipmentId = mapped.equipmentId;
  if (mapped.requestedQuantity != null) body.requestedQuantity = mapped.requestedQuantity;
  if (mapped.availableQuantity != null) body.availableQuantity = mapped.availableQuantity;
  if (mapped.bookingId) body.bookingId = mapped.bookingId;
  if (mapped.retryAfterSeconds != null) body.retryAfterSeconds = mapped.retryAfterSeconds;
  if (mapped.lockedUntil) body.lockedUntil = mapped.lockedUntil;
  if (!isProd && mapped.prismaCode) body.prismaCode = mapped.prismaCode;
  return body;
}

export function errorHandler(error, req, res, _next) {
  const mapped = mapErrorForResponse(error);
  const isProd = (process.env.NODE_ENV ?? "").toLowerCase() === "production";
  const statusCode = mapped.statusCode ?? 500;
  const isServerFault = statusCode >= 500;

  console.error(
    `[${req.requestId ?? "no-request-id"}] ${req.method} ${req.originalUrl} -> ${statusCode}`,
    isServerFault ? mapped : mapped.message,
    isServerFault && error?.stack ? error.stack : ""
  );

  if (res.headersSent) {
    console.error(`[${req.requestId ?? "no-request-id"}] Response already sent; cannot send error body`);
    return;
  }

  const clientMessage = isOperationalError(mapped) || !isProd
    ? (mapped.message ?? "Request failed")
    : "Unexpected error";

  res.status(statusCode).json({
    ...clientPayload({ ...mapped, message: clientMessage }, isProd),
    requestId: req.requestId
  });
}
