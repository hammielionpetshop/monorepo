-- Koreksi data libur periode 26 Nov - 25 Des 2026 (keputusan pengguna 1 Jan 2027, docs/work/specs/2027-01-01-hris-alpha-kantor-design.md).
-- Jabatan berhak penuh selain Pemilik dan GM baru dinilai alpha sejak rilis 1.45.0. Hari kosong mereka sejak jam kerja tercatat (3 Des)
-- dicatat sebagai libur, urut tanggal, sampai jumlah libur periode itu 4. Hanya menambah baris.
-- Dilewati: hari yang sudah ada absen, koreksi, libur, pengajuan, atau cabang tutup, dan orang yang slipnya sudah ditutup.
WITH people AS (
  SELECT e.id, pl.branch_id,
    4 - (SELECT count(*) FROM hris.day_off_picks p WHERE p.employee_id = e.id AND p.status = 'ACTIVE'
         AND p.off_date BETWEEN '2026-11-26' AND '2026-12-25') AS remaining
  FROM hris.employees e
  JOIN LATERAL (SELECT x.branch_id, x.position_id FROM hris.placements x
    WHERE x.employee_id = e.id AND x.cancelled_at IS NULL AND x.effective_from <= '2026-12-25' ORDER BY x.effective_from DESC, x.id DESC LIMIT 1) pl ON true
  JOIN hris.positions po ON po.id = pl.position_id
  WHERE po.full_access AND lower(btrim(po.name)) NOT IN ('pemilik', 'gm') AND e.joined_on <= '2026-12-03'
    AND NOT EXISTS (SELECT 1 FROM hris.payslips s WHERE s.employee_id = e.id AND s.period_start = '2026-11-26' AND s.status = 'CLOSED')
), blank AS (
  SELECT pe.id, pe.remaining, d.day::date AS day, row_number() OVER (PARTITION BY pe.id ORDER BY d.day) AS n
  FROM people pe CROSS JOIN generate_series('2026-12-03'::date, '2026-12-25'::date, interval '1 day') AS d(day)
  WHERE NOT EXISTS (SELECT 1 FROM hris.attendance_days a WHERE a.employee_id = pe.id AND a.work_date = d.day::date)
    AND NOT EXISTS (SELECT 1 FROM hris.attendance_corrections c WHERE c.employee_id = pe.id AND c.work_date = d.day::date)
    AND NOT EXISTS (SELECT 1 FROM hris.day_off_picks p WHERE p.employee_id = pe.id AND p.off_date = d.day::date AND p.status = 'ACTIVE')
    AND NOT EXISTS (SELECT 1 FROM hris.absence_requests r WHERE r.employee_id = pe.id AND d.day::date BETWEEN r.start_date AND r.end_date)
    AND NOT EXISTS (SELECT 1 FROM hris.branch_closures b WHERE b.branch_id = pe.branch_id AND b.cancelled_at IS NULL AND d.day::date BETWEEN b.start_date AND b.end_date)
)
INSERT INTO hris.day_off_picks (employee_id, period_start, off_date, origin, created_by_account_id, note)
SELECT id, '2026-11-26', day, 'LATE', 0, 'Dicatat kantor 1 Jan 2027: hari kosong periode ini dihitung libur'
FROM blank WHERE n <= remaining;
