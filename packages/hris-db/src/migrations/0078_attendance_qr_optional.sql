-- Absen tanpa QR (owner 2 Des 2026): sakelar per cabang "Wajib pindai QR", bawaan Tidak.
-- Isi awal pengaturan (harus ada di registry.ts, H18). Hanya menambah satu baris; QR lama tidak dihapus.
INSERT INTO hris.setting_values (key, value, effective_from, status, reason)
SELECT 'attendance.qr_required', '"NO"'::jsonb, '2026-01-01', 'ACTIVE', 'Isi awal: absen cukup GPS + foto (keputusan owner 2 Des 2026)'
WHERE NOT EXISTS (SELECT 1 FROM hris.setting_values s WHERE s.key = 'attendance.qr_required');
