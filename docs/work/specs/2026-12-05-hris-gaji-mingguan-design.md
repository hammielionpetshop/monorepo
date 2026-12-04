# HRIS — Gaji 2 jenis: uang mingguan Selasa + gaji bulanan tgl 1

Keputusan owner 5 Des 2026 (setelah diskusi 3–5 Des). Dikerjakan bertahap, satu tahap per sesi.

## Desain final (disetujui owner)

- Berlaku semua staf bergaji bulanan **kecuali jabatan driver & kenek** (jabatan berslip mingguan, `position.pay_basis = WEEKLY`),
  termasuk Gudang dan Office, mulai periode 26 Nov–25 Des 2026.
- Periode tetap 26–25. "Gaji Desember" = 26 Nov–25 Des, dibayar tanggal 1 bulan berikutnya.
- **Gaji total** per orang (mis. 2 jt) = dasar sebelum potongan. Gaji bersih periode = gaji total + tambahan − potongan (aturan potongan tidak berubah).
- **Uang mingguan** = tarif harian per orang (beda-beda) × hari MASUK. Minggu Selasa–Senin, dibayar Selasa seminggu sesudah minggu itu
  selesai (selalu menggantung 1 minggu). Contoh: 8 Des bayar 26–30 Nov; 15 Des bayar 1–7 Des.
- **Gaji bulanan** = gaji bersih periode − uang mingguan untuk hari-hari periode itu (yang sudah dibayar maupun yang masih menggantung).
  Kurang → potongan dibawa ke bulan depan (sudah ada).
- Masuk di hari libur yang sudah dipilih = tambahan 1× gaji harian (gaji total ÷ pembagi): bagian tarif ikut mingguan, sisanya bulanan.
- Kabur tanpa pemberitahuan: uang mingguan yang menggantung dibatalkan + bulanan hangus (GAJ-58).
- Yang boleh menandai bayar: Finance, Pemilik, GM. Tunai atau transfer.

## Tahap

1. **Isian satu tempat** (sesi ini) — layar Gaji & Uang Mingguan.
2. Hitung & slip mingguan Selasa + daftar bayar (Finance/Pemilik/GM) + pembatalan bila kabur. Jangan campur dengan slip mingguan driver
   (`pay_basis WEEKLY`, minggu Jumat–Kamis, `wage-week.ts`).
3. Slip bulanan baru (sisa) + kompensasi hari libur + migrasi `payroll.pay_day` periode berjalan (26 → 1).
4. Gaji Saya karyawan + Buku Panduan + pengumuman.

## Tahap 1 — Isian satu tempat

- Halaman `/payroll/weekly-rates` (menu **Gaji & Uang Mingguan**, tombol di Gaji Karyawan). Lihat: `salary.view`/`salary.change`;
  ubah: Pemilik/GM (`directChangeProblem`, gaji sendiri hanya GM).
- Satu tabel semua orang bergaji bulanan: gaji total + tarif harian, dengan pilihan **Mulai berlaku** (periode berjalan s/d 3 periode depan).
  Simpan sekaligus dengan satu alasan; semua atau tidak sama sekali (gagal satu orang → tidak ada yang tersimpan).
- Gaji total ditulis sebagai paket gaji biasa (`salary_changes`, asal DIRECT, aturan Ubah Gaji: tanggal 26, penurunan hanya periode depan,
  orangnya diberi notifikasi). Gaji yang hanya satu komponen diganti nominalnya; belum punya gaji → komponen aktif pertama (Gaji Pokok).
  Gaji berisi beberapa komponen tidak diubah di layar ini (harus lewat Ubah Gaji supaya rinciannya tidak hilang).
- Tarif harian disimpan di tabel baru `hris.weekly_pay_rates` (migrasi hris `0085`): bertanggal mulai tanggal 26, 0 = bulanan saja,
  ganti di tanggal yang sama = baris lama ditandai batal "diganti". Jejak: `audit_events` aksi `salary.weekly_rate`.
- Pagar: tarif ≤ gaji harian = gaji total ÷ `payroll.daily_divisor` (dibulatkan ke bawah). Diperiksa juga saat hanya gaji total yang turun.
- Tahap ini belum membayar apa pun dan belum mengubah slip.

Tes: `rules/weekly-rate.test.ts` (9), `server/weekly-rates.integration.test.ts` (6, butuh `ROLES_TEST_ADMIN_URL`).
