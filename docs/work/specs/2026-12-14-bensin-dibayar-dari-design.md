# Bensin mobil: Dibayar dari (2026-12-14)

Branch `feat/hris-fuel-paid-from`. Persetujuan owner 2026-12-14: tambah "Dibayar dari" di bensin Logistik dan tutup kategori
Bensin di Pendapatan & Pengeluaran ("buat dulu perbaikannya").

## Masalah

Bensin yang diisi di Logistik › Bensin & Mobil masuk Laba Rugi (view `logistics.fuel_expenses`) tetapi tidak menyebut Tempat
Uang, jadi saldo Finance tidak berkurang. Karena itu bensin truk diketik manual di Arus Kas; bila keduanya diisi, biayanya dobel.

## Keputusan

1. `logistics.fuel_fills.money_place_id` (migrasi logistics `0036`), ikut di ujung view `fuel_expenses`. Wajib untuk catatan
   baru dan saat Ubah (diperiksa layanan); catatan lama boleh kosong. Pilihan = Tempat Uang aktif Tunai/Rekening, bukan Laci.
2. `filled_on` = **tanggal bayar**, dipilih pencatat: tidak masa depan, mundur paling jauh 7 hari kecuali Pemilik/GM
   (akses penuh). Perlu karena catatan Arus Kas yang digantikannya juga bisa bertanggal mundur.
3. Bulan yang sudah dikunci Finance (view `logistics.pos_closed_months`): tambah, ubah, batal ditolak.
4. Finance: jenis uang keluar `FUEL` "Bensin mobil" mengurangi saldo; bensin tanpa Tempat Uang tetap di "Belum jelas masuk
   ke uang mana". Laba Rugi tidak berubah.
5. Kategori Arus Kas "Bensin" (EXPENSE) dinonaktifkan oleh migrasi petshop `0094`; catatan lama tidak disentuh, "Bensin motor"
   tetap aktif. Bisa diaktifkan lagi di Kategori Kas.
6. Catatan Arus Kas bensin yang sudah ada **tidak** dipindahkan ke Logistik.

Hak tidak berubah: `logistics.fuel.record` (Finance) atau akses penuh (Pemilik, GM).

## Panduan yang diubah

- Baru: Buku Panduan Bensin & Mobil (`/logistics/fuel`).
- Finance: Dana Perusahaan (Keluar, Belum jelas), Uang Masuk & Keluar (Daftar uang keluar), Untung / Rugi (asal biaya).

## Uji owner (staging)

1. HRIS › Logistik › Mobil › Bensin & Mobil › Isi nominal (atau Catat bensin): kosongkan Dibayar dari, tekan Simpan → kotak merah.
2. Isi lengkap, pilih satu rekening → tersimpan; Riwayat menampilkan Dibayar dari.
3. Finance › Dana Perusahaan: saldo rekening itu berkurang sebesar nominal; klik namanya → ada baris Bensin.
4. Finance › Untung / Rugi: biaya Bensin bertambah sekali.
5. Ubah nominal, lalu Batal → saldo dan biaya ikut berubah.
6. Back Office › Pendapatan & Pengeluaran: kategori Bensin tidak bisa dipilih lagi; catatan lama tetap ada.
7. Baca Buku Panduan Bensin & Mobil dan Panduan di Dana Perusahaan.
