-- SO verifikasi kantor Tahap 2a (spec docs/work/specs/2026-12-07-so-hitung-kantor-design.md): bila kantor menghitung sendiri
-- (Hitung Kantor disaksikan, kolom petshop 0085), selisih kantor itulah yang dipakai slip gaji (variance_qty). Kolom lama tetap
-- sama urutan & tipenya; kolom baru hanya ditambah di belakang (untuk pengakuan penjaga Tahap 2b dan bonus Tahap 3).
-- Hanya view baca; tidak ada tabel atau data yang diubah.
CREATE OR REPLACE VIEW hris.pos_so_monthly_items AS
  SELECT i.id AS item_id, so.id AS so_id, so.so_number, so.branch_id AS kasir_branch_id, so.period_start AS so_period_start,
    i.product_id, p.sku, p.name AS product_name, u.name AS uom_name, i.item_status,
    (CASE WHEN i.office_counted_at IS NOT NULL THEN i.office_variance_qty
          WHEN i.is_recounted THEN i.recount_variance_qty ELSE i.variance_qty END)::integer AS variance_qty,
    coalesce(i.variance_cost_value, 0)::bigint AS cost_value,
    (i.decided_at AT TIME ZONE 'UTC') AS decided_at,
    (i.recount_requested_at AT TIME ZONE 'UTC') AS recount_requested_at,
    (i.recounted_at AT TIME ZONE 'UTC') AS recounted_at,
    (i.office_counted_at AT TIME ZONE 'UTC') AS office_counted_at,
    i.office_variance_qty,
    i.office_witnesses,
    i.counted_by_hris_employee_id,
    -- Selisih menurut hitungan terakhir penjaga; NULL bila penjaga tidak menghitung (hanya kantor).
    (CASE WHEN i.counted_by_hris_employee_id IS NULL THEN NULL
          WHEN i.is_recounted THEN i.recount_variance_qty ELSE i.variance_qty END)::integer AS guard_variance_qty
  FROM petshop.stock_opname_items i
  JOIN petshop.stock_opnames so ON so.id = i.so_id AND so.period_start IS NOT NULL
  JOIN petshop.products p ON p.id = i.product_id
  LEFT JOIN petshop.units_of_measure u ON u.id = i.uom_id;
