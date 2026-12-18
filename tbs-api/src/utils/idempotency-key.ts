import type { Request } from "express";

import { idempotencyKeySchema } from "../tbs/schema/booking.schema.js";
import { AppError } from "./errors.js";

export function extractIdempotencyKey(req: Request): string {
  const parsed = idempotencyKeySchema.safeParse(req.header("Idempotency-Key"));
  if (!parsed.success) {
    throw new AppError(
      400,
      "MISSING_IDEMPOTENCY_KEY",
      "A non-empty Idempotency-Key header is required",
      parsed.error.issues,
    );
  }
  return parsed.data;
}
