import { z } from "zod";
import { env } from "../../config/env.js";
import {
  PAYMENT_OUTCOME_VALUES,
  PAYMENT_OUTCOMES,
} from "../../utils/constants.js";

const uuidRegex =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const contactEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Invalid email address");

const contactPhoneSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/[\s()-]/g, ""))
  .refine(
    (value) => /^\+?[0-9]{7,15}$/.test(value),
    "Invalid phone number (expected 7-15 digits, optional leading +)",
  );

export const uuidSchema = z.string().regex(uuidRegex, "Invalid UUID format");

export const eventIdParamSchema = z.object({
  eventId: uuidSchema,
});

export const bookingIdParamSchema = z.object({
  id: uuidSchema,
});

export const idempotencyKeySchema = z
  .string()
  .trim()
  .min(1, "Idempotency-Key header is required")
  .max(255, "Idempotency-Key must be 255 characters or fewer");

export const createBookingSchema = z
  .object({
    eventId: uuidSchema,
    contactEmail: contactEmailSchema.optional(),
    contactPhone: contactPhoneSchema.optional(),
    items: z
      .array(
        z.object({
          tierId: uuidSchema,
          quantity: z.number().int().min(1).max(env.MAX_TICKETS_PER_TIER),
        }),
      )
      .min(1, "Select at least one ticket tier"),
  })
  .refine((data) => Boolean(data.contactEmail || data.contactPhone), {
    message: "Provide at least a contactEmail or contactPhone",
    path: ["contactEmail"],
  });

export const payBookingSchema = z.object({
  simulateOutcome: z
    .enum(PAYMENT_OUTCOME_VALUES)
    .default(PAYMENT_OUTCOMES.SUCCESS),
  simulateDelayMs: z.number().int().min(0).max(5000).default(0),
});

export const lookupBookingsQuerySchema = z
  .object({
    email: contactEmailSchema.optional(),
    phone: contactPhoneSchema.optional(),
  })
  .refine((data) => Boolean(data.email || data.phone), {
    message: "Provide email or phone query parameter",
    path: ["email"],
  });

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type PayBookingInput = z.infer<typeof payBookingSchema>;
export type LookupBookingsQuery = z.infer<typeof lookupBookingsQuerySchema>;
