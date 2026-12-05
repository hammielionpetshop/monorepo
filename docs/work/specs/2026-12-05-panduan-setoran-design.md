# Panduan menu Setoran (Back Office)

Tanggal: 2026-12-05 · Branch: `feat/panduan-setoran` · Domain: deposits

## Latar

Owner (5 Des): menu **Shift › Setoran** adalah tempat Finance *mengisi* uang (web Finance hanya
membaca), tetapi tidak ada panduan — padahal salah isi langsung mengubah saldo uang. Owner minta
Panduan "seperti di Finance": tombol Panduan, langkah 1/n, tampilan contoh bernomor, berisi
**cara isi** dan **kaitannya ke menu lain**, supaya siapa pun bisa paham. Owner setuju dikerjakan
2 tahap dan dirilis sekali.

## Cakupan

**Tahap 1 (branch ini)**

- `apps/backoffice/components/guide.tsx` — salinan pola `apps/finance/components/guide.tsx`
  (Guide, Spot, rp, Menu). Tambahan: selama jendela Panduan terbuka, tombol Esc ditahan supaya
  tidak ikut menutup formulir Setoran di belakangnya (isian bisa hilang).
- Panduan **Terima Setoran** (9 langkah): kapan dipakai & cabang/laci, tanggal diterima, centang
  shift sesuai isi amplop, angka sistem, Tujuan (terisi sendiri — periksa), Diterima dari hitungan
  fisik, rincian selisih (Minus Kasir), simpan (tidak bisa dibatalkan, hanya Koreksi Owner/GM),
  kaitan.
- Panduan **Menunggu Verifikasi** (10 langkah): asal kartu (POS › Setor Tunai), kas shift vs
  pelapor, bukti + mutasi sebagai patokan, Batalkan, Verifikasi, Diterima dari mutasi, Tujuan
  (bisa diganti), selisih, simpan, kaitan.
- Tombol dipasang di jendela Terima Setoran, jendela Verifikasi (mode verifikasi), dan di atas tab
  Menunggu Verifikasi; tanda Baru `fitur/panduan-setoran`.

**Tahap 2 (sesi berikutnya)** — Panduan Tunai belum disetor, Non-tunai, Riwayat, dan kalimat
petunjuk di Riwayat Shift ("verifikasi uang di menu Shift › Setoran").

Tidak ada perubahan hitungan, API, database, atau migrasi.

## Kaitan yang dijelaskan (dicek ke kode)

- Verifikasi tunai menulis `money_movements` ke Tempat Uang tujuan sebesar angka Diterima,
  tanggal = `deposit_date` (Terima Setoran: tanggal diterima; laporan POS: tanggal setor).
- Selisih `CASHIER_SHORT`/`CASHIER_OVER` dibaca menu Minus Kasir (`cashier-variance-service`).
- Pelunasan Utang Antar Toko otomatis (`settleFromVerifiedSource`) hanya bila Tempat Uang tujuan
  `held_by = FINANCE`.
- Selisih ikut di web Finance "Kenapa Setoran Beda dengan Untung" (`deposit-bridge`).
- Batalkan hanya untuk status Menunggu; Koreksi hanya Owner/GM (`DEPOSIT_CORRECTOR_ROLES`).

## Langkah uji owner (staging)

1. Back Office › Shift › Setoran, tab **Menunggu Verifikasi**: ada tombol **Panduan** + tanda Baru.
   Buka, coba Berikutnya/Sebelumnya/nomor; jendela hanya tertutup lewat Tutup/Selesai.
2. Tekan **Terima Setoran** → tombol Panduan di kanan atas jendela. Buka, baca 9 langkah.
3. Di jendela Terima Setoran, ketik sesuatu di Diterima, buka Panduan, tekan Esc: Panduan tetap
   terbuka dan isian Terima Setoran tidak hilang setelah Panduan ditutup.
4. Di kartu Menunggu Verifikasi (bila ada) tekan Verifikasi → tombol Panduan juga ada di jendela.
5. Nilai isi: apakah bahasanya cukup jelas untuk tim Finance/orang baru? Catat nomor langkah yang
   perlu diubah.
