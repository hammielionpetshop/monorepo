-- SO verifikasi kantor Tahap 2a (spec docs/work/specs/2026-12-07-so-hitung-kantor-design.md): Hitung Kantor disaksikan di
-- SO Bulanan. Kantor mengisi angka fisiknya sendiri (dengan saksi); angka ini langsung menyetujui barang, membetulkan stok,
-- dan menjadi dasar selisih/tanggungan penjaga. Angka penjaga (hitungan 1 & 2) tetap disimpan apa adanya untuk bonus Tahap 3.
-- Hanya menambah kolom kosong (nullable); baris lama tidak berubah.
ALTER TABLE "petshop"."stock_opname_items" ADD COLUMN "office_counted_at" timestamp;
--> statement-breakpoint
ALTER TABLE "petshop"."stock_opname_items" ADD COLUMN "office_counted_by_id" integer REFERENCES "petshop"."users"("id");
--> statement-breakpoint
ALTER TABLE "petshop"."stock_opname_items" ADD COLUMN "office_system_qty" integer;
--> statement-breakpoint
ALTER TABLE "petshop"."stock_opname_items" ADD COLUMN "office_physical_qty" integer;
--> statement-breakpoint
ALTER TABLE "petshop"."stock_opname_items" ADD COLUMN "office_variance_qty" integer;
--> statement-breakpoint
ALTER TABLE "petshop"."stock_opname_items" ADD COLUMN "office_witnesses" varchar(500);
--> statement-breakpoint
ALTER TABLE "petshop"."stock_opname_items" ADD COLUMN "office_note" text;
