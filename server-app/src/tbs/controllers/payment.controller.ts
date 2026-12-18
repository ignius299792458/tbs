import type { Request, Response } from "express";
import {
  bookingIdParamSchema,
  idempotencyKeySchema,
  payBookingSchema,
  uuidSchema,
} from "../schema/booking.schema.js";
import { paymentService } from "../services/payment.service.js";
import { AppError } from "../../utils/errors.js";

function extractIdempotencyKey(req: Request): string {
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

export const paymentController = {
  async payBooking(req: Request, res: Response): Promise<void> {
    const idempotencyKey = extractIdempotencyKey(req);
    const params = bookingIdParamSchema.safeParse(req.params);
    if (!params.success) {
      throw new AppError(
        400,
        "INVALID_BOOKING_ID",
        "Invalid booking id parameter",
        params.error.issues,
      );
    }

    const parsedBody = payBookingSchema.safeParse(req.body ?? {});
    if (!parsedBody.success) {
      throw new AppError(
        400,
        "INVALID_PAYMENT_PAYLOAD",
        "Invalid payment payload",
        parsedBody.error.issues,
      );
    }

    const result = await paymentService.payBooking(
      params.data.id,
      parsedBody.data,
      idempotencyKey,
    );
    if (result.replayed) {
      res.setHeader("Idempotency-Replayed", "true");
    }
    res.status(result.statusCode).json(result.body);
  },

  async getPaymentsByBooking(req: Request, res: Response): Promise<void> {
    const parsedId = uuidSchema.safeParse(req.params.bookingId);
    if (!parsedId.success) {
      throw new AppError(
        400,
        "INVALID_BOOKING_ID",
        "Invalid bookingId parameter",
        parsedId.error.issues,
      );
    }

    const payments = await paymentService.getPaymentsByBooking(parsedId.data);
    res.status(200).json({ payments });
  },
};
