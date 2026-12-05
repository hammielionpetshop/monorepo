-- Deposit Pelanggan Tahap 4b (spec docs/work/specs/2026-12-05-deposit-pelanggan-design.md).
-- Saldo deposit dipakai otomatis untuk nota piutang di cabang yang sama. Pemakaian TIDAK dicatat di
-- debt_payments (tidak ada uang bergerak; uangnya sudah dihitung saat Isi Deposit) melainkan:
--   customer_debts.deposit_applied_amount  — bagian nota yang dibayar dari deposit
--   customer_deposit_entries kind USE      — saldo berkurang (amount < 0, debt_id wajib)
--   customer_deposit_entries kind RESTORE  — saldo kembali dari retur/void/edit nota (amount > 0, debt_id wajib)
-- Invarian baru: remaining_amount = total_amount - paid_amount - written_off_amount - deposit_applied_amount.
ALTER TABLE "petshop"."customer_debts" ADD COLUMN IF NOT EXISTS "deposit_applied_amount" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "petshop"."customer_debts" ADD CONSTRAINT "customer_debts_deposit_applied_nonnegative" CHECK ("deposit_applied_amount" >= 0);
--> statement-breakpoint
ALTER TABLE "petshop"."customer_deposit_entries" ADD COLUMN IF NOT EXISTS "debt_id" integer REFERENCES "petshop"."customer_debts"("id");
--> statement-breakpoint
ALTER TABLE "petshop"."customer_deposit_entries" ADD COLUMN IF NOT EXISTS "return_id" uuid REFERENCES "petshop"."returns"("id");
--> statement-breakpoint
ALTER TABLE "petshop"."customer_deposit_entries" DROP CONSTRAINT IF EXISTS "customer_deposit_entries_kind_valid";
--> statement-breakpoint
ALTER TABLE "petshop"."customer_deposit_entries" ADD CONSTRAINT "customer_deposit_entries_kind_valid" CHECK ("kind" IN ('TOPUP', 'USE', 'RESTORE'));
--> statement-breakpoint
ALTER TABLE "petshop"."customer_deposit_entries" ADD CONSTRAINT "customer_deposit_entries_use" CHECK ("kind" <> 'USE' OR ("amount" < 0 AND "debt_id" IS NOT NULL AND "payment_method_id" IS NULL));
--> statement-breakpoint
ALTER TABLE "petshop"."customer_deposit_entries" ADD CONSTRAINT "customer_deposit_entries_restore" CHECK ("kind" <> 'RESTORE' OR ("amount" > 0 AND "debt_id" IS NOT NULL AND "payment_method_id" IS NULL));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_customer_deposit_entries_debt" ON "petshop"."customer_deposit_entries" ("debt_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_customer_deposit_entries_return" ON "petshop"."customer_deposit_entries" ("return_id");
