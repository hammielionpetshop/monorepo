<!-- markdownlint-disable MD013 -->

# Tujuan berikutnya (Logistik Tahap B)

Permintaan owner 10 Des 2026: di Trip Saya tiap tujuan langsung punya tombol Terkirim / Kirim Besok / Gagal, sehingga kantor
hanya melihat "Belum dikunjungi" sampai Terkirim dan tidak tahu driver sedang ke mana. Driver menekan "Tujuan berikutnya"
dulu. Tahap A (Trip Saya dua tab) ada di `2026-12-10-trip-saya-dua-tab-design.md`; A dan B dirilis bersama.

## Keputusan owner (10 Des 2026)

1. Ambil barang di cabang, belanja supplier, dan jemput retur ikut (bukan hanya toko).
2. Ganti tujuan **boleh**, tanpa alasan; setiap pergantian tercatat jamnya.
3. **Wajib**: tombol hasil hanya muncul di tujuan yang sedang dituju; server menolak hasil di tujuan lain.
4. Staging dulu, rilis produksi bersama Tahap A sesudah owner menguji A+B di staging.

## Rancangan

- Tabel baru `logistics.trip_headings` (migrasi logistics `0029_lt13_tujuan_berikutnya`): `kind` VISIT / PICKUP / RETURN /
  SHOPPING, `target_id`, `target_name`, `started_at`, `started_by_employee_id`, `ended_at`, `end_kind` (SWITCHED = pindah
  sebelum selesai, NEXT = sudah selesai lalu memilih berikutnya). Satu baris terbuka per trip (indeks unik sebagian), tidak
  dihapus (trigger `forbid_delete`).
- Tujuan aktif = baris terbuka yang tujuannya masih terbuka (kunjungan OPEN, ambil barang OPEN, jemput retur ON_TRIP di trip
  ini, belanja OPEN). Begitu hasil dicatat, dilepas kantor, atau trip ditutup, tujuan otomatis tidak aktif lagi tanpa menulis
  tabel ini; pintu hasil yang lama tidak diubah selain pemeriksaan wajib.
- Pintu server: `headTo` (aksi API `head_to`) untuk awak trip Berjalan yang belum Menuju Garasi. `headingNeeded` dipanggil di
  `processVisit`, `finishPickup`, `processReturnPickup`, `finishShopping`; ditolak 409 dengan pesan `NEED_HEADING`.
- Tidak berlaku untuk Menuju Garasi / Selesai lebih awal / Sampai Garasi / Coba lagi (Coba lagi membuat kunjungan baru yang
  harus dituju lagi).
- Trip yang sedang Berjalan saat rilis: awak cukup menekan Menuju ke sini sekali di tempat yang sedang didatangi.

## Tampilan

- **Trip Saya** (driver/kenek): kotak "Pilih tujuan berikutnya" / "Sedang menuju X — sejak jam"; tiap tujuan terbuka berisi
  tombol **Menuju ke sini**; tujuan aktif bertanda **Sedang dituju sejak jam** dan berisi tombol hasilnya. Pindah tujuan lewat
  jendela **Pindah tujuan?** (Batal / Ya, pindah).
- **Kantor**: kartu trip (Logistik › Trip, Absen Trip, Rincian trip) "Sedang menuju X sejak jam" atau "Awak belum memilih
  tujuan berikutnya"; Dashboard Logistik › Berjalan sekarang "Menuju X sejak jam"; Rincian trip memberi tanda di tujuan aktif
  dan **Riwayat tujuan** (jam menuju, jam pindah) di bawah Surat jalan.
- Tanda Baru `fitur/tujuan-berikutnya`; Panduan `/my-trips` diperbarui (langkah Menuju ke sini, pindah tujuan, kesalahan umum).

## Langkah uji owner (staging)

1. Buat trip berisi 2 toko + 1 ambil barang cabang lain (+ belanja bila bisa), Siap Kirim, lalu Berangkat dari HP driver.
2. Trip Saya: pastikan tidak ada tombol Terkirim; yang ada **Menuju ke sini**. Kotak kuning "Pilih tujuan berikutnya".
3. Tekan Menuju ke sini di ambil barang → tombol Barang sudah diambil muncul. Buka Logistik › Trip dan Dashboard di HP/laptop
   kantor: "Sedang menuju ambil barang di …".
4. Tekan Menuju ke sini di Toko 1 sebelum ambil barang selesai → jendela **Pindah tujuan?** → Ya, pindah. Rincian trip ›
   Riwayat tujuan menunjukkan jam pindah.
5. Selesaikan ambil barang & Toko 1 (Terkirim) seperti biasa; kotak kembali "Pilih tujuan berikutnya".
6. Toko 2 → Kirim Besok; lalu Foto bak kosong & Sampai Garasi seperti biasa.
7. Baca Panduan Trip Saya (tombol Panduan).

## Status

- 2026-12-10: dikoding di `feat/hris-logistik-tujuan-berikutnya` (dari origin/main), digabung ke staging bersama Tahap A —
  **tayang staging, menunggu uji owner**.
