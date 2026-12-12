-- Kurir = semua karyawan cabang, tahap 3 (spec docs/work/specs/2026-12-12-kurir-semua-karyawan-design.md, owner
-- 12 Des 2026): kasir tidak lagi memilih pengantar. Pengantar nota baru kosong; yang mengantar dicatat HRIS
-- (Logistik › Antar Sendiri) dan bonus ongkir dihitung ke orang itu. Pengantar nota lama tetap tersimpan.
ALTER TABLE "petshop"."service_deliveries" ALTER COLUMN "courier_id" DROP NOT NULL;
