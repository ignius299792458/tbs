# TBS Ticket Booking Client (`tbs-client`)

Frontend **Next.js** web application for the TBS Ticket Booking System, running on **`:3000`** and consuming the backend API (`tbs-api`) on **`:3333`**.

> For API details, see [`../tbs-api/Readme.md`](../tbs-api/Readme.md). For concurrency and architecture intent, see the root `README.md`.

## User Flow

1. **Browse Events:** Loads events, ticket tiers, and available seat counts from `GET /api/v1/events`.
2. **Reserve Tickets:** Submits `POST /api/v1/bookings` with an `Idempotency-Key` (`res-*`). On success (`201 PENDING`), a **5-minute payment countdown timer** starts.
3. **Pay:** Submits `POST /api/v1/paymentbookings/:id/pay` using a **new** `Idempotency-Key` (`pay-*`) before the hold timer expires.
4. **Lookup or Cancel:** Fetches booking/payment status (`GET /api/v1/bookings`) or releases an unpaid `PENDING` hold (`DELETE /api/v1/bookings`).

## API Integration Summary

| User Action           | Request to `tbs-api` (`:3333`)                                    | Client Handling                                                                                            |
| :-------------------- | :---------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------- |
| Browse catalog        | `GET /api/v1/events`                                              | Display events, tiers, and live available counts                                                           |
| Reserve seats         | `POST /api/v1/bookings` + `Idempotency-Key: res-*`                | Start 5-minute countdown on `201`; show sold-out / retry message on `409 INSUFFICIENT_INVENTORY`           |
| Complete payment      | `POST /api/v1/paymentbookings/:id/pay` + `Idempotency-Key: pay-*` | Disable button while in flight; handle `200 CONFIRMED`, `409 IN_PROGRESS`, `FAILED`, and `REFUND_REQUIRED` |
| View / Cancel booking | `GET` / `DELETE /api/v1/bookings` _(verify exact `:id` path)_     | Show current status and payment history; refresh availability after cancel                                 |

## Reliability & UX Safeguards

- **Unique idempotency keys per intent:** Generates a `res-*` key per reservation attempt and a separate `pay-*` key per payment attempt so network retries never create duplicate holds or double charges.
- **5-minute hold countdown:** Keeps users aware of the remaining payment window before the server's 15-second expiration reaper releases unpaid seats.
- **Conflict & double-click handling:** Gracefully surfaces `409` responses (last seat claimed by another user or payment already processing) and `422` payload-mismatch errors without breaking UI state.

## Local Setup

1. **Install dependencies** inside `tbs-client/`:
   ```bash
   cd tbs-client
   npm install
   ```
2. **Configure environment variables:** Copy `.env.example` (or `.env.local.example`) to `.env.local` and point the API base URL to `http://localhost:3333` _(verify the exact variable name in your codebase)_.
3. **Start the development server** _(replace with the exact script from `package.json` if different)_:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` in your browser while `tbs-api` is running on `:3333`.
