import type { TicketTier } from "@prisma/client";
import { assertTierCode, type TierCode } from "../../utils/constants.js";
import {
  eventRepository,
  type EventWithTiersRecord,
} from "../repositories/events.repository.js";
import { AppError } from "../../utils/errors.js";
import { formatUsd } from "../../utils/currencyFormat.js";

export interface TicketTierDto {
  id: string;
  eventId: string;
  code: TierCode;
  name: string;
  priceCents: number;
  priceUsd: string;
  currency: "USD";
  totalQuantity: number;
  availableQuantity: number;
}

export interface EventDto {
  id: string;
  name: string;
  venue: string;
  description: string | null;
  startsAt: string;
  tiers?: TicketTierDto[];
}

function mapTier(tier: TicketTier): TicketTierDto {
  return {
    id: tier.id,
    eventId: tier.eventId,
    code: assertTierCode(tier.code),
    name: tier.name,
    priceCents: tier.priceCents,
    priceUsd: formatUsd(tier.priceCents),
    currency: "USD",
    totalQuantity: tier.totalQuantity,
    availableQuantity: tier.availableQuantity,
  };
}

function mapEvent(
  event: EventWithTiersRecord,
  includeTiers: boolean,
): EventDto {
  return {
    id: event.id,
    name: event.name,
    venue: event.venue,
    description: event.description,
    startsAt: event.startsAt.toISOString(),
    ...(includeTiers ? { tiers: event.tiers.map(mapTier) } : {}),
  };
}

export const eventService = {
  async listEvents(): Promise<EventDto[]> {
    const events = await eventRepository.findAllWithTiers();
    return events.map((event) => mapEvent(event, true));
  },

  async getEventTiers(eventId: string): Promise<{
    event: EventDto;
    tiers: TicketTierDto[];
  }> {
    const event = await eventRepository.findByIdWithTiers(eventId);
    if (!event) {
      throw new AppError(404, "EVENT_NOT_FOUND", "Event not found");
    }

    return {
      event: mapEvent(event, false),
      tiers: event.tiers.map(mapTier),
    };
  },
};
