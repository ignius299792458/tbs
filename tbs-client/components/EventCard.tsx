"use client";

import Link from "next/link";
import { ArrowRight, Calendar, MapPin, Ticket } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatCurrencyUsd, formatEventDate } from "@/lib/format";
import type { EventDto } from "@/types/api";

export function EventCard({ event }: { event: EventDto }) {
  const tiers = event.tiers ?? [];
  const totalAvailable = tiers.reduce((sum, t) => sum + t.availableQuantity, 0);
  const lowestPriceCents =
    tiers.length > 0 ? Math.min(...tiers.map((t) => t.priceCents)) : null;

  return (
    <Card className="flex h-full flex-col">
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="leading-snug">{event.name}</CardTitle>
          {totalAvailable > 0 ? (
            <Badge
              variant="outline"
              className="shrink-0 border-emerald-200 bg-emerald-50 text-emerald-700"
            >
              {totalAvailable} left
            </Badge>
          ) : (
            <Badge variant="destructive" className="shrink-0">
              Sold Out
            </Badge>
          )}
        </div>
        <CardDescription className="space-y-1 pt-1">
          <span className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span>{event.venue}</span>
          </span>
          <span className="flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 shrink-0" />
            <span>{formatEventDate(event.startsAt)}</span>
          </span>
        </CardDescription>
      </CardHeader>

      <CardContent className="flex-1 space-y-4">
        {event.description && (
          <p className="text-sm text-muted-foreground">{event.description}</p>
        )}

        {tiers.length > 0 && (
          <div className="grid grid-cols-3 gap-2">
            {tiers.map((tier) => (
              <div
                key={tier.id}
                className="rounded-lg border bg-muted/40 p-2.5 text-center"
              >
                <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  {tier.code === "FRONT_ROW" ? "Front Row" : tier.code}
                </div>
                <div className="mt-0.5 text-sm font-semibold">
                  {formatCurrencyUsd(tier.priceCents)}
                </div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">
                  {tier.availableQuantity} avail
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>

      <CardFooter className="flex items-center justify-between border-t pt-4">
        <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Ticket className="h-4 w-4" />
          {lowestPriceCents !== null ? (
            <span>
              From{" "}
              <strong className="font-semibold text-foreground">
                {formatCurrencyUsd(lowestPriceCents)}
              </strong>{" "}
              USD
            </span>
          ) : (
            <span>View tiers</span>
          )}
        </div>

        <Button size="lg">
          <Link
            href={`/events/${event.id}`}
            className="flex flex-row gap-1 items-center"
          >
            Select Tickets
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
