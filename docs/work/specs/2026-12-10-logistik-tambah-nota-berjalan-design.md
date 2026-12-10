# Tambah surat jalan ke trip yang sedang berjalan (permintaan owner 10 Des 2026)

## Masalah
Sesudah trip Berangkat, surat jalan yang lupa dimasukkan Kepala Gudang tidak bisa ditambahkan (Ubah trip hanya untuk Draft;
sesudah berangkat hanya ada Lepas). Bila driver tetap mengantar, sistem tidak mencatat pengiriman dan uangnya.

## Keputusan
- Rincian trip (status Berjalan, awak belum Menuju Garasi) mendapat tombol **Tambah surat jalan**; pemegang `logistics.trip.manage`.
- Pilihan = antrean Menunggu yang sama dengan form trip (300 terlama, bisa dicari). Alasan wajib (≥5 huruf).
- Server `addNotesToRunningTrip`: cek kunci seperti form (nota masih menunggu, batas 200 per trip), kunci baris trip, tolak bila
  Draft/selesai/Menuju Garasi; masukkan ke kunjungan terbuka toko itu atau kunjungan baru; `reshapeTrip` membuat langkah Ambil
  barang bila asal nota cabang lain. Riwayat surat jalan `ON_TRIP` beralasan "Ditambahkan sesudah berangkat: …".
- Sesudah tersimpan, kantor otomatis mengirim pesan trip (Tahap 5, wajib dibaca awak): "Kantor menambah tujuan antar: Toko (TRX). Alasan: …".
- Salah masuk tetap memakai Lepas. Tanpa migrasi.

## Panduan
Trip Saya: langkah baru "Baru (10 Des 2026): Kepala Gudang bisa menambah toko …". Halaman Trip/Rincian trip belum punya Panduan (ditawarkan ke owner).

## Uji owner (staging)
1. Login Kepala Gudang/GM, buat trip dengan 1 nota, Siap Kirim; login `ujidriver` → Berangkat.
2. Kantor: Logistik › Trip › buka trip itu › **Tambah surat jalan** → cari nota lain → centang → alasan "lupa dicentang" → Simpan.
3. HP driver: pesan kantor muncul, wajib dibaca; sesudah dibaca toko baru ada di daftar tujuan.
4. Coba Simpan tanpa centang/alasan → kotak ditandai merah.
5. Sesudah driver Foto bak kosong (Menuju Garasi), tombol Tambah surat jalan hilang.
