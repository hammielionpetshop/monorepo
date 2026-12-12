-- Kurir = semua karyawan cabang, tahap 3 (spec docs/work/specs/2026-12-12-kurir-semua-karyawan-design.md): kasir
-- tidak lagi memilih pengantar, jadi Back Office (Laporan Ongkir, POS › Ongkir) membaca siapa yang benar-benar
-- mengantar dari Antar Sendiri: tujuan Terkirim (Foto 2) dan karyawan yang memotretnya. Satu nota paling banyak satu
-- tujuan Terkirim (indeks self_trip_stops_live). Orang hanya sebagai id karyawan HRIS (nama lewat izin kolom
-- hris.employees di roles.sql), seperti bo_driver_money. Kolom view = kontrak Back Office; ubah hanya lewat migrasi baru.
CREATE VIEW logistics.bo_courier_deliverers AS
  SELECT x.transaction_id, x.done_by_employee_id AS employee_id, x.done_at AS delivered_at
  FROM logistics.self_trip_stops x
  WHERE x.status = 'DELIVERED' AND x.done_by_employee_id IS NOT NULL;
