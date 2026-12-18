"use client";

import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Loader2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { ApiError, payBooking } from "@/lib/api";
import { formatCurrencyUsd, generateIdempotencyKey } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { BookingDto, PaymentOutcome } from "@/types/api";

interface PaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  booking: BookingDto;
  onSettled: (updatedBooking?: BookingDto) => void;
}

export function PaymentDialog({
  open,
  onOpenChange,
  booking,
  onSettled,
}: PaymentDialogProps) {
  const [outcome, setOutcome] = useState<PaymentOutcome>("success");
  const [delayMs, setDelayMs] = useState("0");
  // Fresh key distinct from POST /bookings (parent passes a new `key` per open)
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    generateIdempotencyKey("pay"),
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function handleOutcomeChange(next: PaymentOutcome) {
    setOutcome(next);
    setErrorMessage(null);
    setIdempotencyKey(generateIdempotencyKey("pay"));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    const parsedDelay = Number(delayMs || "0");
    if (
      !Number.isInteger(parsedDelay) ||
      parsedDelay < 0 ||
      parsedDelay > 5000
    ) {
      setErrorMessage(
        "Simulated delay must be a whole number from 0 to 5000 ms.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const result = await payBooking(
        booking.id,
        {
          simulateOutcome: outcome,
          simulateDelayMs: parsedDelay,
        },
        idempotencyKey,
      );

      toast.success(
        result.replayed
          ? "Booking was already confirmed (idempotent replay)."
          : "Payment approved — your tickets are confirmed!",
      );
      onOpenChange(false);
      onSettled(result.data.booking);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.isNetworkError) {
          setErrorMessage(
            `${err.message} Retry reuses the same payment Idempotency-Key so you won't be charged twice.`,
          );
          return;
        }

        if (err.status === 402) {
          toast.error("Payment declined — held tickets were released.");
          onOpenChange(false);
          onSettled(err.body?.booking);
          return;
        }

        if (err.code === "REFUND_REQUIRED") {
          toast.warning("Hold expired during payment — refund flagged.");
          onOpenChange(false);
          onSettled(err.body?.booking);
          return;
        }

        if (err.status === 410) {
          toast.error("Hold expired before payment started.");
          onOpenChange(false);
          onSettled(err.body?.booking);
          return;
        }

        if (err.status === 422) {
          setIdempotencyKey(generateIdempotencyKey("pay"));
        }

        setErrorMessage(err.message);
        if (err.body?.booking) {
          onSettled(err.body.booking);
        }
      } else {
        setErrorMessage("Unexpected payment error.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !submitting && onOpenChange(next)}
    >
      <DialogContent className="w-[calc(100%-2rem)] max-h-[90dvh] overflow-y-auto overflow-x-hidden p-6 sm:max-w-xl">
        <DialogHeader className="min-w-0 pr-6">
          <DialogTitle className="flex items-center gap-2">
            <CreditCard className="h-5 w-5 shrink-0" />
            <span>Simulated Payment</span>
          </DialogTitle>
          <DialogDescription className="wrap-break-word">
            No real card is charged. Calls{" "}
            <code className="break-all rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
              POST /api/v1/paymentbookings/:id/pay
            </code>{" "}
            with a new idempotency key.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="min-w-0 space-y-4">
          <div className="rounded-lg border bg-muted/40 p-3.5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-muted-foreground">Booking ID</span>
              <span className="break-all font-mono text-xs">
                {booking.id.slice(0, 8)}…
              </span>
            </div>
            <Separator className="my-2.5" />
            <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
              <span>Amount Due (USD)</span>
              <span className="tabular-nums">
                {formatCurrencyUsd(booking.totalCents)}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Simulate Payment Outcome</Label>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleOutcomeChange("success")}
                className={cn(
                  "flex min-w-0 cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 py-3 text-center text-sm font-medium transition-colors",
                  outcome === "success"
                    ? "border-emerald-500 bg-emerald-50 text-emerald-800 ring-1 ring-emerald-500/30"
                    : "hover:bg-accent",
                )}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Approve (Success)</span>
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => handleOutcomeChange("failure")}
                className={cn(
                  "flex min-w-0 cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 py-3 text-center text-sm font-medium transition-colors",
                  outcome === "failure"
                    ? "border-red-500 bg-red-50 text-red-800 ring-1 ring-red-500/30"
                    : "hover:bg-accent",
                )}
              >
                <XCircle className="h-4 w-4 shrink-0" />
                <span>Decline (Failure)</span>
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sim-delay">
              Simulated Gateway Delay (ms, optional)
            </Label>
            <Input
              id="sim-delay"
              type="number"
              min={0}
              max={5000}
              step={100}
              value={delayMs}
              onChange={(e) => setDelayMs(e.target.value)}
              disabled={submitting}
            />
            <p className="text-xs leading-relaxed text-muted-foreground">
              Add delay (e.g. 2000) to observe{" "}
              <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">
                PAYMENT_PROCESSING
              </code>{" "}
              lease locking.
            </p>
          </div>

          {errorMessage && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Payment error</AlertTitle>
              <AlertDescription className="wrap-break-word">
                {errorMessage}
              </AlertDescription>
            </Alert>
          )}

          <div className="min-w-0 rounded-md border bg-muted/30 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground">
              Payment Idempotency-Key:{" "}
            </span>
            <span className="break-all font-mono">{idempotencyKey}</span>
          </div>

          <DialogFooter className="pt-1">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
            >
              Back
            </Button>
            <Button
              type="submit"
              variant={outcome === "failure" ? "destructive" : "default"}
              disabled={submitting}
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {outcome === "success"
                ? `Pay ${formatCurrencyUsd(booking.totalCents)}`
                : "Simulate Decline"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
