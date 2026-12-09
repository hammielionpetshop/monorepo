CREATE TABLE "logistics"."drop_kasir_keeps" (
	"id" serial PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"ref_id" integer NOT NULL,
	"transaction_id" integer NOT NULL,
	"reason" text NOT NULL,
	"by_account_id" integer NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "drop_kasir_keeps_source" CHECK ("logistics"."drop_kasir_keeps"."source" in ('TRUCK', 'SELF') and length("logistics"."drop_kasir_keeps"."reason") >= 5)
);
--> statement-breakpoint
ALTER TABLE "logistics"."store_deposits" DROP CONSTRAINT "store_deposits_recorded";--> statement-breakpoint
CREATE UNIQUE INDEX "drop_kasir_keeps_ref" ON "logistics"."drop_kasir_keeps" USING btree ("source","ref_id");--> statement-breakpoint
ALTER TABLE "logistics"."store_deposits" ADD CONSTRAINT "store_deposits_recorded" CHECK (("logistics"."store_deposits"."recorded_at" is null) = ("logistics"."store_deposits"."recorded_ref" is null)
      and ("logistics"."store_deposits"."recorded_by_account_id" is not null) = ("logistics"."store_deposits"."recorded_at" is not null and not "logistics"."store_deposits"."recorded_auto")
      and (not "logistics"."store_deposits"."recorded_auto" or ("logistics"."store_deposits"."recorded_at" is not null and "logistics"."store_deposits"."recorded_kasir_key" is not null))
      and ("logistics"."store_deposits"."recorded_kasir_key" is null or "logistics"."store_deposits"."recorded_at" is not null)
      and ("logistics"."store_deposits"."recorded_at" is null or "logistics"."store_deposits"."kind" = 'USE' or ("logistics"."store_deposits"."kind" = 'IN' and "logistics"."store_deposits"."checked_at" is not null and "logistics"."store_deposits"."actual_amount" > 0)));--> statement-breakpoint
-- Tahap 3b catat kasir otomatis (owner 2026-12-09): titipan toko dicatat sebagai Deposit Pelanggan kasir, HRIS hanya membaca
-- (AGENTS.md "Tanpa data ganda HRIS–POS"). Kolom view = kontrak; ubah dengan migrasi baru. Jam kasir UTC tanpa zona → timestamptz.
CREATE VIEW logistics.pos_customer_deposits AS
  SELECT e.id, e.customer_id, e.branch_id, b.name AS branch_name, e.kind, e.amount, e.created_by,
    (e.created_at AT TIME ZONE 'UTC') AS created_at, (e.voided_at IS NOT NULL) AS voided
  FROM petshop.customer_deposit_entries e
  JOIN petshop.branches b ON b.id = e.branch_id;
--> statement-breakpoint
-- Pencatat + catatan pelunasan: satu "Isi Deposit" kasir = pelunasan nota terbuka (catatan bawaan "Dari isi deposit") + sisa
-- TOPUP, oleh orang yang sama pada jam transaksi DB yang sama.
CREATE OR REPLACE VIEW logistics.pos_debt_payments AS
  SELECT p.id, p.debt_id, d.transaction_id, t.trx_number, d.customer_id, p.amount,
    (p.created_at AT TIME ZONE 'UTC') AS created_at, (p.voided_at IS NOT NULL) AS voided, p.created_by, p.note
  FROM petshop.debt_payments p
  JOIN petshop.customer_debts d ON d.id = p.debt_id
  JOIN petshop.transactions t ON t.id = d.transaction_id;
