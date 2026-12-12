-- Kurir = semua karyawan cabang, tahap 4 (spec docs/work/specs/2026-12-12-kurir-semua-karyawan-design.md, owner 12 Des
-- 2026): Izin Groomer di Data Karyawan (seperti izin menyetir/kenek). Kasir memilih groomer dari karyawan ber-izin ini
-- (cabang mana pun); menu Pasangkan Groomer & Pengantar dibuang. Nilai enum biasanya sudah ditambah logistics 0033.
ALTER TYPE "hris"."field_permit_kind" ADD VALUE IF NOT EXISTS 'GROOM';
--> statement-breakpoint
-- Daftar groomer untuk kasir (Back Office): karyawan aktif ber-Izin Groomer. Kolom = kontrak Back Office.
CREATE VIEW hris.bo_groomers AS
  SELECT e.id AS employee_id, e.name, b.name AS branch_name
  FROM hris.field_permits p
  JOIN hris.employees e ON e.id = p.employee_id
  JOIN hris.current_placements cp ON cp.employee_id = e.id AND cp.active
  LEFT JOIN hris.branches b ON b.id = cp.branch_id
  WHERE p.kind::text = 'GROOM' AND p.revoked_at IS NULL;
--> statement-breakpoint
-- Penerima bonus grooming langsung dari groomers.employee_id (tanpa Pasangkan).
CREATE OR REPLACE VIEW hris.pos_groomers AS
  SELECT id, name, is_active AS active, is_groomer, is_courier, employee_id FROM petshop.groomers;
--> statement-breakpoint
-- Owner: groomer yang sekarang otomatis dapat Izin Groomer, tanpa terasa ada perubahan. Sumbernya pasangan aktif
-- (Pasangkan) groomer kasir yang aktif; baris groomers ikut diberi employee_id supaya riwayatnya tetap satu nama.
-- Dijalankan lewat EXECUTE dan hanya bila ada datanya: di database baru nilai 'GROOM' baru ditambah di transaksi ini.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM hris.pos_groomer_links l JOIN petshop.groomers g ON g.id = l.pos_groomer_id
    WHERE l.released_at IS NULL AND l.employee_id IS NOT NULL AND g.is_groomer AND g.is_active
  ) THEN
    EXECUTE $q$
      INSERT INTO hris.field_permits (employee_id, kind, granted_by_account_id)
      SELECT DISTINCT ON (l.employee_id) l.employee_id, 'GROOM'::hris.field_permit_kind, l.created_by_account_id
      FROM hris.pos_groomer_links l JOIN petshop.groomers g ON g.id = l.pos_groomer_id
      WHERE l.released_at IS NULL AND l.employee_id IS NOT NULL AND g.is_groomer AND g.is_active
        AND NOT EXISTS (SELECT 1 FROM hris.field_permits f WHERE f.employee_id = l.employee_id AND f.kind::text = 'GROOM' AND f.revoked_at IS NULL)
      ORDER BY l.employee_id, l.id
    $q$;
    UPDATE petshop.groomers g SET employee_id = x.employee_id, updated_at = now()
    FROM (
      SELECT DISTINCT ON (l.employee_id) l.employee_id, l.pos_groomer_id
      FROM hris.pos_groomer_links l JOIN petshop.groomers g2 ON g2.id = l.pos_groomer_id
      WHERE l.released_at IS NULL AND l.employee_id IS NOT NULL AND g2.is_groomer AND g2.is_active
      ORDER BY l.employee_id, l.id
    ) x
    WHERE g.id = x.pos_groomer_id AND g.employee_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM petshop.groomers o WHERE o.employee_id = x.employee_id);
  END IF;
END $$;
