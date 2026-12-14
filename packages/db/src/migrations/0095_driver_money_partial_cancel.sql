-- Uang Driver: batalkan satu nota/toko dari penerimaan tunai (spec docs/work/specs/2026-12-14-uang-driver-batal-per-nota-design.md).
-- Penerimaan lama dibatalkan dan diganti penerimaan baru berisi nota yang tetap benar; nota yang dikeluarkan diterima
-- sendiri. Jadi satu trip boleh punya beberapa penerimaan tunai berlaku. Dobel tetap dicegah per (cara bayar, nota)
-- oleh uq_driver_money_receipt_lines_active. Tidak ada data yang diubah.
ALTER TABLE "petshop"."driver_money_receipts"
  ADD COLUMN IF NOT EXISTS "replaces_receipt_id" integer REFERENCES "petshop"."driver_money_receipts"("id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_driver_money_receipts_replaces" ON "petshop"."driver_money_receipts" ("replaces_receipt_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_driver_money_receipts_trip" ON "petshop"."driver_money_receipts" ("source", "trip_id");
--> statement-breakpoint
DROP INDEX IF EXISTS "petshop"."uq_driver_money_receipts_trip_active";
--> statement-breakpoint
-- Pelunasan piutang nota yang tetap benar tidak disentuh: baris penggantinya menunjuk pelunasan yang sama.
DROP INDEX IF EXISTS "petshop"."uq_driver_money_receipt_lines_debt_payment";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_driver_money_receipt_lines_debt_payment_active" ON "petshop"."driver_money_receipt_lines" ("debt_payment_id")
  WHERE "released_at" IS NULL;
