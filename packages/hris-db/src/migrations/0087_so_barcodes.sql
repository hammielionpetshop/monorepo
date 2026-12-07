-- SO verifikasi kantor Tahap 1 (spec docs/work/specs/2026-12-07-so-hitung-nyaman-design.md): layar Hitung SO HRIS bisa
-- mencari barang lewat barcode (ketik, alat scan, atau kamera HP). Hanya view baca; tidak ada tabel atau data yang diubah.
-- Barcode utama produk + barcode tambahan, khusus produk BARANG. Tanpa angka stok (hitung buta tetap terjaga).
CREATE VIEW hris.pos_product_barcodes AS
  SELECT p.id AS product_id, p.barcode FROM petshop.products p
  WHERE p.product_kind = 'BARANG' AND p.barcode IS NOT NULL AND btrim(p.barcode) <> ''
  UNION
  SELECT b.product_id, b.barcode FROM petshop.product_barcodes b
  JOIN petshop.products p ON p.id = b.product_id AND p.product_kind = 'BARANG';
