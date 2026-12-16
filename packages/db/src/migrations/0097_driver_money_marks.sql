-- Cegah pelunasan dobel uang driver: tanya + tandai (spec docs/work/specs/2026-12-16-kunci-piutang-lewat-driver-design.md).
-- driver_money_marks = jawaban kasir/BO, pilihan Finance, dan koreksi Finance atas catatan uang driver. `amount` = bagian catatan
-- driver yang ditutup (0 = hanya jawaban). Catatan asli driver di Logistik tidak diubah; baris di sini tidak dihapus, hanya dibatalkan.
-- Hanya menambah tabel/kolom dan melonggarkan CHECK; tidak ada data yang diubah.
CREATE TABLE IF NOT EXISTS "petshop"."driver_money_marks" (
  "id" serial PRIMARY KEY,
  "source" varchar(10) NOT NULL,
  "payment_id" integer NOT NULL,
  "transaction_id" integer NOT NULL,
  "trx_number" varchar(60) NOT NULL,
  "store" varchar(200) NOT NULL,
  "trip_number" varchar(40) NOT NULL,
  "carrier_name" varchar(120),
  "branch_id" integer REFERENCES "petshop"."branches"("id"),
  "kind" varchar(20) NOT NULL,
  "amount" integer NOT NULL,
  "debt_payment_id" integer REFERENCES "petshop"."debt_payments"("id"),
  "deposit_entry_id" integer REFERENCES "petshop"."customer_deposit_entries"("id"),
  "receipt_id" integer REFERENCES "petshop"."driver_money_receipts"("id"),
  "reason" varchar(255),
  "created_by" integer NOT NULL REFERENCES "petshop"."users"("id"),
  "created_at" timestamp NOT NULL DEFAULT now(),
  "voided_by" integer REFERENCES "petshop"."users"("id"),
  "voided_at" timestamp,
  "void_reason" varchar(255),
  CONSTRAINT "driver_money_marks_source" CHECK ("source" IN ('TRUCK', 'SELF')),
  -- Tiap jenis bersandar pada hal yang berbeda: pembayaran langsung, penerimaan UD, atau alasan Finance saja.
  CONSTRAINT "driver_money_marks_kind" CHECK (
    ("kind" IN ('DIRECT_CUSTOMER', 'DIRECT_DRIVER') AND "debt_payment_id" IS NOT NULL AND "deposit_entry_id" IS NULL AND "receipt_id" IS NULL)
    OR ("kind" IN ('SAME', 'OTHER') AND num_nonnulls("debt_payment_id", "deposit_entry_id") = 1 AND "receipt_id" IS NULL)
    OR ("kind" = 'NOT_ARRIVED' AND num_nonnulls("debt_payment_id", "deposit_entry_id", "receipt_id") = 0)
    OR ("kind" IN ('TO_TRANSFER', 'TO_CASH', 'TO_OLD_NOTE') AND num_nonnulls("debt_payment_id", "deposit_entry_id") = 0 AND "receipt_id" IS NOT NULL)
  ),
  CONSTRAINT "driver_money_marks_amount" CHECK (
    ("kind" IN ('DIRECT_CUSTOMER', 'OTHER') AND "amount" = 0) OR ("kind" NOT IN ('DIRECT_CUSTOMER', 'OTHER') AND "amount" > 0)
  ),
  CONSTRAINT "driver_money_marks_reason" CHECK (
    "kind" NOT IN ('NOT_ARRIVED', 'TO_TRANSFER', 'TO_CASH', 'TO_OLD_NOTE') OR nullif(btrim("reason"), '') IS NOT NULL
  ),
  CONSTRAINT "driver_money_marks_voided" CHECK (
    ("voided_at" IS NULL AND "voided_by" IS NULL AND "void_reason" IS NULL)
    OR ("voided_at" IS NOT NULL AND "voided_by" IS NOT NULL AND nullif(btrim("void_reason"), '') IS NOT NULL)
  )
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_driver_money_marks_payment" ON "petshop"."driver_money_marks" ("source", "payment_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_driver_money_marks_debt_payment" ON "petshop"."driver_money_marks" ("debt_payment_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_driver_money_marks_created" ON "petshop"."driver_money_marks" ("created_at");
--> statement-breakpoint
-- Penanda yang masih berlaku. Penutupan ikut gugur sendiri bila sandarannya batal (pelunasan kasir dibatalkan lewat pintu mana pun,
-- potongan deposit kembali, penerimaan UD dibatalkan), sehingga catatan driver terbuka lagi tanpa langkah tambahan.
CREATE OR REPLACE VIEW "petshop"."driver_money_active_marks" AS
  SELECT m.id, m.source, m.payment_id, m.transaction_id, m.kind, m.amount, m.debt_payment_id, m.deposit_entry_id, m.receipt_id,
    m.created_by, m.created_at
  FROM "petshop"."driver_money_marks" m
  LEFT JOIN "petshop"."debt_payments" p ON p.id = m.debt_payment_id
  LEFT JOIN "petshop"."customer_deposit_entries" e ON e.id = m.deposit_entry_id
  LEFT JOIN "petshop"."customer_debts" d ON d.id = e.debt_id
  LEFT JOIN "petshop"."driver_money_receipts" r ON r.id = m.receipt_id
  WHERE m.voided_at IS NULL
    AND (m.debt_payment_id IS NULL OR p.voided_at IS NULL)
    AND (m.deposit_entry_id IS NULL OR (e.voided_at IS NULL AND d.deposit_applied_amount > 0))
    AND (m.receipt_id IS NULL OR r.status = 'ACTIVE');
--> statement-breakpoint
-- Penerimaan dari koreksi Finance (cara bayar driver salah / uang untuk nota lama). Bagian catatan driver yang dipakai dihitung
-- dari driver_money_marks, jadi penerimaan ini tidak ikut batas "satu penerimaan per cara bayar / per nota".
ALTER TABLE "petshop"."driver_money_receipts" ADD COLUMN IF NOT EXISTS "is_correction" boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE "petshop"."driver_money_receipts" DROP CONSTRAINT IF EXISTS "driver_money_receipts_kind";
--> statement-breakpoint
ALTER TABLE "petshop"."driver_money_receipts" ADD CONSTRAINT "driver_money_receipts_kind" CHECK (
  ("kind" = 'CASH' AND ("source" = 'TRUCK' OR "is_correction") AND "payment_id" IS NULL AND "payment_method_id" IS NULL AND (
    ("money_place_id" IS NOT NULL AND "held_by" IS NOT NULL AND "held_by" = 'FINANCE' AND "handover_branch_id" IS NULL)
    OR ("money_place_id" IS NULL AND "held_by" IS NULL AND "handover_branch_id" IS NOT NULL AND "received_amount" > 0)
  ))
  OR ("kind" = 'TRANSFER' AND "source" IN ('TRUCK', 'SELF') AND "payment_id" IS NOT NULL AND "money_place_id" IS NULL
    AND "held_by" IS NULL AND "payment_method_id" IS NOT NULL AND "handover_branch_id" IS NULL)
);
--> statement-breakpoint
DROP INDEX IF EXISTS "petshop"."uq_driver_money_receipts_transfer_active";
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_driver_money_receipts_transfer_active" ON "petshop"."driver_money_receipts" ("source", "payment_id")
  WHERE "status" = 'ACTIVE' AND "kind" = 'TRANSFER' AND NOT "is_correction";
--> statement-breakpoint
-- Baris penerimaan boleh berupa Isi Deposit Pelanggan (sisa uang untuk nota lama) sebagai ganti pelunasan piutang.
ALTER TABLE "petshop"."driver_money_receipt_lines"
  ADD COLUMN IF NOT EXISTS "is_correction" boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "deposit_entry_id" integer REFERENCES "petshop"."customer_deposit_entries"("id"),
  ALTER COLUMN "debt_id" DROP NOT NULL,
  ALTER COLUMN "debt_payment_id" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "petshop"."driver_money_receipt_lines" DROP CONSTRAINT IF EXISTS "driver_money_receipt_lines_target";
--> statement-breakpoint
ALTER TABLE "petshop"."driver_money_receipt_lines" ADD CONSTRAINT "driver_money_receipt_lines_target" CHECK (
  ("deposit_entry_id" IS NULL AND "debt_id" IS NOT NULL AND "debt_payment_id" IS NOT NULL)
  OR ("deposit_entry_id" IS NOT NULL AND "is_correction" AND num_nonnulls("debt_id", "debt_payment_id", "short_debt_payment_id") = 0)
);
--> statement-breakpoint
DROP INDEX IF EXISTS "petshop"."uq_driver_money_receipt_lines_active";
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_driver_money_receipt_lines_active" ON "petshop"."driver_money_receipt_lines" ("source", "payment_id", "transaction_id")
  WHERE "released_at" IS NULL AND NOT "is_correction";
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_driver_money_receipt_lines_deposit" ON "petshop"."driver_money_receipt_lines" ("deposit_entry_id")
  WHERE "deposit_entry_id" IS NOT NULL;
