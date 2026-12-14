# Uang Driver: batalkan satu nota/toko

Lanjutan `2026-12-11-uang-driver-setoran-design.md` §Tahap 2. Permintaan owner 2026-12-14: salah satu nota tidak boleh
memaksa pembatalan seluruh tunai trip.

## Keputusan owner (2026-12-14)

- Penerimaan **tunai** bisa dibatalkan per nota. Nota-nota yang dibayar sekaligus oleh satu toko (satu cara bayar di
  Logistik) **batal bersama**, karena koreksi di Logistik dikunci per cara bayar. Transfer sudah per toko sejak Tahap 3.
- Tetap Owner/GM, alasan wajib. Batalkan semua tetap ada (mis. salah Tempat Uang).

## Cara kerja

`cancelDriverMoneyReceipt(id, reason, actor, paymentId?)`, satu transaksi DB:

1. Penerimaan lama → CANCELLED; alasannya diawali nomor nota dan toko. Uang dan pelunasan otomatis utang antar cabang dibalik.
2. Pelunasan piutang **hanya nota toko itu** dibatalkan; piutangnya terbuka lagi dan notanya kembali ke Belum diterima.
3. Penerimaan pengganti (`replaces_receipt_id`) berisi nota lainnya. Pelunasan piutangnya tidak disentuh (baris baru menunjuk
   `debt_payment_id` yang sama); uang sampai per nota, tanggal/jam/penerima, dan Tempat Uang disalin. Uang dan pelunasan
   otomatis dicatat ulang untuk sisanya, jadi pembagian utang antar cabang dihitung ulang dari utang yang terbuka saat itu.
4. Bila toko itu satu-satunya isi penerimaan, sama dengan Batalkan semua (tanpa pengganti).

Ditolak bila kurang serah toko **yang dibatalkan** sudah ditindaklanjuti di HRIS; tindak lanjut toko lain tidak menghalangi.

Trip boleh punya beberapa penerimaan tunai berlaku. Terima tunai hanya mengambil cara bayar yang belum diterima. Dobel dicegah
`uq_driver_money_receipt_lines_active` (cara bayar, nota).

Migrasi petshop `0095`: kolom `replaces_receipt_id`; `uq_driver_money_receipts_trip_active` dilepas; unik `debt_payment_id` hanya
untuk baris yang masih berlaku. Tanpa ubah data.

Ikut dibetulkan: status "sudah diterima" dulu dibaca dari daftar 30 hari, sehingga trip lama akan muncul lagi sesudah 30 hari.

## Panduan

Langkah Terima tunai, Sudah diterima, dan Batalkan diubah; langkah baru Batalkan nota ini; contoh tampilan dan Kaitan ikut disesuaikan.

## Uji owner

1. Buka Back Office › Shift › Setoran › tab Uang Driver, baca Panduan langkah Batalkan nota ini.
2. Terima tunai trip dengan minimal 2 toko. Sebagai Owner/GM tekan Batalkan nota ini pada satu toko, isi alasan.
3. Nomor lama dicoret dan menyebut penggantinya; nomor baru berisi toko lain; piutang toko lain tetap lunas.
4. Trip muncul di Belum diterima dengan toko yang dibatalkan saja. Betulkan cara bayarnya di Logistik bila perlu, lalu Terima tunai.
5. Saldo Tempat Uang di Finance = jumlah kedua penerimaan yang berlaku.
