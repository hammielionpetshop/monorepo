CREATE TABLE "hris"."task_due_changes" (
	"id" serial PRIMARY KEY NOT NULL,
	"task_id" integer NOT NULL,
	"old_due" date NOT NULL,
	"new_due" date NOT NULL,
	"reason" text NOT NULL,
	"created_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "task_due_changes_reason_not_blank" CHECK (btrim("hris"."task_due_changes"."reason") <> '')
);
--> statement-breakpoint
CREATE TABLE "hris"."task_final_reviews" (
	"id" serial PRIMARY KEY NOT NULL,
	"report_id" integer NOT NULL,
	"decision" text NOT NULL,
	"note" text,
	"reviewer_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "task_final_reviews_decision" CHECK ("hris"."task_final_reviews"."decision" in ('APPROVED', 'REVISION')),
	CONSTRAINT "task_final_reviews_revision_note" CHECK ("hris"."task_final_reviews"."decision" <> 'REVISION' or btrim(coalesce("hris"."task_final_reviews"."note", '')) <> '')
);
--> statement-breakpoint
CREATE TABLE "hris"."task_target_people" (
	"id" serial PRIMARY KEY NOT NULL,
	"task_id" integer NOT NULL,
	"employee_id" integer NOT NULL,
	"branch_id" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "hris"."tasks" DROP CONSTRAINT "tasks_kind";--> statement-breakpoint
DROP INDEX "hris"."task_reports_one_team_uq";--> statement-breakpoint
ALTER TABLE "hris"."task_reports" ADD COLUMN "stage" text;--> statement-breakpoint
ALTER TABLE "hris"."tasks" ADD COLUMN "due_date" date;--> statement-breakpoint
ALTER TABLE "hris"."task_due_changes" ADD CONSTRAINT "task_due_changes_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "hris"."tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."task_final_reviews" ADD CONSTRAINT "task_final_reviews_report_id_task_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "hris"."task_reports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."task_target_people" ADD CONSTRAINT "task_target_people_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "hris"."tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."task_target_people" ADD CONSTRAINT "task_target_people_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "hris"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."task_target_people" ADD CONSTRAINT "task_target_people_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "hris"."branches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "task_due_changes_task_idx" ON "hris"."task_due_changes" USING btree ("task_id");--> statement-breakpoint
CREATE UNIQUE INDEX "task_final_reviews_report_uq" ON "hris"."task_final_reviews" USING btree ("report_id");--> statement-breakpoint
CREATE UNIQUE INDEX "task_target_people_uq" ON "hris"."task_target_people" USING btree ("task_id","employee_id");--> statement-breakpoint
CREATE UNIQUE INDEX "task_reports_one_team_waiting_uq" ON "hris"."task_reports" USING btree ("task_id","branch_id") WHERE "hris"."task_reports"."team" and "hris"."task_reports"."stage" is not null and "hris"."task_reports"."status" = 'WAITING_AFTER';--> statement-breakpoint
CREATE UNIQUE INDEX "task_reports_one_team_uq" ON "hris"."task_reports" USING btree ("task_id","branch_id","work_date") WHERE "hris"."task_reports"."team" and "hris"."task_reports"."stage" is null and "hris"."task_reports"."status" in ('WAITING_AFTER', 'DONE');--> statement-breakpoint
ALTER TABLE "hris"."task_reports" ADD CONSTRAINT "task_reports_stage" CHECK ("hris"."task_reports"."stage" is null or "hris"."task_reports"."stage" in ('PROGRESS', 'FINAL'));--> statement-breakpoint
ALTER TABLE "hris"."tasks" ADD CONSTRAINT "tasks_due_once" CHECK (("hris"."tasks"."kind" = 'ONCE') = ("hris"."tasks"."due_date" is not null));--> statement-breakpoint
ALTER TABLE "hris"."tasks" ADD CONSTRAINT "tasks_kind" CHECK ("hris"."tasks"."kind" in ('DAILY', 'WEEKLY', 'PERIOD', 'ONCE'));--> statement-breakpoint
-- Ditulis tangan (spec F4-1 §6): sasaran orang, keputusan periksa, dan jejak tenggat tidak diubah/dihapus (KIN-50).
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['task_target_people', 'task_final_reviews', 'task_due_changes'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON hris.%I FOR EACH ROW EXECUTE FUNCTION hris.reject_change()', t || '_no_delete', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON hris.%I FOR EACH ROW EXECUTE FUNCTION hris.reject_change()', t || '_no_update', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON hris.%I FOR EACH STATEMENT EXECUTE FUNCTION hris.reject_change()', t || '_no_truncate', t);
  END LOOP;
END $$;
--> statement-breakpoint
-- Penjaga laporan (0065) ditambah kolom `stage`: tahap laporan sekali jalan juga tidak boleh diubah.
CREATE OR REPLACE FUNCTION "hris"."guard_task_report_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Laporan tugas tidak boleh dihapus; batalkan saja.';
  END IF;
  IF (NEW.task_id, NEW.task_version, NEW.branch_id, NEW.work_date, NEW.reporter_id, NEW.team, NEW.stage, NEW.before_at, NEW.created_at)
     IS DISTINCT FROM (OLD.task_id, OLD.task_version, OLD.branch_id, OLD.work_date, OLD.reporter_id, OLD.team, OLD.stage, OLD.before_at, OLD.created_at) THEN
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
  IF NEW.status = 'CANCELLED' AND EXISTS (SELECT 1 FROM hris.task_final_reviews r WHERE r.report_id = OLD.id) THEN
    RAISE EXCEPTION 'Laporan akhir yang sudah diperiksa tidak bisa dibatalkan.';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
-- Hak Periksa Laporan Akhir (spec F4-1 §6, KIN-49). Pemilik/GM dari full_access; pembuat tugas selalu boleh memeriksa.
INSERT INTO hris.position_grants (position_id, action, scope)
SELECT p.id, g.action, g.scope::hris.access_scope
FROM hris.positions p
JOIN (VALUES
  ('hr', 'task.final.review', 'ALL'),
  ('kepala toko', 'task.final.review', 'BRANCH'), ('kepala gudang', 'task.final.review', 'BRANCH')
) AS g(position_name, action, scope) ON lower(p.name) = g.position_name
WHERE NOT p.full_access
ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- Isi awal pengaturan (harus ada di registry.ts).
INSERT INTO hris.setting_values (key, value, effective_from, status, reason)
VALUES ('tasks.final_review_flag_workdays', '3'::jsonb, '2026-01-01', 'ACTIVE', 'Isi awal buku aturan v3 (spec F4-1 §6)');
