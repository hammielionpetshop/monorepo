-- Cara kirim PO Internal sama persis dengan nota konsumen luar di Bulk Sale (owner 2026-12-11):
-- Ambil sendiri (PICKUP) / Dikirim truk Gudang (TRUCK). SELF ("Kirim sendiri") tetap sah untuk data lama,
-- tetapi tidak bisa dipilih lagi di aplikasi. Hanya melonggarkan pemeriksaan; tidak ada data yang diubah.
ALTER TABLE "petshop"."inter_branch_transfers" DROP CONSTRAINT IF EXISTS "chk_inter_branch_transfers_delivery_method";
--> statement-breakpoint
ALTER TABLE "petshop"."inter_branch_transfers" ADD CONSTRAINT "chk_inter_branch_transfers_delivery_method"
  CHECK ("delivery_method" IS NULL OR "delivery_method" IN ('PICKUP', 'TRUCK', 'SELF'));
