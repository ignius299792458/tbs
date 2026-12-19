import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { v4 as uuidv4 } from "uuid";
import { afterAll, describe, expect, it } from "vitest";

const prisma = new PrismaClient();
const API = "http://localhost:3333";
const runId = uuidv4().slice(0, 8);

interface AttemptResult {
  tierId: string;
  tierCode: string;
  status: number;
  body: unknown;
}

describe("Booking Concurrency & Consistency", () => {
  let eventId = "";

  afterAll(async () => {
    try {
      if (eventId) {
        // If your schema does not use ON DELETE CASCADE on Booking foreign keys,
        // delete dependent child records (e.g., booking items, payments) here first.
        await prisma.booking.deleteMany({ where: { eventId } });
        await prisma.ticketTier.deleteMany({ where: { eventId } });
        await prisma.event.delete({ where: { id: eventId } });
      }
      // Optional: clean up idempotency_keys rows prefixed with `test-${runId}-`.
    } finally {
      await prisma.$disconnect();
    }
  });

  it("allows only 3 of 300 concurrent users to book 3 available seats", async () => {
    const event = await prisma.event.create({
      data: {
        name: `Concurrency Test ${runId}`,
        venue: "Test Arena",
        startsAt: new Date(Date.now() + 86_400_000),
        tiers: {
          create: ["VIP", "FRONT_ROW", "GA"].map((code) => ({
            code,
            name: code,
            priceCents: 1000,
            totalQuantity: 1,
            availableQuantity: 1,
          })),
        },
      },
      include: { tiers: true },
    });

    eventId = event.id;
    expect(event.tiers).toHaveLength(3);

    const attempts = Array.from({ length: 300 }, (_, i) => {
      const tier = event.tiers[i % event.tiers.length];
      if (!tier) {
        throw new Error(`Missing tier at index ${i % event.tiers.length}`);
      }

      return {
        tier,
        email: `mock-${runId}-${i}@test.local`,
      };
    });

    const results: AttemptResult[] = await Promise.all(
      attempts.map(async ({ tier, email }) => {
        const res = await fetch(`${API}/api/v1/bookings`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": `test-${runId}-${email}`,
          },
          body: JSON.stringify({
            eventId,
            contactEmail: email,
            contactPhone: "+15551234567",
            items: [{ tierId: tier.id, quantity: 1 }],
          }),
        });

        const rawBody = await res.text();
        let body: unknown = rawBody;
        try {
          body = rawBody ? JSON.parse(rawBody) : null;
        } catch {
          // Preserve raw response text if the server returns a non-JSON error body.
        }

        return {
          tierId: tier.id,
          tierCode: tier.code,
          status: res.status,
          body,
        };
      }),
    );

    const unexpected = results.filter(
      (r) => r.status !== 201 && r.status !== 409,
    );
    const winners = results.filter((r) => r.status === 201);
    const losers = results.filter((r) => r.status === 409);

    expect(
      unexpected,
      `Unexpected HTTP responses: ${JSON.stringify(unexpected.slice(0, 3))}`,
    ).toHaveLength(0);
    expect(winners).toHaveLength(3);
    expect(losers).toHaveLength(297);

    // Ensure exactly 1 winner per tier (no single tier double-booked).
    for (const tier of event.tiers) {
      const tierWinners = winners.filter((w) => w.tierId === tier.id);
      expect(
        tierWinners,
        `Expected 1 winner for tier ${tier.code}`,
      ).toHaveLength(1);
    }

    const dbBookings = await prisma.booking.count({
      where: { eventId },
    });
    expect(dbBookings).toBe(3);

    const updatedTiers = await prisma.ticketTier.findMany({
      where: { eventId },
    });
    expect(updatedTiers).toHaveLength(3);

    for (const tier of updatedTiers) {
      expect(tier.availableQuantity).toBe(0);
      expect(tier.availableQuantity).toBeLessThanOrEqual(tier.totalQuantity);
    }
  }, 60_000);
});
