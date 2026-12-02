CREATE TABLE "hris"."product_guard_batches" (
	"id" serial PRIMARY KEY NOT NULL,
	"branch_id" integer NOT NULL,
	"kind" text NOT NULL,
	"reason" text NOT NULL,
	"product_count" integer NOT NULL,
	"created_by_account_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_guard_batches_kind" CHECK ("hris"."product_guard_batches"."kind" in ('AUTO_SPLIT', 'MANUAL', 'NEW_PRODUCT', 'JOINER', 'LEAVER', 'MODE')),
	CONSTRAINT "product_guard_batches_reason" CHECK (btrim("hris"."product_guard_batches"."reason") <> ''),
	CONSTRAINT "product_guard_batches_count" CHECK ("hris"."product_guard_batches"."product_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "hris"."product_guard_modes" (
	"id" serial PRIMARY KEY NOT NULL,
	"branch_id" integer NOT NULL,
	"mode" text NOT NULL,
	"employee_id" integer,
	"reason" text NOT NULL,
	"created_by_account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_guard_modes_mode" CHECK ("hris"."product_guard_modes"."mode" in ('ALL_STAFF', 'SINGLE')),
	CONSTRAINT "product_guard_modes_single" CHECK (("hris"."product_guard_modes"."mode" = 'SINGLE') = ("hris"."product_guard_modes"."employee_id" is not null)),
	CONSTRAINT "product_guard_modes_reason" CHECK (btrim("hris"."product_guard_modes"."reason") <> '')
);
--> statement-breakpoint
CREATE TABLE "hris"."product_guards" (
	"id" serial PRIMARY KEY NOT NULL,
	"branch_id" integer NOT NULL,
	"pos_product_id" integer NOT NULL,
	"employee_id" integer NOT NULL,
	"batch_id" integer NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"ended_batch_id" integer,
	CONSTRAINT "product_guards_end_pair" CHECK (("hris"."product_guards"."ended_at" is null) = ("hris"."product_guards"."ended_batch_id" is null))
);
--> statement-breakpoint
ALTER TABLE "hris"."product_guard_batches" ADD CONSTRAINT "product_guard_batches_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "hris"."branches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."product_guard_modes" ADD CONSTRAINT "product_guard_modes_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "hris"."branches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."product_guard_modes" ADD CONSTRAINT "product_guard_modes_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "hris"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."product_guards" ADD CONSTRAINT "product_guards_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "hris"."branches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."product_guards" ADD CONSTRAINT "product_guards_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "hris"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."product_guards" ADD CONSTRAINT "product_guards_batch_id_product_guard_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "hris"."product_guard_batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hris"."product_guards" ADD CONSTRAINT "product_guards_ended_batch_id_product_guard_batches_id_fk" FOREIGN KEY ("ended_batch_id") REFERENCES "hris"."product_guard_batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "product_guard_batches_branch_idx" ON "hris"."product_guard_batches" USING btree ("branch_id","created_at");--> statement-breakpoint
CREATE INDEX "product_guard_modes_branch_idx" ON "hris"."product_guard_modes" USING btree ("branch_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "product_guards_active_uq" ON "hris"."product_guards" USING btree ("branch_id","pos_product_id") WHERE "hris"."product_guards"."ended_at" is null;--> statement-breakpoint
CREATE INDEX "product_guards_employee_idx" ON "hris"."product_guards" USING btree ("employee_id") WHERE "hris"."product_guards"."ended_at" is null;--> statement-breakpoint
CREATE INDEX "product_guards_product_idx" ON "hris"."product_guards" USING btree ("branch_id","pos_product_id","started_at");-- Ditulis tangan (spec Penjaga Produk §5.7): tidak ada yang dihapus. Penjagaan hanya boleh ditutup sekali
-- (ended_at + ended_batch_id); peristiwa dan mode cabang tidak diubah.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['product_guard_batches', 'product_guards', 'product_guard_modes'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON hris.%I FOR EACH ROW EXECUTE FUNCTION hris.reject_change()', t || '_no_delete', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON hris.%I FOR EACH STATEMENT EXECUTE FUNCTION hris.reject_change()', t || '_no_truncate', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['product_guard_batches', 'product_guard_modes'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON hris.%I FOR EACH ROW EXECUTE FUNCTION hris.reject_change()', t || '_no_update', t);
  END LOOP;
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "hris"."guard_product_guard_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.ended_at IS NOT NULL
    OR (to_jsonb(NEW) - 'ended_at' - 'ended_batch_id') IS DISTINCT FROM (to_jsonb(OLD) - 'ended_at' - 'ended_batch_id') THEN
    RAISE EXCEPTION 'Penjagaan barang tidak boleh diubah; tutup lalu buat penjagaan baru.';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER "product_guards_guard" BEFORE UPDATE ON "hris"."product_guards" FOR EACH ROW EXECUTE FUNCTION "hris"."guard_product_guard_change"();
--> statement-breakpoint
-- Barang kasir per cabang kasir untuk pembagian penjaga (spec §5.1–5.2). Hidup = stok tercatat <> 0 atau laku 90 hari.
-- Bobot = nilai laku 30 hari (nota selesai, sesudah diskon baris) + nilai stok (sisa batch × modal). Jumlah stok TIDAK
-- dikeluarkan (hitung buta); hanya dibaca server HRIS untuk layar kantor.
CREATE VIEW hris.pos_branch_products AS
  WITH sales AS (
    SELECT t.branch_id, ti.product_id,
      sum(CASE WHEN t.created_at >= (now() AT TIME ZONE 'UTC') - interval '30 days'
        THEN ti.total_price - coalesce(ti.discount_amount, 0) ELSE 0 END)::bigint AS sales_30d
    FROM petshop.transactions t
    JOIN petshop.transaction_items ti ON ti.transaction_id = t.id
    WHERE t.status = 'COMPLETED' AND ti.product_id IS NOT NULL AND NOT ti.is_removed
      AND t.created_at >= (now() AT TIME ZONE 'UTC') - interval '90 days'
    GROUP BY t.branch_id, ti.product_id
  ), stock AS (
    SELECT branch_id, product_id, sum(qty_remaining::bigint * cost_price)::bigint AS stock_value
    FROM petshop.product_stock_batches WHERE qty_remaining > 0 GROUP BY branch_id, product_id
  ), live AS (
    SELECT branch_id, product_id FROM petshop.product_stocks WHERE qty <> 0
    UNION SELECT branch_id, product_id FROM sales
  )
  SELECT l.branch_id AS kasir_branch_id, p.id AS product_id, p.sku, p.name, c.name AS category,
    coalesce(s.sales_30d, 0)::bigint AS sales_30d, coalesce(st.stock_value, 0)::bigint AS stock_value
  FROM live l
  JOIN petshop.products p ON p.id = l.product_id AND p.product_kind = 'BARANG' AND p.is_active
  LEFT JOIN petshop.categories c ON c.id = p.category_id
  LEFT JOIN sales s ON s.branch_id = l.branch_id AND s.product_id = l.product_id
  LEFT JOIN stock st ON st.branch_id = l.branch_id AND st.product_id = l.product_id;
--> statement-breakpoint
-- Isi awal hak (spec §5.6). Pemilik/GM dari full_access; `product_guard.split` ownerOnly.
INSERT INTO hris.position_grants (position_id, action, scope)
SELECT p.id, g.action, g.scope::hris.access_scope
FROM hris.positions p
JOIN (VALUES
  ('hr', 'product_guard.manage', 'ALL'), ('hr', 'product_guard.view', 'ALL'),
  ('kepala toko', 'product_guard.view', 'BRANCH'), ('kepala gudang', 'product_guard.view', 'BRANCH')
) AS g(position_name, action, scope) ON lower(p.name) = g.position_name
WHERE NOT p.full_access
ON CONFLICT DO NOTHING;
