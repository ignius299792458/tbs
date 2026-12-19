# TBS Ticket Booking API (`tbs-api`)

## Core Responsibilities

- Serve events, ticket tiers, and live remaining ticket counts.
- Create timed **5-minute `PENDING` holds** with atomic database stock deduction.
- Process payments safely using a **two-phase payment lease** so external payment calls never hold DB row locks.
- Support booking lookups and guarded cancellations (restocking seats exactly once).
- Run a background **expiration reaper** every **15 seconds** to expire unpaid holds and restore inventory.

## API Endpoints (`/api/v1`)

| Method   | Endpoint                          | Headers / Key                        | Purpose                                                                                                                                  |
| :------- | :-------------------------------- | :----------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`    | `/api/v1/events`                  | —                                    | List events, ticket tiers, and current stock (read-only snapshot)                                                                        |
| `POST`   | `/api/v1/bookings`                | `Idempotency-Key: res-*`             | Atomically hold tickets for 5 minutes (`PENDING`). Returns `201 Created`, `409 INSUFFICIENT_INVENTORY`, or `422` on key/payload mismatch |
| `POST`   | `/api/v1/paymentbookings/:id/pay` | `Idempotency-Key: pay-*` _(new key)_ | Lease and charge a `PENDING` booking. Returns `200 CONFIRMED`, `409 IN_PROGRESS` on concurrent click, or `FAILED` / `REFUND_REQUIRED`    |
| `GET`    | `/api/v1/bookings`                | —                                    | Fetch booking details and payment records _(update if route accepts `:id`)_                                                              |
| `DELETE` | `/api/v1/bookings`                | —                                    | Cancel a `PENDING` hold and restock tickets once _(update to `/:id` if applicable)_                                                      |

> **Idempotency Note:** Always send a unique `Idempotency-Key` with prefix `res-*` when reserving and a **new** key with prefix `pay-*` when paying. Reusing a key with the same payload replays the cached result; reusing it with a different payload returns `422`.

## Booking Lifecycle States

```text
PENDING ──(pay started)──▶ PAYMENT_PROCESSING ──(approved)──▶ CONFIRMED
   │                              │
   ├──(user cancel)──▶ CANCELLED  ├──(declined)──▶ FAILED (+ restock)
   └──(5m timeout)───▶ EXPIRED    └──(approved after expiry)──▶ REFUND_REQUIRED (no restock)
                        (+ restock)
```

## Local Setup

1. **Install dependencies** inside `tbs-api/`:
   ```bash
   cd tbs-api
   npm install
   ```
2. **Configure environment variables:** Copy your `.env.example` to `.env` and set your PostgreSQL connection string, server port (`3333`), and any payment/worker settings _(see `.env.example` for exact variable names)_.
3. **Run database migrations** (ensure PostgreSQL is running):
   ```bash
   npx prisma migrate dev
   ```
4. **Start the API server** _(replace with the exact script from `package.json` if different)_:
   ```bash
   npm run dev
   ```
   The API listens on `http://localhost:3333`.
