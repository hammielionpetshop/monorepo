CREATE TABLE "hris"."report_decisions" (
	"id" serial PRIMARY KEY NOT NULL,
	"report_kind" text NOT NULL,
	"report_id" integer NOT NULL,
	"decision" text NOT NULL,
	"reason" text,
	"by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "report_decisions_report_kind" CHECK ("hris"."report_decisions"."report_kind" in ('TASK', 'RACK')),
	CONSTRAINT "report_decisions_decision" CHECK ("hris"."report_decisions"."decision" in ('KEEP', 'PROPOSE_INVALID', 'INVALID', 'REVOKE_INVALID')),
	CONSTRAINT "report_decisions_reason" CHECK ("hris"."report_decisions"."decision" = 'KEEP' or btrim(coalesce("hris"."report_decisions"."reason", '')) <> '')
);
--> statement-breakpoint
CREATE TABLE "hris"."report_flags" (
	"id" serial PRIMARY KEY NOT NULL,
	"report_kind" text NOT NULL,
	"report_id" integer NOT NULL,
	"kind" text NOT NULL,
	"detail" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "report_flags_report_kind" CHECK ("hris"."report_flags"."report_kind" in ('TASK', 'RACK')),
	CONSTRAINT "report_flags_kind" CHECK ("hris"."report_flags"."kind" in ('SAME_PHOTO', 'SIMILAR_PHOTO', 'OUTSIDE_RADIUS', 'NO_LOCATION', 'OUTSIDE_SHIFT'))
);
--> statement-breakpoint
ALTER TABLE "hris"."rack_report_photos" ADD COLUMN "dhash" text;--> statement-breakpoint
ALTER TABLE "hris"."task_report_photos" ADD COLUMN "dhash" text;--> statement-breakpoint
CREATE INDEX "report_decisions_report_idx" ON "hris"."report_decisions" USING btree ("report_kind","report_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "report_flags_uq" ON "hris"."report_flags" USING btree ("report_kind","report_id","kind");--> statement-breakpoint
ALTER TABLE "hris"."rack_report_photos" ADD CONSTRAINT "rack_report_photos_dhash" CHECK ("hris"."rack_report_photos"."dhash" is null or "hris"."rack_report_photos"."dhash" ~ '^[0-9a-f]{16}$');--> statement-breakpoint
ALTER TABLE "hris"."task_report_photos" ADD CONSTRAINT "task_report_photos_dhash" CHECK ("hris"."task_report_photos"."dhash" is null or "hris"."task_report_photos"."dhash" ~ '^[0-9a-f]{16}$');--> statement-breakpoint
-- Ditulis tangan (spec F4-2 §6): tanda dan keputusan hanya bertambah; tidak diubah atau dihapus siapa pun.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['report_flags', 'report_decisions'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON hris.%I FOR EACH ROW EXECUTE FUNCTION hris.reject_change()', t || '_no_delete', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON hris.%I FOR EACH ROW EXECUTE FUNCTION hris.reject_change()', t || '_no_update', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON hris.%I FOR EACH STATEMENT EXECUTE FUNCTION hris.reject_change()', t || '_no_truncate', t);
  END LOOP;
END $$;
--> statement-breakpoint
-- Laporan Tidak sah = keputusan terakhirnya INVALID (spec F4-2 §7). Dipakai fungsi jatah tugas dan rak.
CREATE OR REPLACE FUNCTION "hris"."report_is_invalid"(p_kind text, p_report_id integer) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT coalesce((
    SELECT d.decision = 'INVALID' FROM hris.report_decisions d
    WHERE d.report_kind = p_kind AND d.report_id = p_report_id
    ORDER BY d.id DESC LIMIT 1
  ), false)
$$;
--> statement-breakpoint
-- Isi awal hak (spec F4-2 §7, KIN-48). Pemilik/GM dari full_access; Finance tidak diberi apa pun.
INSERT INTO hris.position_grants (position_id, action, scope)
SELECT p.id, g.action, g.scope::hris.access_scope
FROM hris.positions p
JOIN (VALUES
  ('hr', 'task.flag.review', 'ALL'), ('hr', 'task.invalid.set', 'ALL'),
  ('kepala toko', 'task.flag.review', 'BRANCH'), ('kepala gudang', 'task.flag.review', 'BRANCH')
) AS g(position_name, action, scope) ON lower(p.name) = g.position_name
WHERE NOT p.full_access
ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- Isi awal pengaturan (harus ada di registry.ts).
INSERT INTO hris.setting_values (key, value, effective_from, status, reason)
VALUES
  ('tasks.flag_lookback_days', '30'::jsonb, '2026-01-01', 'ACTIVE', 'Isi awal buku aturan v3 (spec F4-2 §6)'),
  ('tasks.flag_similar_bits', '6'::jsonb, '2026-01-01', 'ACTIVE', 'Isi awal buku aturan v3 (spec F4-2 §6)'),
  ('tasks.flag_outside_shift_minutes', '30'::jsonb, '2026-01-01', 'ACTIVE', 'Isi awal buku aturan v3 (spec F4-2 §6)');
