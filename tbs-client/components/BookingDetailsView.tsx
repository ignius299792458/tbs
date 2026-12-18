"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  CreditCard,
  Mail,
  Phone,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { CancelBookingDialog } from "@/components/CancelBookingDialog";
import { PaymentDialog } from "@/components/PaymentDialog";
import {
  BookingStatusBadge,
  PaymentStatusBadge,
  TierBadge,
} from "@/components/StatusBadge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { useCountdown } from "@/hooks/useCountdown";
import {
  fetchBookingById,
  fetchEventTiers,
  fetchPaymentsByBooking,
} from "@/lib/api";
import { formatCurrencyUsd, formatEventDate } from "@/lib/format";
import type { BookingDto, EventDto, PaymentDto } from "@/types/api";

export function BookingDetailsView({ bookingId }: { bookingId: string }) {
  const [booking, setBooking] = useState<BookingDto | null>(null);
  const [event, setEvent] = useState<EventDto | null>(null);
  const [payments, setPayments] = useState<PaymentDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [paySession, setPaySession] = useState(0);
  const [cancelOpen, setCancelOpen] = useState(false);

  const loadSnapshot = useCallback(async () => {
    const [bookingData, paymentData] = await Promise.all([
      fetchBookingById(bookingId),
      fetchPaymentsByBooking(bookingId).catch(() => [] as PaymentDto[]),
    ]);

    let eventData: EventDto | null = null;
    try {
      const res = await fetchEventTiers(bookingData.eventId);
      eventData = res.event;
    } catch {
      // Supplemental metadata only
    }

    return { bookingData, paymentData, eventData };
  }, [bookingId]);

  const refreshBooking = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      const snap = await loadSnapshot();
      setBooking(snap.bookingData);
      setPayments(snap.paymentData);
      if (snap.eventData) setEvent(snap.eventData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load booking.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [loadSnapshot]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const snap = await loadSnapshot();
        if (!active) return;
        setBooking(snap.bookingData);
        setPayments(snap.paymentData);
        if (snap.eventData) setEvent(snap.eventData);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load booking.",
        );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadSnapshot]);

  const countdown = useCountdown(
    booking?.expiresAt ?? null,
    booking?.status === "PENDING",
  );

  // Auto-poll when timer hits 00:00 (reaper) or while PAYMENT_PROCESSING settles
  useEffect(() => {
    if (!booking) return;

    const shouldPollExpiry =
      booking.status === "PENDING" && countdown.ready && countdown.isExpired;
    const shouldPollProcessing = booking.status === "PAYMENT_PROCESSING";

    if (!shouldPollExpiry && !shouldPollProcessing) return;

    const interval = window.setInterval(
      () => void refreshBooking(),
      shouldPollProcessing ? 3000 : 5000,
    );
    return () => window.clearInterval(interval);
  }, [booking, countdown.isExpired, countdown.ready, refreshBooking]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm">
          <Link href="/bookings" className="flex flex-row gap-1 items-center">
            <ArrowLeft className="h-4 w-4" />
            Back to Booking Lookup
          </Link>
        </Button>

        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Booking unavailable</AlertTitle>
          <AlertDescription>{error ?? "Booking not found."}</AlertDescription>
        </Alert>

        <Button variant="outline" onClick={() => void refreshBooking()}>
          <RefreshCw className="h-4 w-4" />
          Retry
        </Button>
      </div>
    );
  }

  const canPayOrCancel =
    booking.status === "PENDING" && (!countdown.ready || !countdown.isExpired);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 ">
        <Button variant="ghost" size="sm">
          <Link
            href={event ? `/events/${event.id}` : "/"}
            className="flex flex-row gap-1 items-center"
          >
            <ArrowLeft className="h-4 w-4" />
            {event ? "Back to Event" : "Events"}
          </Link>
        </Button>

        <Button
          variant="outline"
          size="sm"
          disabled={refreshing}
          onClick={() => void refreshBooking()}
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
          />
          Refresh Status
        </Button>
      </div>

      {booking.status === "PENDING" && (
        <Alert
          variant={
            countdown.isExpired || countdown.isUrgent
              ? "destructive"
              : "default"
          }
          className={
            countdown.isExpired || countdown.isUrgent
              ? undefined
              : "border-amber-200 bg-amber-50 text-amber-900 [&>svg]:text-amber-600"
          }
        >
          <Clock className="h-4 w-4" />
          <AlertTitle>
            {countdown.isExpired
              ? "Hold expired — releasing tickets"
              : `Complete payment within ${countdown.formatted}`}
          </AlertTitle>
          <AlertDescription>
            {countdown.isExpired
              ? "Waiting for the background reaper to mark this hold EXPIRED and return tickets."
              : "Your tickets are atomically locked until the timer expires."}
          </AlertDescription>
        </Alert>
      )}

      {booking.status === "CONFIRMED" && (
        <Alert className="border-emerald-200 bg-emerald-50 text-emerald-900 [&>svg]:text-emerald-600">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Booking confirmed</AlertTitle>
          <AlertDescription>
            Your tickets are secured. Look up this booking anytime by email,
            phone, or booking ID.
          </AlertDescription>
        </Alert>
      )}

      {booking.status === "REFUND_REQUIRED" && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>
            Hold expired during payment — refund triggered
          </AlertTitle>
          <AlertDescription>
            Payment completed after the lease expired and tickets were already
            released. Automatic refund queued to prevent overselling.
          </AlertDescription>
        </Alert>
      )}

      {booking.status === "FAILED" && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Payment declined</AlertTitle>
          <AlertDescription>
            Held tickets have been released back to inventory.
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>{event?.name ?? "Concert Reservation"}</CardTitle>
              <BookingStatusBadge status={booking.status} />
            </div>
            <CardDescription className="space-y-1">
              {event && (
                <span className="block">
                  {event.venue} · {formatEventDate(event.startsAt)}
                </span>
              )}
              <span className="block font-mono text-xs">
                Booking ID: {booking.id}
              </span>
            </CardDescription>
          </div>

          {canPayOrCancel && (
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => {
                  setPaySession((n) => n + 1);
                  setPayOpen(true);
                }}
              >
                <CreditCard className="h-4 w-4" />
                Pay {formatCurrencyUsd(booking.totalCents)}
              </Button>
              <Button variant="outline" onClick={() => setCancelOpen(true)}>
                <Trash2 className="h-4 w-4" />
                Cancel Hold
              </Button>
            </div>
          )}
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="flex flex-wrap gap-x-6 gap-y-2 rounded-lg border bg-muted/30 p-3 text-sm">
            {booking.contactEmail && (
              <span className="inline-flex items-center gap-1.5">
                <Mail className="h-4 w-4 text-muted-foreground" />
                {booking.contactEmail}
              </span>
            )}
            {booking.contactPhone && (
              <span className="inline-flex items-center gap-1.5">
                <Phone className="h-4 w-4 text-muted-foreground" />
                {booking.contactPhone}
              </span>
            )}
          </div>

          <div className="space-y-2.5">
            <h3 className="text-sm font-semibold">Tickets</h3>
            <div className="divide-y rounded-lg border">
              {booking.items.map((item) => (
                <div
                  key={item.tierId}
                  className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-medium">
                      {item.quantity} × {item.tierName}
                    </span>
                    <TierBadge code={item.tierCode} />
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="mr-2 text-xs text-muted-foreground">
                      ({formatCurrencyUsd(item.unitPriceCents)} each)
                    </span>
                    <span className="font-semibold">
                      {formatCurrencyUsd(item.lineTotalCents)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-between pt-2 text-base font-semibold">
              <span>Total ({booking.currency})</span>
              <span className="tabular-nums">
                {formatCurrencyUsd(booking.totalCents)}
              </span>
            </div>
          </div>

          <Separator />

          <div className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
            <div>Created: {formatEventDate(booking.createdAt)}</div>
            <div>Last Updated: {formatEventDate(booking.updatedAt)}</div>
            {booking.paymentRef && (
              <div className="font-mono sm:col-span-2">
                Latest Payment Ref: {booking.paymentRef}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Payment History</CardTitle>
          <CardDescription>Payments Receipts List</CardDescription>
        </CardHeader>
        <CardContent>
          {payments.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No payment attempts recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 pr-4">Reference</th>
                    <th className="py-2 pr-4">Amount</th>
                    <th className="py-2 pr-4">Reason</th>
                    <th className="py-2">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {payments.map((payment) => (
                    <tr key={payment.id}>
                      <td className="py-2.5 pr-4">
                        <PaymentStatusBadge status={payment.status} />
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-xs">
                        {payment.paymentRef}
                      </td>
                      <td className="py-2.5 pr-4 font-medium tabular-nums">
                        {formatCurrencyUsd(payment.amountCents)}{" "}
                        {payment.currency}
                      </td>
                      <td className="py-2.5 pr-4 text-muted-foreground">
                        {payment.failureReason ?? "—"}
                      </td>
                      <td className="whitespace-nowrap py-2.5 text-xs text-muted-foreground">
                        {formatEventDate(payment.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <PaymentDialog
        key={paySession}
        open={payOpen}
        onOpenChange={setPayOpen}
        booking={booking}
        onSettled={(updated) => {
          if (updated) setBooking(updated);
          void refreshBooking();
        }}
      />

      <CancelBookingDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        bookingId={booking.id}
        onCancelled={(updated) => {
          setBooking(updated);
          void refreshBooking();
        }}
      />
    </div>
  );
}
