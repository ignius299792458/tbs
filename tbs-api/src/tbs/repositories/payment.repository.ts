import type { Payment } from "@prisma/client";
import type { PaymentStatus } from "../../utils/constants.js";
import { prisma, type DbClient } from "../../lib/db.pool.js";

export interface CreatePaymentRecordInput {
  bookingId: string;
  idempotencyKey: string;
  paymentRef: string;
  amountCents: number;
  currency: string;
  status: PaymentStatus;
  failureReason: string | null;
}

export const paymentRepository = {
  async createOrGetByIdempotencyKey(
    data: CreatePaymentRecordInput,
    db: DbClient = prisma,
  ): Promise<Payment> {
    await db.payment.createMany({
      data: [data],
      skipDuplicates: true,
    });
    return db.payment.findUniqueOrThrow({
      where: { idempotencyKey: data.idempotencyKey },
    });
  },

  findByBookingId(
    bookingId: string,
    db: DbClient = prisma,
  ): Promise<Payment[]> {
    return db.payment.findMany({
      where: { bookingId },
      orderBy: { createdAt: "desc" },
    });
  },
};
