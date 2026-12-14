-- Bensin mobil dicatat satu pintu di Logistik › Bensin & Mobil (owner 2026-12-14): kategori "Bensin" di Pendapatan &
-- Pengeluaran ditutup untuk catatan baru supaya tidak tercatat dua kali. Catatan lama tidak berubah. "Bensin motor"
-- (dipakai Pengeluaran Kasir) tetap aktif. Bisa diaktifkan lagi di Back Office › Kategori Kas.
UPDATE "petshop"."cash_flow_categories" SET "is_active" = false
WHERE lower(btrim("name")) = 'bensin' AND "type" = 'EXPENSE' AND NOT "is_system";
