-- Posisi Akhir Bulan (spec docs/work/specs/2026-12-08-posisi-akhir-bulan-design.md).
-- Salinan angka yang TIDAK bisa dihitung ulang untuk tanggal lampau: stok per cabang × produk (nilai modal batch)
-- dan ringkasan piutang/hutang/titipan/aset/barang di jalan/utang stok pada saat dicatat.
-- Dicatat otomatis oleh Back Office tiap tanggal 1 pukul 00.05 WIB (= posisi tutup tanggal terakhir bulan lalu),
-- atau manual oleh Owner/GM dengan alasan. Tidak boleh diubah atau dihapus.
CREATE TABLE IF NOT EXISTS "petshop"."month_end_positions" (
  "id" serial PRIMARY KEY,
  -- Tanggal posisi (WIB). AUTOMATIC = tanggal terakhir bulan; MANUAL = tanggal saat dicatat.
  "position_date" date NOT NULL,
  -- AUTOMATIC | MANUAL
  "kind" varchar(10) NOT NULL,
  "taken_at" timestamp NOT NULL DEFAULT now(),
  -- Kosong = dicatat sistem (AUTOMATIC).
  "taken_by" integer REFERENCES "petshop"."users"("id"),
  -- AUTOMATIC yang dicatat lewat dari 01.00 WIB tanggal 1 (server mati/baru menyala).
  "is_late" boolean NOT NULL DEFAULT false,
  "reason" text,
  "summary" jsonb NOT NULL,
  CONSTRAINT "month_end_positions_kind" CHECK ("kind" IN ('AUTOMATIC', 'MANUAL')),
  CONSTRAINT "month_end_positions_manual_reason" CHECK (
    "kind" = 'AUTOMATIC' OR ("taken_by" IS NOT NULL AND btrim(coalesce("reason", '')) <> '')
  ),
  -- Patokan pertama: 31 Desember 2026 (stok tanggal sebelum fitur ini tayang tidak bisa dicatat ulang).
  CONSTRAINT "month_end_positions_auto_date" CHECK (
    "kind" = 'MANUAL'
    OR ("position_date" >= DATE '2026-12-31'
        AND "position_date" = (date_trunc('month', "position_date") + interval '1 month - 1 day')::date)
  )
);
--> statement-breakpoint
-- Satu catatan otomatis per bulan; penjaga ganda bila dua proses mencatat bersamaan.
CREATE UNIQUE INDEX IF NOT EXISTS "month_end_positions_auto_unique"
  ON "petshop"."month_end_positions" ("position_date") WHERE "kind" = 'AUTOMATIC';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "month_end_positions_date_idx" ON "petshop"."month_end_positions" ("position_date");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "petshop"."month_end_position_stocks" (
  "id" serial PRIMARY KEY,
  "position_id" integer NOT NULL REFERENCES "petshop"."month_end_positions"("id"),
  "branch_id" integer NOT NULL REFERENCES "petshop"."branches"("id"),
  "product_id" integer NOT NULL REFERENCES "petshop"."products"("id"),
  -- Salinan nama saat dicatat, supaya catatan lama tetap terbaca walau produk/cabang berganti nama.
  "branch_name" varchar(100) NOT NULL,
  "product_name" varchar(255) NOT NULL,
  "sku" varchar(100),
  "base_uom_code" varchar(20),
  "product_active" boolean NOT NULL,
  -- Jumlah dalam satuan terkecil & nilai modal (Σ sisa batch × modal batch) — rumus layar Nilai & Stok Produk.
  "qty_base" bigint NOT NULL,
  "value" bigint NOT NULL,
  -- Bagian jumlah yang modal batch-nya masih 0 (nilainya ikut 0).
  "qty_zero_cost" bigint NOT NULL DEFAULT 0,
  CONSTRAINT "month_end_position_stocks_unique" UNIQUE ("position_id", "branch_id", "product_id")
);
--> statement-breakpoint
-- Catatan posisi tidak diubah/dihapus. Catatan baru (MANUAL) = cara membetulkan.
CREATE OR REPLACE FUNCTION "petshop"."guard_month_end_position"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Catatan Posisi Akhir Bulan tidak boleh diubah atau dihapus; buat catatan baru dengan alasan';
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "month_end_positions_guard" ON "petshop"."month_end_positions";
--> statement-breakpoint
CREATE TRIGGER "month_end_positions_guard" BEFORE UPDATE OR DELETE ON "petshop"."month_end_positions"
  FOR EACH ROW EXECUTE FUNCTION "petshop"."guard_month_end_position"();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "month_end_position_stocks_guard" ON "petshop"."month_end_position_stocks";
--> statement-breakpoint
CREATE TRIGGER "month_end_position_stocks_guard" BEFORE UPDATE OR DELETE ON "petshop"."month_end_position_stocks"
  FOR EACH ROW EXECUTE FUNCTION "petshop"."guard_month_end_position"();
