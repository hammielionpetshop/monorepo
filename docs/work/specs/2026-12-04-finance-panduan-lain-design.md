# Finance Tahap 4a — Utang Antar Toko per bulan + Setoran vs Untung disederhanakan

Status: dikoding di branch `feat/finance-panduan-lain` (dasar `feat/finance-guide`, Tahap 3), tanpa migrasi.
Rilis produksi bersama Tahap 1 (`feat/finance-start-december`, migrasi 0080), 2b, dan 3.

## Latar

Tahap 4 (lihat `2026-12-04-finance-panduan-design.md`) dibagi dua supaya satu tahap muat satu sesi:

- **4a (dokumen ini):** Utang Antar Toko (ringkasan bulanan + Panduan) dan Kenapa Setoran Beda dengan Untung
  (disederhanakan + Panduan).
- **4b (berikutnya):** Panduan untuk Untung / Rugi, QRIS & Transfer Belum Masuk, Uang Masuk & Keluar, Cek Uang Fisik,
  Kunci Bulan; sesudah itu komponen "Cara membaca" (`components/explain.tsx`) bisa dihapus.

## Perubahan

### Utang Antar Toko

- Aturan murni baru `monthFlows` (`modules/inter-branch-debts/rules.ts`): per toko yang berutang, untuk bulan YYYY-MM
  (bulan berjalan dipotong sampai hari ini):
  - sisa awal = `remainingAt` akhir hari sebelum tanggal 1 (sama dengan tren mingguan);
  - utang baru = total tagihan yang lahir di bulan itu;
  - dibayar per kelompok (`AUTO` setoran/susulan, `MANUAL`, `RETURN` retur & saldo) = baris `inter_branch_payments`
    bertanggal di bulan itu, pembalikan ikut (negatif);
  - dihapuskan = sisa tagihan `WAIVED` yang tanggal terakhir diubah jatuh di bulan itu;
  - lain-lain = sisa hitungan agar rumus pas (mis. bayar melebihi tagihan), kolomnya hanya tampil bila ≠ 0;
  - sisa akhir = `remainingAt` akhir bulan / hari ini.
  Rumus: sisa awal + utang baru − dibayar − dihapuskan − lain-lain = sisa akhir. Tes unit di `rules.test.ts`.
- Halaman: pilihan bulan di kepala halaman (dipakai Ringkasan bulan & Setoran bersih); bagian **Ringkasan {bulan}**
  dengan kalimat ringkas + tabel per toko + total; "Cara membaca" dihapus; tombol Panduan (13 langkah).
  Rujukan menu BO dibetulkan: Back Office › Pembelian › Hutang Piutang Internal / Transfer Internal.

### Kenapa Setoran Beda dengan Untung

- Hitungan (`modules/deposit-bridge`) tidak berubah.
- Kotak **Ringkasnya** untuk toko yang dipilih (atau Semua toko): untung bersih, setoran bersih, beda, 3 sebab dengan
  angka mutlak terbesar (+ menambah / − mengurangi setoran), selisih yang belum ketemu sebabnya beserta tingkatnya.
- Tabel bawaan: Untung bersih → jumlah kelompok A–D → selisih → Setoran bersih. `?rinci=1` (tombol
  **Tampilkan rincian per baris**) membuka setiap baris dengan arti + asal angka (teks dipindah ke `line-text.ts`) dan
  tautan "Lihat rincian" ke halaman rincian yang sudah ada.
- "Cara membaca" dihapus; tombol Panduan (12 langkah) menjelaskan susunan halaman, kelompok A–D, ambang kuning/merah
  selisih, dan peringatan data belum lengkap.

## Uji owner (staging)

1. Finance › Utang Antar Toko: pilih bulan Desember lalu Tampilkan → bagian Ringkasan Desember tampil; kalimat ringkas
   cocok dengan baris Total; untuk tiap toko: sisa awal + utang baru − kolom-kolom bayar = sisa akhir.
2. Pilih November → Sisa akhir November sama dengan Sisa awal Desember.
3. Sisa akhir bulan ini (Total) sama dengan kotak "Total sisa utang semua toko" di atas.
4. Tekan **Panduan** di Utang Antar Toko (13 langkah) dan di Kenapa Setoran Beda dengan Untung (12 langkah).
5. Kenapa Setoran Beda dengan Untung: kotak Ringkasnya tampil; tombol Tampilkan rincian per baris membuka baris
   beserta keterangannya; Sembunyikan rincian kembali ke tampilan per kelompok; pilih satu toko → kotak Ringkasnya
   ikut toko itu.
6. Laporkan kalimat yang masih membingungkan per nomor langkah.
