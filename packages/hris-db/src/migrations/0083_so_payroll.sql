-- Penjaga Produk + SO Bulanan tahap SO-4 (spec docs/work/specs/2026-12-03-penjaga-produk-so-bulanan-design.md §10):
-- selisih SO Bulanan masuk slip gaji. Hanya view baca + isi awal pengaturan; tidak ada tabel atau data yang diubah.
--
-- Barang SO Bulanan kasir (dokumen `stock_opnames.period_start` terisi). Selisih akhir = hitungan ulang bila ada.
-- Nilai = |selisih| × modal FIFO saat dihitung (tanda dari selisih). Waktu kasir disimpan UTC tanpa zona → dijadikan
-- timestamptz. Stok sistem TIDAK dikeluarkan (hitung buta); hanya dibaca server HRIS untuk gaji dan layar kantor.
CREATE VIEW hris.pos_so_monthly_items AS
  SELECT i.id AS item_id, so.id AS so_id, so.so_number, so.branch_id AS kasir_branch_id, so.period_start AS so_period_start,
    i.product_id, p.sku, p.name AS product_name, u.name AS uom_name, i.item_status,
    (CASE WHEN i.is_recounted THEN i.recount_variance_qty ELSE i.variance_qty END)::integer AS variance_qty,
    coalesce(i.variance_cost_value, 0)::bigint AS cost_value,
    (i.decided_at AT TIME ZONE 'UTC') AS decided_at,
    (i.recount_requested_at AT TIME ZONE 'UTC') AS recount_requested_at,
    (i.recounted_at AT TIME ZONE 'UTC') AS recounted_at
  FROM petshop.stock_opname_items i
  JOIN petshop.stock_opnames so ON so.id = i.so_id AND so.period_start IS NOT NULL
  JOIN petshop.products p ON p.id = i.product_id
  LEFT JOIN petshop.units_of_measure u ON u.id = i.uom_id;
--> statement-breakpoint
-- Isi awal (owner 2026-12-03, U2 & U5): mode Per penjaga semua cabang; denda terlambat Rp0 = mati sampai diisi.
INSERT INTO hris.setting_values (key, value, effective_from, status, reason) VALUES
  ('payroll.so_loss_mode', '"PER_GUARD"'::jsonb, '2026-01-01', 'ACTIVE', 'Isi awal SO Bulanan SO-4 (keputusan owner U2)'),
  ('payroll.so_late_fine', '0'::jsonb, '2026-01-01', 'ACTIVE', 'Isi awal SO Bulanan SO-4 (keputusan owner U5, Rp0 = mati)');
