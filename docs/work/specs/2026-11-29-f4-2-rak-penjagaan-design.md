# F4-2 Rak & penjagaan: Daftar Rak, Lapor Rak, Kerapian Display, tanda janggal, Tidak Sah — rancangan

Status: **disetujui owner 2026-11-29** ("ok", 6 keputusan §9 sesuai saran). F4-2a mulai dikoding.

Sumber: PRD Fase 4 `01-tugas-dan-rak.md` §3, §4, §5, §6, §7, §8 (❓ rak gudang); v3 KIN-39 s.d. 43,
KIN-79 s.d. 84; spec Kinerja v3 §3.5 (KIN-L27 s.d. L31). Dibangun di atas F4-1 (spec
`2026-11-29-f4-1-tugas-design.md`, kode `origin/dev_hris` 40e01778).

## 0. Pembagian F4-2

| Langkah | Isi | Migrasi | Bagian |
|---|---|---|---|
| **F4-2a** | **Rak**: Daftar Rak per cabang (penanggung jawab + jadwal, bertanggal berlaku), Lapor Rak berfoto sebelum–sesudah, bagian **Rak saya** di Tugas Saya, fungsi jatah rak, **Kerapian Display**, rak tanpa penanggung jawab ditandai | hris `0067` | §2–§5 |
| **F4-2b** | **Penjagaan**: tanda janggal (foto sama/mirip, di luar radius, tanpa lokasi, di luar jam shift) untuk laporan tugas **dan** rak, **Laporan Bertanda**, Biarkan sah, **Usulkan / Tetapkan Tidak Sah** + pencabutan, laporan tidak sah tidak dihitung | hris `0068` | §6–§7 |

F4-2a didahulukan supaya data rak mulai terkumpul (owner menyebut kerapian rak sebagai contoh utama);
penjagaan baru berarti sesudah laporan cukup banyak. Keduanya web HRIS (alur `dev_hris`), masing-masing
dengan fragment changelog HRIS + tanda Baru.

## 1. Keadaan sekarang (kode `origin/dev_hris` 40e01778)

- Modul `apps/hris/modules/tasks`: `task_reports` + `task_report_photos` (tahap `BEFORE/AFTER/ONE`,
  `taken_at`, `received_at`), status `WAITING_AFTER → DONE/FALLEN/CANCELLED` dijaga trigger, mesin
  `task-chain-fall` 00.06 WIB, penjaga foto (2 menit, jarak 5 menit, jumlah sama, 1–4 foto) di `rules/tasks.ts`,
  `savePhotos` di `server/report-shared.ts`, fungsi jatah `taskQuota` di `server/quota.ts` (membaca
  `taskDayStatuses` Kehadiran).
- Lokasi laporan (lintang, bujur, akurasi) **sudah dicatat bila HP mengizinkan**, belum dinilai.
- Berkas tertutup modul `files` sudah menyimpan **sha256** tiap foto (cocok untuk "foto sama persis"); belum ada
  sidik "mirip". HRIS tidak punya pustaka olah gambar di server.
- Kehadiran: titik cabang (`hris.branches.latitude/longitude`), pengaturan `attendance.radius_m` per cabang,
  `distanceMeters()`, jam shift terjadwal `plannedShiftHours()` (ditambah F4-1b).
- Antrean berantai F3-1/F3-4 untuk kartu Beranda; `audit_events` untuk jejak.

## 2. Data F4-2a (migrasi hris `0067`)

Pola sama dengan F4-1: tidak ada hapus; isi laporan tidak diubah (trigger).

- **`racks`**: `id`, `branch_id`, `name`, `created_by`, `created_at`, `stopped_from` (rak dihentikan mulai tanggal,
  tidak dihapus), `stopped_by`. Nama unik per cabang di antara rak aktif.
- **`rack_versions`**: `rack_id`, `version`, `pic_employee_id` (penanggung jawab, boleh kosong),
  `schedule_kind` (`EVERY_WORKDAY` / `PER_WEEK`), `per_week` (1–6, hanya `PER_WEEK`), `effective_from`,
  `created_by`, `reason`. Ganti penanggung jawab / jadwal = versi baru berlaku mulai tanggal (KIN-82).
- **`rack_reports`**: bentuknya sama dengan `task_reports` rutin (`work_date`, `reporter_id`, `status`
  `WAITING_AFTER/DONE/FALLEN/CANCELLED`, `before_at`, `done_at`, `note`, lokasi) + `rack_id`, `rack_version`.
  **`rack_report_photos`** sama dengan `task_report_photos` (selalu `BEFORE` + `AFTER`). Trigger transisi sama.
  Mesin `task-chain-fall` diperluas: `WAITING_AFTER` rak kemarin → `FALLEN`.
- Tabel terpisah dari `task_reports` (bukan tugas berjenis "rak") karena laporan rak **tidak** ikut "tugas
  rutin dikerjakan" (KIN-42) dan jatahnya dari jadwal rak; penjaga foto & simpan foto **dipakai ulang**
  (`rules/tasks.ts`, `report-shared.ts`), tidak disalin.
- Hak baru (dibenihkan di migrasi):

| Hak | Isi | Benih |
|---|---|---|
| `rack.manage` | Daftar Rak: buat, ganti penanggung jawab/jadwal, hentikan | HR, Admin HR (ALL); Pemilik/GM |
| `rack.view` | Lihat Daftar Rak, tab Rak & Kerapian Display (lingkup tim) | Kepala Toko, Kepala Gudang (BRANCH); HR, Admin HR (ALL) |

Lapor Rak memakai `task.self.report` yang sudah ada + syarat "penanggung jawab rak itu hari ini".
Finance tidak diberi apa pun (KIN-48).

## 3. Fungsi jatah rak (satu fungsi, WAJ-04)

`rackQuota(from, to, today, filter)` di `modules/tasks/server/rack-quota.ts`, aturan murni di `rules/rack.ts`
(dites). Dipakai Rak saya, Kerapian Display, dan nanti rapor (F4-3).

1. **Siapa**: penanggung jawab menurut versi rak yang berlaku **hari itu**. Bila penanggung jawab hari itu tidak
   ditempatkan di cabang rak (pindah cabang/keluar), hari itu **rak tanpa penanggung jawab** — bukan jatah siapa
   pun, dan rak ditandai (§5).
2. **Hari kerja** penanggung jawab = sama dengan tugas (`PRESENT` / `ALPHA`; `UNDETERMINED` + punya shift =
   perkiraan). Hari ia tidak bekerja bukan jatah (KIN-83).
3. **`EVERY_WORKDAY`**: satu jatah per hari kerja.
   **`PER_WEEK` N**: per minggu Senin–Minggu, jatah = `min(N, hari kerja penanggung jawab minggu itu)` (KIN-82);
   minggu terpotong pergantian periode ikut periode hari Minggunya (sama dengan tugas mingguan, KIN-74).
   Bila penanggung jawab berganti di tengah minggu, masing-masing mendapat `min(N, hari kerjanya selama
   memegang rak minggu itu)`.
4. **Dirapikan** = hari dengan laporan `DONE`; **dua laporan di satu hari dihitung satu** (KIN-83). Untuk
   `PER_WEEK`, dirapikan minggu itu = `min(jumlah hari berlaporan DONE, jatah)` (lebih rajin tidak menambah).
   Laporan **tidak sah** (F4-2b) tidak dihitung.
5. **Kerapian Display** per orang / per rak / per cabang = dirapikan ÷ jatah, ditulis lengkap: "rak 40 dari 44
   jatah (91%)". Tidak dicampur ke "tugas rutin dikerjakan" (KIN-42).

## 4. Lapor Rak (F4-2a)

- Hanya **penanggung jawab** rak itu, **hari ini** (jam server), di hari kerjanya. Tidak ada lapor susulan.
- Selalu **foto sebelum dan sesudah**; penjaga foto F4-1 berlaku utuh (kamera aplikasi saja, ≤ 2 menit,
  jumlah sama 1–4, jarak ≥ 5 menit, gugur 23.59, batalkan sampai 23.59 lalu lapor ulang).
- `PER_WEEK`: boleh lapor di hari kerja mana pun; laporan sesudah jatah minggu itu terpenuhi tetap diterima
  (tercatat) tapi tidak menambah hitungan; layar menulis "Jatah minggu ini sudah terpenuhi (3 dari 3)".
- Lokasi dicatat bila HP mengizinkan (dinilai di F4-2b).
- Kartu Beranda "Foto sesudah belum dikirim" berlaku juga untuk rak (jenis antrean `task-after` diperluas,
  jendela 21.00 sama).
- **Pengingat rak** (antrean, dihitung saat Beranda dibuka seperti F4-1b): `EVERY_WORKDAY` yang belum dilapor →
  2 jam sebelum jam pulang shift; `PER_WEEK` → bila sisa hari kerja minggu itu = sisa jatah yang belum
  dirapikan (mis. jatah 3, baru 1, tinggal 2 hari kerja).

## 5. Layar F4-2a

| Layar | Menu | Siapa | Isi |
|---|---|---|---|
| **Rak saya** (bagian Tugas Saya, KIN-L20) | menu atas HP **Tugas** | penanggung jawab | Kartu per rak: nama, jadwal ("tiap hari kerja" / "3× seminggu"), status hari ini (belum, menunggu foto sesudah, selesai jam …, gugur), "minggu ini 1 dari 3". Riwayat ikut tab Riwayat. Kosong: bagian tidak tampil. |
| **Lapor Rak** (KIN-L30) | dari Rak saya | penanggung jawab | Sama dengan Lapor Tugas sebelum–sesudah: foto sebelum → hitung mundur → foto sesudah + catatan → Selesai → Batalkan (s.d. 23.59). |
| **Daftar Rak** (KIN-L29) | Pengaturan › **Daftar Rak**; juga tab **Rak** di Kantor › Tugas › Kemajuan | ubah `rack.manage`; lihat `rack.view` | Saring cabang. Daftar: rak, penanggung jawab, jadwal, berlaku mulai, versi, status. **Rak baru**, **Ganti penanggung jawab / jadwal** (mulai tanggal, paling cepat hari ini, alasan), **Hentikan mulai tanggal**, **Riwayat**. Peringatan saat menyimpan bila N > hari kerja terjadwal penanggung jawab minggu ini ("jatah dibatasi 4"). Rak **tanpa penanggung jawab** di atas, merah. |
| **Kerapian Display** (KIN-L31) | tab di Kantor › Tugas › Kemajuan | `rack.view` | Periode berjalan (pilih periode lalu): per orang — jatah, dirapikan, gugur, %; per rak — sama; total cabang. Klik angka → daftar laporan + foto sebelum/sesudah berdampingan. Tanda "perkiraan" seperti Kemajuan Tim. PC, HP. |

- **Rak tanpa penanggung jawab** → kartu antrean Beranda (jenis baru `rack-no-pic`) untuk kepala cabang itu dan
  HR: "2 rak di Toko Raja belum punya penanggung jawab" → buka Daftar Rak. Muncul juga otomatis saat penanggung
  jawab pindah cabang/keluar.
- Tiap buat/ganti/hentikan rak tercatat di `audit_events` dan Riwayat rak.
- **Gudang**: Daftar Rak per cabang dan Gudang dihitung cabang (seperti Kehadiran) — keputusan §9 no.2.

## 6. Tanda janggal (F4-2b, migrasi hris `0068`)

Dinilai **server, saat laporan menjadi selesai** (`DONE`, atau laporan akhir tugas sekali jalan), untuk laporan
tugas **dan** rak. Tanda **tidak menggugurkan** dan tidak mengubah hitungan; laporan bertanda tetap dihitung
sampai ada keputusan Tidak sah (KIN-39, 79).

| Tanda | Syarat | Pengaturan (bertanggal berlaku) |
|---|---|---|
| **Foto sama** | sha256 foto sama dengan foto laporan lain (tugas/rak) di cabang yang sama dalam 30 hari | `task.flag_lookback_days` (30) |
| **Foto sangat mirip** | sidik gambar (dHash 64-bit) berbeda ≤ 6 bit dari foto laporan lain di cabang yang sama dalam 30 hari; foto sebelum–sesudah **dalam satu laporan** tidak dibandingkan | `task.flag_similar_bits` (6) |
| **Di luar radius** | jarak lokasi laporan ke titik cabang > `attendance.radius_m` cabang itu (pengaturan Kehadiran, tidak dibuat kedua kali) | — |
| **Tanpa lokasi** | HP tidak mengirim lokasi | — |
| **Di luar jam shift** | waktu kirim lebih dari 30 menit sebelum mulai atau sesudah selesai shift terjadwal hari itu (`plannedShiftHours`); tanpa shift terjadwal = di luar jam shift | `task.flag_outside_shift_minutes` (30) |

- **Sidik mirip**: dihitung **di HP saat foto diambil** (kanvas yang sama dengan kompres foto: perkecil 9×8
  abu-abu → 64 bit) dan dikirim bersama foto; server menyimpannya di baris foto. Karena foto hanya dari kamera
  aplikasi, risiko sidik dipalsukan kecil; foto sama persis tetap diperiksa server lewat sha256 (keputusan §9 no.3).
- Data: **`report_flags`**: `report_kind` (`TASK` / `RACK`), `report_id`, `kind` (`SAME_PHOTO`, `SIMILAR_PHOTO`,
  `OUTSIDE_RADIUS`, `NO_LOCATION`, `OUTSIDE_SHIFT`), `detail` (jsonb: laporan pembanding, jarak m, menit di luar
  shift), `created_at`. Kolom `dhash` di `task_report_photos` + `rack_report_photos` (kosong untuk foto lama).
- **Keputusan per laporan** (bukan per tanda): `report_decisions` — `report_kind`, `report_id`, `decision`
  (`KEEP` Biarkan sah / `PROPOSE_INVALID` / `INVALID` / `REVOKE_INVALID`), `reason` (wajib kecuali `KEEP`),
  `by`, `at`. Hanya bertambah; status berlaku = baris terakhir.

## 7. Laporan Bertanda & Tidak Sah (F4-2b)

- **Biarkan sah**: kepala cabang (timnya) atau HR/Pemilik/GM. Laporan hilang dari daftar "perlu diputuskan".
- **Tidak sah** (KIN-40, 80): kepala cabang **mengusulkan** (alasan wajib) → HR/Pemilik/GM **menetapkan** atau
  menolak usulan (kembali sah, beralasan). HR/Pemilik/GM boleh langsung menetapkan. **Pencabutan** Tidak sah
  oleh HR/Pemilik/GM, beralasan, berjejak.
- **Tidak ada yang memutuskan laporannya sendiri** (KIN-49): pelapor tidak bisa Biarkan sah / usul / tetapkan
  untuk laporannya, termasuk laporan tim yang ia kirim.
- Tidak sah bisa diusulkan untuk **laporan mana pun** (bertanda atau tidak, mis. foto rak yang jelas tidak
  dirapikan), dari Laporan Bertanda atau dari daftar laporan di Kemajuan/Kerapian (keputusan §9 no.4).
- Laporan Tidak sah **tidak dihitung** di `taskQuota` dan `rackQuota` (jatah tetap, dikerjakan berkurang).
- Karyawan melihat **"Tidak sah — alasan: …"** di Riwayat Tugas Saya + pemberitahuan sekali baca (kelompok
  F3-4c). **Tertutup sesudah rapor ditetapkan** — rapor baru ada di F4-3, jadi di F4-2 selalu terbuka; F4-3
  menambah penguncinya.
- Hak baru:

| Hak | Isi | Benih |
|---|---|---|
| `task.flag.review` | Laporan Bertanda, Biarkan sah, Usulkan Tidak sah (lingkup tim) | Kepala Toko, Kepala Gudang (BRANCH); HR (ALL) |
| `task.invalid.set` | Tetapkan / tolak usulan / cabut Tidak sah | HR (ALL); Pemilik/GM |

- **Antrean**: kartu `task-flagged` "5 laporan bertanda menunggu diputuskan" untuk kepala cabang;
  `task-invalid-proposed` "2 usulan Tidak sah" untuk HR/Pemilik/GM.

| Layar | Menu | Siapa | Isi |
|---|---|---|---|
| **Laporan Bertanda** (KIN-L27) | tab di Kantor › Tugas | `task.flag.review` | Saring cabang, tanda, status (perlu diputuskan / dibiarkan sah / diusulkan / tidak sah). Baris: tanggal, orang, tugas/rak, tanda ("Foto mirip laporan 12 Nov Budi", "312 m dari cabang", "47 menit sesudah shift"), foto + foto pembanding berdampingan. Tombol **Biarkan sah**, **Usulkan Tidak sah**. |
| **Usulkan / Tetapkan Tidak Sah** (KIN-L28) | dari Laporan Bertanda / daftar laporan | usul: `task.flag.review`; tetapkan: `task.invalid.set` | Jendela: ringkasan laporan + foto, alasan wajib, tombol sesuai hak (Usulkan / Tetapkan / Tolak usulan / Cabut). Riwayat keputusan di bawahnya. PC, HP. |

## 8. Tes & uji owner

**Tes aturan (vitest, wajib KIN-50)**: jatah rak — tiap hari kerja; N seminggu dibatasi hari kerja; minggu
terpotong ikut hari Minggu; ganti penanggung jawab tengah minggu; penanggung jawab pindah cabang = tanpa
penanggung jawab; dua laporan satu hari = 1; lebih dari N tidak menambah; laporan rak tidak masuk hitungan
tugas. Tanda — sha256 sama, dHash ≤ 6 bit vs 7 bit, sebelum–sesudah satu laporan tidak dibandingkan, luar
radius, tanpa lokasi, 31 menit vs 30 menit di luar shift, tanpa shift. Tidak sah — pelapor tidak bisa
memutuskan laporannya sendiri, kepala hanya mengusulkan, tidak sah tidak dihitung, cabut mengembalikan hitungan.

**Tes integrasi DB**: trigger menolak ubah/hapus laporan rak & keputusan; mesin gugur menandai rak; versi rak
berlaku mulai tanggal.

**Uji owner (staging, HP sungguhan)**:
- **F4-2a**: Pengaturan › Daftar Rak → rak "Rak Makanan Kucing" di satu cabang, penanggung jawab kasir uji,
  3× seminggu. Akun kasir: Tugas → Rak saya → foto sebelum → tunggu 5 menit → foto sesudah → Selesai; lapor
  lagi hari itu (tetap 1). Lihat Kerapian Display. Pindahkan penanggung jawab ke orang lain mulai besok → Riwayat.
- **F4-2b**: kirim laporan dengan lokasi dimatikan / dari luar toko → muncul di Laporan Bertanda; foto rak yang
  sama dua hari berturut-turut → tanda mirip; kepala cabang Usulkan Tidak sah → HR Tetapkan → angka Kerapian
  turun, karyawan melihat alasannya; Cabut → angka kembali.

## 9. Keputusan owner (disetujui 2026-11-29, semua sesuai saran)

1. **Pecah dua langkah**: F4-2a Rak (data mulai terkumpul) → F4-2b Penjagaan. Saran 💡: ya.
2. **Rak gudang** (❓ PRD §8): Daftar Rak per cabang, Gudang dihitung cabang, jadi gudang boleh punya rak.
   Saran 💡: ya.
3. **Foto "sangat mirip"**: sidik dihitung di HP saat foto diambil (tanpa menambah pustaka olah gambar ke
   server); foto sama persis tetap diperiksa server. Batas awal ≤ 6 dari 64 bit, bisa diubah di Pengaturan.
   Saran 💡: ya.
4. **Tidak sah untuk laporan tanpa tanda**: boleh diusulkan untuk laporan mana pun (mis. foto jelas tidak
   dirapikan), tidak hanya yang bertanda. Saran 💡: ya.
5. **Siapa mengatur Daftar Rak**: HR/Admin HR/Pemilik/GM mengubah, kepala cabang hanya melihat (sesuai PRD
   §5). Saran 💡: ya — sama dengan Master Judul, supaya kepala cabang tidak mengatur ukuran timnya sendiri.
6. **"Tanpa lokasi" jadi tanda** (bukan ditolak), sesuai keputusan F4-1 §9 no.6. Saran 💡: ya.

## 10. Klaim & alur (sesudah disetujui)

- F4-2a: klaim `apps/hris/modules/tasks/**`, `app/(app)/tasks/**`, `app/(app)/settings/racks/**`,
  `app/api/tasks/**`, `lib/nav.ts`, `modules/access/rules/actions.ts`, `modules/settings/rules/registry.ts`,
  `modules/shared/server/jobs.ts`, `modules/attention/**` + **kunci migrasi `hris`** (0067) lewat
  `docs/claim-f4-2a-racks` ke staging; worktree `feat/hris-f4-2a-racks` dari `origin/dev_hris`.
- F4-2b: klaim yang sama + `components/live-camera.tsx` (sidik dHash) + `modules/notifications/**` (kelompok
  sekali baca) + kunci `hris` (0068); worktree `feat/hris-f4-2b-report-guard`.

## 11. Bukan lingkup

Rapor & pengunci "tertutup sesudah rapor ditetapkan" (F4-3); masa simpan/buang foto (F4-3); layar Kesehatan
Mesin; tanda janggal untuk foto absen atau foto logistik.
