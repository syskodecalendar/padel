import { HttpError } from "../errors/httpError.js";

export function parseOrThrow(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw HttpError.badRequest("Request validation failed", "VALIDATION_ERROR", {
      details: result.error.flatten()
    });
  }
  return result.data;
}
