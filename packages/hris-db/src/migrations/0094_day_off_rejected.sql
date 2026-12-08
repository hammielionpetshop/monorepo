-- Libur tahap 2a (spec docs/work/specs/2026-12-08-hris-libur-acc-design.md): kantor bisa MENOLAK libur yang belum di-ACC.
-- Hanya menambah satu nilai status; baris lama tidak berubah.
ALTER TYPE "hris"."day_off_status" ADD VALUE 'REJECTED';
