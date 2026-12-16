# Kunci pelunasan piutang yang uangnya lewat driver + jalan keluar Finance

Permintaan owner 2026-12-16; rancangan disetujui owner 2026-12-16 ("ok kerjakan tahap 1 di sesi chat baru, push nya nanti bersamaan").
Lanjutan [Uang Driver per nota](2026-12-16-uang-driver-per-nota-design.md). Status: **belum dikerjakan; bagian A (kunci) DITAHAN** karena owner khawatir mengganggu operasional (2026-12-16). Pengganti yang diusulkan: tanya + tandai, tanpa menolak; menunggu keputusan owner.

## Titik mulai

- Branch kerja: `feat/bo-kunci-piutang-driver`, dasar `feat/bo-uang-driver-per-nota` (19d81b70), karena bergantung pada penerimaan per nota
  yang sudah di staging tetapi belum di `main`.
- "Push bersamaan" = Uang Driver per nota dan Tahap 1 ini dirilis ke `main` dalam satu rilis. Izin rilis belum diberikan; tetap perlu
  uji owner + persetujuan eksplisit.
- Klaim ada di branch lokal `docs/claim-bo-kunci-piutang-driver` (belum di-push). Publikasikan ke `origin/staging` sebelum menulis kode.
- Nomor migrasi berikut saat ditulis: petshop `0097`, logistics `0037` (cek ulang).
- DB staging disalin dari produksi 2026-12-16 12.21 WIB; contoh uji TR-261215-3.

## Masalah

1. Nota yang uangnya dibawa driver bisa dilunasi langsung di kasir/BO. Contoh 14 Des: TRX-20261213-7205 (transfer Rp 1.240.000,
   TR-261213-1) dan TRX-20261213-0576 (tunai Rp 336.000, TR-261213-2) dilunasi langsung padahal driver mencatat uangnya.
2. Toko bilang transfer tanpa bukti, driver salah pilih cara bayar: Finance tidak punya jalan keluar di Uang Driver.
3. Tunai yang dibawa driver kadang untuk nota lama, bukan nota yang dikirim.

Owner: fokus penerimaan ini adalah **tunai**.

## Tahap 1 (dikerjakan sekarang; Back Office + POS)

### A. Kunci pelunasan langsung

| Keadaan nota | Tunai langsung | Transfer langsung |
|---|---|---|
| Belum berangkat | boleh | boleh |
| Trip berjalan, belum ada hasil | tolak | boleh |
| Terkirim, driver mencatat tunai / bayar sebagian, belum diterima Finance | tolak | tolak (selesaikan lewat "Catatan driver salah") |
| Terkirim, driver mencatat transfer, belum diterima | tolak | boleh; baris Uang Driver tidak boleh bisa diterima lagi |
| Sesudah diterima Uang Driver (sisa cicilan) | boleh | boleh |
| Terkirim tempo / tanpa tagihan | boleh | boleh |
| Gagal / kirim besok / dilepas | boleh sampai berangkat lagi | boleh |

- Antar sendiri: sama selama perjalanan berjalan. Sesudah kembali, tunainya **harus** tetap bisa dilunasi kasir, karena memang masuk laci cabang.
- Uang yang dicatat sebelum tanggal mulai Uang Driver (`driver_money` startDate) tidak dikunci; diurus di kasir seperti sekarang.
- Semua pintu: `payCustomerDebtsAtPos`, BO `debts/[debtId]/pay`, `debts/pay-bulk`, `topUpCustomerDepositInTx`, `applyDepositToOpenDebtsInTx`
  / `reapplyDepositForDebtInTx`. Pemeriksaan di server di dalam transaksi, sesudah mengunci piutang.
- Alokasi ke nota tertua **melewati** nota terkunci; nota lain tetap bisa dibayar. Jumlah yang bisa dibayar dihitung tanpa nota terkunci.
- Nota terkunci tampil dengan alasan + nomor trip + arahan ke Setoran › Uang Driver (POS Piutang, Laporan Piutang, halaman pelanggan).
- `bo_app` tidak membaca tabel logistics: perlu view baca-saja baru + GRANT di `roles.sql` (pola `logistics.bo_driver_money`).
  Nota kasir = `delivery_notes.doc_id` (kind SALE); antar sendiri = `self_trip_stops.transaction_id`.

### B. Tombol "Catatan driver salah" (per nota, tab Uang Driver)

1. Transfer dan uangnya ada di mutasi → pilih rekening + jumlah; lunas lewat alur Terima transfer. Foto bukti tidak wajib.
2. Katanya transfer, uangnya belum ada → nota kembali jadi piutang biasa dan kuncinya lepas.
3. Driver pilih transfer, ternyata tunai → masuk Terima tunai (hitung fisik, pilih tujuan).

Alasan wajib. Tidak menjadi kurang serah. Catatan asli driver tidak diubah/dihapus; koreksi Finance disimpan terpisah, bisa dibatalkan,
tercatat di Log Aktivitas, dan nama driver tampil (tunai bisa diakui sebagai transfer). Panduan menyarankan konfirmasi ke toko untuk butir 2.
Periksa dampaknya di HRIS: Laporan Logistik (belum/sudah diterima), Kurang Serah, dan `paymentLock` koreksi cara bayar.

### C. "Uang ini untuk nota lama"

Finance mengalihkan tunai yang tercatat untuk nota baru ke nota lama toko itu: bawaan nota tertua, bisa dibagi ke beberapa nota, sisanya
jadi Deposit Pelanggan. Nota baru kembali jadi piutang. Tujuan uang tetap Tempat Uang Finance atau cabang pemilik nota yang dibayar.

### Wajib ikut

Panduan (Uang Driver, pelunasan POS/BO yang berpanduan), changelog, `NewBadge`, tes uang di DB lokal (tiap baris tabel A, semua pintu,
dobel bersamaan, butir B dan C beserta pembatalannya), kotak wajib.

## Tahap 2 (sesudah Tahap 1; aplikasi driver + BO)

- Driver mengisi "Titip bayar nota lama" terpisah dari nota baru, apa pun cara bayarnya. Sekarang `cleanDeposit` hanya mengizinkan titipan
  untuk Lunas cash atau tanpa tagihan.
- Titipan tampil sebagai baris sendiri di Uang Driver (view `bo_driver_money` sekarang hanya membaca `visit_payments`).
- Kasir melihat peringatan bila toko punya titipan yang belum diterima.
