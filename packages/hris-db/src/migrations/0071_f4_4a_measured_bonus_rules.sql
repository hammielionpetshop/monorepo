CREATE TABLE "hris"."measured_bonus_rule_versions" (
	"id" serial PRIMARY KEY NOT NULL,
	"rule_id" integer NOT NULL,
	"metric_code" text NOT NULL,
	"comparator" text NOT NULL,
	"threshold" numeric(14, 1) NOT NULL,
	"span" text NOT NULL,
	"streak_periods" smallint,
	"amount" integer NOT NULL,
	"fund" text NOT NULL,
	"position_ids" integer[] NOT NULL,
	"branch_id" integer,
	"from_date" date NOT NULL,
	"reason" text NOT NULL,
	"announcement_draft_id" integer,
	"created_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "measured_bonus_rule_versions_comparator" CHECK ("hris"."measured_bonus_rule_versions"."comparator" in ('LTE', 'LT', 'EQ', 'GTE')),
	CONSTRAINT "measured_bonus_rule_versions_span" CHECK ("hris"."measured_bonus_rule_versions"."span" in ('DAY', 'PERIOD', 'STREAK')),
	CONSTRAINT "measured_bonus_rule_versions_streak" CHECK (("hris"."measured_bonus_rule_versions"."span" = 'STREAK') = ("hris"."measured_bonus_rule_versions"."streak_periods" is not null) and ("hris"."measured_bonus_rule_versions"."streak_periods" is null or "hris"."measured_bonus_rule_versions"."streak_periods" between 2 and 12)),
	CONSTRAINT "measured_bonus_rule_versions_amount" CHECK ("hris"."measured_bonus_rule_versions"."amount" > 0),
	CONSTRAINT "measured_bonus_rule_versions_fund" CHECK ("hris"."measured_bonus_rule_versions"."fund" in ('OFFICE', 'DISCIPLINE_FUND')),
	CONSTRAINT "measured_bonus_rule_versions_positions" CHECK (cardinality("hris"."measured_bonus_rule_versions"."position_ids") >= 1),
	CONSTRAINT "measured_bonus_rule_versions_threshold" CHECK ("hris"."measured_bonus_rule_versions"."threshold" >= 0)
);
--> statement-breakpoint
CREATE TABLE "hris"."measured_bonus_rules" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"stopped_from" date,
	"stopped_by_account_id" integer,
	"stop_reason" text,
	"stop_announcement_draft_id" integer,
	"created_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "measured_bonus_rules_name" CHECK (btrim("hris"."measured_bonus_rules"."name") <> ''),
	CONSTRAINT "measured_bonus_rules_stop_complete" CHECK (("hris"."measured_bonus_rules"."stopped_from" is null) = ("hris"."measured_bonus_rules"."stopped_by_account_id" is null))
);
--> statement-breakpoint
ALTER TABLE "hris"."measured_bonus_rule_versions" ADD CONSTRAINT "measured_bonus_rule_versions_rule_id_measured_bonus_rules_id_fk" FOREIGN KEY ("rule_id") REFERENCES "hris"."measured_bonus_rules"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."measured_bonus_rule_versions" ADD CONSTRAINT "measured_bonus_rule_versions_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "hris"."branches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "measured_bonus_rule_versions_rule_idx" ON "hris"."measured_bonus_rule_versions" USING btree ("rule_id","from_date");--> statement-breakpoint
-- Ditulis tangan (spec F4-4 §3): aturan Bonus Terukur tidak dihapus; isi versi tidak diubah (hanya tautan draf Papan).
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['measured_bonus_rules', 'measured_bonus_rule_versions'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON hris.%I FOR EACH ROW EXECUTE FUNCTION hris.reject_change()', t || '_no_delete', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON hris.%I FOR EACH STATEMENT EXECUTE FUNCTION hris.reject_change()', t || '_no_truncate', t);
  END LOOP;
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "hris"."guard_measured_bonus_version_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (to_jsonb(NEW) - 'announcement_draft_id') IS DISTINCT FROM (to_jsonb(OLD) - 'announcement_draft_id') THEN
    RAISE EXCEPTION 'Isi versi aturan Bonus Terukur tidak boleh diubah; buat versi baru.';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER "measured_bonus_rule_versions_guard" BEFORE UPDATE ON "hris"."measured_bonus_rule_versions" FOR EACH ROW EXECUTE FUNCTION "hris"."guard_measured_bonus_version_change"();
--> statement-breakpoint
-- Aturan hanya boleh dihentikan sekali; nama dan pembuatnya tidak berubah.
CREATE OR REPLACE FUNCTION "hris"."guard_measured_bonus_rule_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.name, NEW.created_by_account_id, NEW.created_at) IS DISTINCT FROM (OLD.name, OLD.created_by_account_id, OLD.created_at) THEN
    RAISE EXCEPTION 'Nama aturan Bonus Terukur tidak boleh diubah.';
  END IF;
  IF OLD.stopped_from IS NOT NULL AND (NEW.stopped_from, NEW.stopped_by_account_id, NEW.stop_reason)
     IS DISTINCT FROM (OLD.stopped_from, OLD.stopped_by_account_id, OLD.stop_reason) THEN
    RAISE EXCEPTION 'Aturan Bonus Terukur yang sudah dihentikan tidak bisa diubah.';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER "measured_bonus_rules_guard" BEFORE UPDATE ON "hris"."measured_bonus_rules" FOR EACH ROW EXECUTE FUNCTION "hris"."guard_measured_bonus_rule_change"();
--> statement-breakpoint
-- Hak lihat (spec F4-4 §3): HR semua cabang; Pemilik/GM lewat full_access. `measured_bonus.manage` ownerOnly.
INSERT INTO hris.position_grants (position_id, action, scope)
SELECT p.id, 'measured_bonus.view', 'ALL'::hris.access_scope
FROM hris.positions p WHERE lower(p.name) = 'hr' AND NOT p.full_access
ON CONFLICT DO NOTHING;
