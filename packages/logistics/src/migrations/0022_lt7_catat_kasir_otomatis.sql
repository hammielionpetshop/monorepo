ALTER TABLE "logistics"."report_decisions" DROP CONSTRAINT "report_decisions_recorded";--> statement-breakpoint
ALTER TABLE "logistics"."store_deposits" DROP CONSTRAINT "store_deposits_recorded";--> statement-breakpoint
ALTER TABLE "logistics"."report_decisions" ADD COLUMN "recorded_auto" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "logistics"."report_decisions" ADD COLUMN "recorded_kasir_key" text;--> statement-breakpoint
ALTER TABLE "logistics"."store_deposits" ADD COLUMN "recorded_auto" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "logistics"."store_deposits" ADD COLUMN "recorded_kasir_key" text;--> statement-breakpoint
CREATE UNIQUE INDEX "report_decisions_kasir_key" ON "logistics"."report_decisions" USING btree ("recorded_kasir_key") WHERE "logistics"."report_decisions"."recorded_kasir_key" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "store_deposits_kasir_key" ON "logistics"."store_deposits" USING btree ("recorded_kasir_key") WHERE "logistics"."store_deposits"."recorded_kasir_key" is not null;--> statement-breakpoint
ALTER TABLE "logistics"."report_decisions" ADD CONSTRAINT "report_decisions_recorded" CHECK (("logistics"."report_decisions"."recorded_at" is null) = ("logistics"."report_decisions"."recorded_ref" is null)
      and ("logistics"."report_decisions"."recorded_by_account_id" is not null) = ("logistics"."report_decisions"."recorded_at" is not null and not "logistics"."report_decisions"."recorded_auto")
      and (not "logistics"."report_decisions"."recorded_auto" or ("logistics"."report_decisions"."recorded_at" is not null and "logistics"."report_decisions"."recorded_kasir_key" is not null))
      and ("logistics"."report_decisions"."recorded_kasir_key" is null or "logistics"."report_decisions"."recorded_at" is not null)
      and ("logistics"."report_decisions"."recorded_at" is null or "logistics"."report_decisions"."decision" <> 'NO_CUT'));--> statement-breakpoint
ALTER TABLE "logistics"."store_deposits" ADD CONSTRAINT "store_deposits_recorded" CHECK (("logistics"."store_deposits"."recorded_at" is null) = ("logistics"."store_deposits"."recorded_ref" is null)
      and ("logistics"."store_deposits"."recorded_by_account_id" is not null) = ("logistics"."store_deposits"."recorded_at" is not null and not "logistics"."store_deposits"."recorded_auto")
      and (not "logistics"."store_deposits"."recorded_auto" or ("logistics"."store_deposits"."recorded_at" is not null and "logistics"."store_deposits"."recorded_kasir_key" is not null))
      and ("logistics"."store_deposits"."recorded_kasir_key" is null or "logistics"."store_deposits"."recorded_at" is not null)
      and ("logistics"."store_deposits"."recorded_at" is null or "logistics"."store_deposits"."kind" = 'USE'));--> statement-breakpoint
-- Tahap 3a "catat kasir otomatis" (owner 2026-12-09): Pelunasan Piutang dan Putihkan Piutang kasir, baca saja, supaya
-- pemeriksa berkala bisa mencentang "Perlu dicatat di kasir" sendiri. Kolom view = kontrak; ubah dengan migrasi baru.
-- Jam kasir disimpan `timestamp` UTC tanpa zona; di sini dijadikan timestamptz. View ber-join = tidak bisa ditulis.
CREATE VIEW logistics.pos_debt_payments AS
  SELECT p.id, p.debt_id, d.transaction_id, t.trx_number, d.customer_id, p.amount,
    (p.created_at AT TIME ZONE 'UTC') AS created_at, (p.voided_at IS NOT NULL) AS voided
  FROM petshop.debt_payments p
  JOIN petshop.customer_debts d ON d.id = p.debt_id
  JOIN petshop.transactions t ON t.id = d.transaction_id;
--> statement-breakpoint
CREATE VIEW logistics.pos_debt_write_offs AS
  SELECT w.id, w.debt_id, d.transaction_id, t.trx_number, w.customer_id, w.kind, w.amount,
    (w.created_at AT TIME ZONE 'UTC') AS created_at, (w.voided_at IS NOT NULL) AS voided
  FROM petshop.customer_debt_write_offs w
  JOIN petshop.customer_debts d ON d.id = w.debt_id
  JOIN petshop.transactions t ON t.id = d.transaction_id;
