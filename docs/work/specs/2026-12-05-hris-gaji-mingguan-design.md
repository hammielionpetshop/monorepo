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

## Tahap 3 — Slip bulanan sisa, kompensasi libur, tanggal bayar

Tanpa migrasi (tidak perlu kunci `hris`).

- **Slip bulanan** (`computeSlip`): uang mingguan ACTIVE yang bagiannya (`lines[].periodStart`) jatuh di periode slip menjadi baris
  `DEDUCTION` kelompok `w` (`WEEKLY_PAID_GROUP`), jenis `WEEKLY_PAID`, kunci `weekly:<id pembayaran>` (`server/weekly-paid.ts`).
  `buildSlip` mengambilnya PALING DULU dari pendapatan, lalu potongan (a)→(d) dari sisanya. `net` = gaji bulanan yang dibayar
  tanggal 1 (alur Bayar Slip, Jadwal Bayar, Daftar Transfer tidak berubah); `income` tetap penuh (Laba Rugi app Keuangan memakai
  `income`, jadi biaya gaji tetap penuh dan uang keluar = uang mingguan + bayar slip). Baris `w` tidak pernah bersisa; uang mingguan
  yang melebihi pendapatan (jarang) menjadi baris (d) `WEEKLY_EXCESS` yang dibawa ke slip berikutnya.
- **Tampilan**: `SlipView.weekly` + `totals.weekly`; `totals.taken` = potongan saja. Slip menampilkan Gaji bersih (= net + mingguan)
  lalu kotak "dibayar dalam 2 jenis" seperti simulasi owner. Ringkasan Gaji: `weeklyPaid` terpisah dari terpotong.
- **Kunci minggu ↔ slip**: bagian minggu di periode yang slip bulanannya pernah ditutup (Ditutup, atau dibuka kembali — nomornya ada)
  tidak dibayar lagi lewat Uang Mingguan (hari itu sudah ikut gaji bulanan); pembatalan ditolak selama slip periodenya Ditutup.
  Bayar/Batal mengunci baris slip bulanan (`FOR UPDATE`); Tutup slip memeriksa ulang uang mingguan di dalam transaksinya.
  **Beda dari simulasi**: minggu terakhir periode (mis. 22–25 Des) dibayar Selasa 5 Jan di simulasi; di sistem, hari yang belum
  dibayar mingguan saat slip ditutup ikut gaji bulanan 1 Jan (total sama, uang datang lebih cepat, tidak ada risiko dobel bayar).
- **Kompensasi libur**: mulai `DAY_OFF_WORK_PAID_FROM` = 26 Nov 2026, hari berstatus Hadir dengan tanda kartu "Masuk di hari libur"
  (`DAY_OFF_WORK_TAG`, `payFacts.dayOffWorked`) dibayar `payroll.day_off_compensation` × gaji harian walau tanpa permintaan masuk;
  tetap tunduk pada `position.day_off_compensation`. Satu hari dibayar sekali. Periode lama tidak berubah.
- **Tanggal bayar**: mulai periode 26 Nov 2026 `payroll.pay_day` dibaca pada hari terakhir periode (`PAY_DAY_READ_AT_END_FROM`), jadi
  nilai 1 yang berlaku 6 Des membuat gaji 26 Nov–25 Des jatuh bayar 1 Jan tanpa mengubah data pengaturan (pagar `guard_setting_value`
  melarang membatalkan nilai yang sudah berlaku).

Tes: `rules/payslip.test.ts` (+4), `rules/attendance-pay.test.ts` (+1), `rules/off-slip.test.ts` (+1). Belum ada tes integrasi
uang mingguan ↔ slip (butuh data absen QR) — uji owner di staging.

**Kejelasan slip (permintaan owner 6 Des, pilihan 1 "biarkan" untuk minggu terakhir):** slip bulanan dibuka dengan kotak "Gaji
bulanan yang diterima tanggal <pay date>" + ringkasan pendapatan/potongan/bersih/uang mingguan/gaji bulanan (`MoneySummary`);
tanggal dari `server/pay-date.ts` (`monthlyPayDate`, dipakai juga Bayar Slip). Baris catatan `NOTE` jenis `WEEKLY_IN_MONTHLY`
(`weeklyInMonthlyNote`, tidak mengubah angka) menyebut tanggal hari Hadir yang tidak dibayar mingguan; kalimatnya beda untuk
Perkiraan (bisa masih dibayar Selasa) dan Ditutup (sudah termasuk gaji bulanan). Slip uang mingguan + layar Uang Mingguan menulis
"Kerja <tanggal> (<n> hari, gaji <periode>) sudah dibayar lewat gaji bulanan tanggal <pay date>".

## Tahap 4 — Uang mingguan di Pendapatan Saya + Buku Panduan (7 Des 2026)

- `server/weekly-pay.ts` `myWeeklyPays(personId, periodStart)`: minggu Selasa–Senin yang menyentuh periode dan sudah mulai; bagian
  periode ini saja (minggu terbelah 25/26). Status: Sudah diterima (dari `weekly_pay_payments` ACTIVE, `lines` periode ini) / Akan
  dibayar / Minggu berjalan / Belum dibayar (lewat Selasa) / Ikut gaji bulanan / Hangus / Tidak dihitung / Tidak ada hari Hadir.
  Null bila tidak bertarif mingguan dan belum pernah dibayar. Pendapatan Saya: yang sudah dibayar masuk kartu kepala "Sudah diterima";
  yang belum dibayar TIDAK ditambah (sudah termasuk perkiraan gaji bulanan, yang hanya dikurangi uang mingguan yang benar-benar dibayar).
- Slip sendiri `/earnings/weekly?minggu=` (`myWeeklyPaySlip`, `profile.view`, hanya `actor.personId`, minggu sudah mulai, bertarif
  atau pernah dibayar). Notifikasi bayar/batal bayar sekarang membawa link ke slip ini.
- Buku Panduan (`modules/guides/rules/settings-guides.ts`, komponen `SettingsGuideButton`) untuk `/payroll/weekly-rates`,
  `/payroll/weekly-pay`, `/earnings`. Pop-up pertama kali buka = sarana pengumuman ke karyawan.
- Tanpa migrasi.
- **Slip karyawan "sampai hari ini"** (owner 7 Des 2026): `computeAttendancePay`/`computeSlip`/`slipContent` menerima `upTo` (gaji tetap
  diprorata hari kalender s.d. tanggal itu, sama dengan prorata GAJ-06). `selfUpTo` (my-pay) memakainya hanya untuk slip MONTHLY berstatus
  ESTIMATE pada periode berjalan, di Pendapatan Saya + Slip Saya + tab Hitungan. Potongan = semua yang sudah terjadi; uang mingguan yang
  dibayar diambil dulu (buildSlip). Layar kantor, Tutup slip, Laba Rugi tetap hitungan penuh. Fondasi untuk fitur berikutnya
  "Bayar gaji sampai tanggal" (pelunasan 26 Nov–7 Des dibayar 8 Des, keputusan owner 7 Des; butuh tabel baru, tahap terpisah).

## Penjelasan hari yang dibetulkan sesudah dibayar (owner 15 Des 2026)

Masalah: absen dibetulkan sesudah uang minggunya dibayar → uangnya benar ikut gaji bulanan, tetapi slip mingguan tetap mencoret
tanggalnya sehingga karyawan mengira uangnya hilang. Hanya penjelasan; hitungan tidak berubah, tanpa migrasi.

- Aturan murni `rules/weekly-late-days.ts`: hari Hadir di luar pembayaran aktif dibagi menurut tempat uangnya: gaji bulanan (slip
  terbuka), slip bulanan yang sudah memuatnya, slip berikutnya (dibetulkan sesudah slip ditutup), atau masa pelunasan gaji.
- Slip mingguan (karyawan dan kantor): tanda "Dibetulkan" + keterangan. Pendapatan Saya: keterangan singkat di baris minggunya.
- Notifikasi `weekly_pay.late_day` dari Koreksi Absen dan penjelasan lupa absen yang disetujui.
- Slip bulanan: catatan dipisah `weekly:after-paid` (minggu sudah dibayar) dan `weekly:in-monthly` (bisa masih dibayar Selasa).
  Baris Koreksi Periode Lalu menyebut tanggal yang berubah (paling banyak 3 di label) dan menyimpannya di `details.changed`.
- Panduan yang diubah: Pendapatan Saya (langkah baru + satu kesalahan umum) dan Uang Mingguan (satu kesalahan umum).
