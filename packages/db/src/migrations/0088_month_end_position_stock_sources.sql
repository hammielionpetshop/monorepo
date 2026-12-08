-- Posisi Akhir Bulan — asal stok per supplier (keputusan owner 2026-12-09,
-- spec docs/work/specs/2026-12-08-posisi-akhir-bulan-design.md §Asal stok).
-- Tiap catatan Posisi ikut menyimpan ASAL sisa stok per cabang × produk saat dicatat:
--   SUPPLIER = batch dari PO supplier (nama supplier disalin),
--   BRANCH   = kiriman dari cabang lain (IBT / PO internal; nama cabang pengirim disalin),
--   UNKNOWN  = batch tanpa jejak (SO, penyesuaian, batch sebelum PO tercatat).
-- Data lama tidak ditelusuri; catatan sebelum migrasi ini tidak punya baris asal.
-- Tidak boleh diubah atau dihapus (penjaga yang sama dengan migrasi 0086).
CREATE TABLE IF NOT EXISTS "petshop"."month_end_position_stock_sources" (
  "id" serial PRIMARY KEY,
  "position_id" integer NOT NULL REFERENCES "petshop"."month_end_positions"("id"),
  "branch_id" integer NOT NULL REFERENCES "petshop"."branches"("id"),
  "product_id" integer NOT NULL REFERENCES "petshop"."products"("id"),
  -- SUPPLIER | BRANCH | UNKNOWN
  "source_kind" varchar(10) NOT NULL,
  "supplier_id" integer REFERENCES "petshop"."suppliers"("id"),
  "supplier_name" varchar(100),
  "source_branch_id" integer REFERENCES "petshop"."branches"("id"),
  "source_branch_name" varchar(100),
  -- Jumlah (satuan terkecil), nilai modal (Σ sisa batch × modal batch), dan jumlah satuan besar saat dicatat.
  "qty_base" bigint NOT NULL,
  "value" bigint NOT NULL,
  "qty_display" varchar(160),
  CONSTRAINT "month_end_position_stock_sources_kind" CHECK ("source_kind" IN ('SUPPLIER', 'BRANCH', 'UNKNOWN')),
  CONSTRAINT "month_end_position_stock_sources_ref" CHECK (
    ("source_kind" = 'SUPPLIER' AND "supplier_id" IS NOT NULL AND "source_branch_id" IS NULL)
    OR ("source_kind" = 'BRANCH' AND "source_branch_id" IS NOT NULL AND "supplier_id" IS NULL)
    OR ("source_kind" = 'UNKNOWN' AND "supplier_id" IS NULL AND "source_branch_id" IS NULL)
  )
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "month_end_position_stock_sources_line_idx"
  ON "petshop"."month_end_position_stock_sources" ("position_id", "branch_id", "product_id");
--> statement-breakpoint
DROP TRIGGER IF EXISTS "month_end_position_stock_sources_guard" ON "petshop"."month_end_position_stock_sources";
--> statement-breakpoint
CREATE TRIGGER "month_end_position_stock_sources_guard" BEFORE UPDATE OR DELETE ON "petshop"."month_end_position_stock_sources"
  FOR EACH ROW EXECUTE FUNCTION "petshop"."guard_month_end_position"();
