-- Kurir = semua karyawan cabang, tahap 4 (spec docs/work/specs/2026-12-12-kurir-semua-karyawan-design.md): daftar groomer
-- kasir diambil dari HRIS (karyawan ber-Izin Groomer). Tiap karyawan itu punya satu baris groomers (employee_id = id
-- karyawan HRIS), dibuat/diperbarui Back Office saat daftar dibaca, sehingga riwayat grooming lama (groomer_id) tetap utuh.
-- Baris lama tanpa employee_id tetap ada untuk riwayat, tetapi tidak tampil lagi di pilihan kasir.
ALTER TABLE "petshop"."groomers" ADD COLUMN IF NOT EXISTS "employee_id" integer;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_groomers_employee" ON "petshop"."groomers" ("employee_id") WHERE "employee_id" IS NOT NULL;
