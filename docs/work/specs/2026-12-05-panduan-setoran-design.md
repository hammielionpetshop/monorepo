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

**Tahap 2 (branch yang sama, commit kedua)**

- Panduan **Tunai belum disetor** (7 langkah: baris toko, total, shift tertua, arti merah/jingga dan
  batas di Pengaturan, rincian shift — tutup paksa/Bulk Sale/lama, Terima Setoran, kaitan).
- Panduan **Non-tunai** (15 langkah: baris shift × metode, saringan, angka sistem, rekening/belum
  ditautkan, Pelunasan BO, status, buka verifikasi + laporan merchant, Dana belum cair & tidak ada
  verifikasi sebagian, merah lewat batas, Diterima dari mutasi, sebab selisih, simpan, angka sistem
  berubah sesudah diverifikasi, Koreksi Owner/GM, kaitan). Tombol juga di jendela verifikasi
  non-tunai.
- Panduan **Riwayat** (9 langkah: rentang, nomor STN + jalur lapor POS/diterima BO, diterima &
  selisih, status Terverifikasi/Dikoreksi/Batal, setoran batal, Oleh + dipegang, pelunasan otomatis
  & setoran bebas, bukti & Koreksi, verifikasi non-tunai).
- Tombol Panduan kini ada di atas **keempat** tab (isi sesuai tab aktif) dengan kalimat singkat.
- **Riwayat Shift**: kotak petunjuk di atas saringan — verifikasi uang di Shift › Setoran, kolom
  Setoran hanya status. Catatan: deskripsi di `shift-history/page.tsx` masih menulis "verifikasi
  setoran" (di luar klaim; bisa dirapikan terpisah).
- Baris "termasuk barter" (PG-4, `feat/barter-cash-noncash`) belum ada di `main`, jadi sengaja belum
  dijelaskan; tambahkan satu kalimat di Panduan Non-tunai saat PG-4 dirilis.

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
6. (Tahap 2) Pindah ke tab **Non-tunai**, **Tunai belum disetor**, **Riwayat**: tombol Panduan
   berganti isi sesuai tab. Di Non-tunai tekan Verifikasi pada satu baris → tombol Panduan juga ada
   di jendela (tutup tanpa menyimpan).
7. (Tahap 2) Buka **Shift › Riwayat Shift**: ada kotak biru petunjuk dengan tautan ke Setoran.
