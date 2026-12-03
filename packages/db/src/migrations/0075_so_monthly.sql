-- SO Bulanan (Penjaga Produk SO-2, spec docs/work/specs/2026-12-03-penjaga-produk-so-bulanan-design.md):
-- SO Besar per periode gaji yang dihitung karyawan lewat HRIS. Hanya menambah kolom nullable + indeks.
ALTER TABLE "petshop"."stock_opnames" ADD COLUMN IF NOT EXISTS "period_start" date;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_stock_opnames_branch_period" ON "petshop"."stock_opnames" USING btree ("branch_id", "period_start") WHERE "petshop"."stock_opnames"."period_start" is not null;
--> statement-breakpoint
ALTER TABLE "petshop"."stock_opname_items" ADD COLUMN IF NOT EXISTS "counted_by_hris_employee_id" integer;
--> statement-breakpoint
ALTER TABLE "petshop"."stock_opname_items" ADD COLUMN IF NOT EXISTS "counted_by_name" varchar(150);
--> statement-breakpoint
ALTER TABLE "petshop"."stock_opname_items" ADD COLUMN IF NOT EXISTS "counted_at" timestamp;
