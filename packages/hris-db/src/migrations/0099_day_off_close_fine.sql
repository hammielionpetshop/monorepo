-- Libur berdekatan boleh dengan denda, libur dadakan baru berlaku sesudah ACC (keputusan owner 15 Des 2026,
-- spec docs/work/specs/2026-12-15-hris-libur-berdekatan-sakit-design.md). Hanya menambah; baris lama tetap berlaku seperti semula.
ALTER TYPE "hris"."pay_waiver_fine_kind" ADD VALUE 'DAY_OFF_CLOSE';--> statement-breakpoint
ALTER TABLE "hris"."day_off_picks" ADD COLUMN "needs_approval" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "hris"."day_off_picks" ADD COLUMN "close_fine" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE OR REPLACE FUNCTION hris.guard_day_off_pick() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status <> 'ACTIVE'
     OR (NEW.employee_id, NEW.period_start, NEW.off_date, NEW.origin, NEW.created_by_account_id, NEW.created_at)
        IS DISTINCT FROM (OLD.employee_id, OLD.period_start, OLD.off_date, OLD.origin, OLD.created_by_account_id, OLD.created_at)
     OR (NEW.swap_invitation_id, NEW.replacement_id, NEW.note, NEW.needs_approval, NEW.close_fine)
        IS DISTINCT FROM (OLD.swap_invitation_id, OLD.replacement_id, OLD.note, OLD.needs_approval, OLD.close_fine) THEN
    RAISE EXCEPTION 'Libur tidak bisa diubah; lepas, geser, atau cabut lewat pintunya.';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
-- Denda dihitung hanya untuk libur bertanda close_fine sejak 26 Des 2026 (CLOSE_FINE_FROM), jadi isi awal tidak berlaku mundur.
INSERT INTO hris.setting_values (key, value, effective_from, status, reason) VALUES
  ('payroll.fine_day_off_close', '5000'::jsonb, '2026-10-26', 'ACTIVE', 'Keputusan owner 15 Des 2026: libur berdekatan boleh dengan denda Rp5.000');
