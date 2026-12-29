/**
 * Standard application errors for API routes and services.
 * Throw these (or attach statusCode/code on Error) so errorHandler returns consistent JSON.
 */
export class HttpError extends Error {
  constructor(statusCode, message, code = "REQUEST_FAILED", extras = {}) {
    super(message);
    this.name = "HttpError";
    this.statusCode = statusCode;
    this.code = code;
    Object.assign(this, extras);
  }

  static badRequest(message, code = "BAD_REQUEST", extras) {
    return new HttpError(400, message, code, extras);
  }

  static unauthorized(message = "Authentication required", code = "UNAUTHORIZED") {
    return new HttpError(401, message, code);
  }

  static forbidden(message = "Forbidden", code = "FORBIDDEN") {
    return new HttpError(403, message, code);
  }

  static notFound(message = "Resource not found", code = "NOT_FOUND") {
    return new HttpError(404, message, code);
  }

  static conflict(message, code = "CONFLICT", extras) {
    return new HttpError(409, message, code, extras);
  }

  static unprocessable(message, code = "VALIDATION_ERROR", extras) {
    return new HttpError(422, message, code, extras);
  }

  static internal(message = "Unexpected error", code = "INTERNAL_ERROR") {
    return new HttpError(500, message, code);
  }

  static serviceUnavailable(message = "Service unavailable", code = "SERVICE_UNAVAILABLE") {
    return new HttpError(503, message, code);
  }
}

/** @returns {error is HttpError | (Error & { statusCode: number })} */
export function isOperationalError(error) {
  return Boolean(error && typeof error.statusCode === "number" && error.statusCode >= 400 && error.statusCode < 600);
}
