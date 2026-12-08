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

## Tahap 2a — Sabtu/Minggu per hari, peringatan monopoli, Tolak (branch `feat/hris-libur-2a`, migrasi hris `0094`)

Keputusan owner 8 Des 2026 (dipecah dari tahap 2; tanpa uang):

| Aturan | Isi |
|---|---|
| Akhir pekan (menolak) | `attendance.day_off_weekend_max` kini dihitung **per hari**: maks N libur Sabtu **dan** maks N libur Minggu per periode. Isi prod tetap 1 = maks 1 Sabtu + 1 Minggu. Berlaku langsung (periode berjalan juga), tanpa ubah data. Jarak 5 hari tetap → Sabtu+Minggu seminggu tetap ditolak. Ubah langsung kantor hanya mencatat "Dua Sabtu"/"Dua Minggu". |
| Monopoli (hanya peringatan) | A: hari yang sama 7 hari sebelum/sesudahnya (lintas periode). B: Sabtu (atau Minggu) yang sama di periode sebelum/sesudahnya. Dihitung langsung dari libur berlaku (tanpa kolom baru) di `monopolyOf` (`rules/days-off.ts`). Pilih Libur: jendela wajib pilih "Ganti tanggal / Tetap simpan"; teks pola dicatat di audit `day_off.pick` (`after.monopoly`). Denda monopoli = 0 (owner), menyusul di 2b sebagai pengaturan. |
| Peringatan saat ACC | Libur Cabang: nama bertanda ⚠️ (pola monopoli + catatan Ubah langsung). ACC satu-satu yang bertanda → "Libur ini melanggar aturan, tetap boleh?". ACC semua → daftar pelanggar + "ACC yang tidak melanggar saja" / "ACC semua". |
| Tolak | Libur Menunggu ACC, tanggal belum lewat, bukan libur pengganti, bukan diri sendiri; hak `attendance.dayoff.change` (Kepala Toko/Gudang lingkup cabang, HR, Pemilik, GM); alasan wajib; status baru `REJECTED` (tidak dihapus); orangnya diberi tahu, memilih tanggal lain. Yang sudah ACC: Ubah langsung atau Cabut. |

Panduan: teks seed `apps/hris/scripts/guide-seed/pages.ts` sudah diperbarui; isi **Panduan Karyawan di DB** (halaman
"Memilih libur dan tukar libur", "Libur cabang") diperbarui terpisah sesudah rilis dengan izin owner.

## Tahap 2b — Libur dadakan (belum dikerjakan)

Keputusan owner 8 Des: hari ini/besok (lebih dekat dari batas terlambat) boleh dengan jendela peringatan "denda Rp5.000";
langsung berlaku + pemberitahuan kantor; mengambil jatah (jatah penuh → wajib lepas satu libur lain); menggeser libur
yang sudah di-ACC lewat dadakan tetap kena denda; denda masuk slip mulai periode 26 Des 2026–25 Jan 2027 (sebelumnya
tanpa denda); nominal jadi pengaturan HRIS (pola `payroll.fine_day_off_missing`); batas libur bersamaan per cabang tetap.
