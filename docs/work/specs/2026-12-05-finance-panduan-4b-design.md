# Finance Tahap 4b — Panduan halaman sisa + hapus "Cara membaca"

Status: dikoding di branch `feat/finance-panduan-4b` (dasar `feat/finance-panduan-lain`, Tahap 4a), tanpa migrasi.
Rilis produksi satu rilis bersama Tahap 1 (`feat/finance-start-december`, migrasi 0080), 2b, 3, dan 4a.

## Latar

Lanjutan `2026-12-04-finance-panduan-design.md` (Tahap 3) dan `2026-12-04-finance-panduan-lain-design.md` (4a): owner
meminta "Cara membaca" diganti Panduan per halaman — tabel contoh dengan nomor + penjelasan bahasa sederhana + menu asal angka.

## Perubahan

- Komponen `components/guide.tsx` (Tahap 3) dipakai di lima halaman, masing-masing `app/<halaman>/guide.tsx`:
  - **Untung / Rugi** (15 langkah): bulan/kolom, kolom toko, Kantor, Semua toko, tiap baris (penjualan, modal, untung
    jualan, rusak, koreksi modal, biaya, total biaya, pemasukan lain, untung bersih), peringatan kuning, bulan terkunci.
  - **QRIS & Transfer Belum Masuk** (7 langkah): total, kotak per rekening, umur & merah (> ambang hari), dua status,
    angka di kasir & sebab selisih, belum ditautkan, tugas harian.
  - **Uang Masuk & Keluar** (8 langkah): lingkup, uang awal (saldo awal 5 Des), masuk, keluar, Pindah Dana, uang akhir
    (rumus), daftar masuk & keluar beserta menu asal.
  - **Cek Uang Fisik** (8 langkah): mencatat di BO › Keuangan › Hitung Kas (wajib hari terakhir bulan; hitungan 4 Des
    17.00 = Saldo awal), ringkasan, kolom-kolom, selisih, penyesuaian.
  - **Kunci Bulan** (6 langkah): arti, pengingat tanggal 10, untung sekarang, belum beres, cara mengunci (tidak bisa
    dibuka), sesudah dikunci (Koreksi bulan lalu, penyajian kembali).
- `components/explain.tsx` (CaraMembaca, COMMON_NOTES) dihapus; tidak ada halaman yang memakainya lagi.
- Pengganti tautan "Lihat rincian" di Cara membaca: angka Untung / Rugi bisa diklik (baris penjualan/modal → Laporan
  Laba Rugi BO; biaya/pendapatan → `/profit-loss/details`); nama jenis di Uang Masuk & Keluar diklik ke layar asal;
  tautan "Lihat di Dana Perusahaan" di kotak uang akhir; QRIS & Transfer: tautan ke BO Setoran › Non-tunai di bawah total.
- Label tautan `originLink` "Arus Kas (Back Office)" → "Pendapatan & Pengeluaran (Back Office)" (nama menu BO).
- Hitungan tidak berubah.

## Uji owner (staging)

1. Buka kelima halaman (Untung / Rugi, QRIS & Transfer Belum Masuk, Uang Masuk & Keluar, Cek Uang Fisik, Kunci Bulan):
   tombol **Panduan** ada di samping judul; tulisan "Cara membaca" tidak ada lagi di halaman mana pun.
2. Tekan Panduan di tiap halaman, jalankan sampai Selesai: bagian bernomor yang disorot cocok dengan penjelasannya.
3. Untung / Rugi: klik satu angka biaya → daftar catatan asal; klik angka Uang penjualan → Laporan Laba Rugi Back Office.
4. Uang Masuk & Keluar: klik nama "Setoran tunai" → Back Office › Setoran.
5. Laporkan kalimat yang masih membingungkan per halaman + nomor langkah.
