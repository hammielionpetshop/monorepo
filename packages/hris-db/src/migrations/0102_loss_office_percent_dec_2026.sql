-- Persen kantor kehilangan barang periode 26 Nov - 25 Des 2026 (disetujui 1 Jan 2027, spec docs/work/specs/2027-01-01-hris-alpha-kantor-design.md).
-- Hanya menambah baris pengaturan. Dilewati bila cabang sudah punya angka untuk tanggal itu atau slip periode itu sudah ada yang ditutup.
-- Toko Pusat: jatah 0,5% omset, kelebihannya dibagi dua = kantor 87%. Toko Raja: selisih SO dibagi rata, kantor 57%.
-- Toko Depan: tidak ada karyawan tetap. Toko Markas: dicatat tidak ada potongan.
INSERT INTO hris.setting_values (key, target_kind, target_id, value, effective_from, status, reason)
SELECT v.key, 'BRANCH', b.id, v.value::jsonb, v.effective_from::date, 'ACTIVE', v.reason
FROM (VALUES
  ('Toko Pusat', 'payroll.loss_office_percent', '87', '2026-11-26', 'Skema jatah 0,5% omset Toko Pusat: kelebihan dibagi dua kantor dan karyawan (1 Jan 2027)'),
  ('Toko Depan', 'payroll.loss_office_percent', '100', '2026-11-26', 'Periode ini tidak ada karyawan tetap di Toko Depan, ditanggung kantor (1 Jan 2027)'),
  ('Toko Markas', 'payroll.loss_office_percent', '100', '2026-11-26', 'Periode ini tidak ada potongan kehilangan di Toko Markas (1 Jan 2027)'),
  ('Toko Raja', 'payroll.loss_office_percent', '57', '2026-11-26', 'Kehilangan Toko Raja sekitar Rp240 ribu dibagi rata 3 karyawan (1 Jan 2027)'),
  ('Toko Raja', 'payroll.so_loss_mode', '"SHARED"', '2026-11-26', 'Selisih SO Toko Raja periode ini dibagi rata 3 karyawan (1 Jan 2027)'),
  ('Toko Raja', 'payroll.so_loss_mode', '"PER_GUARD"', '2026-12-26', 'Kembali per penjaga mulai periode 26 Desember (1 Jan 2027)')
) AS v(branch_name, key, value, effective_from, reason)
JOIN hris.branches b ON b.name = v.branch_name
WHERE NOT EXISTS (
    SELECT 1 FROM hris.setting_values s
    WHERE s.key = v.key AND s.target_kind = 'BRANCH' AND s.target_id = b.id AND s.effective_from = v.effective_from::date AND s.status = 'ACTIVE')
  AND NOT EXISTS (SELECT 1 FROM hris.payslips p WHERE p.period_start = '2026-11-26' AND p.status = 'CLOSED');
