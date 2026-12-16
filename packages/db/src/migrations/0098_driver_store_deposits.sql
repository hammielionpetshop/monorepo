-- Uang driver Tahap 2: titip bayar nota lama (spec docs/work/specs/2026-12-16-kunci-piutang-lewat-driver-design.md §Tahap 2).
-- Sumber baru DEPOSIT: `payment_id` = logistics.store_deposits.id. Titipan diterima lewat penerimaan UD tunai yang membayar nota lama
-- toko itu dan/atau Isi Deposit Pelanggan. Hanya melonggarkan CHECK dan menambah indeks; tidak ada data yang diubah.
ALTER TABLE "petshop"."driver_money_receipts" DROP CONSTRAINT IF EXISTS "driver_money_receipts_kind";
--> statement-breakpoint
ALTER TABLE "petshop"."driver_money_receipts" ADD CONSTRAINT "driver_money_receipts_kind" CHECK (
  ("kind" = 'CASH' AND "payment_method_id" IS NULL
    AND ((("source" = 'TRUCK' OR ("source" = 'SELF' AND "is_correction")) AND "payment_id" IS NULL)
      OR ("source" = 'DEPOSIT' AND "payment_id" IS NOT NULL AND NOT "is_correction"))
    AND (
      ("money_place_id" IS NOT NULL AND "held_by" IS NOT NULL AND "held_by" = 'FINANCE' AND "handover_branch_id" IS NULL)
      OR ("money_place_id" IS NULL AND "held_by" IS NULL AND "handover_branch_id" IS NOT NULL AND "received_amount" > 0)
    ))
  OR ("kind" = 'TRANSFER' AND "source" IN ('TRUCK', 'SELF') AND "payment_id" IS NOT NULL AND "money_place_id" IS NULL
    AND "held_by" IS NULL AND "payment_method_id" IS NOT NULL AND "handover_branch_id" IS NULL)
);
--> statement-breakpoint
-- Satu titipan paling banyak satu penerimaan yang berlaku.
CREATE UNIQUE INDEX IF NOT EXISTS "uq_driver_money_receipts_deposit_active" ON "petshop"."driver_money_receipts" ("payment_id")
  WHERE "status" = 'ACTIVE' AND "source" = 'DEPOSIT';
--> statement-breakpoint
-- Piutang manual dan Isi Deposit tidak punya nota kasir, jadi `transaction_id` boleh kosong khusus titipan.
ALTER TABLE "petshop"."driver_money_receipt_lines" ALTER COLUMN "transaction_id" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "petshop"."driver_money_receipt_lines" DROP CONSTRAINT IF EXISTS "driver_money_receipt_lines_source";
--> statement-breakpoint
ALTER TABLE "petshop"."driver_money_receipt_lines" ADD CONSTRAINT "driver_money_receipt_lines_source" CHECK (
  ("source" IN ('TRUCK', 'SELF') AND "transaction_id" IS NOT NULL) OR "source" = 'DEPOSIT'
);
--> statement-breakpoint
ALTER TABLE "petshop"."driver_money_receipt_lines" DROP CONSTRAINT IF EXISTS "driver_money_receipt_lines_target";
--> statement-breakpoint
ALTER TABLE "petshop"."driver_money_receipt_lines" ADD CONSTRAINT "driver_money_receipt_lines_target" CHECK (
  ("deposit_entry_id" IS NULL AND "debt_id" IS NOT NULL AND "debt_payment_id" IS NOT NULL)
  OR ("deposit_entry_id" IS NOT NULL AND ("is_correction" OR "source" = 'DEPOSIT') AND num_nonnulls("debt_id", "debt_payment_id", "short_debt_payment_id") = 0)
);
--> statement-breakpoint
-- Penutup baru DEPOSIT_WRONG: titipan salah catat (uangnya memang tidak ada), beralasan dan bisa dibatalkan.
ALTER TABLE "petshop"."driver_money_marks" ALTER COLUMN "transaction_id" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "petshop"."driver_money_marks" DROP CONSTRAINT IF EXISTS "driver_money_marks_source";
--> statement-breakpoint
ALTER TABLE "petshop"."driver_money_marks" ADD CONSTRAINT "driver_money_marks_source" CHECK (
  ("source" IN ('TRUCK', 'SELF') AND "transaction_id" IS NOT NULL AND "kind" <> 'DEPOSIT_WRONG') OR ("source" = 'DEPOSIT' AND "kind" = 'DEPOSIT_WRONG')
);
--> statement-breakpoint
ALTER TABLE "petshop"."driver_money_marks" DROP CONSTRAINT IF EXISTS "driver_money_marks_kind";
--> statement-breakpoint
ALTER TABLE "petshop"."driver_money_marks" ADD CONSTRAINT "driver_money_marks_kind" CHECK (
  ("kind" IN ('DIRECT_CUSTOMER', 'DIRECT_DRIVER') AND "debt_payment_id" IS NOT NULL AND "deposit_entry_id" IS NULL AND "receipt_id" IS NULL)
  OR ("kind" IN ('SAME', 'OTHER') AND num_nonnulls("debt_payment_id", "deposit_entry_id") = 1 AND "receipt_id" IS NULL)
  OR ("kind" IN ('NOT_ARRIVED', 'DEPOSIT_WRONG') AND num_nonnulls("debt_payment_id", "deposit_entry_id", "receipt_id") = 0)
  OR ("kind" IN ('TO_TRANSFER', 'TO_CASH', 'TO_OLD_NOTE') AND num_nonnulls("debt_payment_id", "deposit_entry_id") = 0 AND "receipt_id" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "petshop"."driver_money_marks" DROP CONSTRAINT IF EXISTS "driver_money_marks_reason";
--> statement-breakpoint
ALTER TABLE "petshop"."driver_money_marks" ADD CONSTRAINT "driver_money_marks_reason" CHECK (
  "kind" NOT IN ('NOT_ARRIVED', 'DEPOSIT_WRONG', 'TO_TRANSFER', 'TO_CASH', 'TO_OLD_NOTE') OR nullif(btrim("reason"), '') IS NOT NULL
);
