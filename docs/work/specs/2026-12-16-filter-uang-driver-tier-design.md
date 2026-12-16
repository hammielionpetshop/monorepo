# Filter Uang Driver dan filter Tier Riwayat Transaksi

Permintaan owner 2026-12-16 (disetujui hari yang sama). Branch `feat/bo-filter-uang-driver-tier`, tanpa migrasi.

## Uang Driver

1. Satu baris filter untuk semua bagian tab: Cari (toko, nota, trip, UD), driver, tanggal, cara bayar, pengantar, hanya merah. Langsung berlaku, digabung dengan DAN.
2. Tanggal: hari driver mencatat (belum diterima, trip berjalan, titipan), hari diterima (Sudah diterima), hari ditutup (catatan yang ditutup).
3. Tanpa tanggal, riwayat tetap 30 hari terakhir. Dengan tanggal, server mengirim riwayat pada rentang itu. Uang yang belum diterima selalu dikirim semua.
4. Trip hanya menampilkan toko yang cocok, dengan tulisan "Tampil x dari y toko"; jumlahnya mengikuti toko yang tampil. Penerimaan (UD) tampil utuh.
5. Catatan yang ditutup tidak menyimpan cara bayar, jadi filter itu tidak berlaku di sana. "Hanya yang merah" menyembunyikan riwayat. Titipan toko dihitung Truk dan Tunai.

## Tier Riwayat Transaksi

1. Retail / Reseller / Grosir boleh dicentang beberapa. Bawaan: nota tampil bila ada barang dengan tier yang dicentang.
2. "Tanpa campuran": semua barang nota harus termasuk tier yang dicentang.
3. Barang yang dihapus lewat koreksi tidak dihitung, di filter maupun kolom Tier.

## Panduan yang diubah

- Tab Uang Driver: langkah baru Mencari dengan Filter; Sudah diterima dan Catatan yang ditutup menyebut tanggal.
- Riwayat Transaksi: Panduan baru.

## Uji owner

1. Baca Panduan di kedua halaman.
2. Uang Driver: cari satu toko, pilih satu driver, isi tanggal, centang Hanya yang merah, lalu Reset Filter.
3. Uang Driver: dengan filter menyala, terima satu nota; hanya nota itu yang diterima.
4. Riwayat Transaksi: centang Reseller; lalu Retail + Reseller; lalu tambah Tanpa campuran. Cocokkan dengan kolom Tier.
