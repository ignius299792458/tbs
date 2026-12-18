"use client";

import { useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ApiError, cancelBooking } from "@/lib/api";
import type { BookingDto } from "@/types/api";

interface CancelBookingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookingId: string;
  onCancelled: (booking: BookingDto) => void;
}

export function CancelBookingDialog({
  open,
  onOpenChange,
  bookingId,
  onCancelled,
}: CancelBookingDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleConfirm() {
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const updated = await cancelBooking(bookingId);
      toast.success("Hold cancelled and tickets returned to availability.");
      onOpenChange(false);
      onCancelled(updated);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
        if (err.body?.booking) {
          onCancelled(err.body.booking);
        }
      } else {
        setErrorMessage("Could not cancel this booking.");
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
        <DialogHeader>
          <DialogTitle>Release Ticket Hold?</DialogTitle>
          <DialogDescription>
            This cancels your pending reservation and immediately restores the
            tickets back to inventory.
          </DialogDescription>
        </DialogHeader>

        {errorMessage && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={submitting}
            onClick={() => onOpenChange(false)}
          >
            Keep Hold
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={submitting}
            onClick={() => void handleConfirm()}
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Yes, Release Hold
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
