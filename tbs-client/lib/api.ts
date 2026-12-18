import type {
  ApiErrorBody,
  BookingDto,
  CreateBookingPayload,
  EventDto,
  HealthDto,
  PayBookingPayload,
  PayBookingSuccessBody,
  PaymentDto,
  TicketTierDto,
} from "@/types/api";

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3333"
).replace(/\/+$/, "");

export const MAX_TICKETS_PER_TIER = Number(
  process.env.NEXT_PUBLIC_MAX_TICKETS_PER_TIER ?? "10",
);

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly body?: ApiErrorBody;
  public readonly isNetworkError: boolean;

  constructor(options: {
    status: number;
    code: string;
    message: string;
    body?: ApiErrorBody;
    isNetworkError?: boolean;
  }) {
    super(options.message);
    this.name = "ApiError";
    this.status = options.status;
    this.code = options.code;
    this.body = options.body;
    this.isNetworkError = Boolean(options.isNetworkError);
  }
}

export interface ApiResult<T> {
  data: T;
  status: number;
  replayed: boolean;
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {},
): Promise<ApiResult<T>> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    console.log(`API: ${API_BASE_URL}${path} calling...`);
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
      cache:
        init.method === undefined || init.method === "GET"
          ? "no-store"
          : undefined,
    });
  } catch {
    throw new ApiError({
      status: 0,
      code: "NETWORK_ERROR",
      message: `Unable to reach the booking server at ${API_BASE_URL}. Make sure the API is running.`,
      isNetworkError: true,
    });
  }

  const replayed = response.headers.get("Idempotency-Replayed") === "true";
  const text = await response.text();
  let parsed: unknown = null;

  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errorBody =
      parsed && typeof parsed === "object"
        ? (parsed as ApiErrorBody)
        : undefined;

    throw new ApiError({
      status: response.status,
      code: errorBody?.code ?? `HTTP_${response.status}`,
      message:
        errorBody?.error ?? `Request failed with status ${response.status}`,
      body: errorBody,
    });
  }

  return {
    data: parsed as T,
    status: response.status,
    replayed,
  };
}

export async function fetchHealth(): Promise<HealthDto> {
  const res = await requestJson<HealthDto>("/health");
  return res.data;
}

export async function fetchEvents(): Promise<EventDto[]> {
  const res = await requestJson<{ events: EventDto[] }>("/api/v1/events");
  return res.data.events;
}

export async function fetchEventTiers(eventId: string): Promise<{
  event: EventDto;
  tiers: TicketTierDto[];
}> {
  const res = await requestJson<{ event: EventDto; tiers: TicketTierDto[] }>(
    `/api/v1/events/${encodeURIComponent(eventId)}/tiers`,
  );
  return res.data;
}

export function createBooking(
  payload: CreateBookingPayload,
  idempotencyKey: string,
): Promise<ApiResult<{ booking: BookingDto }>> {
  return requestJson<{ booking: BookingDto }>("/api/v1/bookings", {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(payload),
  });
}

export async function fetchBookingById(bookingId: string): Promise<BookingDto> {
  const res = await requestJson<{ booking: BookingDto }>(
    `/api/v1/bookings/${encodeURIComponent(bookingId)}`,
  );
  return res.data.booking;
}

export async function lookupBookingsByContact(query: {
  email?: string;
  phone?: string;
}): Promise<BookingDto[]> {
  const params = new URLSearchParams();
  if (query.email) params.set("email", query.email);
  if (query.phone) params.set("phone", query.phone);

  const res = await requestJson<{ bookings: BookingDto[] }>(
    `/api/v1/bookings?${params.toString()}`,
  );
  return res.data.bookings;
}

export async function cancelBooking(bookingId: string): Promise<BookingDto> {
  const res = await requestJson<{ booking: BookingDto }>(
    `/api/v1/bookings/${encodeURIComponent(bookingId)}`,
    { method: "DELETE" },
  );
  return res.data.booking;
}

// Wired to your renamed POST /api/v1/paymentbookings/:id/pay endpoint
export function payBooking(
  bookingId: string,
  payload: PayBookingPayload,
  idempotencyKey: string,
): Promise<ApiResult<PayBookingSuccessBody>> {
  return requestJson<PayBookingSuccessBody>(
    `/api/v1/paymentbookings/${encodeURIComponent(bookingId)}/pay`,
    {
      method: "POST",
      headers: { "Idempotency-Key": idempotencyKey },
      body: JSON.stringify(payload),
    },
  );
}

export async function fetchPaymentsByBooking(
  bookingId: string,
): Promise<PaymentDto[]> {
  const res = await requestJson<{ payments: PaymentDto[] }>(
    `/api/v1/payments/bookings/${encodeURIComponent(bookingId)}`,
  );
  return res.data.payments;
}
