-- Kurir tahap 4: jenis izin baru "GROOM" (Izin Groomer) pada hris.field_permit_kind. Sengaja di aliran logistics, yang
-- berjalan (dan di-commit) SEBELUM aliran hris pada `pnpm db:migrate`: nilai enum yang baru ditambah tidak boleh dipakai di
-- transaksi yang sama, padahal migrasi hris groomer_permit (0098 di staging) memberi Izin Groomer kepada groomer yang sudah ada. Di database baru
-- (schema hris belum ada) langkah ini dilewati; migrasi hris groomer_permit menambahkannya sendiri.
DO $$
BEGIN
  IF to_regtype('hris.field_permit_kind') IS NOT NULL THEN
    ALTER TYPE hris.field_permit_kind ADD VALUE IF NOT EXISTS 'GROOM';
  END IF;
END $$;
