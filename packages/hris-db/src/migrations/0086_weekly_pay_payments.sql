-- Gaji 2 jenis tahap 2 (spec docs/work/specs/2026-12-05-hris-gaji-mingguan-design.md): pembayaran uang mingguan staf
-- per orang per minggu Selasa–Senin. Hanya menambah tabel dan hak; data lama tidak diubah.
CREATE TABLE "hris"."weekly_pay_payments" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"week_start" date NOT NULL,
	"week_end" date NOT NULL,
	"batch_id" integer NOT NULL,
	"days" integer NOT NULL,
	"amount" integer NOT NULL,
	"lines" jsonb NOT NULL,
	"money_date" date NOT NULL,
	"method" text NOT NULL,
	"money_place_id" integer NOT NULL,
	"account_tail" text,
	"paid_by_account_id" integer NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by_account_id" integer,
	"cancel_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "weekly_pay_payments_status" CHECK ("hris"."weekly_pay_payments"."status" in ('ACTIVE', 'CANCELLED')),
	CONSTRAINT "weekly_pay_payments_method" CHECK ("hris"."weekly_pay_payments"."method" in ('CASH', 'TRANSFER')),
	CONSTRAINT "weekly_pay_payments_amount" CHECK ("hris"."weekly_pay_payments"."amount" > 0 and "hris"."weekly_pay_payments"."days" > 0),
	CONSTRAINT "weekly_pay_payments_week" CHECK ("hris"."weekly_pay_payments"."week_end" >= "hris"."weekly_pay_payments"."week_start"),
	CONSTRAINT "weekly_pay_payments_cancel_complete" CHECK (("hris"."weekly_pay_payments"."status" = 'CANCELLED') = ("hris"."weekly_pay_payments"."cancelled_at" is not null and "hris"."weekly_pay_payments"."cancel_reason" is not null))
);
--> statement-breakpoint
ALTER TABLE "hris"."weekly_pay_payments" ADD CONSTRAINT "weekly_pay_payments_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "hris"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."weekly_pay_payments" ADD CONSTRAINT "weekly_pay_payments_batch_id_pay_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "hris"."pay_batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "weekly_pay_payments_one_active" ON "hris"."weekly_pay_payments" USING btree ("employee_id","week_start") WHERE "hris"."weekly_pay_payments"."status" = 'ACTIVE';--> statement-breakpoint
CREATE INDEX "weekly_pay_payments_week_idx" ON "hris"."weekly_pay_payments" USING btree ("week_start","status");--> statement-breakpoint
CREATE INDEX "weekly_pay_payments_batch_idx" ON "hris"."weekly_pay_payments" USING btree ("batch_id");
--> statement-breakpoint
-- Catatan uang tidak dihapus; salah bayar dibatalkan beralasan.
CREATE TRIGGER weekly_pay_payments_no_delete BEFORE DELETE ON hris.weekly_pay_payments FOR EACH ROW EXECUTE FUNCTION hris.reject_change();
--> statement-breakpoint
-- Bayar & batal bayar uang mingguan: Finance (keputusan owner 5 Des 2026) + Pemilik/GM (full_access, tanpa baris).
-- Jabatan full_access tidak diberi baris (trigger position_grants_not_full_access menolak; haknya sudah otomatis).
INSERT INTO hris.position_grants (position_id, action, scope)
SELECT p.id, 'weekly_pay.pay', 'ALL'::hris.access_scope FROM hris.positions p WHERE lower(btrim(p.name)) = 'finance' AND NOT p.full_access
ON CONFLICT DO NOTHING;
