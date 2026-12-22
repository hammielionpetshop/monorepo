-- Hotel Kucing Tahap 1 (docs/work/specs/2026-12-22-hotel-kucing-design.md). Penitipan adalah jasa:
-- tidak punya stok dan modal. Dicocokkan dari nama persisnya, seperti produk grooming di 0037.
-- Riwayat nota lama, stok minus, dan utang stok lama produk ini tidak diubah (keputusan owner).
UPDATE "petshop"."products"
SET "product_kind" = 'JASA_PENITIPAN'
WHERE upper(trim("name")) = 'HOTEL CAT' AND "product_kind" = 'BARANG';
