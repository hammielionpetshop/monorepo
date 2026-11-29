CREATE TABLE "hris"."promo_product_versions" (
	"id" serial PRIMARY KEY NOT NULL,
	"promo_product_id" integer NOT NULL,
	"from_period" date NOT NULL,
	"active" boolean NOT NULL,
	"position_ids" integer[] NOT NULL,
	"reason" text NOT NULL,
	"created_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "promo_product_versions_period" CHECK (extract(day from "hris"."promo_product_versions"."from_period") = 26)
);
--> statement-breakpoint
CREATE TABLE "hris"."promo_products" (
	"id" serial PRIMARY KEY NOT NULL,
	"pos_product_id" integer NOT NULL,
	"name" text NOT NULL,
	"created_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "promo_products_name" CHECK (btrim("hris"."promo_products"."name") <> '')
);
--> statement-breakpoint
CREATE TABLE "hris"."promo_rate_versions" (
	"id" serial PRIMARY KEY NOT NULL,
	"promo_product_id" integer NOT NULL,
	"from_period" date NOT NULL,
	"rate_met" integer NOT NULL,
	"rate_unmet" integer NOT NULL,
	"reason" text NOT NULL,
	"announcement_draft_id" integer,
	"created_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "promo_rate_versions_period" CHECK (extract(day from "hris"."promo_rate_versions"."from_period") = 26),
	CONSTRAINT "promo_rate_versions_rates" CHECK ("hris"."promo_rate_versions"."rate_met" > 0 and "hris"."promo_rate_versions"."rate_unmet" >= 0 and "hris"."promo_rate_versions"."rate_unmet" <= "hris"."promo_rate_versions"."rate_met")
);
--> statement-breakpoint
CREATE TABLE "hris"."promo_report_decisions" (
	"id" serial PRIMARY KEY NOT NULL,
	"report_id" integer NOT NULL,
	"decision" text NOT NULL,
	"qty_approved" integer NOT NULL,
	"reason" text,
	"flags" jsonb NOT NULL,
	"created_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "promo_report_decisions_decision" CHECK ("hris"."promo_report_decisions"."decision" in ('APPROVE', 'CORRECT', 'REJECT')),
	CONSTRAINT "promo_report_decisions_qty" CHECK ("hris"."promo_report_decisions"."qty_approved" >= 0 and ("hris"."promo_report_decisions"."decision" <> 'REJECT' or "hris"."promo_report_decisions"."qty_approved" = 0) and ("hris"."promo_report_decisions"."decision" <> 'APPROVE' or "hris"."promo_report_decisions"."qty_approved" > 0)),
	CONSTRAINT "promo_report_decisions_reason" CHECK ("hris"."promo_report_decisions"."decision" = 'APPROVE' or btrim(coalesce("hris"."promo_report_decisions"."reason", '')) <> '')
);
--> statement-breakpoint
CREATE TABLE "hris"."promo_sales_reports" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"promo_product_id" integer NOT NULL,
	"branch_id" integer NOT NULL,
	"position_id" integer NOT NULL,
	"receipt_on" date NOT NULL,
	"period_start" date NOT NULL,
	"pos_transaction_id" integer,
	"receipt_no" text NOT NULL,
	"qty_claimed" integer NOT NULL,
	"late" boolean NOT NULL,
	"present_on_receipt_day" boolean,
	"photo_file_id" uuid,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"cancelled_at" timestamp with time zone,
	CONSTRAINT "promo_sales_reports_status" CHECK ("hris"."promo_sales_reports"."status" in ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
	CONSTRAINT "promo_sales_reports_qty" CHECK ("hris"."promo_sales_reports"."qty_claimed" > 0),
	CONSTRAINT "promo_sales_reports_receipt_no" CHECK (btrim("hris"."promo_sales_reports"."receipt_no") <> ''),
	CONSTRAINT "promo_sales_reports_period" CHECK (extract(day from "hris"."promo_sales_reports"."period_start") = 26 and "hris"."promo_sales_reports"."receipt_on" >= "hris"."promo_sales_reports"."period_start"),
	CONSTRAINT "promo_sales_reports_cancel" CHECK (("hris"."promo_sales_reports"."status" = 'CANCELLED') = ("hris"."promo_sales_reports"."cancelled_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "hris"."promo_version_targets" (
	"id" serial PRIMARY KEY NOT NULL,
	"version_id" integer NOT NULL,
	"branch_id" integer NOT NULL,
	"target_pcs" integer NOT NULL,
	CONSTRAINT "promo_version_targets_pcs" CHECK ("hris"."promo_version_targets"."target_pcs" > 0)
);
--> statement-breakpoint
ALTER TABLE "hris"."promo_product_versions" ADD CONSTRAINT "promo_product_versions_promo_product_id_promo_products_id_fk" FOREIGN KEY ("promo_product_id") REFERENCES "hris"."promo_products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."promo_rate_versions" ADD CONSTRAINT "promo_rate_versions_promo_product_id_promo_products_id_fk" FOREIGN KEY ("promo_product_id") REFERENCES "hris"."promo_products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."promo_report_decisions" ADD CONSTRAINT "promo_report_decisions_report_id_promo_sales_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "hris"."promo_sales_reports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."promo_sales_reports" ADD CONSTRAINT "promo_sales_reports_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "hris"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."promo_sales_reports" ADD CONSTRAINT "promo_sales_reports_promo_product_id_promo_products_id_fk" FOREIGN KEY ("promo_product_id") REFERENCES "hris"."promo_products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."promo_sales_reports" ADD CONSTRAINT "promo_sales_reports_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "hris"."branches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."promo_sales_reports" ADD CONSTRAINT "promo_sales_reports_position_id_positions_id_fk" FOREIGN KEY ("position_id") REFERENCES "hris"."positions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."promo_sales_reports" ADD CONSTRAINT "promo_sales_reports_photo_file_id_files_id_fk" FOREIGN KEY ("photo_file_id") REFERENCES "hris"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."promo_version_targets" ADD CONSTRAINT "promo_version_targets_version_id_promo_product_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "hris"."promo_product_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."promo_version_targets" ADD CONSTRAINT "promo_version_targets_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "hris"."branches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "promo_product_versions_product_idx" ON "hris"."promo_product_versions" USING btree ("promo_product_id","from_period");--> statement-breakpoint
CREATE UNIQUE INDEX "promo_products_pos_product_uq" ON "hris"."promo_products" USING btree ("pos_product_id");--> statement-breakpoint
CREATE INDEX "promo_rate_versions_product_idx" ON "hris"."promo_rate_versions" USING btree ("promo_product_id","from_period");--> statement-breakpoint
CREATE UNIQUE INDEX "promo_report_decisions_report_uq" ON "hris"."promo_report_decisions" USING btree ("report_id");--> statement-breakpoint
CREATE INDEX "promo_sales_reports_employee_idx" ON "hris"."promo_sales_reports" USING btree ("employee_id","receipt_on");--> statement-breakpoint
CREATE INDEX "promo_sales_reports_product_idx" ON "hris"."promo_sales_reports" USING btree ("promo_product_id","period_start","branch_id");--> statement-breakpoint
CREATE UNIQUE INDEX "promo_sales_reports_receipt_uq" ON "hris"."promo_sales_reports" USING btree ("receipt_no","promo_product_id") WHERE "hris"."promo_sales_reports"."status" in ('PENDING', 'APPROVED');--> statement-breakpoint
CREATE UNIQUE INDEX "promo_version_targets_uq" ON "hris"."promo_version_targets" USING btree ("version_id","branch_id");
--> statement-breakpoint
-- Ditulis tangan (spec F4-5 §3): produk promo, versi, target, tarif, laporan, keputusan tidak dihapus.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['promo_products', 'promo_product_versions', 'promo_version_targets', 'promo_rate_versions', 'promo_sales_reports', 'promo_report_decisions'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON hris.%I FOR EACH ROW EXECUTE FUNCTION hris.reject_change()', t || '_no_delete', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON hris.%I FOR EACH STATEMENT EXECUTE FUNCTION hris.reject_change()', t || '_no_truncate', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['promo_products', 'promo_product_versions', 'promo_version_targets', 'promo_report_decisions'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON hris.%I FOR EACH ROW EXECUTE FUNCTION hris.reject_change()', t || '_no_update', t);
  END LOOP;
END $$;
--> statement-breakpoint
-- Tarif: hanya tautan draf Papan yang boleh diisi sesudahnya.
CREATE OR REPLACE FUNCTION "hris"."guard_promo_rate_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (to_jsonb(NEW) - 'announcement_draft_id') IS DISTINCT FROM (to_jsonb(OLD) - 'announcement_draft_id') THEN
    RAISE EXCEPTION 'Tarif promo tidak boleh diubah; buat tarif baru untuk periode berikutnya.';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER "promo_rate_versions_guard" BEFORE UPDATE ON "hris"."promo_rate_versions" FOR EACH ROW EXECUTE FUNCTION "hris"."guard_promo_rate_change"();
--> statement-breakpoint
-- Laporan: isi tetap; status hanya Menunggu → Dibatalkan (pelapor) atau → Disetujui / Ditolak (dengan keputusan).
CREATE OR REPLACE FUNCTION "hris"."guard_promo_report_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (to_jsonb(NEW) - 'status' - 'cancelled_at') IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'cancelled_at') THEN
    RAISE EXCEPTION 'Isi laporan promo tidak boleh diubah; batalkan lalu lapor ulang.';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status <> 'PENDING' THEN
      RAISE EXCEPTION 'Laporan promo yang sudah diperiksa atau dibatalkan tidak bisa diubah.';
    END IF;
    IF NEW.status IN ('APPROVED', 'REJECTED') AND NOT EXISTS (SELECT 1 FROM hris.promo_report_decisions d WHERE d.report_id = NEW.id) THEN
      RAISE EXCEPTION 'Laporan promo hanya disetujui atau ditolak lewat keputusan pemeriksa.';
    END IF;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER "promo_sales_reports_guard" BEFORE UPDATE ON "hris"."promo_sales_reports" FOR EACH ROW EXECUTE FUNCTION "hris"."guard_promo_report_change"();
--> statement-breakpoint
-- Baris nota POS dalam satuan dasar (spec F4-5 §3): satuan besar × isi, baris dihapus koreksi = 0, retur tidak batal dikurangkan.
CREATE VIEW hris.pos_receipt_lines AS
  SELECT t.id AS transaction_id, t.trx_number, t.branch_id AS kasir_branch_id,
    (t.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date AS sale_on, t.created_at, t.status,
    ti.id AS item_id, ti.product_id,
    ((CASE WHEN ti.is_removed THEN 0 ELSE ti.qty END) * (CASE WHEN ti.uom_id = p.base_uom_id THEN 1 ELSE coalesce(c.ratio, 1) END))::integer AS qty_base,
    coalesce((
      SELECT sum(ri.qty * (CASE WHEN ri.uom_id = p.base_uom_id THEN 1 ELSE coalesce(rc.ratio, 1) END))
      FROM petshop.return_items ri
      JOIN petshop.returns r ON r.id = ri.return_id
      LEFT JOIN petshop.product_uom_conversions rc ON rc.product_id = ri.product_id AND rc.uom_id = ri.uom_id
      WHERE ri.transaction_item_id = ti.id AND r.cancelled_at IS NULL
    ), 0)::integer AS returned_base
  FROM petshop.transactions t
  JOIN petshop.transaction_items ti ON ti.transaction_id = t.id
  JOIN petshop.products p ON p.id = ti.product_id
  LEFT JOIN petshop.product_uom_conversions c ON c.product_id = ti.product_id AND c.uom_id = ti.uom_id;
--> statement-breakpoint
-- Produk yang termasuk syarat / hadiah promo diskon POS yang aktif (keterangan "Sedang dipromo di POS", spec F4-5 §2).
CREATE VIEW hris.pos_active_discount_promos AS
  SELECT DISTINCT x.product_id, (pr.starts_at AT TIME ZONE 'Asia/Jakarta')::date AS starts_on, (pr.ends_at AT TIME ZONE 'Asia/Jakarta')::date AS ends_on
  FROM petshop.promos pr
  JOIN (
    SELECT promo_id, product_id FROM petshop.promo_conditions
    UNION SELECT promo_id, product_id FROM petshop.promo_rewards
  ) x ON x.promo_id = pr.id
  WHERE pr.is_active;
--> statement-breakpoint
-- Isi awal hak (spec F4-5 §3, KIN-48). Pemilik/GM dari full_access; `promo.rate.set` ownerOnly; Finance tidak diberi apa pun.
INSERT INTO hris.position_grants (position_id, action, scope)
SELECT p.id, 'promo.report', 'SELF'::hris.access_scope
FROM hris.positions p WHERE NOT p.full_access AND lower(p.name) <> 'finance'
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO hris.position_grants (position_id, action, scope)
SELECT p.id, g.action, g.scope::hris.access_scope
FROM hris.positions p
JOIN (VALUES
  ('hr', 'promo.manage', 'ALL'), ('hr', 'promo.review', 'ALL'),
  ('kepala toko', 'promo.view', 'BRANCH'), ('kepala gudang', 'promo.view', 'BRANCH')
) AS g(position_name, action, scope) ON lower(p.name) = g.position_name
WHERE NOT p.full_access
ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- Isi awal pengaturan (harus ada di registry.ts; KIN-21, 25).
INSERT INTO hris.setting_values (key, value, effective_from, status, reason)
SELECT v.key, v.value::jsonb, '2026-01-01', 'ACTIVE', 'Isi awal buku aturan v3 (spec F4-5 §3)'
FROM (VALUES ('promo.report_days', '3'), ('promo.late_cut_percent', '50'), ('promo.review_flag_workdays', '3')) AS v(key, value)
WHERE NOT EXISTS (SELECT 1 FROM hris.setting_values s WHERE s.key = v.key);
