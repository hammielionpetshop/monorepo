-- Kunci absen 7 hari tidak masuk (keputusan owner 12 Des 2026, spec docs/work/specs/2026-12-12-hris-kunci-absen-7-hari-design.md).
-- Kunci lahir bersama tanda tidak masuk berturut-turut (absence_streak_flags) yang lahir SESUDAH migrasi ini; tanda lama tidak
-- dikunci (keputusan owner butir 8), jadi tidak ada isian mundur. Dibuka Pemilik/GM dari Data Karyawan dengan catatan wajib.
-- Kedua tabel hanya tambah: kunci tidak diubah/dihapus, pembukaan dicatat sebagai baris tersendiri (satu per kunci).
CREATE TABLE "hris"."attendance_locks" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"flag_id" integer NOT NULL,
	"start_date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hris"."attendance_lock_openings" (
	"id" serial PRIMARY KEY NOT NULL,
	"lock_id" integer NOT NULL,
	"note" text NOT NULL,
	"by_account_id" integer NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attendance_lock_openings_note_not_blank" CHECK (btrim("hris"."attendance_lock_openings"."note") <> '')
);
--> statement-breakpoint
ALTER TABLE "hris"."attendance_locks" ADD CONSTRAINT "attendance_locks_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "hris"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."attendance_locks" ADD CONSTRAINT "attendance_locks_flag_id_absence_streak_flags_id_fk" FOREIGN KEY ("flag_id") REFERENCES "hris"."absence_streak_flags"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."attendance_lock_openings" ADD CONSTRAINT "attendance_lock_openings_lock_id_attendance_locks_id_fk" FOREIGN KEY ("lock_id") REFERENCES "hris"."attendance_locks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "attendance_locks_flag_unique" ON "hris"."attendance_locks" USING btree ("flag_id");--> statement-breakpoint
CREATE INDEX "attendance_locks_employee_idx" ON "hris"."attendance_locks" USING btree ("employee_id");--> statement-breakpoint
CREATE UNIQUE INDEX "attendance_lock_openings_lock_unique" ON "hris"."attendance_lock_openings" USING btree ("lock_id");--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['attendance_locks','attendance_lock_openings'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON hris.%I FOR EACH ROW EXECUTE FUNCTION hris.reject_change()', t || '_no_delete', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON hris.%I FOR EACH STATEMENT EXECUTE FUNCTION hris.reject_change()', t || '_no_truncate', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON hris.%I FOR EACH ROW EXECUTE FUNCTION hris.reject_change()', t || '_no_update', t);
  END LOOP;
END $$;
--> statement-breakpoint
-- Izin dan sakit paling lama 3 hari kerja per pengajuan (owner 12 Des 2026); lebih dari itu diajukan lagi.
INSERT INTO hris.setting_values (key, value, effective_from, status, reason) VALUES
  ('attendance.absence_request_max_workdays', '3'::jsonb, '2026-01-01', 'ACTIVE', 'Isi awal kunci absen (owner 12 Des 2026): izin/sakit maks 3 hari kerja per pengajuan');
