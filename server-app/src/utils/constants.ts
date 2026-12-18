export const TIER_CODES = {
  VIP: "VIP",
  FRONT_ROW: "FRONT_ROW",
  GA: "GA",
} as const;

export type TierCode = (typeof TIER_CODES)[keyof typeof TIER_CODES];
export const TIER_CODE_VALUES = [
  TIER_CODES.VIP,
  TIER_CODES.FRONT_ROW,
  TIER_CODES.GA,
] as const;

export const BOOKING_STATUSES = {
  PENDING: "PENDING",
  PAYMENT_PROCESSING: "PAYMENT_PROCESSING",
  CONFIRMED: "CONFIRMED",
  FAILED: "FAILED",
  CANCELLED: "CANCELLED",
  EXPIRED: "EXPIRED",
  REFUND_REQUIRED: "REFUND_REQUIRED",
} as const;

export type BookingStatus =
  (typeof BOOKING_STATUSES)[keyof typeof BOOKING_STATUSES];
export const BOOKING_STATUS_VALUES = [
  BOOKING_STATUSES.PENDING,
  BOOKING_STATUSES.PAYMENT_PROCESSING,
  BOOKING_STATUSES.CONFIRMED,
  BOOKING_STATUSES.FAILED,
  BOOKING_STATUSES.CANCELLED,
  BOOKING_STATUSES.EXPIRED,
  BOOKING_STATUSES.REFUND_REQUIRED,
] as const;

export const PAYMENT_STATUSES = {
  APPROVED: "APPROVED",
  DECLINED: "DECLINED",
} as const;

export type PaymentStatus =
  (typeof PAYMENT_STATUSES)[keyof typeof PAYMENT_STATUSES];
export const PAYMENT_STATUS_VALUES = [
  PAYMENT_STATUSES.APPROVED,
  PAYMENT_STATUSES.DECLINED,
] as const;

export const PAYMENT_OUTCOMES = {
  SUCCESS: "success",
  FAILURE: "failure",
} as const;

export type PaymentOutcome =
  (typeof PAYMENT_OUTCOMES)[keyof typeof PAYMENT_OUTCOMES];
export const PAYMENT_OUTCOME_VALUES = [
  PAYMENT_OUTCOMES.SUCCESS,
  PAYMENT_OUTCOMES.FAILURE,
] as const;

const tierCodeSet = new Set<string>(TIER_CODE_VALUES);
const bookingStatusSet = new Set<string>(BOOKING_STATUS_VALUES);
const paymentStatusSet = new Set<string>(PAYMENT_STATUS_VALUES);

export function assertTierCode(value: string): TierCode {
  if (!tierCodeSet.has(value)) {
    throw new Error(`Invalid tier code stored in database: "${value}"`);
  }
  return value as TierCode;
}

export function assertBookingStatus(value: string): BookingStatus {
  if (!bookingStatusSet.has(value)) {
    throw new Error(`Invalid booking status stored in database: "${value}"`);
  }
  return value as BookingStatus;
}

export function assertPaymentStatus(value: string): PaymentStatus {
  if (!paymentStatusSet.has(value)) {
    throw new Error(`Invalid payment status stored in database: "${value}"`);
  }
  return value as PaymentStatus;
}
