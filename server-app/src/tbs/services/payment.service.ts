import { randomUUID } from "node:crypto";
import { Prisma, type Payment } from "@prisma/client";
import { env } from "../../config/env.js";
import {
  BOOKING_STATUSES,
  PAYMENT_OUTCOMES,
  PAYMENT_STATUSES,
  assertPaymentStatus,
  type PaymentStatus,
} from "../../utils/constants.js";
import { prisma } from "../../lib/db.pool.js";
import { bookingRepository } from "../repositories/booking.repository.js";
import { paymentRepository } from "../repositories/payment.repository.js";
import type { PayBookingInput } from "../schema/booking.schema.js";
import { AppError } from "../../utils/errors.js";
import { formatUsd } from "../../utils/currencyFormat.js";
import { sha256 } from "../../utils/hash.js";
import { mapBookingToDto, type ServiceResult } from "./booking.service.js";

export interface PaymentDto {
  id: string;
  bookingId: string;
  paymentRef: string;
  amountCents: number;
  amountUsd: string;
  currency: string;
  status: PaymentStatus;
  failureReason: string | null;
  createdAt: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function mapPaymentToDto(payment: Payment): PaymentDto {
  return {
    id: payment.id,
    bookingId: payment.bookingId,
    paymentRef: payment.paymentRef,
    amountCents: payment.amountCents,
    amountUsd: formatUsd(payment.amountCents),
    currency: payment.currency.trim(),
    status: assertPaymentStatus(payment.status),
    failureReason: payment.failureReason,
    createdAt: payment.createdAt.toISOString(),
  };
}

export const paymentService = {
  async payBooking(
    bookingId: string,
    input: PayBookingInput,
    idempotencyKey: string,
  ): Promise<ServiceResult<Record<string, unknown>>> {
    const endpoint = "POST /api/v1/bookings/:id/pay";
    const requestHash = sha256({
      endpoint,
      bookingId,
      simulateOutcome: input.simulateOutcome,
    });

    // Phase 2A: Short TX to replay idempotent call or claim payment lease
    const claimResult = await prisma.$transaction(
      async (tx) => {
        const existingKey = await bookingRepository.findIdempotencyKey(
          idempotencyKey,
          tx,
        );

        if (existingKey) {
          if (
            existingKey.endpoint !== endpoint ||
            existingKey.requestHash !== requestHash
          ) {
            throw new AppError(
              422,
              "IDEMPOTENCY_KEY_REUSED",
              "Idempotency-Key was already used with a different payment request",
            );
          }

          if (
            existingKey.responseStatus !== null &&
            existingKey.responseBody !== null
          ) {
            return {
              kind: "REPLAY" as const,
              statusCode: existingKey.responseStatus,
              body: existingKey.responseBody as Record<string, unknown>,
            };
          }
        }

        const leaseUntil = new Date(
          Date.now() + env.PAYMENT_LEASE_SECONDS * 1000,
        );
        const leased = await bookingRepository.claimPaymentLease(
          tx,
          bookingId,
          leaseUntil,
        );

        if (!leased) {
          const current = await bookingRepository.findByIdWithItems(
            bookingId,
            tx,
          );
          if (!current) {
            throw new AppError(404, "BOOKING_NOT_FOUND", "Booking not found");
          }

          const dto = mapBookingToDto(current);
          if (current.status === BOOKING_STATUSES.CONFIRMED) {
            return {
              kind: "REPLAY" as const,
              statusCode: 200,
              body: { booking: dto },
            };
          }
          if (current.status === BOOKING_STATUSES.PAYMENT_PROCESSING) {
            throw new AppError(
              409,
              "PAYMENT_IN_PROGRESS",
              "Payment is already being processed for this booking",
              { booking: dto },
            );
          }
          if (
            current.status === BOOKING_STATUSES.EXPIRED ||
            (current.status === BOOKING_STATUSES.PENDING &&
              current.expiresAt !== null &&
              current.expiresAt.getTime() <= Date.now())
          ) {
            throw new AppError(
              410,
              "BOOKING_EXPIRED",
              "Booking hold expired before payment started",
              { booking: dto },
            );
          }
          if (current.status === BOOKING_STATUSES.REFUND_REQUIRED) {
            throw new AppError(
              409,
              "REFUND_REQUIRED",
              "Payment completed after hold expired; refund has been triggered",
              { booking: dto },
            );
          }

          throw new AppError(
            409,
            `BOOKING_${current.status}`,
            `Booking cannot be paid from status ${current.status}`,
            { booking: dto },
          );
        }

        const booking = await bookingRepository.findByIdWithItems(
          bookingId,
          tx,
        );
        return { kind: "CLAIMED" as const, booking: booking! };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );

    if (claimResult.kind === "REPLAY") {
      return {
        statusCode: claimResult.statusCode,
        body: claimResult.body,
        replayed: true,
      };
    }

    const claimedBooking = claimResult.booking;

    // Phase 2B: External payment simulation — ZERO DB locks held
    if (input.simulateDelayMs > 0) {
      await sleep(input.simulateDelayMs);
    }

    const approved = input.simulateOutcome === PAYMENT_OUTCOMES.SUCCESS;
    const payment = await paymentRepository.createOrGetByIdempotencyKey({
      bookingId: claimedBooking.id,
      idempotencyKey: claimedBooking.id,
      paymentRef: `sim_pay_${randomUUID()}`,
      amountCents: claimedBooking.totalCents,
      currency: claimedBooking.currency.trim(),
      status: approved ? PAYMENT_STATUSES.APPROVED : PAYMENT_STATUSES.DECLINED,
      failureReason: approved ? null : "Simulated card decline",
    });

    const paymentStatus = assertPaymentStatus(payment.status);

    // Phase 3: Short final TX to settle outcome atomically
    return prisma.$transaction(
      async (tx) => {
        if (paymentStatus === PAYMENT_STATUSES.APPROVED) {
          const confirmed = await bookingRepository.markConfirmedIfProcessing(
            tx,
            claimedBooking.id,
            payment.paymentRef,
          );

          if (confirmed) {
            const updated = await bookingRepository.findByIdWithItems(
              claimedBooking.id,
              tx,
            );
            const dto = mapBookingToDto(updated!);
            const responseBody: Record<string, unknown> = {
              booking: dto,
              payment: mapPaymentToDto(payment),
            };

            await bookingRepository.createOutboxEvent(tx, "BOOKING_CONFIRMED", {
              bookingId: updated!.id,
              eventId: updated!.eventId,
              contactEmail: updated!.contactEmail,
              contactPhone: updated!.contactPhone,
              totalCents: updated!.totalCents,
              currency: updated!.currency.trim(),
              paymentRef: payment.paymentRef,
            });

            await bookingRepository.createIdempotencyResponseIfAbsent(tx, {
              idempotencyKey,
              endpoint,
              requestHash,
              bookingId: updated!.id,
              responseStatus: 200,
              responseBody,
            });

            return { statusCode: 200, body: responseBody };
          }

          // Late payment after reaper already released the hold — never oversell
          const refundMarked =
            await bookingRepository.markRefundRequiredIfExpired(
              tx,
              claimedBooking.id,
              payment.paymentRef,
            );

          if (refundMarked) {
            const updated = await bookingRepository.findByIdWithItems(
              claimedBooking.id,
              tx,
            );
            const dto = mapBookingToDto(updated!);
            const responseBody: Record<string, unknown> = {
              code: "REFUND_REQUIRED",
              error:
                "Hold expired while payment completed; automatic refund triggered",
              booking: dto,
              payment: mapPaymentToDto(payment),
            };

            await bookingRepository.createOutboxEvent(tx, "REFUND_REQUIRED", {
              bookingId: updated!.id,
              contactEmail: updated!.contactEmail,
              contactPhone: updated!.contactPhone,
              amountCents: updated!.totalCents,
              currency: updated!.currency.trim(),
              paymentRef: payment.paymentRef,
            });

            await bookingRepository.createIdempotencyResponseIfAbsent(tx, {
              idempotencyKey,
              endpoint,
              requestHash,
              bookingId: updated!.id,
              responseStatus: 409,
              responseBody,
            });

            return { statusCode: 409, body: responseBody };
          }

          const fallback = await bookingRepository.findByIdWithItems(
            claimedBooking.id,
            tx,
          );
          if (!fallback) {
            throw new AppError(404, "BOOKING_NOT_FOUND", "Booking not found");
          }

          return {
            statusCode: 409,
            body: {
              code: `BOOKING_${fallback.status}`,
              error: `Booking settled in status ${fallback.status}`,
              booking: mapBookingToDto(fallback),
              payment: mapPaymentToDto(payment),
            },
          };
        }

        // Payment declined: only winner of PAYMENT_PROCESSING -> FAILED restocks
        const failed = await bookingRepository.markFailedIfProcessing(
          tx,
          claimedBooking.id,
          payment.paymentRef,
        );

        if (!failed) {
          throw new AppError(
            410,
            "BOOKING_EXPIRED",
            "Booking hold expired and inventory was already released",
          );
        }

        const items = await bookingRepository.findItemsSortedByTier(
          tx,
          claimedBooking.id,
        );
        for (const item of items) {
          await bookingRepository.incrementTierQuantity(
            tx,
            item.tierId,
            item.quantity,
          );
        }

        const updated = await bookingRepository.findByIdWithItems(
          claimedBooking.id,
          tx,
        );
        const dto = mapBookingToDto(updated!);
        const responseBody: Record<string, unknown> = {
          code: "PAYMENT_FAILED",
          error: payment.failureReason ?? "Payment declined; tickets released",
          booking: dto,
          payment: mapPaymentToDto(payment),
        };

        await bookingRepository.createOutboxEvent(tx, "BOOKING_FAILED", {
          bookingId: updated!.id,
          contactEmail: updated!.contactEmail,
          contactPhone: updated!.contactPhone,
          paymentRef: payment.paymentRef,
        });

        await bookingRepository.createIdempotencyResponseIfAbsent(tx, {
          idempotencyKey,
          endpoint,
          requestHash,
          bookingId: updated!.id,
          responseStatus: 402,
          responseBody,
        });

        return { statusCode: 402, body: responseBody };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  },

  async getPaymentsByBooking(bookingId: string): Promise<PaymentDto[]> {
    const booking = await bookingRepository.findByIdWithItems(bookingId);
    if (!booking) {
      throw new AppError(404, "BOOKING_NOT_FOUND", "Booking not found");
    }

    const payments = await paymentRepository.findByBookingId(bookingId);
    return payments.map(mapPaymentToDto);
  },
};
