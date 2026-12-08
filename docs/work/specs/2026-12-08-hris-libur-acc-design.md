# HRIS — Libur Menunggu ACC (tahap 1) dan libur dadakan (tahap 2)

Permintaan owner 8 Des 2026: karyawan yang memilih libur sendirian tidak bisa tukar, dan sesudah jendela tutup
liburnya terkunci (contoh nyata: pilihan terlambat 8 Des tidak bisa digeser). Keputusan owner:

- Karyawan boleh menggeser/membatalkan liburnya sendiri **selama belum di-ACC kantor**.
- Libur dadakan (lebih dekat dari batas terlambat) boleh, dengan peringatan dan denda — **tahap 2**, belum di dokumen ini.

## Tahap 1 — ACC kantor (branch `feat/hris-libur-acc`, migrasi hris `0093`)

### Aturan

| Keadaan libur | Karyawan (Pilih Libur) | Kantor (Libur Cabang) |
|---|---|---|
| Menunggu ACC, tanggal belum tiba | Boleh dilepas/digeser, di jendela terbuka maupun sesudah tutup. Tanggal baru sesudah tutup tetap paling cepat H+`attendance.day_off_late_min_days`. | ACC satu-satu atau ACC semua, Ubah langsung, Cabut |
| Menunggu ACC, tanggal hari ini/lewat | Tidak bisa dilepas | Seperti biasa |
| Sudah ACC | Terkunci; hanya Tukar dengan teman atau minta kantor | Ubah langsung, Cabut |

- Libur Menunggu ACC **tetap berlaku** (masuk jadwal, absen, slip) — ACC hanya mengunci, bukan syarat berlaku. Jadwal tidak menggantung bila kantor lupa.
- Libur lama (sebelum 0093) berstatus Menunggu ACC.
- Ubah langsung oleh kantor = otomatis ACC (`approved_at` terisi saat dibuat).
- Tukar libur: libur baru tiap orang mewarisi status ACC libur lamanya (tukar tidak membuka kunci).
- Libur pengganti (origin `REPLACEMENT`) tidak ikut ACC; aturannya tetap (KEH-138).
- Tanda/denda tidak memilih libur tidak berubah: dinilai pada akhir batas jendela (`runDaysOffDaily`), jadi melepas libur sesudahnya tidak menghapus atau menambah tanda.
- Siapa yang ACC: pemegang `attendance.dayoff.change` atas orangnya (Kepala Toko/Kepala Gudang lingkup cabang, HR, Pemilik, GM), tidak atas diri sendiri. Tidak ada hak baru.
- Menggantikan KEH-133 "sesudah tutup tidak ada lepas sendiri".

### Data

`hris.day_off_picks` + `approved_at timestamptz`, `approved_by_account_id integer`, cek berpasangan `day_off_picks_approved_pair`.
Migrasi hanya menambah kolom; tidak mengubah baris lama.

### Layar

- **HRIS › Saya › Jadwal & Libur Saya › Pilih Libur** (Karyawan): kotak "Status ACC kantor" per tanggal (Sudah ACC · terkunci / Menunggu ACC · masih bisa digeser / Menunggu ACC · sudah berjalan); kalender menandai "Libur · ACC"; teks jendela tutup menyebut libur belum ACC masih bisa digeser.
- **HRIS › Kantor › Jadwal Cabang › Libur Cabang** (Kepala cabang, HR, Pemilik, GM): kartu "Menunggu ACC: N libur" + tombol **ACC semua** (jendela konfirmasi); nama di kalender bertanda ✓ (sudah ACC) atau "tunggu ACC" (garis putus-putus); jendela per orang punya tombol **ACC**.
- Orangnya diberi pemberitahuan saat liburnya di-ACC.

### Panduan

Halaman Pilih Libur dan Libur Cabang tidak punya tombol Panduan (komponen `Guide`). Isi **Panduan Karyawan** di DB
(halaman "Memilih libur dan tukar libur" dan "Libur cabang", awalnya dari `apps/hris/scripts/guide-seed/pages.ts`) masih
menulis "langsung berlaku tanpa persetujuan" dan "sampai jendela ditutup bebas menggeser" — perlu diperbarui lewat menu
Panduan Karyawan HRIS sesudah rilis (pekerjaan terpisah, izin owner).

### Uji

- Tes integrasi `days-off.integration.test.ts`: geser sesudah tutup sebelum ACC, ACC hanya kepala cabangnya (bukan cabang lain, bukan diri sendiri), sesudah ACC terkunci, Ubah langsung = ACC, cek berpasangan.
- Uji owner di staging: lihat langkah di laporan sesi.

## Tahap 2 — Libur dadakan (belum dikerjakan)

Keputusan owner 8 Des: hari ini/besok (lebih dekat dari batas terlambat) boleh dengan jendela peringatan "denda Rp5.000";
langsung berlaku + pemberitahuan kantor; mengambil jatah (jatah penuh → wajib lepas satu libur lain); menggeser libur
yang sudah di-ACC lewat dadakan tetap kena denda; denda masuk slip mulai periode 26 Des 2026–25 Jan 2027 (sebelumnya
tanpa denda); nominal jadi pengaturan HRIS (pola `payroll.fine_day_off_missing`); batas libur bersamaan per cabang tetap.
