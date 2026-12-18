export type TierCode = "VIP" | "FRONT_ROW" | "GA";

export type BookingStatus =
  | "PENDING"
  | "PAYMENT_PROCESSING"
  | "CONFIRMED"
  | "FAILED"
  | "CANCELLED"
  | "EXPIRED"
  | "REFUND_REQUIRED";

export type PaymentStatus = "APPROVED" | "DECLINED";
export type PaymentOutcome = "success" | "failure";

export interface HealthDto {
  status: "ok" | "degraded";
  db: "connected" | "disconnected";
  timestamp: string;
}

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

export interface BookingItemDto {
  tierId: string;
  tierCode: TierCode;
  tierName: string;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
}

export interface BookingDto {
  id: string;
  eventId: string;
  contactEmail: string | null;
  contactPhone: string | null;
  status: BookingStatus;
  totalCents: number;
  totalUsd: string;
  currency: string;
  paymentRef: string | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: BookingItemDto[];
}

export interface PaymentDto {
  id: string;
  bookingId: string;
  paymentRef: string;
  amountCents: number;
  amountUsd: string;
  currency: string;
  status: PaymentStatus;
  failureReason: string | null;
  createdAt: string;
}

export interface CreateBookingPayload {
  eventId: string;
  contactEmail?: string;
  contactPhone?: string;
  items: Array<{
    tierId: string;
    quantity: number;
  }>;
}

export interface PayBookingPayload {
  simulateOutcome: PaymentOutcome;
  simulateDelayMs?: number;
}

export interface PayBookingSuccessBody {
  booking: BookingDto;
  payment?: PaymentDto;
}

export interface ApiErrorBody {
  code?: string;
  error?: string;
  details?: unknown;
  tierId?: string;
  availableQuantity?: number;
  requestedQuantity?: number;
  booking?: BookingDto;
  payment?: PaymentDto;
}
