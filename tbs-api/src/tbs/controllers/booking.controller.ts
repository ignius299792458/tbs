import type { Request, Response } from "express";
import {
  bookingIdParamSchema,
  createBookingSchema,
  idempotencyKeySchema,
  lookupBookingsQuerySchema,
} from "../schema/booking.schema.js";
import { bookingService } from "../services/booking.service.js";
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

export const bookingController = {
  async reserve(req: Request, res: Response): Promise<void> {
    const idempotencyKey = extractIdempotencyKey(req);
    const parsed = createBookingSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(
        400,
        "INVALID_BOOKING_PAYLOAD",
        "Invalid booking payload",
        parsed.error.issues,
      );
    }

    const result = await bookingService.reserveBooking(
      parsed.data,
      idempotencyKey,
    );
    if (result.replayed) {
      res.setHeader("Idempotency-Replayed", "true");
    }
    res.status(result.statusCode).json(result.body);
  },

  async cancel(req: Request, res: Response): Promise<void> {
    const params = bookingIdParamSchema.safeParse(req.params);
    if (!params.success) {
      throw new AppError(
        400,
        "INVALID_BOOKING_ID",
        "Invalid booking id parameter",
        params.error.issues,
      );
    }

    const booking = await bookingService.cancelBooking(params.data.id);
    res.status(200).json({ booking });
  },

  async getById(req: Request, res: Response): Promise<void> {
    const params = bookingIdParamSchema.safeParse(req.params);
    if (!params.success) {
      throw new AppError(
        400,
        "INVALID_BOOKING_ID",
        "Invalid booking id parameter",
        params.error.issues,
      );
    }

    const booking = await bookingService.getBookingById(params.data.id);
    res.status(200).json({ booking });
  },

  async lookupByContact(req: Request, res: Response): Promise<void> {
    const parsed = lookupBookingsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError(
        400,
        "INVALID_LOOKUP_QUERY",
        "Provide email or phone query parameter",
        parsed.error.issues,
      );
    }

    const bookings = await bookingService.lookupBookingsByContact(parsed.data);
    res.status(200).json({ bookings });
  },
};
