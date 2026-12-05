-- Deposit Pelanggan Tahap 4c (spec docs/work/specs/2026-12-05-deposit-pelanggan-design.md).
-- Pengembalian deposit ke pelanggan (Owner/GM, beralasan, boleh sebagian): baris kind REFUND
-- (amount < 0, metode bayar wajib, tidak menempel ke nota). Uang nyata keluar: tunai mengurangi laci shift,
-- non-tunai mengurangi hitungan verifikasi non-tunai, dan Finance membacanya sebagai pengurang piutang/deposit.
ALTER TABLE "petshop"."customer_deposit_entries" DROP CONSTRAINT IF EXISTS "customer_deposit_entries_kind_valid";
--> statement-breakpoint
ALTER TABLE "petshop"."customer_deposit_entries" ADD CONSTRAINT "customer_deposit_entries_kind_valid" CHECK ("kind" IN ('TOPUP', 'USE', 'RESTORE', 'REFUND'));
--> statement-breakpoint
ALTER TABLE "petshop"."customer_deposit_entries" ADD CONSTRAINT "customer_deposit_entries_refund" CHECK ("kind" <> 'REFUND' OR ("amount" < 0 AND "payment_method_id" IS NOT NULL AND "debt_id" IS NULL AND "return_id" IS NULL));
