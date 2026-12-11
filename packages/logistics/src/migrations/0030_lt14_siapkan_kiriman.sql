CREATE TABLE "logistics"."load_helps" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"account_id" integer NOT NULL,
	"branch_id" integer NOT NULL,
	"from_branch_id" integer,
	"started_on" date NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "logistics"."load_report_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"report_id" integer NOT NULL,
	"kind" text NOT NULL,
	"employee_id" integer,
	"account_id" integer NOT NULL,
	"help_from_branch_id" integer,
	"reason" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "load_report_events_kind" CHECK ("logistics"."load_report_events"."kind" in ('START', 'TAKEOVER', 'CLOSE_NO_PHOTO'))
);
--> statement-breakpoint
ALTER TABLE "logistics"."load_reports" ADD COLUMN "holder_employee_id" integer;--> statement-breakpoint
ALTER TABLE "logistics"."load_reports" ADD COLUMN "holder_account_id" integer;--> statement-breakpoint
ALTER TABLE "logistics"."load_reports" ADD COLUMN "holder_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "logistics"."load_reports" ADD COLUMN "holder_help_from_branch_id" integer;--> statement-breakpoint
ALTER TABLE "logistics"."load_reports" ADD COLUMN "no_photo_reason" text;--> statement-breakpoint
ALTER TABLE "logistics"."load_report_events" ADD CONSTRAINT "load_report_events_report_id_load_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "logistics"."load_reports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "load_helps_one_open" ON "logistics"."load_helps" USING btree ("employee_id","started_on") WHERE "logistics"."load_helps"."ended_at" is null;--> statement-breakpoint
CREATE INDEX "load_helps_branch_idx" ON "logistics"."load_helps" USING btree ("branch_id","started_on");--> statement-breakpoint
CREATE INDEX "load_report_events_report_idx" ON "logistics"."load_report_events" USING btree ("report_id");--> statement-breakpoint
-- Siapkan Kiriman Tahap 1 (owner 11 Des 2026): laporan lama dipegang pembuatnya. Riwayat dan Perbantuan tidak dihapus.
UPDATE "logistics"."load_reports" SET "holder_employee_id" = "created_by_employee_id", "holder_account_id" = "created_by_account_id", "holder_since" = "created_at";--> statement-breakpoint
CREATE TRIGGER load_report_events_no_delete BEFORE DELETE ON logistics.load_report_events FOR EACH ROW EXECUTE FUNCTION logistics.forbid_delete();--> statement-breakpoint
CREATE TRIGGER load_helps_no_delete BEFORE DELETE ON logistics.load_helps FOR EACH ROW EXECUTE FUNCTION logistics.forbid_delete();
