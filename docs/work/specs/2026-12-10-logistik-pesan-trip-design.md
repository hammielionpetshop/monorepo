# Perbaikan Logistik Tahap 5 — Pesan dua arah kantor ↔ awak trip (P7)

Permintaan owner 9 Des 2026 (sesudah uji alur driver di staging): pesan kantor ke awak trip yang **memaksa dibaca**,
awak **boleh membalas bebas**, kantor **melihat jam baca** dan **peringatan belum dibaca**. Bagian dari rangkaian
"Perbaikan sesudah uji driver" (D:\Kasir\LANJUT-logistik.md); branch bertumpuk di atas Tahap 4 atas izin owner.

## Aturan
- Pengirim kantor = pemegang `logistics.trip.manage` (Kepala Gudang, Pemilik, GM). Awak = driver/kenek trip yang belum dicopot.
- Pesan hanya untuk trip **Siap Kirim** (Draft yang sudah ditandai Siap Kirim) atau **Berjalan** (termasuk Menuju Garasi). Trip Selesai/Batal: pesan lama tetap terlihat, tidak bisa kirim, tidak mengunci.
- Isi 2–500 huruf. Pesan tidak bisa diubah/dihapus (trigger `forbid_delete`).
- Pesan kantor wajib dibaca **tiap** awak sendiri-sendiri. Selama belum dibaca:
  - Trip Saya menampilkan jendela penuh (di atas layar apa pun, langkah yang sedang diisi tidak hilang); tombol **Sudah saya baca** ditahan (jeda tombol berakibat, pengaturan HRIS).
  - Server menolak langkah awak di `/api/logistics/upload` (409, kode `UNREAD_MESSAGE`). Tidak dikunci: Tutup atas nama driver, terima barang kembali, koreksi cara bayar, Laporan Pulang (sesudah trip selesai).
- Jendela pesan menanyakan pesan baru tiap 30 detik dan saat HP dibuka lagi (`GET /api/logistics/messages`).
- Balasan awak: dari jendela pesan (kotak "Mau membalas?", boleh kosong) atau tombol **Pesan** di kartu trip Trip Saya. Kantor diberi pemberitahuan `logistics.message_reply`; awak diberi `logistics.message`.
- Kantor: Rincian trip › **Pesan ke awak** — jam baca tiap awak, merah bila belum dibaca > 10 menit, balasan awak bertanda "baru" sampai Rincian trip dibuka kantor. Kartu trip (daftar Trip, Absen Trip) dan Dashboard Logistik › Berjalan sekarang menunjukkan jumlahnya.

## Data
Migrasi logistics `0027_lt11_pesan_trip`: `trip_messages` (arah OFFICE/CREW, isi, pengirim akun + orang, jam, dilihat kantor)
dan `trip_message_reads` (unik per pesan × orang). Keduanya tanpa hapus.

## Jalan keluar
- Gagal menyimpan "Sudah saya baca" → pesan galat + "Tekan lagi. Bila tetap gagal, telepon kantor." (saklar Mode uji coba menyusul di Tahap 7/P10).
- Awak yang dicopot tidak lagi terkunci. Kantor tetap bisa Tutup atas nama driver.

## Panduan
Trip Saya dan Rincian trip belum punya tombol Panduan → ditawarkan ke owner (belum dibuat).

## Uji owner (staging, sesudah semua tahap digabung)
1. Login GM (fauzan) → Logistik › Pengiriman › Trip → buka trip Siap Kirim/Berjalan yang awaknya UJI Driver → kotak **Pesan ke awak** → tulis "Mampir Aina PS dulu" → Kirim pesan. Kartu trip menunjukkan "1 pesan belum dibaca awak".
2. Login ujidriver di HP → Trip Saya: jendela penuh "Pesan dari kantor" muncul (bila halaman sudah terbuka, paling lama 30 detik). Coba tekan langkah trip sebelum membaca → ditolak dengan pesan "Ada 1 pesan kantor yang belum dibaca".
3. Tulis balasan "Siap" → tahan **Sudah saya baca** → jendela hilang, langkah trip bisa dilanjutkan.
4. Kembali ke GM: Rincian trip menunjukkan "UJI Driver dibaca jam …" dan balasan bertanda **baru**; pemberitahuan "Balasan awak trip …" masuk.
5. Kirim pesan lagi dan biarkan 10 menit tidak dibaca → pesan ditandai merah, Dashboard Logistik › Berjalan sekarang merah.

## Tes
Unit `rules/trip-messages.test.ts`; integrasi `server/trip-messages.integration.test.ts` (kirim, hak, kunci per awak, baca,
balasan, jam baca, tanda terlambat, trip selesai, tanpa hapus); integrasi trips + driver-trip ulang lolos.
