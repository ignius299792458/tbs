import { Prisma } from "@prisma/client";
import { env } from "../../config/env.js";
import {
  BOOKING_STATUSES,
  assertBookingStatus,
  assertTierCode,
  type BookingStatus,
  type TierCode,
} from "../../utils/constants.js";
import { prisma } from "../../lib/db.pool.js";
import {
  bookingRepository,
  type BookingWithItemsRecord,
} from "../repositories/booking.repository.js";
import type {
  CreateBookingInput,
  LookupBookingsQuery,
} from "../schema/booking.schema.js";
import { AppError } from "../../utils/errors.js";
import { formatUsd } from "../../utils/currencyFormat.js";
import { sha256 } from "../../utils/hash.js";

export interface BookingItemDto {
  tierId: string;
  tierCode: TierCode;
  tierName: string;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
}

export interface BookingDto {
  id: string;
  eventId: string;
  contactEmail: string | null;
  contactPhone: string | null;
  status: BookingStatus;
  totalCents: number;
  totalUsd: string;
  currency: string;
  paymentRef: string | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: BookingItemDto[];
}

export interface ServiceResult<T> {
  statusCode: number;
  body: T;
  replayed?: boolean;
}

interface NormalizedItem {
  tierId: string;
  quantity: number;
}

export function mapBookingToDto(booking: BookingWithItemsRecord): BookingDto {
  return {
    id: booking.id,
    eventId: booking.eventId,
    contactEmail: booking.contactEmail,
    contactPhone: booking.contactPhone,
    status: assertBookingStatus(booking.status),
    totalCents: booking.totalCents,
    totalUsd: formatUsd(booking.totalCents),
    currency: booking.currency.trim(),
    paymentRef: booking.paymentRef,
    expiresAt: booking.expiresAt ? booking.expiresAt.toISOString() : null,
    createdAt: booking.createdAt.toISOString(),
    updatedAt: booking.updatedAt.toISOString(),
    items: booking.items.map((item) => ({
      tierId: item.tierId,
      tierCode: assertTierCode(item.tier.code),
      tierName: item.tier.name,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
      lineTotalCents: item.quantity * item.unitPriceCents,
    })),
  };
}

function normalizeAndSortItems(items: NormalizedItem[]): NormalizedItem[] {
  const merged = new Map<string, number>();

  for (const item of items) {
    const nextQty = (merged.get(item.tierId) ?? 0) + item.quantity;
    if (nextQty > env.MAX_TICKETS_PER_TIER) {
      throw new AppError(
        400,
        "MAX_PER_TIER_EXCEEDED",
        `Maximum ${env.MAX_TICKETS_PER_TIER} tickets per tier per booking`,
      );
    }
    merged.set(item.tierId, nextQty);
  }

  return [...merged.entries()]
    .map(([tierId, quantity]) => ({ tierId, quantity }))
    .sort((a, b) => (a.tierId < b.tierId ? -1 : a.tierId > b.tierId ? 1 : 0));
}

export const bookingService = {
  async reserveBooking(
    input: CreateBookingInput,
    idempotencyKey: string,
  ): Promise<ServiceResult<Record<string, unknown>>> {
    const endpoint = "POST /api/v1/bookings";
    const normalizedItems = normalizeAndSortItems(input.items);
    const contactEmail = input.contactEmail ?? null;
    const contactPhone = input.contactPhone ?? null;

    const requestHash = sha256({
      endpoint,
      eventId: input.eventId,
      contactEmail,
      contactPhone,
      items: normalizedItems,
    });

    return prisma.$transaction(
      async (tx) => {
        const claimed = await bookingRepository.claimIdempotencyKey(tx, {
          idempotencyKey,
          endpoint,
          requestHash,
        });

        if (!claimed) {
          const existing = await bookingRepository.findIdempotencyKey(
            idempotencyKey,
            tx,
          );

          if (
            !existing ||
            existing.responseStatus === null ||
            existing.responseBody === null
          ) {
            throw new AppError(
              409,
              "IDEMPOTENCY_CONFLICT",
              "Request with this Idempotency-Key is still processing",
            );
          }

          if (
            existing.endpoint !== endpoint ||
            existing.requestHash !== requestHash
          ) {
            throw new AppError(
              422,
              "IDEMPOTENCY_KEY_REUSED",
              "Idempotency-Key was already used with a different request payload",
            );
          }

          return {
            statusCode: existing.responseStatus,
            body: existing.responseBody as Record<string, unknown>,
            replayed: true,
          };
        }

        await bookingRepository.createSavepoint(tx);

        const itemsToInsert: Array<{
          tierId: string;
          quantity: number;
          unitPriceCents: number;
        }> = [];
        let totalCents = 0;

        for (const item of normalizedItems) {
          const decremented = await bookingRepository.decrementTierIfAvailable(
            tx,
            {
              tierId: item.tierId,
              eventId: input.eventId,
              quantity: item.quantity,
            },
          );

          if (!decremented) {
            const tier = await bookingRepository.findTierInEvent(
              tx,
              item.tierId,
              input.eventId,
            );

            await bookingRepository.rollbackToSavepoint(tx);

            const statusCode = tier ? 409 : 404;
            const errorBody: Record<string, unknown> = tier
              ? {
                  code: "INSUFFICIENT_INVENTORY",
                  error: `Insufficient tickets available for tier ${item.tierId}`,
                  tierId: item.tierId,
                  availableQuantity: tier.availableQuantity,
                  requestedQuantity: item.quantity,
                }
              : {
                  code: "TIER_NOT_FOUND",
                  error: `Ticket tier ${item.tierId} was not found for this event`,
                };

            await bookingRepository.saveIdempotencyResponse(tx, {
              idempotencyKey,
              responseStatus: statusCode,
              responseBody: errorBody,
            });

            return { statusCode, body: errorBody };
          }

          const tier = await bookingRepository.findTierInEvent(
            tx,
            item.tierId,
            input.eventId,
          );
          if (!tier) {
            throw new AppError(404, "TIER_NOT_FOUND", "Ticket tier not found");
          }

          // Validate tier code at the app boundary
          assertTierCode(tier.code);

          totalCents += tier.priceCents * item.quantity;
          itemsToInsert.push({
            tierId: tier.id,
            quantity: item.quantity,
            unitPriceCents: tier.priceCents,
          });
        }

        const expiresAt = new Date(Date.now() + env.HOLD_TTL_SECONDS * 1000);
        const booking = await bookingRepository.createPendingBooking(tx, {
          eventId: input.eventId,
          contactEmail,
          contactPhone,
          totalCents,
          expiresAt,
          items: itemsToInsert,
        });

        const responseBody: Record<string, unknown> = {
          booking: mapBookingToDto(booking),
        };

        await bookingRepository.saveIdempotencyResponse(tx, {
          idempotencyKey,
          bookingId: booking.id,
          responseStatus: 201,
          responseBody,
        });

        return { statusCode: 201, body: responseBody };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  },

  async cancelBooking(bookingId: string): Promise<BookingDto> {
    return prisma.$transaction(
      async (tx) => {
        const cancelled = await bookingRepository.markCancelledIfPending(
          tx,
          bookingId,
        );

        if (!cancelled) {
          const current = await bookingRepository.findByIdWithItems(
            bookingId,
            tx,
          );
          if (!current) {
            throw new AppError(404, "BOOKING_NOT_FOUND", "Booking not found");
          }
          if (current.status === BOOKING_STATUSES.CANCELLED) {
            return mapBookingToDto(current);
          }

          throw new AppError(
            409,
            `CANNOT_CANCEL_${current.status}`,
            `Booking cannot be cancelled from status ${current.status}`,
            { booking: mapBookingToDto(current) },
          );
        }

        const items = await bookingRepository.findItemsSortedByTier(
          tx,
          bookingId,
        );
        for (const item of items) {
          await bookingRepository.incrementTierQuantity(
            tx,
            item.tierId,
            item.quantity,
          );
        }

        await bookingRepository.createOutboxEvent(tx, "BOOKING_CANCELLED", {
          bookingId,
        });

        const updated = await bookingRepository.findByIdWithItems(
          bookingId,
          tx,
        );
        return mapBookingToDto(updated!);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  },

  async getBookingById(bookingId: string): Promise<BookingDto> {
    const booking = await bookingRepository.findByIdWithItems(bookingId);
    if (!booking) {
      throw new AppError(404, "BOOKING_NOT_FOUND", "Booking not found");
    }
    return mapBookingToDto(booking);
  },

  async lookupBookingsByContact(
    query: LookupBookingsQuery,
  ): Promise<BookingDto[]> {
    const bookings = await bookingRepository.findByContact(query);
    return bookings.map(mapBookingToDto);
  },
};
