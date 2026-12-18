import { Prisma } from "@prisma/client";
import { prisma, type DbClient } from "../../lib/db.pool.js";

const eventWithTiersInclude = {
  tiers: {
    orderBy: { priceCents: "desc" as const },
  },
} satisfies Prisma.EventInclude;

export type EventWithTiersRecord = Prisma.EventGetPayload<{
  include: typeof eventWithTiersInclude;
}>;

export const eventRepository = {
  findAllWithTiers(db: DbClient = prisma): Promise<EventWithTiersRecord[]> {
    return db.event.findMany({
      include: eventWithTiersInclude,
      orderBy: { startsAt: "asc" },
    });
  },

  findByIdWithTiers(
    eventId: string,
    db: DbClient = prisma,
  ): Promise<EventWithTiersRecord | null> {
    return db.event.findUnique({
      where: { id: eventId },
      include: eventWithTiersInclude,
    });
  },
};
