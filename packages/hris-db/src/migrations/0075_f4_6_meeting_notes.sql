CREATE TABLE "hris"."meeting_note_files" (
	"id" serial PRIMARY KEY NOT NULL,
	"version_id" integer NOT NULL,
	"seq" smallint NOT NULL,
	"file_id" uuid NOT NULL,
	CONSTRAINT "meeting_note_files_seq" CHECK ("hris"."meeting_note_files"."seq" between 1 and 5)
);
--> statement-breakpoint
CREATE TABLE "hris"."meeting_note_opens" (
	"id" serial PRIMARY KEY NOT NULL,
	"note_id" integer NOT NULL,
	"employee_id" integer NOT NULL,
	"version" integer NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hris"."meeting_note_recipients" (
	"id" serial PRIMARY KEY NOT NULL,
	"version_id" integer NOT NULL,
	"employee_id" integer NOT NULL,
	"since_version" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hris"."meeting_note_rules" (
	"id" serial PRIMARY KEY NOT NULL,
	"note_id" integer NOT NULL,
	"announcement_draft_id" integer NOT NULL,
	"created_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hris"."meeting_note_tasks" (
	"id" serial PRIMARY KEY NOT NULL,
	"note_id" integer NOT NULL,
	"task_id" integer NOT NULL,
	"added_in_version" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hris"."meeting_note_uploads" (
	"file_id" uuid PRIMARY KEY NOT NULL,
	"file_name" text NOT NULL,
	"created_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hris"."meeting_note_versions" (
	"id" serial PRIMARY KEY NOT NULL,
	"note_id" integer NOT NULL,
	"version" integer NOT NULL,
	"title" text NOT NULL,
	"met_on" date NOT NULL,
	"body" text NOT NULL,
	"target" jsonb NOT NULL,
	"changed_parts" text[] DEFAULT '{}' NOT NULL,
	"change_summary" text,
	"created_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meeting_note_versions_text" CHECK (btrim("hris"."meeting_note_versions"."title") <> '' and btrim("hris"."meeting_note_versions"."body") <> ''),
	CONSTRAINT "meeting_note_versions_change" CHECK (("hris"."meeting_note_versions"."version" = 1) = ("hris"."meeting_note_versions"."change_summary" is null))
);
--> statement-breakpoint
CREATE TABLE "hris"."meeting_notes" (
	"id" serial PRIMARY KEY NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"draft" jsonb,
	"created_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_account_id" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	"withdrawn_at" timestamp with time zone,
	"withdrawn_by_account_id" integer,
	"withdraw_reason" text,
	CONSTRAINT "meeting_notes_status" CHECK ("hris"."meeting_notes"."status" in ('DRAFT', 'PUBLISHED', 'WITHDRAWN', 'DISCARDED')),
	CONSTRAINT "meeting_notes_draft" CHECK ("hris"."meeting_notes"."status" <> 'DRAFT' or "hris"."meeting_notes"."draft" is not null),
	CONSTRAINT "meeting_notes_published" CHECK (("hris"."meeting_notes"."status" in ('PUBLISHED', 'WITHDRAWN')) = ("hris"."meeting_notes"."published_at" is not null)),
	CONSTRAINT "meeting_notes_withdrawn" CHECK ("hris"."meeting_notes"."status" <> 'WITHDRAWN' or ("hris"."meeting_notes"."withdrawn_at" is not null and "hris"."meeting_notes"."withdrawn_by_account_id" is not null and btrim(coalesce("hris"."meeting_notes"."withdraw_reason", '')) <> ''))
);
--> statement-breakpoint
ALTER TABLE "hris"."files" DROP CONSTRAINT "files_mime_allowed";--> statement-breakpoint
ALTER TABLE "hris"."meeting_note_files" ADD CONSTRAINT "meeting_note_files_version_id_meeting_note_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "hris"."meeting_note_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."meeting_note_files" ADD CONSTRAINT "meeting_note_files_file_id_meeting_note_uploads_file_id_fk" FOREIGN KEY ("file_id") REFERENCES "hris"."meeting_note_uploads"("file_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."meeting_note_opens" ADD CONSTRAINT "meeting_note_opens_note_id_meeting_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "hris"."meeting_notes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."meeting_note_opens" ADD CONSTRAINT "meeting_note_opens_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "hris"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."meeting_note_recipients" ADD CONSTRAINT "meeting_note_recipients_version_id_meeting_note_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "hris"."meeting_note_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."meeting_note_recipients" ADD CONSTRAINT "meeting_note_recipients_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "hris"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."meeting_note_rules" ADD CONSTRAINT "meeting_note_rules_note_id_meeting_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "hris"."meeting_notes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."meeting_note_rules" ADD CONSTRAINT "meeting_note_rules_announcement_draft_id_announcement_drafts_id_fk" FOREIGN KEY ("announcement_draft_id") REFERENCES "hris"."announcement_drafts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."meeting_note_tasks" ADD CONSTRAINT "meeting_note_tasks_note_id_meeting_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "hris"."meeting_notes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."meeting_note_tasks" ADD CONSTRAINT "meeting_note_tasks_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "hris"."tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."meeting_note_uploads" ADD CONSTRAINT "meeting_note_uploads_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "hris"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."meeting_note_versions" ADD CONSTRAINT "meeting_note_versions_note_id_meeting_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "hris"."meeting_notes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "meeting_note_files_seq_uq" ON "hris"."meeting_note_files" USING btree ("version_id","seq");--> statement-breakpoint
CREATE UNIQUE INDEX "meeting_note_files_file_uq" ON "hris"."meeting_note_files" USING btree ("version_id","file_id");--> statement-breakpoint
CREATE INDEX "meeting_note_files_file_idx" ON "hris"."meeting_note_files" USING btree ("file_id");--> statement-breakpoint
CREATE UNIQUE INDEX "meeting_note_opens_uq" ON "hris"."meeting_note_opens" USING btree ("note_id","employee_id","version");--> statement-breakpoint
CREATE UNIQUE INDEX "meeting_note_recipients_uq" ON "hris"."meeting_note_recipients" USING btree ("version_id","employee_id");--> statement-breakpoint
CREATE INDEX "meeting_note_recipients_employee_idx" ON "hris"."meeting_note_recipients" USING btree ("employee_id");--> statement-breakpoint
CREATE UNIQUE INDEX "meeting_note_rules_uq" ON "hris"."meeting_note_rules" USING btree ("note_id","announcement_draft_id");--> statement-breakpoint
CREATE UNIQUE INDEX "meeting_note_tasks_task_uq" ON "hris"."meeting_note_tasks" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "meeting_note_tasks_note_idx" ON "hris"."meeting_note_tasks" USING btree ("note_id");--> statement-breakpoint
CREATE UNIQUE INDEX "meeting_note_versions_uq" ON "hris"."meeting_note_versions" USING btree ("note_id","version");--> statement-breakpoint
CREATE INDEX "meeting_notes_status_idx" ON "hris"."meeting_notes" USING btree ("status");--> statement-breakpoint
ALTER TABLE "hris"."files" ADD CONSTRAINT "files_mime_allowed" CHECK ("hris"."files"."mime" in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf'));
--> statement-breakpoint
-- Ditulis tangan (spec F4-6 §3): tidak ada baris Catatan Rapat yang dihapus; selain meeting_notes semuanya hanya bertambah.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['meeting_notes', 'meeting_note_versions', 'meeting_note_uploads', 'meeting_note_files', 'meeting_note_recipients', 'meeting_note_tasks', 'meeting_note_rules', 'meeting_note_opens'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON hris.%I FOR EACH ROW EXECUTE FUNCTION hris.reject_change()', t || '_no_delete', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON hris.%I FOR EACH STATEMENT EXECUTE FUNCTION hris.reject_change()', t || '_no_truncate', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['meeting_note_versions', 'meeting_note_uploads', 'meeting_note_files', 'meeting_note_recipients', 'meeting_note_tasks', 'meeting_note_rules', 'meeting_note_opens'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON hris.%I FOR EACH ROW EXECUTE FUNCTION hris.reject_change()', t || '_no_update', t);
  END LOOP;
END $$;
--> statement-breakpoint
-- Status hanya maju: draf diubah bebas, lalu terbit / dibuang; yang terbit hanya bisa ditarik.
CREATE OR REPLACE FUNCTION "hris"."guard_meeting_note_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.id <> OLD.id OR NEW.created_by_account_id <> OLD.created_by_account_id OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Pembuat catatan rapat tidak boleh diubah.';
  END IF;
  IF OLD.status = 'DRAFT' AND NEW.status IN ('DRAFT', 'PUBLISHED', 'DISCARDED') THEN
    RETURN NEW;
  END IF;
  IF OLD.status = 'PUBLISHED' AND NEW.status = 'WITHDRAWN' AND NEW.published_at = OLD.published_at AND NEW.draft IS NULL THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Catatan rapat yang sudah terbit hanya bisa diubah lewat versi baru atau ditarik.';
END $$;
--> statement-breakpoint
CREATE TRIGGER "meeting_notes_guard" BEFORE UPDATE ON "hris"."meeting_notes" FOR EACH ROW EXECUTE FUNCTION "hris"."guard_meeting_note_change"();
--> statement-breakpoint
-- Isi awal hak (spec F4-6 §3, KIN-45, 48): HR menulis; semua jabatan (termasuk Finance) membaca yang ditujukan kepadanya.
INSERT INTO hris.position_grants (position_id, action, scope)
SELECT p.id, 'meeting.read', 'SELF'::hris.access_scope FROM hris.positions p WHERE NOT p.full_access
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO hris.position_grants (position_id, action, scope)
SELECT p.id, 'meeting.manage', 'ALL'::hris.access_scope FROM hris.positions p WHERE NOT p.full_access AND lower(p.name) = 'hr'
ON CONFLICT DO NOTHING;
