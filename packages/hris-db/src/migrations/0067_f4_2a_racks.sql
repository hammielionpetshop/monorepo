CREATE TABLE "hris"."rack_report_photos" (
	"id" serial PRIMARY KEY NOT NULL,
	"report_id" integer NOT NULL,
	"stage" text NOT NULL,
	"seq" smallint NOT NULL,
	"file_id" uuid NOT NULL,
	"taken_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rack_report_photos_stage" CHECK ("hris"."rack_report_photos"."stage" in ('BEFORE', 'AFTER'))
);
--> statement-breakpoint
CREATE TABLE "hris"."rack_reports" (
	"id" serial PRIMARY KEY NOT NULL,
	"rack_id" integer NOT NULL,
	"rack_version" integer NOT NULL,
	"branch_id" integer NOT NULL,
	"work_date" date NOT NULL,
	"reporter_id" integer NOT NULL,
	"status" text NOT NULL,
	"before_at" timestamp with time zone NOT NULL,
	"done_at" timestamp with time zone,
	"note" text,
	"latitude" double precision,
	"longitude" double precision,
	"accuracy_m" double precision,
	"cancelled_at" timestamp with time zone,
	"fallen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rack_reports_status" CHECK ("hris"."rack_reports"."status" in ('WAITING_AFTER', 'DONE', 'FALLEN', 'CANCELLED')),
	CONSTRAINT "rack_reports_done_at" CHECK ("hris"."rack_reports"."status" <> 'DONE' or "hris"."rack_reports"."done_at" is not null),
	CONSTRAINT "rack_reports_location_pair" CHECK (("hris"."rack_reports"."latitude" is null) = ("hris"."rack_reports"."longitude" is null))
);
--> statement-breakpoint
CREATE TABLE "hris"."rack_versions" (
	"id" serial PRIMARY KEY NOT NULL,
	"rack_id" integer NOT NULL,
	"version" integer NOT NULL,
	"pic_employee_id" integer,
	"schedule_kind" text NOT NULL,
	"per_week" smallint,
	"effective_from" date NOT NULL,
	"reason" text,
	"created_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rack_versions_schedule" CHECK ("hris"."rack_versions"."schedule_kind" in ('EVERY_WORKDAY', 'PER_WEEK')),
	CONSTRAINT "rack_versions_per_week" CHECK (("hris"."rack_versions"."schedule_kind" = 'PER_WEEK') = ("hris"."rack_versions"."per_week" is not null) and ("hris"."rack_versions"."per_week" is null or "hris"."rack_versions"."per_week" between 1 and 6))
);
--> statement-breakpoint
CREATE TABLE "hris"."racks" (
	"id" serial PRIMARY KEY NOT NULL,
	"branch_id" integer NOT NULL,
	"name" text NOT NULL,
	"stopped_from" date,
	"stopped_by_account_id" integer,
	"stop_reason" text,
	"created_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "racks_name_not_blank" CHECK (btrim("hris"."racks"."name") <> ''),
	CONSTRAINT "racks_stop_complete" CHECK (("hris"."racks"."stopped_from" is null) = ("hris"."racks"."stopped_by_account_id" is null))
);
--> statement-breakpoint
ALTER TABLE "hris"."rack_report_photos" ADD CONSTRAINT "rack_report_photos_report_id_rack_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "hris"."rack_reports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."rack_report_photos" ADD CONSTRAINT "rack_report_photos_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "hris"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."rack_reports" ADD CONSTRAINT "rack_reports_rack_id_racks_id_fk" FOREIGN KEY ("rack_id") REFERENCES "hris"."racks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."rack_reports" ADD CONSTRAINT "rack_reports_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "hris"."branches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."rack_reports" ADD CONSTRAINT "rack_reports_reporter_id_employees_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "hris"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."rack_versions" ADD CONSTRAINT "rack_versions_rack_id_racks_id_fk" FOREIGN KEY ("rack_id") REFERENCES "hris"."racks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."rack_versions" ADD CONSTRAINT "rack_versions_pic_employee_id_employees_id_fk" FOREIGN KEY ("pic_employee_id") REFERENCES "hris"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."racks" ADD CONSTRAINT "racks_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "hris"."branches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "rack_report_photos_uq" ON "hris"."rack_report_photos" USING btree ("report_id","stage","seq");--> statement-breakpoint
CREATE UNIQUE INDEX "rack_report_photos_file_uq" ON "hris"."rack_report_photos" USING btree ("file_id");--> statement-breakpoint
CREATE INDEX "rack_reports_rack_date_idx" ON "hris"."rack_reports" USING btree ("rack_id","work_date");--> statement-breakpoint
CREATE INDEX "rack_reports_reporter_date_idx" ON "hris"."rack_reports" USING btree ("reporter_id","work_date");--> statement-breakpoint
CREATE UNIQUE INDEX "rack_reports_one_waiting_uq" ON "hris"."rack_reports" USING btree ("rack_id","reporter_id") WHERE "hris"."rack_reports"."status" = 'WAITING_AFTER';--> statement-breakpoint
CREATE UNIQUE INDEX "rack_versions_rack_version_uq" ON "hris"."rack_versions" USING btree ("rack_id","version");--> statement-breakpoint
CREATE INDEX "rack_versions_rack_from_idx" ON "hris"."rack_versions" USING btree ("rack_id","effective_from");--> statement-breakpoint
CREATE INDEX "racks_branch_idx" ON "hris"."racks" USING btree ("branch_id");--> statement-breakpoint
-- Ditulis tangan (spec F4-2 §2): tidak ada yang dihapus; versi rak dan foto tidak diubah.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['racks', 'rack_versions', 'rack_report_photos'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON hris.%I FOR EACH ROW EXECUTE FUNCTION hris.reject_change()', t || '_no_delete', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON hris.%I FOR EACH STATEMENT EXECUTE FUNCTION hris.reject_change()', t || '_no_truncate', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['rack_versions', 'rack_report_photos'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON hris.%I FOR EACH ROW EXECUTE FUNCTION hris.reject_change()', t || '_no_update', t);
  END LOOP;
END $$;
--> statement-breakpoint
-- Rak hanya boleh dihentikan sekali; identitasnya tidak berubah.
CREATE OR REPLACE FUNCTION "hris"."guard_rack_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.branch_id, NEW.name, NEW.created_by_account_id, NEW.created_at) IS DISTINCT FROM (OLD.branch_id, OLD.name, OLD.created_by_account_id, OLD.created_at) THEN
    RAISE EXCEPTION 'Isi rak tidak boleh diubah; buat versi baru.';
  END IF;
  IF OLD.stopped_from IS NOT NULL THEN
    RAISE EXCEPTION 'Rak yang sudah dihentikan tidak bisa diubah.';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER "racks_guard" BEFORE UPDATE ON "hris"."racks" FOR EACH ROW EXECUTE FUNCTION "hris"."guard_rack_change"();
--> statement-breakpoint
-- Laporan rak hanya maju statusnya, sama dengan laporan tugas (KIN-36, 77).
CREATE OR REPLACE FUNCTION "hris"."guard_rack_report_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Laporan rak tidak boleh dihapus; batalkan saja.';
  END IF;
  IF (NEW.rack_id, NEW.rack_version, NEW.branch_id, NEW.work_date, NEW.reporter_id, NEW.before_at, NEW.created_at)
     IS DISTINCT FROM (OLD.rack_id, OLD.rack_version, OLD.branch_id, OLD.work_date, OLD.reporter_id, OLD.before_at, OLD.created_at) THEN
    RAISE EXCEPTION 'Isi laporan rak tidak boleh diubah.';
  END IF;
  IF NOT ((OLD.status = 'WAITING_AFTER' AND NEW.status IN ('DONE', 'FALLEN', 'CANCELLED')) OR (OLD.status = 'DONE' AND NEW.status = 'CANCELLED')) THEN
    RAISE EXCEPTION 'Perubahan status laporan rak tidak sah (% ke %).', OLD.status, NEW.status;
  END IF;
  IF NOT (OLD.status = 'WAITING_AFTER' AND NEW.status = 'DONE')
     AND (NEW.done_at, NEW.note, NEW.latitude, NEW.longitude, NEW.accuracy_m)
         IS DISTINCT FROM (OLD.done_at, OLD.note, OLD.latitude, OLD.longitude, OLD.accuracy_m) THEN
    RAISE EXCEPTION 'Isi laporan rak tidak boleh diubah.';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER "rack_reports_guard" BEFORE UPDATE OR DELETE ON "hris"."rack_reports"
  FOR EACH ROW EXECUTE FUNCTION "hris"."guard_rack_report_change"();
--> statement-breakpoint
CREATE TRIGGER "rack_reports_no_truncate" BEFORE TRUNCATE ON "hris"."rack_reports"
  FOR EACH STATEMENT EXECUTE FUNCTION "hris"."reject_change"();
--> statement-breakpoint
-- Isi awal hak (spec F4-2 §2, KIN-48). Pemilik/GM dari full_access; Finance tidak diberi apa pun.
INSERT INTO hris.position_grants (position_id, action, scope)
SELECT p.id, g.action, g.scope::hris.access_scope
FROM hris.positions p
JOIN (VALUES
  ('hr', 'rack.manage', 'ALL'), ('admin hr', 'rack.manage', 'ALL'),
  ('hr', 'rack.view', 'ALL'), ('admin hr', 'rack.view', 'ALL'),
  ('kepala toko', 'rack.view', 'BRANCH'), ('kepala gudang', 'rack.view', 'BRANCH')
) AS g(position_name, action, scope) ON lower(p.name) = g.position_name
WHERE NOT p.full_access
ON CONFLICT DO NOTHING;
