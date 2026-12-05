# HRIS — Gaji 2 jenis: uang mingguan Selasa + gaji bulanan tgl 1

Keputusan owner 5 Des 2026 (setelah diskusi 3–5 Des). Dikerjakan bertahap, satu tahap per sesi.

## Desain final (disetujui owner)

- Berlaku semua staf bergaji bulanan **kecuali jabatan driver & kenek** (jabatan berslip mingguan, `position.pay_basis = WEEKLY`),
  termasuk Gudang dan Office, mulai periode 26 Nov–25 Des 2026.
- Periode tetap 26–25. "Gaji Desember" = 26 Nov–25 Des, dibayar tanggal 1 bulan berikutnya.
- **Gaji total** per orang (mis. 2 jt) = dasar sebelum potongan. Gaji bersih periode = gaji total + tambahan − potongan (aturan potongan tidak berubah).
- **Uang mingguan** = tarif harian per orang (beda-beda) × hari MASUK. Minggu Selasa–Senin, dibayar Selasa sehari sesudah minggu itu
  selesai — **tidak digantung** (perubahan owner 5 Des sore; yang menggantung hanya gaji bulanan). Contoh: 15 Des bayar 8–14 Des.
  Awal saja: 26 Nov–7 Des digabung, dibayar 8 Des.
- **Gaji bulanan** = gaji bersih periode − uang mingguan untuk hari-hari periode itu yang **benar-benar sudah dibayar** (koreksi absen
  sesudah uang mingguan dibayar otomatis beres di bulanan).
  Kurang → potongan dibawa ke bulan depan (sudah ada).
- Masuk di hari libur yang sudah dipilih = tambahan 1× gaji harian (gaji total ÷ pembagi): bagian tarif ikut mingguan, sisanya bulanan.
- Kabur tanpa pemberitahuan: tidak dibayar apa pun lagi — uang mingguan yang belum dibayar dan gaji bulanan hangus (GAJ-58). Yang sudah
  dibayar tidak ditarik. Berhenti dengan pemberitahuan: minggu terakhir tetap dibayar sampai sehari sebelum hari nonaktif.
- Yang boleh menandai bayar: Finance, Pemilik, GM. Tunai atau transfer.

## Tahap

1. **Isian satu tempat** (sesi ini) — layar Gaji & Uang Mingguan.
2. **Uang Mingguan** (sesi 5 Des sore) — hitung, bayar, batal bayar, slip mingguan. Jangan campur dengan slip mingguan driver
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

## Tahap 2 — Uang Mingguan

- Halaman `/payroll/weekly-pay` (menu **Uang Mingguan**), hak baru `weekly_pay.pay` (Finance lewat migrasi; Pemilik/GM full_access;
  `selfForbidden`; jabatan bertanda hanya Pemilik/GM). Pilihan minggu (10 terakhir), bawaan = minggu yang dibayar Selasa ini.
- Hitung: hari berstatus Hadir (`dayStatusesOf`, kartu hari Kehadiran) × tarif periode masing-masing (`rateOn` per bagian periode;
  minggu yang melewati 25/26 dipecah). Tidak diabsen di HRIS → tidak bisa dibayar. Aturan murni `rules/weekly-pay.ts` (tes 12).
- Bayar aktif mulai hari bayar (Selasa). Banyak orang sekali bayar = satu `pay_batches` (Tempat Uang, tanggal uang, foto bukti);
  per orang satu baris `hris.weekly_pay_payments` (migrasi hris `0086`) berisi salinan rincian. Satu pembayaran aktif per orang per minggu.
  Nominal dihitung ulang saat Bayar, tidak diketik. Notifikasi ke orangnya + pemberitahuan ke pemilik.
- Batal bayar: alasan ≥ 15 huruf, baris jadi CANCELLED (tidak dihapus; trigger menolak hapus), bisa dibayar ulang.
- App Keuangan: `apps/finance/modules/money/sources.ts` menambah uang keluar `PAYROLL` per sekali Bayar ("Uang mingguan — N orang",
  ref `wb:<batch>`); `roles.sql` memberi `finance_app` SELECT. Laba Rugi tidak berubah (biaya gaji tetap dari pendapatan slip bulanan).
- Slip per orang `/payroll/weekly-pay/slip?orang=&minggu=` (cetak A4). Tampilan di HP karyawan menyusul tahap 4.
