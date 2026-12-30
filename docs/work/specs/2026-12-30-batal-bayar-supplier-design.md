# Batalkan Pembayaran Hutang Supplier

Tanggal: 2026-12-30 · Diminta owner 2026-12-30 ("ok coba perbaiki", atas usul tombol Batalkan Pembayaran) ·
Branch `feat/bo-batal-bayar-supplier` · Migrasi petshop `0101`

## Masalah
Pembayaran supplier yang salah catat (nominal, tagihan, metode, Tempat Uang, atau dobel) tidak bisa dibetulkan siapa pun.

## Aturan
1. Tombol **Batalkan** di Hutang Supplier › Riwayat, hak baru `payable.supplier_payment_cancel` (Owner, GM). Alasan wajib (min. 5 huruf).
2. Pembayaran **ditandai Batal**, tidak dihapus dan tidak bisa dicabut (pola Arus Kas F2-4). Dibayar & status tagihan dihitung ulang; audit `SUPPLIER_PAYMENT_CANCELLED`.
3. Pembayaran batal tidak dihitung di saldo Tempat Uang & "belum masuk saldo" (Finance) dan Cocokkan Hutang. Catatan cocok yang sudah tersimpan tidak berubah.
4. Bayar dari Saldo Supplier: saldonya kembali (`BATAL_PAKAI`).
5. Ditolak: potongan retur (batalkan returnya), hutang Dihapus, sudah batal, dan uang keluar di bulan yang sudah dikunci Finance (trigger, `HM001`).
6. Tidak ada batas waktu selain kunci bulan. Hitung Kas yang sudah tersimpan tidak disesuaikan otomatis; jendela konfirmasi mengingatkan.

## Panduan
Layar kerja Hutang Supplier: langkah baru "Batalkan pembayaran yang salah"; kalimat "laporkan ke Owner/GM" di Bayar Sekaligus dan Catat Pembayaran diganti.

## Uji owner
Catat bayar → Riwayat › Batalkan → sisa kembali, baris dicoret bertanda Dibatalkan → catat ulang; ulangi untuk Saldo Supplier; cek saldo Tempat Uang di web Finance; baca Panduan.

## Urutan rilis
Migrasi `0101` harus jalan sebelum Back Office dan Finance versi ini. Hak baru masuk ke akun setelah login ulang.
