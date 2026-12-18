import { Prisma, type IdempotencyKey } from "@prisma/client";
import { BOOKING_STATUSES } from "../../utils/constants.js";
import { prisma, type DbClient } from "../../lib/db.pool.js";

const bookingWithItemsInclude = {
  items: {
    include: {
      tier: {
        select: { code: true, name: true },
      },
    },
    orderBy: { tierId: "asc" as const },
  },
} satisfies Prisma.BookingInclude;

export type BookingWithItemsRecord = Prisma.BookingGetPayload<{
  include: typeof bookingWithItemsInclude;
}>;

export type IdempotencyKeyRecord = IdempotencyKey;

export interface ExpiredTierAggregate {
  tierId: string;
  qty: number;
}

export const bookingRepository = {
  // ── Idempotency keys ─────────────────────────────────────────────────────
  async claimIdempotencyKey(
    tx: DbClient,
    data: { idempotencyKey: string; endpoint: string; requestHash: string },
  ): Promise<boolean> {
    const result = await tx.idempotencyKey.createMany({
      data: [data],
      skipDuplicates: true,
    });
    return result.count === 1;
  },

  findIdempotencyKey(
    idempotencyKey: string,
    db: DbClient = prisma,
  ): Promise<IdempotencyKeyRecord | null> {
    return db.idempotencyKey.findUnique({ where: { idempotencyKey } });
  },

  saveIdempotencyResponse(
    tx: DbClient,
    data: {
      idempotencyKey: string;
      bookingId?: string;
      responseStatus: number;
      responseBody: Record<string, unknown>;
    },
  ): Promise<IdempotencyKeyRecord> {
    return tx.idempotencyKey.update({
      where: { idempotencyKey: data.idempotencyKey },
      data: {
        ...(data.bookingId ? { bookingId: data.bookingId } : {}),
        responseStatus: data.responseStatus,
        responseBody: data.responseBody as Prisma.InputJsonValue,
      },
    });
  },

  async createIdempotencyResponseIfAbsent(
    tx: DbClient,
    data: {
      idempotencyKey: string;
      endpoint: string;
      requestHash: string;
      bookingId: string;
      responseStatus: number;
      responseBody: Record<string, unknown>;
    },
  ): Promise<void> {
    await tx.idempotencyKey.createMany({
      data: [
        {
          idempotencyKey: data.idempotencyKey,
          endpoint: data.endpoint,
          requestHash: data.requestHash,
          bookingId: data.bookingId,
          responseStatus: data.responseStatus,
          responseBody: data.responseBody as Prisma.InputJsonValue,
        },
      ],
      skipDuplicates: true,
    });
  },

  // ── Savepoints (keep idempotency claim committed on 404/409) ─────────────
  async createSavepoint(tx: Prisma.TransactionClient): Promise<void> {
    await tx.$executeRaw`SAVEPOINT before_inventory`;
  },

  async rollbackToSavepoint(tx: Prisma.TransactionClient): Promise<void> {
    await tx.$executeRaw`ROLLBACK TO SAVEPOINT before_inventory`;
  },

  // ── Inventory locking & atomic counters ──────────────────────────────────
  async decrementTierIfAvailable(
    tx: DbClient,
    params: { tierId: string; eventId: string; quantity: number },
  ): Promise<boolean> {
    const result = await tx.ticketTier.updateMany({
      where: {
        id: params.tierId,
        eventId: params.eventId,
        availableQuantity: { gte: params.quantity },
      },
      data: {
        availableQuantity: { decrement: params.quantity },
      },
    });
    return result.count === 1;
  },

  findTierInEvent(
    tx: DbClient,
    tierId: string,
    eventId: string,
  ): Promise<{
    id: string;
    code: string;
    name: string;
    priceCents: number;
    availableQuantity: number;
  } | null> {
    return tx.ticketTier.findFirst({
      where: { id: tierId, eventId },
      select: {
        id: true,
        code: true,
        name: true,
        priceCents: true,
        availableQuantity: true,
      },
    });
  },

  async incrementTierQuantity(
    tx: DbClient,
    tierId: string,
    quantity: number,
  ): Promise<void> {
    await tx.ticketTier.update({
      where: { id: tierId },
      data: { availableQuantity: { increment: quantity } },
    });
  },

  // ── Bookings CRUD & guarded state transitions ────────────────────────────
  createPendingBooking(
    tx: DbClient,
    data: {
      eventId: string;
      contactEmail: string | null;
      contactPhone: string | null;
      totalCents: number;
      expiresAt: Date;
      items: Array<{
        tierId: string;
        quantity: number;
        unitPriceCents: number;
      }>;
    },
  ): Promise<BookingWithItemsRecord> {
    return tx.booking.create({
      data: {
        eventId: data.eventId,
        contactEmail: data.contactEmail,
        contactPhone: data.contactPhone,
        status: BOOKING_STATUSES.PENDING,
        totalCents: data.totalCents,
        currency: "USD",
        expiresAt: data.expiresAt,
        items: {
          create: data.items,
        },
      },
      include: bookingWithItemsInclude,
    });
  },

  findByIdWithItems(
    bookingId: string,
    db: DbClient = prisma,
  ): Promise<BookingWithItemsRecord | null> {
    return db.booking.findUnique({
      where: { id: bookingId },
      include: bookingWithItemsInclude,
    });
  },

  findByContact(
    contact: { email?: string; phone?: string },
    db: DbClient = prisma,
  ): Promise<BookingWithItemsRecord[]> {
    const orFilters: Prisma.BookingWhereInput[] = [];
    if (contact.email) orFilters.push({ contactEmail: contact.email });
    if (contact.phone) orFilters.push({ contactPhone: contact.phone });

    return db.booking.findMany({
      where: { OR: orFilters },
      include: bookingWithItemsInclude,
      orderBy: { createdAt: "desc" },
      take: 50,
    });
  },

  async claimPaymentLease(
    tx: DbClient,
    bookingId: string,
    leaseUntil: Date,
  ): Promise<boolean> {
    const result = await tx.booking.updateMany({
      where: {
        id: bookingId,
        status: BOOKING_STATUSES.PENDING,
        expiresAt: { gt: new Date() },
      },
      data: {
        status: BOOKING_STATUSES.PAYMENT_PROCESSING,
        paymentLeaseUntil: leaseUntil,
      },
    });
    return result.count === 1;
  },

  async markConfirmedIfProcessing(
    tx: DbClient,
    bookingId: string,
    paymentRef: string,
  ): Promise<boolean> {
    const result = await tx.booking.updateMany({
      where: { id: bookingId, status: BOOKING_STATUSES.PAYMENT_PROCESSING },
      data: {
        status: BOOKING_STATUSES.CONFIRMED,
        paymentRef,
        paymentLeaseUntil: null,
      },
    });
    return result.count === 1;
  },

  async markRefundRequiredIfExpired(
    tx: DbClient,
    bookingId: string,
    paymentRef: string,
  ): Promise<boolean> {
    const result = await tx.booking.updateMany({
      where: { id: bookingId, status: BOOKING_STATUSES.EXPIRED },
      data: {
        status: BOOKING_STATUSES.REFUND_REQUIRED,
        paymentRef,
        paymentLeaseUntil: null,
      },
    });
    return result.count === 1;
  },

  async markFailedIfProcessing(
    tx: DbClient,
    bookingId: string,
    paymentRef: string,
  ): Promise<boolean> {
    const result = await tx.booking.updateMany({
      where: { id: bookingId, status: BOOKING_STATUSES.PAYMENT_PROCESSING },
      data: {
        status: BOOKING_STATUSES.FAILED,
        paymentRef,
        paymentLeaseUntil: null,
      },
    });
    return result.count === 1;
  },

  async markCancelledIfPending(
    tx: DbClient,
    bookingId: string,
  ): Promise<boolean> {
    const result = await tx.booking.updateMany({
      where: { id: bookingId, status: BOOKING_STATUSES.PENDING },
      data: { status: BOOKING_STATUSES.CANCELLED },
    });
    return result.count === 1;
  },

  findItemsSortedByTier(
    tx: DbClient,
    bookingId: string,
  ): Promise<Array<{ tierId: string; quantity: number }>> {
    return tx.bookingItem.findMany({
      where: { bookingId },
      select: { tierId: true, quantity: true },
      orderBy: { tierId: "asc" },
    });
  },

  // ── Transactional outbox ─────────────────────────────────────────────────
  async createOutboxEvent(
    tx: DbClient,
    eventType: string,
    payload: Record<string, unknown>,
  ): Promise<void> {
    await tx.outboxEvent.create({
      data: {
        eventType,
        payload: payload as Prisma.InputJsonValue,
      },
    });
  },

  // ── Expiration reaper (SKIP LOCKED unavailable natively in Prisma) ───────
  claimExpiredAndAggregateByTier(
    tx: Prisma.TransactionClient,
    batchSize: number,
  ): Promise<ExpiredTierAggregate[]> {
    return tx.$queryRaw<ExpiredTierAggregate[]>`
      WITH expired AS (
        SELECT id
        FROM bookings
        WHERE (status = ${BOOKING_STATUSES.PENDING} AND expires_at <= NOW())
           OR (status = ${BOOKING_STATUSES.PAYMENT_PROCESSING} AND payment_lease_until <= NOW())
        ORDER BY id
        LIMIT ${batchSize}
        FOR UPDATE SKIP LOCKED
      ),
      marked AS (
        UPDATE bookings b
        SET status = ${BOOKING_STATUSES.EXPIRED},
            payment_lease_until = NULL,
            updated_at = NOW()
        FROM expired e
        WHERE b.id = e.id
        RETURNING b.id
      )
      SELECT bi.tier_id AS "tierId", SUM(bi.quantity)::int AS "qty"
      FROM booking_items bi
      JOIN marked m ON m.id = bi.booking_id
      GROUP BY bi.tier_id
      ORDER BY bi.tier_id ASC
    `;
  },
};
