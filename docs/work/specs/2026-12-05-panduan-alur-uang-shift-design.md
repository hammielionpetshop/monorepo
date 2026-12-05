<!-- markdownlint-disable MD013 -->

# Panduan alur 1: Uang Shift Harian (Buku Panduan BO)

Tanggal: 2026-12-05 · Branch: `feat/panduan-alur-uang` · Asal: analisa 11 rantai menu (owner, 5 Des), keputusan owner 5 Des: bentuk 2 lapis bertahap, rilis lewat staging dulu.

## Lingkup tahap ini (Tahap A)

- Bab alur baru `apps/backoffice/app/panduan/uang-shift/page.tsx`. Halaman publik (`/panduan` di middleware), jadi tidak memuat angka atau rekening asli.
- Kartu "Buka & Tutup Shift" di `panduan/page.tsx` diganti "Uang Shift Harian" dan ditautkan, dengan tanda Baru `fitur/panduan-uang-shift`.
- Peran `hr` ditambahkan ke label peran `panduan-ui.tsx`.
- Tahap B (sesi lain): tombol Panduan per menu POS (Buka Shift, Catat Expense, Settlement, Setor Tunai), BO Minus Kasir, Riwayat Shift (Pengeluaran Susulan). Langkah terakhir "Kaitan" menautkan ke bab ini.

## Isi yang dicek ke kode

| Langkah | Letak | Siapa (sumber kode) |
|---|---|---|
| 1 Buka shift / gabung / pilih laci | POS (shift-gate-client, open-shift-dialog, drawer-picker-client) | semua pengguna POS (`canOpenShift = true`) |
| 2 Catat Expense | POS › Shift (shift-dashboard-client, expense-dialog); ubah/hapus milik sendiri sebelum tutup | kasir |
| 3 Settlement | settlement-client: hitung tanpa angka sistem, ketik ulang, cetak wajib, serah terima; ditahan void/koreksi PENDING (settle route) ; Kas Harus Ada = tunai penjualan bersih − pengeluaran + pelunasan piutang/isi deposit tunai (`getShiftDebtCash`) | kasir |
| 4 Setor Tunai | POS cash-deposits (hak `deposit.report`: OWNER, GM, MANAGER, KASIR); diantar kantor = BO Terima Setoran | kasir, manager / finance |
| 5 Verifikasi | BO Shift › Setoran (hak `shift.deposit.verify`: OWNER, GM, FINANCE) | finance, gm, owner |
| 6 Minus Kasir | BO Shift › Minus Kasir (sidebar OWNER/GM/FINANCE); toleransi diatur OWNER/GM; dibagi per porsi tunai | otomatis |
| 7 HRIS Minus Kas | sinkron malam dari view `hris.pos_shift_variances` (hanya shift terverifikasi); OPEN → REVIEWED (HR) → APPROVED (Owner/GM); bersih = minus − lebih, min 0; keberatan 3 hari | hr, gm, owner |
| 8 Finance | Dana Perusahaan, Kenapa Setoran Beda dengan Untung (`FINANCE_ROLES` = OWNER, GM) | gm, owner |
| Masalah: Pengeluaran Susulan | BO Riwayat Shift; ajuan OWNER/GM/MANAGER/FINANCE, keputusan OWNER/GM; batas slip gaji periode ditutup | |

## Langkah uji owner (staging)

1. Back Office › Panduan: kartu "Uang Shift Harian" bisa diklik dan bertanda Baru.
2. Baca bab dari atas sampai bawah. Periksa: urutan langkah sama dengan kebiasaan di toko, nama tombol sama dengan layar, siapa yang mengerjakan sudah benar.
3. Buka juga dari POS (tombol Panduan) dan dari HP (tampilan sempit).
4. Catat bagian yang membingungkan atau salah, untuk diperbaiki sebelum rilis.
