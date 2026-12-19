import { Prisma, type PrismaClient } from "@prisma/client";
import { env } from "../config/env.js";
import { bookingRepository } from "../tbs/repositories/booking.repository.js";

export interface ReaperHandle {
  stop: () => Promise<void>;
}

export async function runExpirationReaperOnce(
  db: PrismaClient,
  batchSize = env.REAPER_BATCH_SIZE,
): Promise<number> {
  const ticketsRestored = await db.$transaction(
    async (tx) => {
      const aggregated = await bookingRepository.claimExpiredAndAggregateByTier(
        tx,
        batchSize,
      );

      let total = 0;
      for (const row of aggregated) {
        await bookingRepository.incrementTierQuantity(tx, row.tierId, row.qty);
        total += row.qty;
      }

      return total;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
  );

  if (ticketsRestored > 0) {
    console.log(
      `[reaper]::[${new Date().toString()}] - Reclaimed ${ticketsRestored} expired ticket(s)`,
    );
  }

  return ticketsRestored;
}

export function startExpirationReaper(db: PrismaClient): ReaperHandle {
  let isRunning = false;
  let activeRun: Promise<void> | null = null;

  const timer = setInterval(() => {
    if (isRunning) return;
    isRunning = true;

    activeRun = runExpirationReaperOnce(db)
      .then(() => undefined)
      .catch((err) => {
        console.error(
          `[reaper]::[${new Date().toString()}] Sweep failed: ${err}`,
        );
      })
      .finally(() => {
        isRunning = false;
        activeRun = null;
      });
  }, env.REAPER_INTERVAL_MS);

  timer.unref();

  return {
    stop: async () => {
      clearInterval(timer);
      if (activeRun) {
        await activeRun;
      }
    },
  };
}
