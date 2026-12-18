"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  MapPin,
  RefreshCw,
} from "lucide-react";
import { ReserveDialog } from "@/components/ReserveDialog";
import { TierSelector } from "@/components/TierSelector";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchEventTiers, MAX_TICKETS_PER_TIER } from "@/lib/api";
import { formatCurrencyUsd, formatEventDate } from "@/lib/format";
import type { BookingDto, EventDto, TicketTierDto } from "@/types/api";

export function EventDetailView({ eventId }: { eventId: string }) {
  const router = useRouter();
  const [event, setEvent] = useState<EventDto | null>(null);
  const [tiers, setTiers] = useState<TicketTierDto[]>([]);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reserveOpen, setReserveOpen] = useState(false);
  const [reserveSession, setReserveSession] = useState(0);

  const applyTiers = useCallback(
    (data: { event: EventDto; tiers: TicketTierDto[] }) => {
      setEvent(data.event);
      setTiers(data.tiers);
      setQuantities((prev) => {
        const next: Record<string, number> = {};
        for (const tier of data.tiers) {
          const capped = Math.min(
            prev[tier.id] ?? 0,
            tier.availableQuantity,
            MAX_TICKETS_PER_TIER,
          );
          if (capped > 0) next[tier.id] = capped;
        }
        return next;
      });
    },
    [],
  );

  const refreshTiers = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      const data = await fetchEventTiers(eventId);
      applyTiers(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load concert tiers.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [eventId, applyTiers]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const data = await fetchEventTiers(eventId);
        if (!active) return;
        applyTiers(data);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load concert tiers.",
        );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [eventId, applyTiers]);

  function handleChangeQuantity(tierId: string, nextQty: number) {
    setQuantities((prev) => {
      const next = { ...prev };
      if (nextQty <= 0) delete next[tierId];
      else next[tierId] = nextQty;
      return next;
    });
  }

  function openReserveDialog() {
    setReserveSession((n) => n + 1);
    setReserveOpen(true);
  }

  const selectedLines = useMemo(
    () =>
      tiers
        .filter((tier) => (quantities[tier.id] ?? 0) > 0)
        .map((tier) => ({ tier, quantity: quantities[tier.id]! })),
    [tiers, quantities],
  );

  const totalTickets = useMemo(
    () => selectedLines.reduce((sum, line) => sum + line.quantity, 0),
    [selectedLines],
  );

  const totalCents = useMemo(
    () =>
      selectedLines.reduce(
        (sum, line) => sum + line.tier.priceCents * line.quantity,
        0,
      ),
    [selectedLines],
  );

  function handleReserved(booking: BookingDto) {
    setQuantities({});
    router.push(`/bookings/${booking.id}`);
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-36" />
        <Skeleton className="h-24 w-full" />
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
          <Skeleton className="h-60 w-full" />
        </div>
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm">
          <Link href="/" className="flex flex-row gap-1 items-center">
            <ArrowLeft className="h-4 w-4" />
            Back to Events
          </Link>
        </Button>

        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Unable to load event</AlertTitle>
          <AlertDescription>{error ?? "Event not found."}</AlertDescription>
        </Alert>

        <Button variant="outline" onClick={() => void refreshTiers()}>
          <RefreshCw className="h-4 w-4" />
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm">
          <Link href="/" className="flex flex-row gap-1 items-center">
            <ArrowLeft className="h-4 w-4" />
            Back to Events
          </Link>
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={refreshing}
          onClick={() => void refreshTiers()}
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
          />
          Refresh Availability
        </Button>
      </div>

      <div className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {event.name}
        </h1>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-4 w-4" />
            {event.venue}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-4 w-4" />
            {formatEventDate(event.startsAt)}
          </span>
        </div>
        {event.description && (
          <p className="max-w-2xl text-sm text-muted-foreground">
            {event.description}
          </p>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Available Ticket Tiers (USD)
          </h2>
          <TierSelector
            tiers={tiers}
            quantities={quantities}
            onChangeQuantity={handleChangeQuantity}
            disabled={refreshing}
          />
        </div>

        <div className="lg:sticky lg:top-24 lg:self-start">
          <Card>
            <CardHeader>
              <CardTitle>Order Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {selectedLines.length === 0 ? (
                <p className="text-muted-foreground">
                  Select 1 or more tickets from any tier to place a 5-minute
                  hold.
                </p>
              ) : (
                <>
                  <div className="space-y-2">
                    {selectedLines.map(({ tier, quantity }) => (
                      <div key={tier.id} className="flex justify-between gap-2">
                        <span>
                          {quantity} × {tier.name}
                        </span>
                        <span className="font-medium tabular-nums">
                          {formatCurrencyUsd(tier.priceCents * quantity)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <Separator />
                  <div className="flex justify-between text-base font-semibold">
                    <span>Total ({totalTickets})</span>
                    <span className="tabular-nums">
                      {formatCurrencyUsd(totalCents)} USD
                    </span>
                  </div>
                </>
              )}
            </CardContent>
            <CardFooter className="flex-col gap-2">
              <Button
                className="w-full"
                size="lg"
                disabled={selectedLines.length === 0 || refreshing}
                onClick={openReserveDialog}
              >
                Continue to Reserve
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                Reserves atomically with zero double-booking. Prices shown in
                USD.
              </p>
            </CardFooter>
          </Card>
        </div>
      </div>

      <ReserveDialog
        key={reserveSession}
        open={reserveOpen}
        onOpenChange={setReserveOpen}
        eventId={event.id}
        eventName={event.name}
        selectedLines={selectedLines}
        totalCents={totalCents}
        onReserved={handleReserved}
        onInventoryConflict={() => void refreshTiers()}
      />
    </div>
  );
}
