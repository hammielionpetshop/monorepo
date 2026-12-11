-- Siapkan Kiriman Tahap 1 (owner 11 Des 2026; spec docs/work/specs/2026-12-11-siapkan-kiriman-design.md).
-- Tabel ada di aliran migrasi `logistics` 0030. Saklar cabang tetap `logistics.load_report_on` (dinyalakan lewat Pengaturan).
-- Tanggal mulai: nota Truk sejak tanggal ini masuk daftar Siapkan Kiriman (owner: mulai 12 Des 2026; diubah lewat Pengaturan).
INSERT INTO hris.setting_values (key, value, effective_from, status, reason) VALUES
  ('logistics.load_prep_from', '"2026-12-12"'::jsonb, '2026-01-01', 'ACTIVE', 'Isi awal Siapkan Kiriman (owner 11 Des 2026): nota Truk mulai 12 Des 2026');
--> statement-breakpoint
-- Tutup tanpa foto: Kepala Toko (cabangnya), Kepala Gudang (semua cabang); Pemilik/GM lewat full_access (owner 11 Des 2026).
INSERT INTO hris.position_grants (position_id, action, scope)
SELECT p.id, g.action, g.scope::hris.access_scope
FROM hris.positions p
JOIN (VALUES
  ('kepala toko', 'logistics.load_report.close', 'BRANCH'), ('kepala gudang', 'logistics.load_report.close', 'ALL')
) AS g(position_name, action, scope) ON lower(p.name) = g.position_name
ON CONFLICT DO NOTHING;
