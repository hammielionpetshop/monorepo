# F4-1 Tugas: Master Judul, tugas rutin & sekali jalan, Lapor Tugas berfoto — rancangan

Status: **disetujui owner 2026-11-29** ("ok setuju lanjutkan", 7 keputusan §9 sesuai saran). F4-1a mulai dikoding.

Sumber: PRD Fase 4 `01-tugas-dan-rak.md` §2, §5, §6, §7 (✅ masa simpan foto, ✅ cabang uji coba); v3
KIN-27 s.d. 38, KIN-44, 48, 49, 50, KIN-72 s.d. 78; spec Kinerja v3 §3.4 (KIN-L20 s.d. L26, TG1 s.d. TG3).
Kerapian rak, tanda janggal, dan tidak sah **bukan** di sini — itu F4-2.

## 0. Pembagian F4-1

| Langkah | Isi | Migrasi | Bagian |
|---|---|---|---|
| **F4-1a** | **Tugas rutin**: Master Judul, buat/hentikan/versi baru tugas rutin (harian, mingguan, per periode), sasaran jabatan per cabang, mode individu/tim, **fungsi jatah**, Tugas Saya, Lapor Tugas berfoto (penjaga foto), batalkan laporan, **gugur 23.59**, Kemajuan Tim | hris `0065` | §2–§5 |
| **F4-1b** | **Tugas sekali jalan**: tenggat, sasaran orang tertentu, lapor progres + laporan akhir, Periksa Laporan Akhir (Setuju / Minta revisi), terlambat, ubah tenggat berjejak, tanda menunggu > 3 hari kerja; **pengingat** semua jenis lewat antrean Fase 3 | hris `0066` | §6–§7 |

F4-1a didahulukan karena itu yang dibutuhkan owner (laporan berfoto harian) dan datanya harus terkumpul
sedikitnya satu periode sebelum rapor (F4-3) berarti. Keduanya web HRIS (alur `dev_hris`), masing-masing
dengan fragment changelog HRIS + tanda Baru.

## 1. Keadaan sekarang (kode `origin/dev_hris` 76a25a77)

- **Jabatan & cabang per hari** dari `hris.placements` (riwayat penempatan, KAR-56); view
  `current_placements` untuk hari ini.
- **Status hari** dari Kehadiran: `dayStatusesOf(employeeId, dates)` di `modules/attendance` → `PRESENT`,
  `CLOSED`, `DAY_OFF`, `PERMIT`, `SICK`, `LEAVE`, `ALPHA`, `UNDETERMINED` (hari belum ditentukan).
- **Hak** bernama di `modules/access/rules/actions.ts` dengan lingkup `SELF / BRANCH / DEPARTMENT / ALL`;
  pemberian per jabatan adalah data (`position_grants`).
- **Kamera langsung** (tanpa galeri): `LiveCamera` di `modules/logistics/ui/capture.tsx`; foto dikompres di
  browser; berkas tertutup lewat modul `files` (rute baca per modul memeriksa hak).
- **Mesin terjadwal** di `modules/shared/server/jobs.ts`, tiap jalan tercatat di `job_runs`.
- **Antrean berantai** (F3-1/F3-4) untuk jendela pengingat; **Papan Perubahan Aturan** (F3-3) untuk
  pengaturan yang wajib diumumkan.
- Belum ada menu "Kerja Harian" (v3); menu atas HP: Beranda, Absen, Trip Saya, Pemberitahuan.

## 2. Data F4-1a (migrasi hris `0065`)

Tidak ada `delete`/`update` isi laporan (trigger menolak, seperti `guide_page_versions`).

- **`task_titles`** (Master Judul): `id`, `created_at`, `active`. **`task_title_versions`**: `title_id`,
  `version`, `name`, `photo_need` (`NONE` / `ONE` / `BEFORE_AFTER`), `how_to` (keterangan cara mengerjakan),
  `effective_from`, `created_by`. Versi tidak diubah; judul yang belum punya laporan pun tetap membuat versi
  baru (sederhana, satu jalan).
- **`tasks`**: `id`, `kind` (`DAILY` / `WEEKLY` / `PERIOD`; F4-1b menambah `ONCE`), `mode` (`INDIVIDUAL` /
  `TEAM`), `in_report` (masuk rapor), `created_by`, `created_at`, `stopped_from` (dihentikan mulai tanggal,
  boleh kosong), `stopped_by`. **`task_versions`**: `task_id`, `version`, `title_version_id`, `photo_need`,
  `effective_from`, `created_by` — ubah judul/kebutuhan foto = versi baru berlaku ke depan (KIN-29).
- **`task_targets`**: `task_id`, `branch_id`, `position_id` (rutin: jabatan per cabang, KIN-32);
  **`task_pics`**: `task_id`, `branch_id`, `employee_id`, `effective_from` (PIC tim per cabang, bertanggal).
- **`task_reports`**: `id`, `task_id`, `task_version`, `work_date` (tanggal WIB server), `reporter_id`,
  `on_behalf_team` (laporan tim), `status` (`WAITING_AFTER` / `DONE` / `FALLEN` / `CANCELLED`), `before_at`,
  `done_at`, `note`, `latitude`, `longitude`, `accuracy_m`, `cancelled_at`, `fallen_at`. Perubahan status
  hanya maju lewat fungsi server (trigger menjaga transisi: `WAITING_AFTER → DONE/FALLEN/CANCELLED`,
  `DONE → CANCELLED` di hari yang sama).
- **`task_report_photos`**: `report_id`, `stage` (`BEFORE` / `AFTER` / `ONE`), `seq`, `file_id`,
  `taken_at` (cap aplikasi), `received_at` (jam server).
- Hak baru (dibenihkan di migrasi, tanpa nama jabatan di kode):

| Hak | Isi | Benih |
|---|---|---|
| `task.self.report` | Tugas Saya + lapor (lingkup SELF) | semua jabatan |
| `task.title.manage` | Ubah Master Judul | HR, Admin HR (ALL); Pemilik/GM |
| `task.manage` | Buat/hentikan/versi baru tugas. Lingkup = tim: `BRANCH` (cabangnya) / `DEPARTMENT` / `ALL` | Kepala Toko (BRANCH), Kepala Gudang (BRANCH Gudang), HR/Admin HR (ALL) |
| `task.in_report.mark` | Tandai/cabut "masuk rapor" (KIN-31) | HR (ALL); Pemilik/GM |
| `task.progress.view` | Kemajuan Tim + daftar tugas kantor (lingkup = tim) | Kepala Toko/Gudang (BRANCH), HR/Admin HR (ALL) |

Finance tidak diberi apa pun (KIN-48). Kepala cabang hanya bisa membuat tugas untuk cabang dalam lingkupnya
(server memeriksa tiap baris `task_targets`).

- **Pengaturan baru** (registri, bertanggal berlaku, wajib diumumkan di Papan bila menyangkut karyawan):
  `task.photo_gap_minutes` (5), `task.photo_max_age_minutes` (2), `task.chain_fall_time` (23.59, tetap — tidak
  diubah di layar, hanya dicatat), `task.photo_retention_after_report_days` (60; baru dipakai sesudah F4-3).

## 3. Fungsi jatah (satu fungsi, WAJ-04)

`taskQuota(employeeIds, from, to)` di `modules/tasks/server/quota.ts` — dipakai Tugas Saya, Kemajuan Tim, dan
nanti rapor. Dites aturan murni (`rules/quota.ts`) dengan masukan status hari + penempatan.

1. **Siapa terkena, per hari**: orang yang penempatannya hari itu cocok dengan `task_targets` (cabang +
   jabatan), sejak `max(tugas berlaku, tanggal ia masuk penempatan itu)`, sampai sebelum `stopped_from`.
   Orang pindah → tugas lama berhenti, tugas baru mulai **tanggal pindah** (KIN-73); layar menulis apa adanya:
   "Terkena tugas ini sejak 12 Nov (pindah ke Toko Raja)".
2. **Hari kerja** = status `PRESENT` atau `ALPHA`. `DAY_OFF`, `LEAVE`, `PERMIT`, `SICK`, `CLOSED` bukan jatah
   (KIN-33). **`UNDETERMINED`** (hari ini sebelum absen, atau hari lalu yang belum ditentukan Kehadiran):
   dihitung jatah **bila ia punya shift hari itu** dan ditandai "perkiraan" sampai Kehadiran menentukannya.
3. **Harian**: satu jatah per hari kerja. **Mingguan** (Senin–Minggu) dan **per periode** (26–25): satu jatah
   bila ada sedikitnya satu hari kerja sejak terkena; minggu yang terpotong pergantian periode masuk periode
   tempat hari **Minggu**-nya jatuh (KIN-74).
4. **Dikerjakan** = jatah dengan sedikitnya satu laporan `DONE` (tidak gugur, tidak dibatalkan; "tidak sah"
   menyusul di F4-2). Tugas **tim**: laporan tim berlaku untuk semua anggota yang hari itu hari kerjanya (KIN-37).
5. Hasilnya per orang per tugas: `jatah`, `dikerjakan`, `gugur`, `dibatalkan`, `belum lapor hari ini`,
   `perkiraan` (ada hari UNDETERMINED).

## 4. Melapor (F4-1a)

- **Hanya hari ini** (tanggal WIB dari server, KIN-34). Tidak ada pilihan tanggal; tidak ada lapor susulan.
  Mingguan/periode: lapor di hari kerja mana pun dalam minggu/periode itu; laporan kedua di jatah yang sama
  boleh tapi tetap dihitung satu.
- **Siapa boleh**: individu — orang yang terkena hari ini. Tim — PIC cabang itu; bila PIC **tidak hadir hari
  itu** (status bukan PRESENT, atau belum absen masuk), anggota tim yang **sudah absen masuk** boleh melapor;
  tercatat siapa yang melapor (KIN-37). Laporan tim hanya satu yang berlaku per hari per cabang.
- **Penjaga foto** (KIN-35, 75), ditolak server:
  - hanya `LiveCamera` (tidak ada tombol galeri / `input type=file`);
  - `received_at − taken_at` > `task.photo_max_age_minutes` → ditolak "Foto terlalu lama, ambil ulang";
  - jumlah foto sesudah = sebelum (1–4 foto per tahap);
  - foto sesudah baru bisa dikirim `task.photo_gap_minutes` sesudah `before_at` (hitung mundur di layar; server
    memeriksa lagi);
  - **gugur**: mesin `task-chain-fall` 00.05 WIB menandai `WAITING_AFTER` hari kemarin → `FALLEN`; pelapor
    mendapat pemberitahuan pagi itu (TG3). Laporan yang lewat 23.59 juga ditolak server walau mesin belum jalan.
- **Lokasi**: dicatat bila HP mengizinkan (lintang, bujur, akurasi) — tidak wajib di F4-1a; dipakai F4-2 untuk
  tanda "di luar radius cabang" / "tanpa lokasi".
- **Batalkan** (KIN-36, 77): pelapor membatalkan laporannya sendiri (`WAITING_AFTER` atau `DONE`) sampai 23.59
  hari itu → `CANCELLED`, foto tetap tersimpan; boleh lapor ulang.
- **Foto**: berkas tertutup modul `files`; rute baca `/api/tasks/photos/[fileId]` untuk pelapor, kepala tim
  (lingkup `task.progress.view`), HR, Pemilik/GM. **Masa simpan**: 60 hari sesudah rapor periodenya
  ditetapkan (✅ PRD). Rapor baru ada di F4-3, jadi **sampai F4-3 hidup foto tugas tidak dibuang** (keputusan
  §9 no.4).

## 5. Layar F4-1a

| Layar | Menu | Siapa | Isi |
|---|---|---|---|
| **Tugas Saya** (KIN-L20) | menu atas HP **Tugas** (sebelah Absen) | `task.self.report` | Tab **Hari ini**: kartu per tugas — belum, menunggu foto sesudah (hitung mundur ke 23.59), selesai jam …, gugur; mingguan/periode tampil "sekali minggu ini, sudah/belum". Tab **Riwayat**: laporan saya per periode (selesai, gugur, dibatalkan). Kepala/HR melihat juga ringkasan "23 dari 25 jatah" untuk tugas masuk rapor. HP. Kosong: "Belum ada tugas untukmu." |
| **Lapor Tugas** (KIN-L21) | dari Tugas Saya | yang boleh melapor | 1 **Foto sebelum** (bila diminta) → Kirim. 2 **Foto sesudah** (jumlah sama) + catatan pilihan; tombol aktif sesudah jarak minimal. 3 **Selesai**: "Tugas Bersihkan Area Kasir tercatat selesai 29 Nov 16.20" + **Batalkan laporan ini** (sampai 23.59). "Satu foto": langsung ambil foto → Kirim. "Tanpa foto": tombol **Tandai selesai** saja. |
| **Tugas** (daftar kantor, KIN-L22) | Kantor › **Tugas** | `task.manage` / `task.progress.view` | Daftar: judul, jenis, mode, sasaran, mulai, berhenti, masuk rapor, pembuat, versi. Saring jenis/cabang/status. Tombol **Tugas baru**, **Hentikan mulai tanggal**, **Versi baru**, **Tandai masuk rapor** (hanya pemegang `task.in_report.mark`). Tab **Kemajuan**. |
| **Tugas Baru / Ubah** (KIN-L23) | dari Tugas | `task.manage` | 5 langkah: 1 Judul dari Master (kebutuhan foto terisi bawaan, boleh diubah); 2 Jenis + mode (PIC per cabang bila tim); 3 Sasaran jabatan per cabang (hanya cabang dalam lingkup), jumlah orang terkena hari ini tampil; 4 Mulai (paling cepat hari ini) + masuk rapor (hanya yang berhak); 5 Periksa: kalimat + perkiraan jatah per orang periode ini → Simpan. PC, bisa HP. |
| **Master Judul** (KIN-L24) | Pengaturan › **Judul Tugas** | ubah: `task.title.manage`; baca: `task.manage` | Daftar judul: kebutuhan foto, keterangan, versi, aktif. **Baru**, **Versi baru**, **Nonaktifkan/Aktifkan**. Tidak ada hapus. |
| **Kemajuan Tim** (KIN-L26) | tab di Tugas | `task.progress.view` | Per orang per tugas, periode berjalan (bisa pilih periode lalu): jatah, dikerjakan, gugur, dibatalkan, belum lapor hari ini, tanda "perkiraan". Klik angka → daftar laporan + foto. Tab Rak & Kerapian Display menyusul F4-2. PC, HP. |

- Tiap buat/hentikan/versi/masuk rapor/PIC tercatat di `audit_events` dan tampil di "Riwayat" tugas itu.
- **Antrean F3-1**: laporan yang `WAITING_AFTER` menjadi kartu "Foto sesudah belum dikirim" di Beranda pelapor
  (jendela 21.00 menyusul di F4-1b bersama pengingat lain).
- **Cabang uji coba** (✅ PRD): tidak perlu saklar khusus — tugas hanya dibuat untuk satu cabang dulu; cabang
  lain tidak punya tugas sehingga menu Tugas Saya berisi "Belum ada tugas".

## 6. F4-1b Tugas sekali jalan (migrasi hris `0066`)

- `tasks.kind = 'ONCE'` + `due_date` wajib; sasaran **orang tertentu** (`task_target_people`) atau jabatan per
  cabang; mode individu/tim sama seperti rutin. Tindak lanjut rapat (F4-6) memakai jenis ini.
- **Lapor progres** berulang (`task_reports.stage = 'PROGRESS'`), lalu satu **laporan akhir** (`FINAL`).
  Kebutuhan foto & penjaga foto sama dengan rutin; tanpa batas hari (sekali jalan tidak gugur di 23.59, hanya
  rangkaian foto sebelum–sesudahnya).
- **Periksa Laporan Akhir** (KIN-L25): pembuat tugas, HR, Pemilik, GM — **bukan pelapornya** (KIN-49) —
  menekan **Setuju** atau **Minta revisi** (catatan wajib). Revisi → pelapor mengirim laporan akhir baru.
  Hak baru `task.final.review` (lingkup tim, Kepala Toko/Gudang BRANCH untuk tugas buatannya, HR ALL).
- **Terlambat** dihitung dari laporan akhir **pertama** (revisi tidak menghapus catatan telat). Lewat tenggat
  tetap bisa dilapor, bertanda Terlambat.
- **Ubah tenggat** berjejak (`task_due_changes`: lama, baru, oleh, alasan wajib).
- Laporan akhir menunggu diperiksa > 3 hari kerja (pengaturan `task.final_review_flag_workdays`) ditandai
  merah di daftar dan masuk kartu Perlu perhatian pemeriksa.
- Tab **Sekali jalan** di Tugas Saya (tenggat, progres, status pemeriksaan, catatan revisi). Belum masuk
  rapor (KIN-38).

## 7. Pengingat (F4-1b, lewat antrean F3-1 / F3-4)

Mesin `task-reminders` tiap 15 menit, aman diulang (sekali per orang per tugas per jatah):

| Kapan | Siapa | Isi |
|---|---|---|
| 2 jam sebelum jam pulang shift hari itu (`end_time` shift Kehadiran) | orang terkena yang belum lapor; tim → PIC, atau anggota yang hadir bila PIC tidak hadir | "Tugas harian belum dilapor: …" |
| Hari kerja terakhirnya dalam minggu/periode | orang terkena mingguan/periode yang belum lapor | "Tugas minggu ini belum dilapor" |
| 21.00 | pelapor dengan rangkaian menunggu foto sesudah | "Foto sesudah belum dikirim, gugur 23.59" |
| H-1 dan hari tenggat, 07.00 | sasaran tugas sekali jalan yang belum laporan akhir | "Tenggat besok / hari ini" |

Kegagalan mesin Kinerja (`task-chain-fall`, `task-reminders`) → pemberitahuan ke Pemilik/GM (✅ PRD 00 §9,
pengganti layar Kesehatan Mesin).

## 8. Tes & uji owner

**Tes aturan (vitest, wajib KIN-50)**: fungsi jatah — libur/cuti/izin/sakit/tutup bukan jatah, alpha jatah,
UNDETERMINED + punya shift = jatah perkiraan, minggu terpotong ikut hari Minggu, pindah cabang mulai tanggal
pindah, dihentikan mulai tanggal; "dikerjakan" (gugur/dibatalkan tidak dihitung, dua laporan satu jatah = 1,
laporan tim berlaku untuk anggota yang bekerja); penjaga foto (lebih 2 menit ditolak, kurang 5 menit ditolak,
jumlah beda ditolak, lewat 23.59 ditolak); kepala cabang tidak bisa membuat tugas untuk cabang lain; masuk
rapor hanya pemegang hak; (F4-1b) pemeriksa ≠ pelapor, terlambat dari laporan akhir pertama.

**Tes integrasi DB**: trigger menolak ubah/hapus laporan & foto; mesin gugur mengubah `WAITING_AFTER` kemarin
dan aman diulang; batalkan lalu lapor ulang.

**Uji owner (staging, HP sungguhan)**:
- **F4-1a**: Pengaturan › Judul Tugas → buat "Bersihkan Area Kasir" (sebelum & sesudah). Kantor › Tugas →
  tugas harian untuk Kasir di satu cabang. Akun kasir uji: Tugas Saya → foto sebelum → coba kirim sesudah
  sebelum 5 menit (ditolak/terkunci) → tunggu → foto sesudah → Selesai; pastikan **tidak ada pilihan galeri**;
  batalkan lalu lapor ulang. Buat satu rangkaian tanpa foto sesudah → besok paginya tercatat gugur. Lihat
  Kemajuan Tim.
- **F4-1b**: tugas sekali jalan untuk satu orang, tenggat besok → lapor progres → laporan akhir → Minta revisi
  → laporan akhir lagi → Setuju; mundurkan tenggat (berjejak); pengingat H-1 muncul sebagai jendela.

## 9. Keputusan owner (disetujui 2026-11-29, semua sesuai saran)

1. **Pecah dua langkah**: F4-1a tugas rutin (yang owner butuhkan dulu) → F4-1b sekali jalan + pengingat.
   Saran 💡: ya.
2. **Letak menu**: HRIS belum punya "Kerja Harian" (v3). **Tugas Saya** jadi menu atas HP di sebelah Absen;
   daftar kantor di **Kantor › Tugas** (tab Kemajuan di dalamnya); Master Judul di **Pengaturan › Judul Tugas**.
   Saran 💡: ya.
3. **Hari yang belum ditentukan Kehadiran** (mis. hari ini sebelum absen): dihitung jatah bila orang itu punya
   shift hari itu, bertanda "perkiraan" sampai Kehadiran menentukannya. Saran 💡: ya — kalau tidak dihitung,
   tugas hari ini baru muncul sesudah absen.
4. **Masa simpan foto tugas**: ✅ 60 hari sesudah rapor ditetapkan — karena rapor baru dibangun di F4-3,
   **sampai saat itu foto tugas tidak dibuang**. Saran 💡: ya (ruang simpan cukup untuk satu–dua periode uji
   coba satu cabang).
5. **Tugas tim — siapa boleh melapor bila PIC tidak hadir**: anggota tim cabang itu yang **sudah absen masuk**
   hari itu. Saran 💡: ya (mencegah orang yang libur melapor dari rumah).
6. **Lokasi saat lapor**: dicatat bila HP mengizinkan, **tidak wajib** di F4-1a; F4-2 menandai "di luar
   radius" atau "tanpa lokasi" (tanda tidak menggugurkan, KIN-79). Saran 💡: ya.
7. **Jumlah foto per tahap**: 1 sampai 4 foto (sesudah harus sama jumlahnya dengan sebelum). Saran 💡: ya.

## 10. Klaim & alur (sesudah disetujui)

- F4-1a: klaim modul baru `apps/hris/modules/tasks/**`, `app/(app)/tasks/**`, `app/(app)/settings/task-titles/**`,
  `app/api/tasks/**`, `lib/nav.ts`, `modules/access/rules/actions.ts`, `modules/settings/rules/registry.ts`,
  `modules/shared/server/jobs.ts`, perangkai Perlu perhatian (`modules/attention/**`) + **kunci migrasi `hris`**
  (0065) lewat `docs/claim-f4-1a-tasks` ke staging; worktree `feat/hris-f4-1a-tasks` dari `origin/dev_hris`.
  `LiveCamera` dipindah ke `components/` bila dipakai dua modul (bukan disalin).
- F4-1b: klaim yang sama + kunci `hris` (0066); worktree `feat/hris-f4-1b-once-tasks`.

## 11. Bukan lingkup

Daftar Rak, Lapor Rak, Kerapian Display, tanda janggal, Tidak Sah (F4-2); rapor & hitungan dikunci saat rapor
ditetapkan (F4-3); Catatan Rapat (F4-6); push HP; lapor dari web lain (POS/BO).
