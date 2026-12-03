-- SO Bulanan — Hitung Ulang dari kantor (Penjaga Produk SO-3): permintaan, tenggat, penghitung ke-2 dari HRIS.
-- Hanya menambah kolom nullable.
ALTER TABLE "petshop"."stock_opname_items" ADD COLUMN IF NOT EXISTS "recount_requested_at" timestamp;
--> statement-breakpoint
ALTER TABLE "petshop"."stock_opname_items" ADD COLUMN IF NOT EXISTS "recount_requested_by_id" integer REFERENCES "petshop"."users"("id");
--> statement-breakpoint
ALTER TABLE "petshop"."stock_opname_items" ADD COLUMN IF NOT EXISTS "recount_request_note" text;
--> statement-breakpoint
ALTER TABLE "petshop"."stock_opname_items" ADD COLUMN IF NOT EXISTS "recount_due_on" date;
--> statement-breakpoint
ALTER TABLE "petshop"."stock_opname_items" ADD COLUMN IF NOT EXISTS "recounted_by_hris_employee_id" integer;
--> statement-breakpoint
ALTER TABLE "petshop"."stock_opname_items" ADD COLUMN IF NOT EXISTS "recounted_by_name" varchar(150);
