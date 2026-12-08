-- Penggajian tahap 2 (spec docs/work/specs/2026-12-08-hris-pelunasan-gaji-design.md): pelunasan gaji s.d. tanggal.
-- Hanya menambah tabel; data lama tidak diubah. Hak bayar memakai `payslip.pay` (Pemilik/GM) yang sudah ada.
CREATE TABLE "hris"."salary_settlements" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"period_start" date NOT NULL,
	"up_to" date NOT NULL,
	"batch_id" integer NOT NULL,
	"income" integer NOT NULL,
	"already_paid" integer NOT NULL,
	"deducted" integer NOT NULL,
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
	CONSTRAINT "salary_settlements_status" CHECK ("hris"."salary_settlements"."status" in ('ACTIVE', 'CANCELLED')),
	CONSTRAINT "salary_settlements_method" CHECK ("hris"."salary_settlements"."method" in ('CASH', 'TRANSFER')),
	CONSTRAINT "salary_settlements_amount" CHECK ("hris"."salary_settlements"."amount" > 0 and "hris"."salary_settlements"."income" >= 0 and "hris"."salary_settlements"."already_paid" >= 0 and "hris"."salary_settlements"."deducted" >= 0),
	CONSTRAINT "salary_settlements_range" CHECK ("hris"."salary_settlements"."up_to" >= "hris"."salary_settlements"."period_start" and extract(day from "hris"."salary_settlements"."period_start") = 26),
	CONSTRAINT "salary_settlements_cancel_complete" CHECK (("hris"."salary_settlements"."status" = 'CANCELLED') = ("hris"."salary_settlements"."cancelled_at" is not null and "hris"."salary_settlements"."cancel_reason" is not null))
);
--> statement-breakpoint
ALTER TABLE "hris"."salary_settlements" ADD CONSTRAINT "salary_settlements_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "hris"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."salary_settlements" ADD CONSTRAINT "salary_settlements_batch_id_pay_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "hris"."pay_batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "salary_settlements_one_active" ON "hris"."salary_settlements" USING btree ("employee_id","period_start","up_to") WHERE "hris"."salary_settlements"."status" = 'ACTIVE';--> statement-breakpoint
CREATE INDEX "salary_settlements_period_idx" ON "hris"."salary_settlements" USING btree ("period_start","status");--> statement-breakpoint
CREATE INDEX "salary_settlements_batch_idx" ON "hris"."salary_settlements" USING btree ("batch_id");
--> statement-breakpoint
-- Catatan uang tidak dihapus; salah bayar dibatalkan beralasan.
CREATE TRIGGER salary_settlements_no_delete BEFORE DELETE ON hris.salary_settlements FOR EACH ROW EXECUTE FUNCTION hris.reject_change();
