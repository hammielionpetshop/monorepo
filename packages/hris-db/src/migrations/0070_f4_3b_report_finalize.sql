CREATE TABLE "hris"."performance_corrections" (
	"id" serial PRIMARY KEY NOT NULL,
	"old_report_id" integer NOT NULL,
	"new_report_id" integer NOT NULL,
	"cause" text NOT NULL,
	"reason" text NOT NULL,
	"by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "performance_corrections_cause" CHECK ("hris"."performance_corrections"."cause" in ('ATTENDANCE', 'CASHIER', 'INVALID_REVOKED', 'OTHER')),
	CONSTRAINT "performance_corrections_reason" CHECK (char_length("hris"."performance_corrections"."reason") >= 15)
);
--> statement-breakpoint
CREATE TABLE "hris"."performance_report_lines" (
	"id" serial PRIMARY KEY NOT NULL,
	"report_id" integer NOT NULL,
	"measure_code" text NOT NULL,
	"weight" smallint NOT NULL,
	"weight_used" numeric(7, 3),
	"percent" numeric(7, 3),
	"raw" jsonb NOT NULL,
	"sentence" text NOT NULL,
	"no_data" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hris"."performance_reports" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"period_start" date NOT NULL,
	"version" smallint NOT NULL,
	"stage" text NOT NULL,
	"group_id" integer NOT NULL,
	"group_reason" text NOT NULL,
	"position_id" integer NOT NULL,
	"branch_id" integer NOT NULL,
	"full_period" boolean NOT NULL,
	"overall" numeric(7, 3),
	"flags" jsonb NOT NULL,
	"finalized_by_account_id" integer NOT NULL,
	"finalized_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "performance_reports_stage" CHECK ("hris"."performance_reports"."stage" in ('FINAL', 'CORRECTED')),
	CONSTRAINT "performance_reports_stage_version" CHECK (("hris"."performance_reports"."stage" = 'FINAL') = ("hris"."performance_reports"."version" = 1)),
	CONSTRAINT "performance_reports_period_26" CHECK (extract(day from "hris"."performance_reports"."period_start") = 26)
);
--> statement-breakpoint
CREATE TABLE "hris"."performance_slot_counts" (
	"id" serial PRIMARY KEY NOT NULL,
	"report_id" integer NOT NULL,
	"kind" text NOT NULL,
	"source_id" integer NOT NULL,
	"name" text NOT NULL,
	"quota" integer NOT NULL,
	"done" integer NOT NULL,
	"fallen" integer NOT NULL,
	CONSTRAINT "performance_slot_counts_kind" CHECK ("hris"."performance_slot_counts"."kind" in ('TASK', 'RACK'))
);
--> statement-breakpoint
CREATE TABLE "hris"."task_photo_purges" (
	"file_id" uuid PRIMARY KEY NOT NULL,
	"purged_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "hris"."performance_corrections" ADD CONSTRAINT "performance_corrections_old_report_id_performance_reports_id_fk" FOREIGN KEY ("old_report_id") REFERENCES "hris"."performance_reports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."performance_corrections" ADD CONSTRAINT "performance_corrections_new_report_id_performance_reports_id_fk" FOREIGN KEY ("new_report_id") REFERENCES "hris"."performance_reports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."performance_report_lines" ADD CONSTRAINT "performance_report_lines_report_id_performance_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "hris"."performance_reports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."performance_report_lines" ADD CONSTRAINT "performance_report_lines_measure_code_performance_measures_code_fk" FOREIGN KEY ("measure_code") REFERENCES "hris"."performance_measures"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."performance_reports" ADD CONSTRAINT "performance_reports_group_id_criteria_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "hris"."criteria_groups"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."performance_reports" ADD CONSTRAINT "performance_reports_position_id_positions_id_fk" FOREIGN KEY ("position_id") REFERENCES "hris"."positions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."performance_reports" ADD CONSTRAINT "performance_reports_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "hris"."branches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."performance_slot_counts" ADD CONSTRAINT "performance_slot_counts_report_id_performance_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "hris"."performance_reports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "performance_corrections_new_uq" ON "hris"."performance_corrections" USING btree ("new_report_id");--> statement-breakpoint
CREATE UNIQUE INDEX "performance_report_lines_uq" ON "hris"."performance_report_lines" USING btree ("report_id","measure_code");--> statement-breakpoint
CREATE UNIQUE INDEX "performance_reports_version_uq" ON "hris"."performance_reports" USING btree ("employee_id","period_start","version");--> statement-breakpoint
CREATE INDEX "performance_reports_period_idx" ON "hris"."performance_reports" USING btree ("period_start");--> statement-breakpoint
CREATE UNIQUE INDEX "performance_slot_counts_uq" ON "hris"."performance_slot_counts" USING btree ("report_id","kind","source_id");--> statement-breakpoint
-- Ditulis tangan (spec F4-3 §6–§7): rapor, rincian, salinan hitungan, koreksi, dan catatan buang foto hanya bertambah.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['performance_reports', 'performance_report_lines', 'performance_slot_counts', 'performance_corrections', 'task_photo_purges'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON hris.%I FOR EACH ROW EXECUTE FUNCTION hris.reject_change()', t || '_no_delete', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON hris.%I FOR EACH STATEMENT EXECUTE FUNCTION hris.reject_change()', t || '_no_truncate', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON hris.%I FOR EACH ROW EXECUTE FUNCTION hris.reject_change()', t || '_no_update', t);
  END LOOP;
END $$;
--> statement-breakpoint
-- Awal periode 26 untuk satu tanggal (sama dengan periodOf di kode).
CREATE OR REPLACE FUNCTION "hris"."period_start_of"(d date) RETURNS date LANGUAGE sql IMMUTABLE AS $$
  SELECT (CASE WHEN extract(day from d) >= 26 THEN date_trunc('month', d) ELSE date_trunc('month', d) - interval '1 month' END + interval '25 days')::date
$$;
--> statement-breakpoint
-- Rapor orang itu untuk periode tanggal ini sudah ditetapkan (spec F4-3 §6: Tidak sah terkunci, buang foto).
CREATE OR REPLACE FUNCTION "hris"."performance_finalized"(emp integer, d date) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM hris.performance_reports r WHERE r.employee_id = emp AND r.period_start = hris.period_start_of(d))
$$;
--> statement-breakpoint
-- Isi awal hak Tetapkan (spec F4-3 §2): HR semua cabang; Pemilik/GM dari full_access.
INSERT INTO hris.position_grants (position_id, action, scope)
SELECT p.id, 'performance.finalize', 'ALL'::hris.access_scope
FROM hris.positions p WHERE lower(p.name) = 'hr' AND NOT p.full_access
ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- Isi awal pengaturan (harus ada di registry.ts).
INSERT INTO hris.setting_values (key, value, effective_from, status, reason)
VALUES ('tasks.photo_retention_after_report_days', '60'::jsonb, '2026-01-01', 'ACTIVE', 'Isi awal buku aturan v3 (spec F4-1 §9 no.4, F4-3 §7)');
