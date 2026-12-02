CREATE TABLE "hris"."measured_bonus_result_days" (
	"id" serial PRIMARY KEY NOT NULL,
	"result_id" integer NOT NULL,
	"day" date NOT NULL,
	"value" numeric(14, 1) NOT NULL,
	"met" boolean NOT NULL,
	"amount" integer NOT NULL,
	"version_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hris"."measured_bonus_results" (
	"id" serial PRIMARY KEY NOT NULL,
	"rule_id" integer NOT NULL,
	"version_id" integer NOT NULL,
	"employee_id" integer NOT NULL,
	"period_start" date NOT NULL,
	"report_id" integer NOT NULL,
	"span" text NOT NULL,
	"status" text NOT NULL,
	"met" boolean NOT NULL,
	"days_met" smallint,
	"streak_count" smallint,
	"awarded" boolean NOT NULL,
	"amount" integer NOT NULL,
	"fund" text NOT NULL,
	"evidence" jsonb NOT NULL,
	"superseded_by" integer,
	"created_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "measured_bonus_results_span" CHECK ("hris"."measured_bonus_results"."span" in ('DAY', 'PERIOD', 'STREAK')),
	CONSTRAINT "measured_bonus_results_status" CHECK ("hris"."measured_bonus_results"."status" in ('MET', 'NOT_MET', 'NO_DATA', 'NOT_ELIGIBLE')),
	CONSTRAINT "measured_bonus_results_amount" CHECK ("hris"."measured_bonus_results"."amount" >= 0 and ("hris"."measured_bonus_results"."awarded" or "hris"."measured_bonus_results"."amount" = 0)),
	CONSTRAINT "measured_bonus_results_fund" CHECK ("hris"."measured_bonus_results"."fund" in ('OFFICE', 'DISCIPLINE_FUND')),
	CONSTRAINT "measured_bonus_results_period_26" CHECK (extract(day from "hris"."measured_bonus_results"."period_start") = 26)
);
--> statement-breakpoint
ALTER TABLE "hris"."bonus_entries" DROP CONSTRAINT "bonus_entries_kind";--> statement-breakpoint
ALTER TABLE "hris"."bonus_entries" ADD COLUMN "measured_rule_id" integer;--> statement-breakpoint
ALTER TABLE "hris"."bonus_entries" ADD COLUMN "measured_result_id" integer;--> statement-breakpoint
ALTER TABLE "hris"."measured_bonus_result_days" ADD CONSTRAINT "measured_bonus_result_days_result_id_measured_bonus_results_id_fk" FOREIGN KEY ("result_id") REFERENCES "hris"."measured_bonus_results"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."measured_bonus_result_days" ADD CONSTRAINT "measured_bonus_result_days_version_id_measured_bonus_rule_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "hris"."measured_bonus_rule_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."measured_bonus_results" ADD CONSTRAINT "measured_bonus_results_rule_id_measured_bonus_rules_id_fk" FOREIGN KEY ("rule_id") REFERENCES "hris"."measured_bonus_rules"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."measured_bonus_results" ADD CONSTRAINT "measured_bonus_results_version_id_measured_bonus_rule_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "hris"."measured_bonus_rule_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."measured_bonus_results" ADD CONSTRAINT "measured_bonus_results_report_id_performance_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "hris"."performance_reports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "measured_bonus_result_days_uq" ON "hris"."measured_bonus_result_days" USING btree ("result_id","day");--> statement-breakpoint
CREATE UNIQUE INDEX "measured_bonus_results_uq" ON "hris"."measured_bonus_results" USING btree ("rule_id","employee_id","period_start","report_id");--> statement-breakpoint
CREATE INDEX "measured_bonus_results_person_idx" ON "hris"."measured_bonus_results" USING btree ("employee_id","rule_id","period_start");--> statement-breakpoint
CREATE INDEX "measured_bonus_results_period_idx" ON "hris"."measured_bonus_results" USING btree ("period_start");--> statement-breakpoint
ALTER TABLE "hris"."bonus_entries" ADD CONSTRAINT "bonus_entries_measured_rule_id_measured_bonus_rules_id_fk" FOREIGN KEY ("measured_rule_id") REFERENCES "hris"."measured_bonus_rules"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."bonus_entries" ADD CONSTRAINT "bonus_entries_measured_result_id_measured_bonus_results_id_fk" FOREIGN KEY ("measured_result_id") REFERENCES "hris"."measured_bonus_results"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."bonus_entries" ADD CONSTRAINT "bonus_entries_measured_rule" CHECK (("hris"."bonus_entries"."kind" = 'MEASURED') = ("hris"."bonus_entries"."measured_rule_id" is not null));--> statement-breakpoint
ALTER TABLE "hris"."bonus_entries" ADD CONSTRAINT "bonus_entries_kind" CHECK ("hris"."bonus_entries"."kind" in ('GROOMING', 'DELIVERY', 'TYPED', 'MEASURED'));--> statement-breakpoint
-- Ditulis tangan (spec F4-4 §6): hasil Bonus Terukur dan rincian harinya tidak dihapus; hasil hanya boleh diberi
-- `superseded_by` sekali (digantikan koreksi), rincian hari tidak diubah.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['measured_bonus_results', 'measured_bonus_result_days'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON hris.%I FOR EACH ROW EXECUTE FUNCTION hris.reject_change()', t || '_no_delete', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON hris.%I FOR EACH STATEMENT EXECUTE FUNCTION hris.reject_change()', t || '_no_truncate', t);
  END LOOP;
END $$;
--> statement-breakpoint
CREATE TRIGGER "measured_bonus_result_days_no_update" BEFORE UPDATE ON "hris"."measured_bonus_result_days" FOR EACH ROW EXECUTE FUNCTION "hris"."reject_change"();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "hris"."guard_measured_bonus_result_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (to_jsonb(NEW) - 'superseded_by') IS DISTINCT FROM (to_jsonb(OLD) - 'superseded_by') THEN
    RAISE EXCEPTION 'Hasil Bonus Terukur tidak boleh diubah; koreksi membuat hasil baru.';
  END IF;
  IF OLD.superseded_by IS NOT NULL AND NEW.superseded_by IS DISTINCT FROM OLD.superseded_by THEN
    RAISE EXCEPTION 'Hasil Bonus Terukur ini sudah digantikan.';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER "measured_bonus_results_guard" BEFORE UPDATE ON "hris"."measured_bonus_results" FOR EACH ROW EXECUTE FUNCTION "hris"."guard_measured_bonus_result_change"();
