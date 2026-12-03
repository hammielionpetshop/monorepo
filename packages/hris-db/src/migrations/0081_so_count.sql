CREATE TABLE "hris"."stock_count_periods" (
	"id" serial PRIMARY KEY NOT NULL,
	"branch_id" integer NOT NULL,
	"period_start" date NOT NULL,
	"kasir_so_id" integer NOT NULL,
	"so_number" text NOT NULL,
	"opened_by_account_id" integer NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_count_periods_period" CHECK (extract(day from "hris"."stock_count_periods"."period_start") = 26)
);
--> statement-breakpoint
CREATE TABLE "hris"."stock_counts" (
	"id" serial PRIMARY KEY NOT NULL,
	"period_id" integer NOT NULL,
	"pos_product_id" integer NOT NULL,
	"employee_id" integer NOT NULL,
	"lines" jsonb NOT NULL,
	"qty_base" integer NOT NULL,
	"status" text NOT NULL,
	"error" text,
	"kasir_item_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone,
	CONSTRAINT "stock_counts_status" CHECK ("hris"."stock_counts"."status" in ('SENDING', 'SENT', 'FAILED')),
	CONSTRAINT "stock_counts_qty" CHECK ("hris"."stock_counts"."qty_base" >= 0),
	CONSTRAINT "stock_counts_sent" CHECK (("hris"."stock_counts"."status" = 'SENT') = ("hris"."stock_counts"."sent_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "hris"."stock_count_periods" ADD CONSTRAINT "stock_count_periods_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "hris"."branches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."stock_counts" ADD CONSTRAINT "stock_counts_period_id_stock_count_periods_id_fk" FOREIGN KEY ("period_id") REFERENCES "hris"."stock_count_periods"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."stock_counts" ADD CONSTRAINT "stock_counts_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "hris"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "stock_count_periods_branch_period_uq" ON "hris"."stock_count_periods" USING btree ("branch_id","period_start");--> statement-breakpoint
CREATE UNIQUE INDEX "stock_counts_period_product_uq" ON "hris"."stock_counts" USING btree ("period_id","pos_product_id");--> statement-breakpoint
CREATE INDEX "stock_counts_employee_idx" ON "hris"."stock_counts" USING btree ("employee_id","period_id");-- Ditulis tangan (spec Penjaga Produk SO-2): periode SO tidak diubah/dihapus; hitungan tidak dihapus, angka dan
-- barangnya tidak diubah; angka terkunci sejak dikirim (gagal kirim boleh diisi ulang).
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['stock_count_periods', 'stock_counts'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON hris.%I FOR EACH ROW EXECUTE FUNCTION hris.reject_change()', t || '_no_delete', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON hris.%I FOR EACH STATEMENT EXECUTE FUNCTION hris.reject_change()', t || '_no_truncate', t);
  END LOOP;
END $$;
--> statement-breakpoint
CREATE TRIGGER "stock_count_periods_no_update" BEFORE UPDATE ON "hris"."stock_count_periods" FOR EACH ROW EXECUTE FUNCTION "hris"."reject_change"();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "hris"."guard_stock_count_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Terkirim = final. Sedang dikirim: angkanya terkunci. Gagal kirim: boleh diisi ulang lalu dikirim lagi.
  IF OLD.status = 'SENT'
    OR (OLD.status = 'SENDING' AND (to_jsonb(NEW) - 'status' - 'error' - 'kasir_item_id' - 'sent_at') IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'error' - 'kasir_item_id' - 'sent_at'))
    OR NEW.period_id IS DISTINCT FROM OLD.period_id OR NEW.pos_product_id IS DISTINCT FROM OLD.pos_product_id THEN
    RAISE EXCEPTION 'Hitungan yang sudah dicatat tidak boleh diubah.';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER "stock_counts_guard" BEFORE UPDATE ON "hris"."stock_counts" FOR EACH ROW EXECUTE FUNCTION "hris"."guard_stock_count_change"();
--> statement-breakpoint
-- Satuan barang dengan isinya (satuan dasar = 1) untuk isian hitung per satuan (SO-2).
CREATE VIEW hris.pos_product_unit_ratios AS
  SELECT p.id AS product_id, u.id AS uom_id, u.name AS uom_name, 1 AS ratio, true AS is_base
  FROM petshop.products p JOIN petshop.units_of_measure u ON u.id = p.base_uom_id WHERE p.product_kind = 'BARANG'
  UNION ALL
  SELECT c.product_id, u.id, u.name, c.ratio, false
  FROM petshop.product_uom_conversions c JOIN petshop.units_of_measure u ON u.id = c.uom_id JOIN petshop.products p ON p.id = c.product_id
  WHERE p.product_kind = 'BARANG' AND c.uom_id <> p.base_uom_id AND c.ratio > 1;
