"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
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
import { ApiError, createBooking } from "@/lib/api";
import { formatCurrencyUsd, generateIdempotencyKey } from "@/lib/format";
import { validateContactFields } from "@/lib/validation";
import type { BookingDto, TicketTierDto } from "@/types/api";

interface SelectedLine {
  tier: TicketTierDto;
  quantity: number;
}

interface ReserveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  eventName: string;
  selectedLines: SelectedLine[];
  totalCents: number;
  onReserved: (booking: BookingDto) => void;
  onInventoryConflict: () => void;
}

export function ReserveDialog({
  open,
  onOpenChange,
  eventId,
  eventName,
  selectedLines,
  totalCents,
  onReserved,
  onInventoryConflict,
}: ReserveDialogProps) {
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    generateIdempotencyKey("res"),
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isRetryableNetworkError, setIsRetryableNetworkError] = useState(false);

  function handleFieldChange(field: "email" | "phone", value: string) {
    if (field === "email") setEmail(value);
    else setPhone(value);

    if (errorMessage) setErrorMessage(null);
    if (!isRetryableNetworkError) {
      setIdempotencyKey(generateIdempotencyKey("res"));
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    const validated = validateContactFields({ email, phone });
    if (validated.error) {
      setErrorMessage(validated.error);
      return;
    }

    if (selectedLines.length === 0) {
      setErrorMessage("Select at least one ticket before reserving.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await createBooking(
        {
          eventId,
          contactEmail: validated.contactEmail,
          contactPhone: validated.contactPhone,
          items: selectedLines.map((line) => ({
            tierId: line.tier.id,
            quantity: line.quantity,
          })),
        },
        idempotencyKey,
      );

      setIsRetryableNetworkError(false);
      toast.success(
        result.replayed
          ? "Hold already existed (idempotent replay)."
          : "Tickets held for 5 minutes! Complete payment to confirm.",
      );
      onOpenChange(false);
      onReserved(result.data.booking);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.isNetworkError) {
          // Keep the EXACT same key so retrying after network drop is safe
          setIsRetryableNetworkError(true);
          setErrorMessage(
            `${err.message} Retry safely reuses the same Idempotency-Key.`,
          );
          return;
        }

        setIsRetryableNetworkError(false);

        if (err.status === 409 && err.code === "INSUFFICIENT_INVENTORY") {
          const avail = err.body?.availableQuantity;
          setErrorMessage(
            avail !== undefined
              ? `Only ${avail} ticket(s) left. Live availability has been refreshed.`
              : err.message,
          );
          onInventoryConflict();
          setIdempotencyKey(generateIdempotencyKey("res"));
          return;
        }

        if (err.status === 422) {
          setIdempotencyKey(generateIdempotencyKey("res"));
        }

        setErrorMessage(err.message);
      } else {
        setErrorMessage("Unexpected error while reserving tickets.");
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
      <DialogContent className="w-[calc(100%-2rem)] max-h-[90dvh] overflow-y-auto overflow-x-hidden p-6 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Reserve Tickets</DialogTitle>
          <DialogDescription>
            Hold your seats for 5 minutes for{" "}
            <strong className="text-foreground">{eventName}</strong>. No account
            needed — enter an email or phone number for booking lookup.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 -mx-2">
          <div className="rounded-lg border bg-muted/40 p-3 text-sm">
            <div className="space-y-1.5">
              {selectedLines.map(({ tier, quantity }) => (
                <div key={tier.id} className="flex justify-between">
                  <span>
                    {quantity} × {tier.name}
                  </span>
                  <span className="font-medium tabular-nums">
                    {formatCurrencyUsd(tier.priceCents * quantity)}
                  </span>
                </div>
              ))}
            </div>
            <Separator className="my-2.5" />
            <div className="flex justify-between font-semibold">
              <span>Total (USD)</span>
              <span className="tabular-nums">
                {formatCurrencyUsd(totalCents)}
              </span>
            </div>
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="reserve-email">Email Address</Label>
              <Input
                id="reserve-email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => handleFieldChange("email", e.target.value)}
                disabled={submitting}
                autoComplete="email"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reserve-phone">Phone Number</Label>
              <Input
                id="reserve-phone"
                type="tel"
                placeholder="+1 555 234 5678"
                value={phone}
                onChange={(e) => handleFieldChange("phone", e.target.value)}
                disabled={submitting}
                autoComplete="tel"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Provide at least one contact method (email or phone).
            </p>
          </div>

          {errorMessage && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Could not reserve tickets</AlertTitle>
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          )}

          <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/30 px-2.5 py-1.5 text-[11px] text-muted-foreground">
            <span className="truncate font-mono">Key: {idempotencyKey}</span>
            <button
              type="button"
              onClick={() => setIdempotencyKey(generateIdempotencyKey("res"))}
              disabled={submitting}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 hover:text-foreground"
              title="Generate a new Idempotency-Key"
            >
              <RefreshCw className="h-3 w-3" />
              New
            </button>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isRetryableNetworkError ? "Retry Hold Safely" : "Hold Tickets"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
