-- Gaji 2 jenis tahap 1 (spec docs/work/specs/2026-12-05-hris-gaji-mingguan-design.md): tarif harian uang mingguan per orang,
-- bertanggal mulai tanggal 26. Hanya menambah tabel; data lama tidak diubah.
CREATE TABLE "hris"."weekly_pay_rates" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"effective_from" date NOT NULL,
	"daily_rate" integer NOT NULL,
	"reason" text NOT NULL,
	"created_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by_account_id" integer,
	"cancel_reason" text,
	CONSTRAINT "weekly_pay_rates_period_start" CHECK (extract(day from "hris"."weekly_pay_rates"."effective_from") = 26),
	CONSTRAINT "weekly_pay_rates_rate" CHECK ("hris"."weekly_pay_rates"."daily_rate" >= 0 and "hris"."weekly_pay_rates"."daily_rate" <= 10000000),
	CONSTRAINT "weekly_pay_rates_reason_not_blank" CHECK (btrim("hris"."weekly_pay_rates"."reason") <> ''),
	CONSTRAINT "weekly_pay_rates_cancel_complete" CHECK (("hris"."weekly_pay_rates"."cancelled_at" is null) = ("hris"."weekly_pay_rates"."cancel_reason" is null))
);
--> statement-breakpoint
ALTER TABLE "hris"."weekly_pay_rates" ADD CONSTRAINT "weekly_pay_rates_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "hris"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "weekly_pay_rates_person_idx" ON "hris"."weekly_pay_rates" USING btree ("employee_id","effective_from");--> statement-breakpoint
CREATE UNIQUE INDEX "weekly_pay_rates_one_per_date" ON "hris"."weekly_pay_rates" USING btree ("employee_id","effective_from") WHERE "hris"."weekly_pay_rates"."cancelled_at" is null;