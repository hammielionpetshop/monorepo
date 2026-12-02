-- Kelompok barang yang dipotong (keputusan owner 2026-12-02, promo berbasis slot): beberapa barang
-- hadiah dengan group_no yang sama BERBAGI satu jatah `qty` per satu kali pakai — mis. "1 Pouch rasa
-- apa saja" dalam Paket Harga Spesial. Semua anggota satu kelompok memakai cara potong, nilai, qty,
-- dan satuan yang sama (diperiksa mesin promo). Hadiah GRATIS tidak berkelompok (rasa dipilih manajemen).
-- NULL = barang hadiah biasa (perilaku lama, tiap barang punya jatah qty sendiri).
ALTER TABLE "petshop"."promo_rewards" ADD COLUMN IF NOT EXISTS "group_no" integer;
