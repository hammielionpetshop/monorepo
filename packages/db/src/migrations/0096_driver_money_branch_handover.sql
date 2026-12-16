-- Uang Driver per nota + serah ke cabang (spec docs/work/specs/2026-12-16-uang-driver-per-nota-design.md).
-- Penerimaan tunai boleh bertujuan laci kasir cabang pemilik nota (handover_branch_id) selain Tempat Uang Finance. Piutang
-- lunas saat Finance menyerahkan; uang baru masuk hitungan shift saat kasir menekan Terima (handover_shift_id).
-- Hanya menambah kolom/tabel dan melonggarkan CHECK; tidak ada data yang diubah.
ALTER TABLE "petshop"."driver_money_receipts"
  ADD COLUMN IF NOT EXISTS "handover_branch_id" integer REFERENCES "petshop"."branches"("id"),
  ADD COLUMN IF NOT EXISTS "handover_shift_id" integer REFERENCES "petshop"."shifts"("id"),
  ADD COLUMN IF NOT EXISTS "handover_accepted_by" integer REFERENCES "petshop"."users"("id"),
  ADD COLUMN IF NOT EXISTS "handover_accepted_at" timestamp;
--> statement-breakpoint
ALTER TABLE "petshop"."driver_money_receipts" DROP CONSTRAINT IF EXISTS "driver_money_receipts_kind";
--> statement-breakpoint
ALTER TABLE "petshop"."driver_money_receipts" ADD CONSTRAINT "driver_money_receipts_kind" CHECK (
  ("kind" = 'CASH' AND "source" = 'TRUCK' AND "payment_id" IS NULL AND "payment_method_id" IS NULL AND (
    ("money_place_id" IS NOT NULL AND "held_by" IS NOT NULL AND "held_by" = 'FINANCE' AND "handover_branch_id" IS NULL)
    OR ("money_place_id" IS NULL AND "held_by" IS NULL AND "handover_branch_id" IS NOT NULL AND "received_amount" > 0)
  ))
  OR ("kind" = 'TRANSFER' AND "source" IN ('TRUCK', 'SELF') AND "payment_id" IS NOT NULL AND "money_place_id" IS NULL
    AND "held_by" IS NULL AND "payment_method_id" IS NOT NULL AND "handover_branch_id" IS NULL)
);
--> statement-breakpoint
ALTER TABLE "petshop"."driver_money_receipts" DROP CONSTRAINT IF EXISTS "driver_money_receipts_handover";
--> statement-breakpoint
ALTER TABLE "petshop"."driver_money_receipts" ADD CONSTRAINT "driver_money_receipts_handover" CHECK (
  ("handover_shift_id" IS NULL AND "handover_accepted_by" IS NULL AND "handover_accepted_at" IS NULL)
  OR ("handover_branch_id" IS NOT NULL AND "handover_shift_id" IS NOT NULL AND "handover_accepted_by" IS NOT NULL
    AND "handover_accepted_at" IS NOT NULL)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_driver_money_receipts_handover_open" ON "petshop"."driver_money_receipts" ("handover_branch_id")
  WHERE "status" = 'ACTIVE' AND "handover_branch_id" IS NOT NULL AND "handover_accepted_at" IS NULL;
--> statement-breakpoint
-- Serah ke cabang dengan uang kurang: pelunasan dipecah dua, karena hanya uang yang sampai yang boleh masuk laci.
ALTER TABLE "petshop"."driver_money_receipt_lines"
  ADD COLUMN IF NOT EXISTS "short_debt_payment_id" integer REFERENCES "petshop"."debt_payments"("id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "petshop"."driver_money_handover_reports" (
  "id" serial PRIMARY KEY,
  "receipt_id" integer NOT NULL REFERENCES "petshop"."driver_money_receipts"("id"),
  "shift_id" integer NOT NULL REFERENCES "petshop"."shifts"("id"),
  "kind" varchar(20) NOT NULL,
  "note" varchar(255) NOT NULL,
  "reported_by" integer NOT NULL REFERENCES "petshop"."users"("id"),
  "reported_at" timestamp NOT NULL DEFAULT now(),
  CONSTRAINT "driver_money_handover_reports_kind" CHECK ("kind" IN ('NOT_RECEIVED', 'AMOUNT_MISMATCH')),
  CONSTRAINT "driver_money_handover_reports_note" CHECK (nullif(btrim("note"), '') IS NOT NULL)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_driver_money_handover_reports_receipt" ON "petshop"."driver_money_handover_reports" ("receipt_id", "shift_id");
