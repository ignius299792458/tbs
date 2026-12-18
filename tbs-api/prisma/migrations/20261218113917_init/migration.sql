-- CreateTable
CREATE TABLE
    "events" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid (),
        "name" TEXT NOT NULL,
        "venue" TEXT NOT NULL,
        "description" TEXT,
        "starts_at" TIMESTAMPTZ (6) NOT NULL,
        "created_at" TIMESTAMPTZ (6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "events_pkey" PRIMARY KEY ("id")
    );

-- CreateTable
CREATE TABLE
    "ticket_tiers" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid (),
        "event_id" UUID NOT NULL,
        "code" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "price_cents" INTEGER NOT NULL,
        "total_quantity" INTEGER NOT NULL,
        "available_quantity" INTEGER NOT NULL,
        CONSTRAINT "ticket_tiers_pkey" PRIMARY KEY ("id")
    );

-- CreateTable
CREATE TABLE
    "bookings" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid (),
        "event_id" UUID NOT NULL,
        "contact_email" TEXT,
        "contact_phone" TEXT,
        "status" TEXT NOT NULL,
        "total_cents" INTEGER NOT NULL,
        "currency" CHAR(3) NOT NULL DEFAULT 'USD',
        "payment_ref" TEXT,
        "expires_at" TIMESTAMPTZ (6),
        "payment_lease_until" TIMESTAMPTZ (6),
        "created_at" TIMESTAMPTZ (6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMPTZ (6) NOT NULL,
        CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
    );

-- CreateTable
CREATE TABLE
    "booking_items" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid (),
        "booking_id" UUID NOT NULL,
        "tier_id" UUID NOT NULL,
        "quantity" INTEGER NOT NULL,
        "unit_price_cents" INTEGER NOT NULL,
        CONSTRAINT "booking_items_pkey" PRIMARY KEY ("id")
    );

-- CreateTable
CREATE TABLE
    "payments" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid (),
        "booking_id" UUID NOT NULL,
        "idempotency_key" TEXT NOT NULL,
        "payment_ref" TEXT NOT NULL,
        "amount_cents" INTEGER NOT NULL,
        "currency" CHAR(3) NOT NULL DEFAULT 'USD',
        "status" TEXT NOT NULL,
        "failure_reason" TEXT,
        "created_at" TIMESTAMPTZ (6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
    );

-- CreateTable
CREATE TABLE
    "idempotency_keys" (
        "idempotency_key" TEXT NOT NULL,
        "endpoint" TEXT NOT NULL,
        "request_hash" TEXT NOT NULL,
        "booking_id" UUID,
        "response_status" INTEGER,
        "response_body" JSONB,
        "created_at" TIMESTAMPTZ (6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("idempotency_key")
    );

-- CreateTable
CREATE TABLE
    "outbox_events" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid (),
        "event_type" TEXT NOT NULL,
        "payload" JSONB NOT NULL,
        "published_at" TIMESTAMPTZ (6),
        "created_at" TIMESTAMPTZ (6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
    );

-- CreateIndex
CREATE UNIQUE INDEX "events_name_starts_at_key" ON "events" ("name", "starts_at");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_tiers_event_id_code_key" ON "ticket_tiers" ("event_id", "code");

-- CreateIndex
CREATE INDEX "idx_booking_items_tier_id" ON "booking_items" ("tier_id");

-- CreateIndex
CREATE UNIQUE INDEX "booking_items_booking_id_tier_id_key" ON "booking_items" ("booking_id", "tier_id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_idempotency_key_key" ON "payments" ("idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "payments_payment_ref_key" ON "payments" ("payment_ref");

-- CreateIndex
CREATE INDEX "idx_payments_booking_id" ON "payments" ("booking_id");

-- AddForeignKey
ALTER TABLE "ticket_tiers" ADD CONSTRAINT "ticket_tiers_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events" ("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_items" ADD CONSTRAINT "booking_items_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings" ("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_items" ADD CONSTRAINT "booking_items_tier_id_fkey" FOREIGN KEY ("tier_id") REFERENCES "ticket_tiers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings" ("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings" ("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Database-level safety invariants (enum/status values enforced in server app)
ALTER TABLE "ticket_tiers" ADD CONSTRAINT "chk_price_positive" CHECK ("price_cents" > 0),
ADD CONSTRAINT "chk_total_non_negative" CHECK ("total_quantity" >= 0),
ADD CONSTRAINT "chk_inventory_bounds" CHECK (
    "available_quantity" >= 0
    AND "available_quantity" <= "total_quantity"
);

ALTER TABLE "bookings" ADD CONSTRAINT "chk_booking_total_positive" CHECK ("total_cents" > 0),
ADD CONSTRAINT "chk_booking_contact" CHECK (
    "contact_email" IS NOT NULL
    OR "contact_phone" IS NOT NULL
);

ALTER TABLE "booking_items" ADD CONSTRAINT "chk_item_quantity_positive" CHECK ("quantity" > 0),
ADD CONSTRAINT "chk_item_price_positive" CHECK ("unit_price_cents" > 0);

ALTER TABLE "payments" ADD CONSTRAINT "chk_payment_amount_positive" CHECK ("amount_cents" > 0);

ALTER TABLE "idempotency_keys" ADD CONSTRAINT "chk_idempotency_response_pair" CHECK (
    ("response_status" IS NULL) = ("response_body" IS NULL)
);

-- Partial indexes for contact lookups, expiration reaper, and outbox polling
CREATE INDEX "idx_bookings_contact_email" ON "bookings" ("contact_email")
WHERE
    "contact_email" IS NOT NULL;

CREATE INDEX "idx_bookings_contact_phone" ON "bookings" ("contact_phone")
WHERE
    "contact_phone" IS NOT NULL;

CREATE INDEX "idx_bookings_pending_expires" ON "bookings" ("expires_at")
WHERE
    "status" = 'PENDING';

CREATE INDEX "idx_bookings_processing_lease" ON "bookings" ("payment_lease_until")
WHERE
    "status" = 'PAYMENT_PROCESSING';

CREATE INDEX "idx_outbox_unpublished" ON "outbox_events" ("created_at")
WHERE
    "published_at" IS NULL;