import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { BookingStatus, PaymentStatus, TierCode } from "@/types/api";

const BOOKING_STATUS_CONFIG: Record<
  BookingStatus,
  {
    label: string;
    variant: "default" | "secondary" | "destructive" | "outline";
    className?: string;
  }
> = {
  PENDING: {
    label: "Pending Hold",
    variant: "outline",
    className: "border-amber-200 bg-amber-50 text-amber-800",
  },
  PAYMENT_PROCESSING: {
    label: "Processing Payment",
    variant: "outline",
    className: "border-blue-200 bg-blue-50 text-blue-700",
  },
  CONFIRMED: {
    label: "Confirmed",
    variant: "outline",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  FAILED: { label: "Payment Failed", variant: "destructive" },
  CANCELLED: { label: "Cancelled", variant: "secondary" },
  EXPIRED: { label: "Expired", variant: "secondary" },
  REFUND_REQUIRED: { label: "Refund Required", variant: "destructive" },
};

const PAYMENT_STATUS_CONFIG: Record<
  PaymentStatus,
  { label: string; variant: "outline" | "destructive"; className?: string }
> = {
  APPROVED: {
    label: "Approved",
    variant: "outline",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  DECLINED: { label: "Declined", variant: "destructive" },
};

const TIER_CODE_LABELS: Record<TierCode, string> = {
  VIP: "VIP",
  FRONT_ROW: "Front Row",
  GA: "GA",
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  const cfg = BOOKING_STATUS_CONFIG[status] ?? {
    label: status,
    variant: "outline" as const,
  };
  return (
    <Badge variant={cfg.variant} className={cn(cfg.className)}>
      {cfg.label}
    </Badge>
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const cfg = PAYMENT_STATUS_CONFIG[status] ?? {
    label: status,
    variant: "outline" as const,
  };
  return (
    <Badge variant={cfg.variant} className={cn(cfg.className)}>
      {cfg.label}
    </Badge>
  );
}

export function TierBadge({ code }: { code: TierCode }) {
  if (code === "VIP") return <Badge variant="default">VIP</Badge>;
  if (code === "FRONT_ROW") {
    return (
      <Badge
        variant="outline"
        className="border-blue-200 bg-blue-50 text-blue-700"
      >
        Front Row
      </Badge>
    );
  }
  return <Badge variant="secondary">{TIER_CODE_LABELS[code] ?? code}</Badge>;
}
