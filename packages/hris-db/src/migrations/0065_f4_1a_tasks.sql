CREATE TABLE "hris"."task_pics" (
	"id" serial PRIMARY KEY NOT NULL,
	"task_id" integer NOT NULL,
	"branch_id" integer NOT NULL,
	"employee_id" integer NOT NULL,
	"effective_from" date NOT NULL,
	"created_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hris"."task_report_photos" (
	"id" serial PRIMARY KEY NOT NULL,
	"report_id" integer NOT NULL,
	"stage" text NOT NULL,
	"seq" smallint NOT NULL,
	"file_id" uuid NOT NULL,
	"taken_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "task_report_photos_stage" CHECK ("hris"."task_report_photos"."stage" in ('BEFORE', 'AFTER', 'ONE'))
);
--> statement-breakpoint
CREATE TABLE "hris"."task_reports" (
	"id" serial PRIMARY KEY NOT NULL,
	"task_id" integer NOT NULL,
	"task_version" integer NOT NULL,
	"branch_id" integer NOT NULL,
	"work_date" date NOT NULL,
	"reporter_id" integer NOT NULL,
	"team" boolean DEFAULT false NOT NULL,
	"status" text NOT NULL,
	"before_at" timestamp with time zone,
	"done_at" timestamp with time zone,
	"note" text,
	"latitude" double precision,
	"longitude" double precision,
	"accuracy_m" double precision,
	"cancelled_at" timestamp with time zone,
	"fallen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "task_reports_status" CHECK ("hris"."task_reports"."status" in ('WAITING_AFTER', 'DONE', 'FALLEN', 'CANCELLED')),
	CONSTRAINT "task_reports_done_at" CHECK ("hris"."task_reports"."status" <> 'DONE' or "hris"."task_reports"."done_at" is not null),
	CONSTRAINT "task_reports_location_pair" CHECK (("hris"."task_reports"."latitude" is null) = ("hris"."task_reports"."longitude" is null))
);
--> statement-breakpoint
CREATE TABLE "hris"."task_targets" (
	"id" serial PRIMARY KEY NOT NULL,
	"task_id" integer NOT NULL,
	"branch_id" integer NOT NULL,
	"position_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hris"."task_title_versions" (
	"id" serial PRIMARY KEY NOT NULL,
	"title_id" integer NOT NULL,
	"version" integer NOT NULL,
	"name" text NOT NULL,
	"photo_need" text NOT NULL,
	"how_to" text,
	"created_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "task_title_versions_name_not_blank" CHECK (btrim("hris"."task_title_versions"."name") <> ''),
	CONSTRAINT "task_title_versions_photo_need" CHECK ("hris"."task_title_versions"."photo_need" in ('NONE', 'ONE', 'BEFORE_AFTER'))
);
--> statement-breakpoint
CREATE TABLE "hris"."task_titles" (
	"id" serial PRIMARY KEY NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hris"."task_versions" (
	"id" serial PRIMARY KEY NOT NULL,
	"task_id" integer NOT NULL,
	"version" integer NOT NULL,
	"title_version_id" integer NOT NULL,
	"photo_need" text NOT NULL,
	"effective_from" date NOT NULL,
	"created_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "task_versions_photo_need" CHECK ("hris"."task_versions"."photo_need" in ('NONE', 'ONE', 'BEFORE_AFTER'))
);
--> statement-breakpoint
CREATE TABLE "hris"."tasks" (
	"id" serial PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"mode" text NOT NULL,
	"in_report" boolean DEFAULT false NOT NULL,
	"starts_on" date NOT NULL,
	"stopped_from" date,
	"stopped_by_account_id" integer,
	"stop_reason" text,
	"created_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tasks_kind" CHECK ("hris"."tasks"."kind" in ('DAILY', 'WEEKLY', 'PERIOD')),
	CONSTRAINT "tasks_mode" CHECK ("hris"."tasks"."mode" in ('INDIVIDUAL', 'TEAM')),
	CONSTRAINT "tasks_stop_after_start" CHECK ("hris"."tasks"."stopped_from" is null or "hris"."tasks"."stopped_from" >= "hris"."tasks"."starts_on"),
	CONSTRAINT "tasks_stop_complete" CHECK (("hris"."tasks"."stopped_from" is null) = ("hris"."tasks"."stopped_by_account_id" is null))
);
--> statement-breakpoint
ALTER TABLE "hris"."task_pics" ADD CONSTRAINT "task_pics_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "hris"."tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."task_pics" ADD CONSTRAINT "task_pics_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "hris"."branches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."task_pics" ADD CONSTRAINT "task_pics_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "hris"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."task_report_photos" ADD CONSTRAINT "task_report_photos_report_id_task_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "hris"."task_reports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."task_report_photos" ADD CONSTRAINT "task_report_photos_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "hris"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."task_reports" ADD CONSTRAINT "task_reports_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "hris"."tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."task_reports" ADD CONSTRAINT "task_reports_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "hris"."branches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."task_reports" ADD CONSTRAINT "task_reports_reporter_id_employees_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "hris"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."task_targets" ADD CONSTRAINT "task_targets_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "hris"."tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."task_targets" ADD CONSTRAINT "task_targets_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "hris"."branches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."task_targets" ADD CONSTRAINT "task_targets_position_id_positions_id_fk" FOREIGN KEY ("position_id") REFERENCES "hris"."positions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."task_title_versions" ADD CONSTRAINT "task_title_versions_title_id_task_titles_id_fk" FOREIGN KEY ("title_id") REFERENCES "hris"."task_titles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."task_versions" ADD CONSTRAINT "task_versions_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "hris"."tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."task_versions" ADD CONSTRAINT "task_versions_title_version_id_task_title_versions_id_fk" FOREIGN KEY ("title_version_id") REFERENCES "hris"."task_title_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "task_pics_task_branch_idx" ON "hris"."task_pics" USING btree ("task_id","branch_id","effective_from");--> statement-breakpoint
CREATE UNIQUE INDEX "task_report_photos_uq" ON "hris"."task_report_photos" USING btree ("report_id","stage","seq");--> statement-breakpoint
CREATE UNIQUE INDEX "task_report_photos_file_uq" ON "hris"."task_report_photos" USING btree ("file_id");--> statement-breakpoint
CREATE INDEX "task_reports_task_date_idx" ON "hris"."task_reports" USING btree ("task_id","work_date");--> statement-breakpoint
CREATE INDEX "task_reports_reporter_date_idx" ON "hris"."task_reports" USING btree ("reporter_id","work_date");--> statement-breakpoint
CREATE UNIQUE INDEX "task_reports_one_waiting_uq" ON "hris"."task_reports" USING btree ("task_id","reporter_id") WHERE "hris"."task_reports"."status" = 'WAITING_AFTER' and not "hris"."task_reports"."team";--> statement-breakpoint
CREATE UNIQUE INDEX "task_reports_one_team_uq" ON "hris"."task_reports" USING btree ("task_id","branch_id","work_date") WHERE "hris"."task_reports"."team" and "hris"."task_reports"."status" in ('WAITING_AFTER', 'DONE');--> statement-breakpoint
CREATE UNIQUE INDEX "task_targets_uq" ON "hris"."task_targets" USING btree ("task_id","branch_id","position_id");--> statement-breakpoint
CREATE UNIQUE INDEX "task_title_versions_title_version_uq" ON "hris"."task_title_versions" USING btree ("title_id","version");--> statement-breakpoint
CREATE UNIQUE INDEX "task_versions_task_version_uq" ON "hris"."task_versions" USING btree ("task_id","version");--> statement-breakpoint
-- Ditulis tangan (spec F4-1 §2): tidak ada yang dihapus (KIN-50); versi, sasaran, PIC, dan foto tidak diubah.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['task_titles', 'task_title_versions', 'tasks', 'task_versions', 'task_targets', 'task_pics', 'task_report_photos'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON hris.%I FOR EACH ROW EXECUTE FUNCTION hris.reject_change()', t || '_no_delete', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON hris.%I FOR EACH STATEMENT EXECUTE FUNCTION hris.reject_change()', t || '_no_truncate', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['task_title_versions', 'task_versions', 'task_targets', 'task_pics', 'task_report_photos'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON hris.%I FOR EACH ROW EXECUTE FUNCTION hris.reject_change()', t || '_no_update', t);
  END LOOP;
END $$;
--> statement-breakpoint
-- Laporan hanya maju statusnya (KIN-36, 77): WAITING_AFTER → DONE / FALLEN / CANCELLED, DONE → CANCELLED.
-- Isi laporan tidak berubah; jam selesai, catatan, dan lokasi hanya diisi saat WAITING_AFTER → DONE.
CREATE OR REPLACE FUNCTION "hris"."guard_task_report_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Laporan tugas tidak boleh dihapus; batalkan saja.';
  END IF;
  IF (NEW.task_id, NEW.task_version, NEW.branch_id, NEW.work_date, NEW.reporter_id, NEW.team, NEW.before_at, NEW.created_at)
     IS DISTINCT FROM (OLD.task_id, OLD.task_version, OLD.branch_id, OLD.work_date, OLD.reporter_id, OLD.team, OLD.before_at, OLD.created_at) THEN
    RAISE EXCEPTION 'Isi laporan tugas tidak boleh diubah.';
  END IF;
  IF NOT ((OLD.status = 'WAITING_AFTER' AND NEW.status IN ('DONE', 'FALLEN', 'CANCELLED')) OR (OLD.status = 'DONE' AND NEW.status = 'CANCELLED')) THEN
    RAISE EXCEPTION 'Perubahan status laporan tugas tidak sah (% ke %).', OLD.status, NEW.status;
  END IF;
  IF NOT (OLD.status = 'WAITING_AFTER' AND NEW.status = 'DONE')
     AND (NEW.done_at, NEW.note, NEW.latitude, NEW.longitude, NEW.accuracy_m)
         IS DISTINCT FROM (OLD.done_at, OLD.note, OLD.latitude, OLD.longitude, OLD.accuracy_m) THEN
    RAISE EXCEPTION 'Isi laporan tugas tidak boleh diubah.';
  END IF;
  IF OLD.cancelled_at IS NOT NULL OR OLD.fallen_at IS NOT NULL THEN
    RAISE EXCEPTION 'Laporan tugas yang sudah dibatalkan atau gugur tidak bisa diubah.';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER "task_reports_guard" BEFORE UPDATE OR DELETE ON "hris"."task_reports"
  FOR EACH ROW EXECUTE FUNCTION "hris"."guard_task_report_change"();
--> statement-breakpoint
CREATE TRIGGER "task_reports_no_truncate" BEFORE TRUNCATE ON "hris"."task_reports"
  FOR EACH STATEMENT EXECUTE FUNCTION "hris"."reject_change"();
--> statement-breakpoint
-- Isi awal hak (spec F4-1 §2, KIN-48). Pemilik/GM dari full_access; Finance tidak diberi apa pun.
INSERT INTO hris.position_grants (position_id, action, scope)
SELECT p.id, 'task.self.report', 'SELF'::hris.access_scope
FROM hris.positions p WHERE NOT p.full_access AND lower(p.name) <> 'finance'
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO hris.position_grants (position_id, action, scope)
SELECT p.id, g.action, g.scope::hris.access_scope
FROM hris.positions p
JOIN (VALUES
  ('hr', 'task.title.manage', 'ALL'), ('admin hr', 'task.title.manage', 'ALL'),
  ('hr', 'task.manage', 'ALL'), ('admin hr', 'task.manage', 'ALL'),
  ('kepala toko', 'task.manage', 'BRANCH'), ('kepala gudang', 'task.manage', 'BRANCH'),
  ('hr', 'task.in_report.mark', 'ALL'),
  ('hr', 'task.progress.view', 'ALL'), ('admin hr', 'task.progress.view', 'ALL'),
  ('kepala toko', 'task.progress.view', 'BRANCH'), ('kepala gudang', 'task.progress.view', 'BRANCH')
) AS g(position_name, action, scope) ON lower(p.name) = g.position_name
WHERE NOT p.full_access
ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- Isi awal pengaturan (harus ada di registry.ts). KIN-35, 75.
INSERT INTO hris.setting_values (key, value, effective_from, status, reason)
VALUES ('tasks.photo_gap_minutes', '5'::jsonb, '2026-01-01', 'ACTIVE', 'Isi awal buku aturan v3 (KIN-35)'),
       ('tasks.photo_max_age_minutes', '2'::jsonb, '2026-01-01', 'ACTIVE', 'Isi awal buku aturan v3 (KIN-75)');
