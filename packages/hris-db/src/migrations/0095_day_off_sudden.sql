-- Libur tahap 2b (spec docs/work/specs/2026-12-08-hris-libur-acc-design.md): libur dadakan + denda dadakan/monopoli.
-- Hanya menambah nilai enum dan isi awal pengaturan; baris lama tidak berubah.
ALTER TYPE "hris"."day_off_origin" ADD VALUE 'SUDDEN';--> statement-breakpoint
ALTER TYPE "hris"."pay_waiver_fine_kind" ADD VALUE 'DAY_OFF_SUDDEN';--> statement-breakpoint
ALTER TYPE "hris"."pay_waiver_fine_kind" ADD VALUE 'DAY_OFF_MONOPOLY';--> statement-breakpoint
-- Keputusan owner 8 Des 2026: denda libur dadakan Rp5.000 mulai periode 26 Des 2026 (sebelumnya tanpa denda);
-- denda monopoli libur bisa diatur, sekarang Rp0 (hanya peringatan).
INSERT INTO hris.setting_values (key, value, effective_from, status, reason) VALUES
  ('payroll.fine_day_off_sudden', '0'::jsonb, '2026-10-26', 'ACTIVE', 'Isi awal libur dadakan (sebelum periode 26 Des tanpa denda)'),
  ('payroll.fine_day_off_sudden', '5000'::jsonb, '2026-12-26', 'ACTIVE', 'Keputusan owner 8 Des 2026: denda libur dadakan mulai periode 26 Des'),
  ('payroll.fine_day_off_monopoly', '0'::jsonb, '2026-10-26', 'ACTIVE', 'Keputusan owner 8 Des 2026: monopoli libur hanya peringatan (Rp0)');
