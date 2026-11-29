# F4-3 Rapor: Daftar Ukuran, Kriteria & bobot, Target Omzet, Kinerja Saya, Tetapkan, Koreksi — rancangan

Status: **disetujui owner 2026-11-29** ("ok", 10 keputusan §9 sesuai saran). F4-3a mulai dikoding.

Sumber: PRD Fase 4 `02-rapor.md` (seluruhnya) dan `00-ringkasan-fase-4.md` §6, §9; v3 KIN-01 s.d. 12,
KIN-48 s.d. 51, KIN-52 s.d. 58, KIN-81; spec Kinerja v3 §3.1 (KIN-L01 s.d. L09), §4 (data 4I-1), §6 (mesin).
Dibangun di atas F4-1 (`taskQuota`) dan F4-2 (`rackQuota`, Tidak sah), kode `origin/dev_hris` e1a99dc8.

## 0. Pembagian F4-3

| Langkah | Isi | Migrasi | Bagian |
|---|---|---|---|
| **F4-3a** | **Rapor Perkiraan**: Daftar Ukuran + fungsi ukuran, Kriteria & bobot per jabatan per cabang (berversi, lewat Papan), Target Omzet Cabang, view omzet POS, tanda "masuk rapor" bertanggal, **Kinerja Saya**, **Rapor** (daftar kantor) dan **Rapor Seseorang** — semuanya Perkiraan | hris `0069` | §2–§5 |
| **F4-3b** | **Tetapkan & koreksi**: Tetapkan satu / "Tetapkan semua yang siap" mulai tgl 29, salinan rincian + hitungan tugas/rak, rapor bertanda, Catatan Koreksi berversi, Tidak sah terkunci sesudah ditetapkan, pemberitahuan, kartu "rapor belum ditetapkan", buang foto tugas/rak 60 hari sesudah ditetapkan | hris `0070` | §6–§7 |

F4-3a didahulukan supaya owner bisa mengisi kriteria dan melihat angka periode berjalan (26 Nov – 25 Des)
dari data tugas/rak/absen yang sedang terkumpul; Tetapkan baru bisa dicoba mulai 29 Desember. Keduanya web
HRIS (alur `dev_hris`), masing-masing dengan fragment changelog HRIS + tanda Baru. Bonus Terukur (F4-4) dan
promo (F4-5) **belum** dinilai saat Tetapkan; F4-3b menyediakan titik sambungnya saja.

## 1. Keadaan sekarang (kode `origin/dev_hris` e1a99dc8)

- **Kehadiran**: status hari per orang (`PRESENT/CLOSED/DAY_OFF/PERMIT/SICK/LEAVE/ALPHA/UNDETERMINED`), jenis
  ketidakhadiran yang disetujui (`PERMIT`, `PERMIT_SUDDEN`, `SICK`, `SICK_LETTER`, `ANNUAL_LEAVE`, `BEREAVEMENT`),
  menit telat mentah + pengaturan `attendance.late_tolerance_minutes`, telat yang dimaafkan lewat penjelasan
  (`lateExplained`). Semuanya sudah dirangkum `payFacts()` untuk slip (dipakai ulang, tidak dihitung kedua kali).
  Hal yang belum diputuskan per orang: `slipHoldFacts()` (tinjauan di luar lokasi, klarifikasi, klaim lembur).
  Jabatan yang tidak diabsen QR (Pemilik/GM, driver) `tracked: false`.
- **Gaji**: `cash_shortages` = bagian minus/lebih kas per shift POS per akun kasir (kategori `MINUS/PLUS/ANOMALY/
  TOLERATED`, `waived_at` = Ditiadakan), dari view `hris.pos_shift_variances` + `hris.pos_shift_cash_shares`;
  tautan akun kasir ↔ karyawan `pos_cashier_links`. Pengaturan `payroll.slip_close_open_day` (29).
- **POS**: HRIS belum punya view omzet. `hris.branches.kasir_branch_id` memetakan cabang HRIS ↔ cabang kasir.
  Rumus omzet bersih BO › Laporan Laba Rugi (`getProfitLossReport`) sudah disalin web Finance (`loadSales`).
- **Tugas/Rak**: `taskQuota()` (jatah, dikerjakan, gugur, tidak sah per tugas per orang) dan `rackQuota()`;
  `tasks.in_report` boolean tanpa tanggal berlaku; Tidak sah (`report_decisions`) selalu terbuka.
- **Karyawan**: riwayat penempatan (`placementOn`, `activeOn`) per tanggal.
- **Papan** (F3-3b): langkah `MustAnnounceStep` + `proposalAnnouncer` untuk perubahan yang wajib diumumkan.
- Belum ada modul Kinerja; menu Saya/Kantor/Pengaturan belum punya Kinerja.

## 2. Data F4-3a (migrasi hris `0069`)

Modul baru `apps/hris/modules/performance` (Kinerja). Tidak ada hapus (trigger), hanya nonaktif/versi baru.

- **`performance_measures`** (Daftar Ukuran, diisi migrasi, KIN-04/52): `code`, `name`, `formula` (kalimat),
  `raw_fields` (kalimat angka mentah), `source`, `state` (`ACTIVE` / `WAITING` + `waiting_note`). Tujuh baris:
  `ATTENDANCE`, `PUNCTUAL`, `ROUTINE_TASKS`, `DISPLAY`, `CASHIER_ACCURACY`, `SALES_TARGET` → `ACTIVE`;
  `PROMO` → `WAITING` ("menyala di langkah F4-5 Penjualan Promo"). Ukuran `WAITING` tidak bisa dipilih di kriteria.
- **`criteria_groups`**: `position_id`, `branch_id` (kosong = semua cabang), `from_period` (awal periode 26),
  `stopped_from_period` (nonaktif mulai periode, kosong = jalan), `created_by`, `reason`, `announcement_id`
  (Papan), `created_at`. Untuk satu jabatan + cabang, kelompok yang berlaku di periode P = yang `from_period`
  terbesar ≤ P dan belum dihentikan. Yang khusus cabang menang dari "semua cabang" (KIN-55).
- **`criteria_items`**: `group_id`, `measure_code`, `weight` (bilangan bulat 1–100). Jumlah satu kelompok = 100
  (dijaga server + trigger), satu ukuran sekali per kelompok.
- **`sales_targets`**: `branch_id`, `period_start`, `amount` (rupiah), `created_by`, `reason`, `created_at`.
  Hanya bertambah; yang berlaku = baris terakhir untuk cabang + periode.
- **`task_report_marks`**: `task_id`, `in_report`, `from_period`, `by`, `reason`, `at` — tanda "masuk rapor"
  menjadi bertanggal berlaku (keputusan §9 no.6). Kolom lama `tasks.in_report` diisikan ke tabel ini sebagai
  baris awal (`from_period` = periode tugas itu mulai) dan tetap ditulis sebagai "keadaan sekarang" untuk layar Tugas.
- **View `hris.pos_branch_daily_sales`** (baca saja, trigger tolak tulis seperti view POS lain): per cabang kasir
  per tanggal WIB — `sales` (nota `COMPLETED`, `payable_amount`), `returns` (retur penjualan), `revision`
  (koreksi Revisi Harga Beli kiriman internal). Rumusnya **sama dengan BO › Laporan Laba Rugi** (keputusan §9 no.2);
  satu tes integrasi membandingkan view ini dengan `getProfitLossReport` untuk satu bulan data contoh.
- Hak baru (dibenihkan di migrasi):

| Hak | Isi | Benih |
|---|---|---|
| `performance.self.view` | Kinerja Saya (selfOnly) | semua jabatan |
| `performance.report.view` | Rapor (daftar kantor) + Rapor Seseorang, Daftar Ukuran (lingkup = tim) | HR (ALL), Pemilik/GM; Kepala Toko, Kepala Gudang (BRANCH) |
| `performance.criteria.manage` | Kriteria Rapor, Target Omzet, tanda masuk rapor bertanggal | HR (ALL), Pemilik/GM |
| `performance.finalize` (F4-3b) | Tetapkan, Catatan Koreksi (bukan rapornya sendiri) | HR (ALL), Pemilik/GM |

Finance tidak diberi apa pun (KIN-48). `task.in_report.mark` yang sudah ada tetap dipakai untuk tanda masuk rapor.

## 3. Fungsi ukuran (satu fungsi, KIN-01/52, WAJ-04)

`measureAll(employeeIds, periodStart, today)` di `modules/performance/server/measures.ts`; rumus murni di
`rules/measures.ts` (dites). Mengembalikan per orang per ukuran: `percent` (0–100, disimpan apa adanya,
ditampilkan 1 angka di belakang koma), `raw` (angka mentah), `sentence` ("hadir 22 dari 24 hari kerja wajib;
1 cuti tidak dihitung"), atau `noData` + sebabnya. Periode berjalan dihitung **sampai hari ini**.

| Ukuran | Persen | Angka mentah | Dibaca dari | Belum ada data bila |
|---|---|---|---|---|
| **Kehadiran** (KIN-53) | hadir ÷ hari kerja wajib. Hari kerja = hari berstatus Hadir, Izin, Sakit, Cuti, Alpha. **Hari kerja wajib** = hari kerja − cuti − sakit bersurat − izin duka (§9 no.4). Izin (biasa & mendadak), sakit tanpa surat, alpha mengurangi | hadir, izin, sakit bersurat/tanpa, cuti, izin duka, alpha, belum ditentukan, hari kerja wajib | `payFacts` | jabatan tidak diabsen QR, atau hari kerja wajib 0 |
| **Tepat waktu** (KIN-53) | hadir tanpa telat ÷ hadir. Telat = menit telat > toleransi (pengaturan Kehadiran); telat yang **dimaafkan lewat penjelasan** dihitung tepat waktu (§9 no.5) | hari telat, menit telat, telat dimaafkan | `payFacts` | tidak ada hari hadir |
| **Tugas rutin dikerjakan** (KIN-42) | Σ dikerjakan ÷ Σ jatah tugas rutin (bukan sekali jalan) yang **masuk rapor** pada periode itu | jatah, dikerjakan, gugur, tidak sah, per tugas | `taskQuota` | tidak ada jatah tugas masuk rapor |
| **Kerapian display** (KIN-43) | dirapikan ÷ jatah rak | jatah, dirapikan, gugur, tidak sah, per rak | `rackQuota` | ia bukan penanggung jawab rak di periode itu |
| **Ketelitian kasir** (KIN-54) | shift tanpa selisih ÷ shift yang ia ikut tutup (bagian kasnya > 0). Berselisih = bagiannya `MINUS` atau `PLUS`; **Ditiadakan** = tanpa selisih; dalam toleransi = tanpa selisih; **Tak wajar** tidak dihitung di pembilang maupun penyebut (§9 no.3) | shift, shift berselisih, Σ minus, Σ lebih, rincian per shift, shift tak wajar | `cash_shortages` + `pos_shift_cash_shares` lewat tautan akun kasir | tidak menutup shift di periode itu / akun kasir belum ditautkan |
| **Target omzet** | omzet bersih cabang ÷ target cabang (dibatasi 100) | omzet (penjualan − retur − revisi), target | `pos_branch_daily_sales` + `sales_targets` | target cabang periode itu kosong, atau cabang tidak punya `kasir_branch_id` |
| **Penjualan promo** | (F4-5) | — | — | selalu, sampai F4-5 |

- **Cabang ukuran omzet** = cabang kelompok kriteria orang itu (tempat paling lama, §4).
- **Ketelitian** memakai pembagian minus kas per orang yang sama dengan potongan slip (L4c), jadi angka rapor
  tidak bisa berbeda dengan slip. Kehilangan barang **tidak** menjadi ukuran (KIN-17).

## 4. Rapor Perkiraan (KIN-05, 06, 08, 11)

1. **Siapa punya rapor**: orang yang bekerja ≥ 1 hari di periode itu dan jabatan+cabang tempat paling lamanya
   punya kelompok kriteria berlaku. Tanpa kelompok = "tidak punya rapor" (KIN-05).
2. **Tempat paling lama** (KIN-58): hitung hari aktif per (jabatan, cabang) dari riwayat penempatan dalam periode;
   terbanyak menang, sama banyak = yang terakhir. Angka ukuran tetap dari **seluruh** periode. Layar menulis
   sebabnya: "Kasir Toko Raja (18 hari), sebelumnya Kasir Toko Sentosa (12 hari)".
3. **Periode tidak penuh**: masuk sesudah tanggal 26 atau berhenti sebelum tanggal 25 → tanda "periode tidak penuh".
4. **Nilai keseluruhan** = rata-rata berbobot ukuran yang **ada datanya**; bobot ukuran "belum ada data" dibagi
   ulang sebanding (Kehadiran 50, Tepat waktu 30, Promo 20 → promo kosong → 62,5 dan 37,5). Semua kosong =
   rapor "belum ada data", tanpa angka (KIN-55).
5. **Perkiraan dihitung saat layar dibuka**, tidak disimpan dan tanpa mesin malam (§9 no.7). Layar menulis
   "Perkiraan — angka berubah sampai rapor ditetapkan".
6. **Kriteria berubah**: kelompok baru berlaku **mulai periode berikutnya** (paling cepat), untuk seluruh periode;
   kecuali **kelompok pertama** untuk jabatan+cabang yang belum pernah punya kriteria: boleh mulai periode berjalan
   (§9 no.8). Tiap simpan lewat langkah **Wajib umumkan** Papan (F3-3b), sasaran jabatan + cabang itu.
7. **Target omzet**: sama — target periode berjalan boleh diisi bila belum ada; mengubah target yang sudah ada
   hanya untuk periode berikutnya, beralasan, berjejak, diumumkan lewat Papan ke jabatan yang kriterianya memakai
   Target omzet di cabang itu.

## 5. Layar F4-3a

| Layar | Menu | Siapa | Isi |
|---|---|---|---|
| **Kinerja Saya** (KIN-L01) | Saya › **Kinerja Saya** | `performance.self.view`, bila punya rapor | HP. Kepala: periode (geser ke lalu), tahap, nilai keseluruhan besar, tanda periode tidak penuh. Kartu per kriteria: persen, bobot (asli → dipakai bila dibagi ulang), kalimat angka, "belum ada data". Kartu ringkas **Tugas** dan **Rak** (tautan ke Tugas Saya). Kalimat: "Kalau angka absen atau laporan Anda salah, ajukan klarifikasi di sumbernya sebelum rapor ditetapkan." Tidak punya rapor: menu tidak tampil. |
| **Rapor** (KIN-L02) | Kantor › **Kinerja** › Rapor | `performance.report.view` | PC. Pilih periode + cabang. Tabel: orang, jabatan, nilai keseluruhan, nilai tiap ukuran, tahap, tanda (periode tidak penuh, belum ada data, laporan bertanda belum diputuskan, klarifikasi absen menunggu). Kepala cabang: timnya saja, tanpa tombol. Unduh CSV. |
| **Rapor Seseorang** (KIN-L03) | klik baris Rapor | sama | Isi Kinerja Saya versi kantor + kelompok kriteria yang dipakai dan sebabnya, rincian per tugas/rak/shift, tautan ke sumber (Rekap Kehadiran, Kemajuan Tim, Kerapian Display, Minus Kas). |
| **Kriteria Rapor** (KIN-L06) | Pengaturan › **Kinerja** › Kriteria | `performance.criteria.manage` | Tabel jabatan × cabang: ukuran + bobot berlaku, jumlah bobot, berlaku mulai, terjadwal (periode depan), "tidak punya rapor". Tombol **Ubah**, **Nonaktifkan mulai periode**, **Riwayat**. |
| **Ubah Kriteria** (KIN-L07) | dari Kriteria | sama | 3 langkah: 1 jabatan + cabang (atau semua cabang); 2 ukuran + bobot, jumlah tampil langsung ("kurang 10"), simpan ditolak bila ≠ 100; 3 berlaku mulai periode + **Wajib umumkan** (draf Papan otomatis) → periksa, tombol ditahan 3 detik. |
| **Target Omzet Cabang** (KIN-L08) | Pengaturan › Kinerja › Target Omzet | sama | Per cabang per periode: target, omzet berjalan (dari view), %, riwayat. Isi / ubah (periode berikutnya, alasan, Papan). Cabang tanpa tautan kasir: "tidak bisa diukur". |
| **Daftar Ukuran** (KIN-L09) | Pengaturan › Kinerja › Daftar Ukuran | `performance.report.view` / `.criteria.manage` | Baca saja: nama, rumus kalimat, angka mentah, sumber, keadaan (menyala / menunggu F4-5). |

- **Tugas › Tandai masuk rapor** berubah: memilih **mulai periode** (berjalan bila tugas mulai di periode ini,
  selain itu periode berikutnya) + alasan; riwayat tugas menampilkan barisnya.
- Tiap simpan kriteria/target/tanda tercatat di `audit_events` dan Riwayat masing-masing.

## 6. Tetapkan (F4-3b, migrasi hris `0070`, KIN-09, 56, 81)

- Tombol **Tetapkan** aktif mulai **tanggal `payroll.slip_close_open_day` (29) pukul 00.00** sesudah periode
  berakhir (pengaturan slip yang sama, tidak dibuat dua kali — §9 no.9). Oleh `performance.finalize`; **tidak
  untuk rapornya sendiri**; rapor pemegang hak itu (HR) ditetapkan Pemilik/GM (KIN-49).
- **Rapor bertanda** (tidak ikut "Tetapkan semua yang siap", harus dibuka satu per satu dan tetap bisa
  ditetapkan): laporan tugas/rak orang itu bertanda belum diputuskan atau usulan Tidak sah menunggu (KIN-81);
  tinjauan/klarifikasi absen/klaim lembur menunggu (`slipHoldFacts`); hari "belum ditentukan" di periode itu.
- **Tetapkan Rapor** (KIN-L04, 2 langkah): 1 daftar siap + dikeluarkan beserta sebabnya, per cabang; 2 jumlah
  orang, tombol ditahan 3 detik → hasil "18 ditetapkan".
- Saat ditetapkan, dalam **satu transaksi**: hitung ulang dengan fungsi ukuran, simpan rapor + rincian + salinan
  hitungan tugas/rak; titik sambung `onReportFinalized(reportIds)` (kosong sampai F4-4/F4-5). **Rapor bukan
  penahan slip.**
- Data: **`performance_reports`** (`employee_id`, `period_start`, `version`, `stage` `FINAL`/`CORRECTED`,
  `group_id` + `group_reason`, `full_period`, `overall` (kosong = belum ada data), `branch_id` ukuran omzet,
  `finalized_by`, `finalized_at`, `correction_id`); unik (orang, periode, versi), satu versi berlaku.
  **`performance_report_lines`** (`report_id`, `measure_code`, `weight`, `weight_used`, `percent`, `raw` jsonb,
  `sentence`, `no_data`). **`performance_task_counts`** / **`performance_rack_counts`** (salinan jatah,
  dikerjakan/dirapikan, gugur, tidak sah per tugas/rak). Semua hanya bertambah (trigger).
- Sesudah ditetapkan: Kinerja Saya membaca **salinan**, bukan hitungan hidup; Kemajuan Tim dan Kerapian Display
  tetap hidup dan menulis "rapor periode ini sudah ditetapkan".
- **Tidak sah terkunci**: usul/tetapkan/cabut Tidak sah untuk laporan yang tanggalnya di periode yang rapor
  pelapornya sudah ditetapkan ditolak: "Rapor periode ini sudah ditetapkan — perbaiki lewat Catatan Koreksi."
- Pemberitahuan "Rapor Anda periode … ditetapkan" ke orangnya (kelompok sekali baca "Hak saya").
- **Kartu antrean** `performance-unfinalized` untuk pemegang `performance.finalize`, mulai 07.00 tanggal 29:
  "12 rapor periode 26 Nov – 25 Des belum ditetapkan" → buka Rapor (dihitung saat Beranda dibuka, pola F3-4).

## 7. Catatan koreksi & buang foto (F4-3b, KIN-10, 57)

- **Catatan Koreksi** (KIN-L05, 3 langkah) dari Rapor Seseorang yang ditetapkan: 1 sebab (absen dibetulkan,
  keberatan kasir/Ditiadakan, Tidak sah dicabut, lainnya) + alasan wajib ≥ 15 huruf; 2 hitung ulang dengan data
  sekarang: sebelum → sesudah per ukuran; 3 simpan, ditahan 3 detik → **versi baru** `CORRECTED` bertaut ke
  `performance_corrections` (`report_id` lama, baru, sebab, alasan, oleh, kapan). Versi lama tetap bisa dibuka.
  Tidak untuk rapornya sendiri. Orangnya diberi tahu. Selama koreksi, Tidak sah untuk periode itu boleh diubah
  oleh pemegang `task.invalid.set` dari layar koreksi (langkah 1), lalu hitung ulang memakainya.
- **Buang foto** (keputusan F4-1 §9 no.4): mesin harian `task-photo-purge` 03.00 WIB membuang berkas foto laporan
  tugas & rak yang tanggalnya di periode yang rapor pelapornya ditetapkan ≥ 60 hari lalu
  (`tasks.photo_retention_after_report_days`); pelapor tanpa rapor: 60 hari sesudah tanggal 29 periode itu.
  Baris laporan, sidik foto, dan tanda tetap; layar menulis "foto sudah dibuang (masa simpan)". Gagal → pemberitahuan
  Pemilik/GM (PRD 00 §9). Crontab ditambah.

## 8. Tes & uji owner

**Tes aturan (vitest, wajib KIN-50)**: Kehadiran — cuti/sakit bersurat/izin duka tidak mengurangi, izin/sakit tanpa
surat/alpha mengurangi, libur/hari tutup bukan hari kerja, non-QR = belum ada data; Tepat waktu — 5 vs 6 menit,
telat dimaafkan; Tugas — hanya masuk rapor, tanda bertanggal, sekali jalan tidak dihitung, tidak sah tidak dihitung;
Ketelitian — minus/lebih berselisih, Ditiadakan & toleransi tanpa selisih, tak wajar keluar; Target omzet — dibatasi
100, target kosong = belum ada data; bobot — jumlah ≠ 100 ditolak dengan selisih, bagi ulang sebanding, semua kosong;
tempat paling lama — terbanyak, sama lama = terakhir; periode tidak penuh; kelompok khusus cabang menang; kelompok
pertama boleh periode berjalan, berikutnya tidak. F4-3b: tidak menetapkan rapor sendiri; bertanda keluar dari
"semua yang siap"; Tetapkan mengunci salinan (data sumber berubah, rapor tetap); koreksi = versi baru, lama tetap;
Tidak sah ditolak sesudah ditetapkan.

**Tes integrasi DB**: view omzet = BO Laba Rugi untuk data contoh; trigger menolak hapus/ubah kriteria, rapor,
rincian, koreksi; jumlah bobot dijaga trigger.

**Uji owner (staging)**:
- **F4-3a**: Pengaturan › Kinerja › Kriteria → Kasir di satu cabang: Kehadiran 40, Tepat waktu 20, Tugas rutin 20,
  Kerapian display 10, Ketelitian kasir 10 — coba simpan 90 (ditolak "kurang 10") → 100 → mulai periode berjalan →
  Papan. Target Omzet cabang itu. Tandai satu tugas masuk rapor. Akun kasir uji: Saya › Kinerja Saya — tiap persen
  bisa dijelaskan dari kalimatnya. Kantor › Kinerja › Rapor → Rapor Seseorang → tautan sumber. Hapus target → Target
  omzet "belum ada data", bobotnya terbagi ulang.
- **F4-3b** (mulai 29 Des, atau periode lalu di staging): Tetapkan satu → Kinerja Saya bertulisan Ditetapkan; ubah
  absen sesudahnya → rapor tetap; Catatan Koreksi → versi baru, versi lama terlihat; usul Tidak sah laporan periode
  itu → ditolak. "Tetapkan semua yang siap" melewati yang bertanda.

## 9. Keputusan owner (disetujui 2026-11-29, semua sesuai saran)

1. **Pecah dua langkah**: F4-3a Perkiraan (owner bisa mengisi kriteria & melihat angka periode ini) → F4-3b Tetapkan
   & koreksi. Saran 💡: ya.
2. **Omzet cabang** (❓ PRD §6): omzet bersih = penjualan nota selesai − retur − revisi harga beli internal, **sama
   persis dengan kolom cabang di BO › Laporan Laba Rugi**, dihitung 26–25. Penjualan ke cabang internal (PO
   Internal) ikut, seperti di laporan itu. Saran 💡: ya (PRD).
3. **Ketelitian kasir** (❓ PRD §6): memakai pembagian minus kas per orang yang dipakai slip (L4c); selisih lebih
   juga dihitung berselisih (v3: "lebih maupun kurang"); Ditiadakan dan dalam toleransi = tanpa selisih; shift
   **Tak wajar** (data POS aneh, belum tentu salah kasir) tidak dihitung sama sekali. Saran 💡: ya.
4. **Izin duka** (jenis yang tidak disebut v3): tidak mengurangi Kehadiran, sama dengan cuti dan sakit bersurat.
   Saran 💡: ya.
5. **Telat yang dimaafkan lewat penjelasan** dihitung tepat waktu, sama dengan slip (tidak dipotong). Saran 💡: ya.
6. **Tanda "masuk rapor" bertanggal**: berlaku mulai periode (berikutnya; periode berjalan hanya bila tugasnya baru
   mulai di periode ini), supaya tugas tidak tiba-tiba masuk rapor di akhir periode. Saran 💡: ya.
7. **Perkiraan dihitung saat layar dibuka**, tanpa mesin malam 01.00 (tidak ada yang perlu disimpan; angka selalu
   terbaru). Saran 💡: ya — bila nanti terasa lambat, ringkasan malam ditambah tanpa mengubah rumus.
8. **Kelompok kriteria pertama** untuk jabatan+cabang boleh mulai periode berjalan (belum ada rapor yang berubah);
   perubahan sesudahnya mulai periode berikutnya. Saran 💡: ya — supaya rapor 26 Nov – 25 Des sudah bisa dicoba.
9. **Tombol Tetapkan** memakai tanggal pengaturan Tutup slip (29) yang sudah ada, bukan pengaturan baru. Saran 💡: ya.
10. **Hak isi awal**: kriteria & target diatur HR/Pemilik/GM (Admin HR tidak, bisa diberi lewat Hak Akses);
    kepala toko/gudang hanya melihat rapor timnya. Saran 💡: ya (KIN-48).

Data yang **diisi owner saat menyiapkan tayang** (tidak ditanyakan sekarang): kriteria & bobot per jabatan per
cabang, target omzet tiap cabang, tugas mana yang masuk rapor.

## 10. Klaim & alur (sesudah disetujui)

- F4-3a: klaim `apps/hris/modules/performance/**`, `app/(app)/performance/**`, `app/(app)/settings/performance/**`,
  `modules/tasks/**` (tanda masuk rapor bertanggal, ekspor kuota), `lib/nav.ts`, `lib/new-features.ts`,
  `modules/access/rules/actions.ts`, `packages/hris-db/src/schema/performance.ts` + `index.ts` + **kunci migrasi
  `hris`** (0069) lewat `docs/claim-f4-3a-report-estimate` ke staging; worktree `feat/hris-f4-3a-report-estimate`
  dari `origin/dev_hris`. Baca saja (tanpa ubah): modul attendance, payroll, employees, announcements.
- F4-3b: klaim yang sama + `modules/attention/**`, `modules/notifications/**`, `modules/shared/server/jobs.ts`,
  `infra/apps/cron/crontab` + kunci `hris` (0070); worktree `feat/hris-f4-3b-report-finalize`.

## 11. Bukan lingkup

Bonus Terukur (F4-4) dan Pemasti promo (F4-5) saat Tetapkan; ukuran Penjualan promo (F4-5); ringkasan malam
rapor; layar Kesehatan Mesin; kriteria per nama orang; nilai yang diketik atasan (KIN-03).
