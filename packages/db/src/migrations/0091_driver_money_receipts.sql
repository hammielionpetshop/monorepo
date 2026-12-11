-- Uang Driver tahap 2–3 (spec docs/work/specs/2026-12-11-uang-driver-setoran-design.md §Tahap 2, §Tahap 3).
-- CASH: Finance menerima tunai trip truk langsung ke Tempat Uang dipegang Finance (satu penerimaan per trip).
-- TRANSFER: Finance menerima transfer satu toko (truk / antar sendiri) dengan metode bayar pilihan; pelunasan non-tunai
-- tanpa shift itu masuk antrean Non-tunai biasa, jadi tanpa Tempat Uang dan tanpa kurang serah.
-- Hanya menambah tabel dan melonggarkan daftar sumber money_movements / deposit_settlements dengan DRIVER_MONEY;
-- tidak ada data lama yang diubah.
CREATE TABLE IF NOT EXISTS "petshop"."driver_money_receipts" (
  "id" serial PRIMARY KEY,
  "receipt_number" varchar(40) NOT NULL UNIQUE,
  "kind" varchar(10) NOT NULL,
  "source" varchar(10) NOT NULL,
  "trip_id" integer NOT NULL,
  "trip_number" varchar(40) NOT NULL,
  "carrier_employee_id" integer,
  "carrier_name" varchar(120),
  "payment_id" integer,
  "money_place_id" integer REFERENCES "petshop"."money_places"("id"),
  "held_by" varchar(10),
  "payment_method_id" integer REFERENCES "petshop"."payment_methods"("id"),
  "received_on" date NOT NULL,
  "expected_amount" integer NOT NULL,
  "received_amount" integer NOT NULL,
  "shortfall_amount" integer NOT NULL,
  "note" varchar(255),
  "status" varchar(12) NOT NULL DEFAULT 'ACTIVE',
  "created_by" integer NOT NULL REFERENCES "petshop"."users"("id"),
  "created_at" timestamp NOT NULL DEFAULT now(),
  "cancelled_by" integer REFERENCES "petshop"."users"("id"),
  "cancelled_at" timestamp,
  "cancel_reason" varchar(255),
  CONSTRAINT "driver_money_receipts_kind" CHECK (
    ("kind" = 'CASH' AND "source" = 'TRUCK' AND "payment_id" IS NULL AND "money_place_id" IS NOT NULL
      AND "held_by" = 'FINANCE' AND "payment_method_id" IS NULL)
    OR ("kind" = 'TRANSFER' AND "source" IN ('TRUCK', 'SELF') AND "payment_id" IS NOT NULL AND "money_place_id" IS NULL
      AND "held_by" IS NULL AND "payment_method_id" IS NOT NULL)
  ),
  CONSTRAINT "driver_money_receipts_status" CHECK ("status" IN ('ACTIVE', 'CANCELLED')),
  CONSTRAINT "driver_money_receipts_amounts" CHECK (
    "expected_amount" > 0 AND "received_amount" >= 0 AND "received_amount" <= "expected_amount"
    AND (("kind" = 'CASH' AND "shortfall_amount" = "expected_amount" - "received_amount")
      OR ("kind" = 'TRANSFER' AND "received_amount" > 0 AND "shortfall_amount" = 0))
  ),
  CONSTRAINT "driver_money_receipts_cancel_fields" CHECK (
    "status" <> 'CANCELLED'
    OR ("cancelled_by" IS NOT NULL AND "cancelled_at" IS NOT NULL AND nullif(btrim("cancel_reason"), '') IS NOT NULL)
  )
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_driver_money_receipts_trip_active" ON "petshop"."driver_money_receipts" ("source", "trip_id")
  WHERE "status" = 'ACTIVE' AND "kind" = 'CASH';
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_driver_money_receipts_transfer_active" ON "petshop"."driver_money_receipts" ("source", "payment_id")
  WHERE "status" = 'ACTIVE' AND "kind" = 'TRANSFER';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_driver_money_receipts_received_on" ON "petshop"."driver_money_receipts" ("received_on");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "petshop"."driver_money_receipt_lines" (
  "id" serial PRIMARY KEY,
  "receipt_id" integer NOT NULL REFERENCES "petshop"."driver_money_receipts"("id"),
  "source" varchar(10) NOT NULL,
  "payment_id" integer NOT NULL,
  "store" varchar(200) NOT NULL,
  "transaction_id" integer NOT NULL,
  "trx_number" varchar(60) NOT NULL,
  "debt_id" integer NOT NULL REFERENCES "petshop"."customer_debts"("id"),
  "branch_id" integer NOT NULL REFERENCES "petshop"."branches"("id"),
  "paid_amount" integer NOT NULL,
  "cash_amount" integer NOT NULL,
  "debt_payment_id" integer NOT NULL REFERENCES "petshop"."debt_payments"("id"),
  "released_at" timestamp,
  CONSTRAINT "driver_money_receipt_lines_source" CHECK ("source" IN ('TRUCK', 'SELF')),
  CONSTRAINT "driver_money_receipt_lines_amounts" CHECK ("paid_amount" > 0 AND "cash_amount" >= 0 AND "cash_amount" <= "paid_amount")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_driver_money_receipt_lines_receipt" ON "petshop"."driver_money_receipt_lines" ("receipt_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_driver_money_receipt_lines_active" ON "petshop"."driver_money_receipt_lines" ("source", "payment_id", "transaction_id")
  WHERE "released_at" IS NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_driver_money_receipt_lines_debt_payment" ON "petshop"."driver_money_receipt_lines" ("debt_payment_id");
--> statement-breakpoint
ALTER TABLE "petshop"."money_movements" DROP CONSTRAINT IF EXISTS "money_movements_source";
--> statement-breakpoint
ALTER TABLE "petshop"."money_movements"
  ADD CONSTRAINT "money_movements_source" CHECK ("source_type" IN ('CASH_DEPOSIT', 'NONCASH_VERIFICATION', 'TRANSFER', 'DRIVER_MONEY'));
--> statement-breakpoint
ALTER TABLE "petshop"."deposit_settlements" DROP CONSTRAINT IF EXISTS "deposit_settlements_source";
--> statement-breakpoint
ALTER TABLE "petshop"."deposit_settlements" ADD CONSTRAINT "deposit_settlements_source"
  CHECK ("source_type" IN ('CASH_DEPOSIT', 'NONCASH_VERIFICATION', 'LEGACY_RUN', 'DRIVER_MONEY'));
