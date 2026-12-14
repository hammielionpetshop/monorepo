-- Alur internal Tahap 1 (spec docs/work/specs/2026-12-14-alur-internal-siapkan-kiriman-design.md): nota hasil PO Internal
-- menyimpan cara kirimnya di PO Internal (nota sengaja kosong supaya Surat Jalan tidak dobel), sehingga tidak pernah masuk
-- Siapkan Kiriman. View ini hanya dibaca Siapkan Kiriman: cara kirim nota internal diambil dari PO Internal-nya, ditambah
-- id, nomor, dan status PO Internal. pos_truck_sales / pos_truck_transfers (Surat Jalan, trip) tidak berubah.
CREATE OR REPLACE VIEW logistics.pos_branch_sales AS
  SELECT t.id, t.trx_number, t.branch_id, b.name AS branch_name, t.customer_id, t.payable_amount, t.status,
    COALESCE(i.delivery_method, t.delivery_method)::varchar(20) AS delivery_method,
    (t.created_at AT TIME ZONE 'UTC') AS created_at,
    (t.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')::date AS trx_on,
    i.id AS transfer_id, i.ibt_number AS transfer_number, i.status AS transfer_status
  FROM petshop.transactions t
  JOIN petshop.branches b ON b.id = t.branch_id
  LEFT JOIN petshop.inter_branch_transfers i ON i.id = t.source_ibt_id AND i.converted_transaction_id = t.id
  WHERE t.customer_id IS NOT NULL;
