-- Kehilangan barang periode lalu (spec docs/work/specs/2027-01-01-hris-kehilangan-periode-lalu-design.md).
-- 1. Bagian kehilangan barang satu orang bisa ditiadakan Pemilik/GM; bagiannya ditanggung kantor.
CREATE TABLE "hris"."inventory_loss_waivers" (
	"id" serial PRIMARY KEY NOT NULL,
	"loss_id" integer NOT NULL,
	"employee_id" integer NOT NULL,
	"reason" text NOT NULL,
	"created_by_account_id" integer NOT NULL,
	"created_by_employee_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by_account_id" integer,
	"cancel_reason" text,
	CONSTRAINT "inventory_loss_waivers_not_self" CHECK ("hris"."inventory_loss_waivers"."employee_id" <> "hris"."inventory_loss_waivers"."created_by_employee_id"),
	CONSTRAINT "inventory_loss_waivers_reason_not_blank" CHECK (btrim("hris"."inventory_loss_waivers"."reason") <> ''),
	CONSTRAINT "inventory_loss_waivers_cancel_complete" CHECK (("hris"."inventory_loss_waivers"."cancelled_at" is null) = ("hris"."inventory_loss_waivers"."cancel_reason" is null))
);
--> statement-breakpoint
ALTER TABLE "hris"."inventory_loss_waivers" ADD CONSTRAINT "inventory_loss_waivers_loss_id_inventory_losses_id_fk" FOREIGN KEY ("loss_id") REFERENCES "hris"."inventory_losses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."inventory_loss_waivers" ADD CONSTRAINT "inventory_loss_waivers_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "hris"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."inventory_loss_waivers" ADD CONSTRAINT "inventory_loss_waivers_created_by_employee_id_employees_id_fk" FOREIGN KEY ("created_by_employee_id") REFERENCES "hris"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_loss_waivers_one_active" ON "hris"."inventory_loss_waivers" USING btree ("loss_id","employee_id") WHERE "hris"."inventory_loss_waivers"."cancelled_at" is null;--> statement-breakpoint
CREATE TRIGGER inventory_loss_waivers_no_delete BEFORE DELETE ON hris.inventory_loss_waivers FOR EACH ROW EXECUTE FUNCTION hris.reject_change();
--> statement-breakpoint
CREATE TRIGGER inventory_loss_waivers_no_truncate BEFORE TRUNCATE ON hris.inventory_loss_waivers FOR EACH STATEMENT EXECUTE FUNCTION hris.reject_change();
--> statement-breakpoint
-- 2. Persen kantor cabang yang salah boleh diganti untuk periode berjalan dan satu periode lalu (selama slip belum ditutup,
--    dijaga layanan). Nilai lama tidak ditimpa: ditandai CANCELLED lalu ditulis baris baru. Kunci lain tetap seperti semula.
CREATE OR REPLACE FUNCTION "hris"."guard_setting_value"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  today date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  previous_period date := (date_trunc('month', today - 25) + interval '25 days' - interval '1 month')::date;
BEGIN
  IF (NEW.key, NEW.target_kind, NEW.target_id, NEW.value, NEW.effective_from, NEW.reason, NEW.created_by_account_id, NEW.created_at)
     IS DISTINCT FROM
     (OLD.key, OLD.target_kind, OLD.target_id, OLD.value, OLD.effective_from, OLD.reason, OLD.created_by_account_id, OLD.created_at) THEN
    RAISE EXCEPTION 'Nilai pengaturan tidak boleh diubah; buat nilai baru bertanggal.' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
       (OLD.status = 'PROPOSED' AND NEW.status IN ('ACTIVE', 'CANCELLED'))
    OR (OLD.status = 'ACTIVE' AND NEW.status = 'CANCELLED'
        AND (OLD.effective_from > today
          OR (OLD.key = 'payroll.loss_office_percent' AND OLD.target_kind = 'BRANCH' AND OLD.effective_from >= previous_period)))
  ) THEN
    RAISE EXCEPTION 'Perubahan status pengaturan % ke % tidak diizinkan.', OLD.status, NEW.status USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
