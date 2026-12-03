-- Laporan Barang Rusak dari HRIS (Penjaga Produk SO-6, spec penjaga-produk-so-bulanan §12).
-- Pelapor HRIS boleh tanpa akun kasir: reported_by_id boleh kosong asal hris_employee_id terisi.
-- client_ref mencegah laporan dobel saat HP mengirim ulang. Tidak ada data yang diubah.
ALTER TABLE "petshop"."damaged_goods" ALTER COLUMN "reported_by_id" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "petshop"."damaged_goods" ADD COLUMN IF NOT EXISTS "reported_via" varchar(10) DEFAULT 'POS' NOT NULL;
--> statement-breakpoint
ALTER TABLE "petshop"."damaged_goods" ADD COLUMN IF NOT EXISTS "hris_employee_id" integer;
--> statement-breakpoint
ALTER TABLE "petshop"."damaged_goods" ADD COLUMN IF NOT EXISTS "hris_employee_name" varchar(150);
--> statement-breakpoint
ALTER TABLE "petshop"."damaged_goods" ADD COLUMN IF NOT EXISTS "client_ref" varchar(80);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_damaged_goods_client_ref" ON "petshop"."damaged_goods" ("client_ref") WHERE "client_ref" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_damaged_goods_hris_employee" ON "petshop"."damaged_goods" ("hris_employee_id") WHERE "hris_employee_id" IS NOT NULL;
--> statement-breakpoint
ALTER TABLE "petshop"."damaged_goods" ADD CONSTRAINT "damaged_goods_reporter_present" CHECK ("reported_by_id" IS NOT NULL OR "hris_employee_id" IS NOT NULL);
--> statement-breakpoint
ALTER TABLE "petshop"."damaged_goods" ADD CONSTRAINT "damaged_goods_reported_via_valid" CHECK ("reported_via" IN ('POS', 'HRIS'));
