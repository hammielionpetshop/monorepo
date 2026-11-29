# F4-4 Bonus Terukur: Aturan, Perkiraan, Penilaian saat Tetapkan, Persetujuan, Koreksi — rancangan

Status: **disetujui owner 2026-11-29** ("ok", 8 keputusan §9 sesuai saran). F4-4a mulai dikoding.

Sumber: PRD Fase 4 `03-bonus-terukur.md` (seluruhnya), `00-ringkasan-fase-4.md` §6, §9; v3 KIN-13 s.d. 18,
KIN-59 s.d. 64, GAJ-24 s.d. 29, 34, 50, 83, 90; spec Kinerja v3 §3.2 (KIN-L10 s.d. L12).
Dibangun di atas F4-3 (`computeReports`, Tetapkan + titik sambung `onReportFinalized`, Catatan Koreksi) dan
Buku Bonus L4d (`bonus_entries`, sumber dana, Persetujuan Bonus), kode `origin/staging` dbfb53f6.

## 0. Pembagian F4-4

| Langkah | Isi | Migrasi | Bagian |
|---|---|---|---|
| **F4-4a** | **Aturan + perkiraan**: Daftar Angka yang bisa jadi syarat, Aturan Bonus Terukur berversi (Pemilik/GM, sumber dana wajib, draf Papan), fungsi penilai murni, **perkiraan** di Kinerja Saya dan Rapor Seseorang | hris `0071` | §2–§5 |
| **F4-4b** | **Resmi**: dinilai saat rapor Ditetapkan, hasil + rincian hari disimpan, baris **Bonus Terukur** masuk Buku Bonus (Menunggu), tab **Bonus Terukur** di Persetujuan Bonus (sahkan per aturan per periode, Dana Disiplin dicek), tab **Hasil Penilaian** di Rapor, tiga jalur koreksi lewat Catatan Koreksi | hris `0072` | §6–§7 |

F4-4a didahulukan supaya owner bisa menulis aturan contoh dan langsung melihat "sejauh ini 18 dari 20 hari
terpenuhi — perkiraan Rp180.000" dari data periode berjalan. F4-4b bisa dicoba di staging lewat **mode uji**
Tetapkan F4-3b (periode berjalan boleh ditetapkan). Keduanya web HRIS (alur `dev_hris`), masing-masing
dengan fragment changelog HRIS + tanda Baru.

## 1. Keadaan sekarang (kode `origin/staging` dbfb53f6)

- **Buku Bonus** (`bonus_entries`, L4d): `kind` GROOMING / DELIVERY / TYPED, status HELD → PENDING → APPROVED
  (lalu IN_SLIP / FORFEITED / PAID_OUTSIDE), REJECTED / CANCELLED beralasan, `fund` OFFICE / DISCIPLINE_FUND,
  `origin_key` unik selama tidak Dibatalkan (pencegah dobel), `flag = CORRECTION` boleh bernominal minus,
  pemutus bukan penerimanya. Slip mengambil baris **APPROVED** yang `period_start`-nya periode slip; periode
  terkunci → "masuk slip periode berikutnya"; slip terakhir sudah Dibayar → tagihan bayar di luar slip
  (`syncOffSlipClaimsQuietly`). Hak `bonus.approve` (HR, tidak untuk diri sendiri), `bonus.approve_free`
  (Pemilik/GM saja).
- **Sumber dana**: `disciplineFundProblem(tx, amount)` menolak bila Tersedia Dana Disiplin kurang (dipakai Bonus Bebas).
- **Rapor** (F4-3): `computeReports` mengumpulkan angka mentah per orang per periode dari Kehadiran (`payFacts`,
  per hari), Minus Kas (`cash_shortages` per shift), Tugas/Rak (`taskQuota`/`rackQuota`), omzet POS; Tetapkan
  menyimpan salinan (`performance_reports` + `_lines`) dan memanggil `onReportFinalized(tx, reportIds)` yang
  masih kosong; Catatan Koreksi membuat versi baru `CORRECTED` (memanggil titik sambung yang sama).
- **Papan**: draf pengumuman lewat `createDraft` (pola F4-3a).

## 2. Daftar Angka (yang boleh jadi syarat, KIN-52, 59)

Aturan tidak memilih "ukuran" bebas, tetapi satu **angka** dari daftar tetap di kode (`rules/measured-bonus.ts`),
masing-masing dengan rentang yang cocok. Semua angka diambil dari **fungsi ukuran rapor yang sama**
(`computeReports` + rincian harinya), tidak dihitung kedua kali (KIN-02).

| Angka | Rentang | Satuan | Hari/periode yang punya data | Contoh owner |
|---|---|---|---|---|
| **Selisih kasir hari itu** (lebih + kurang, nilai mutlak, bagian orang itu) | per hari | Rp | hari ia ikut menutup shift | "selisih satu hari ≤ Rp5.000 → Rp10.000/hari" |
| **Menit telat hari itu** | per hari | menit | hari ia hadir | — |
| **Jumlah selisih kasir periode** (lebih + kurang, nilai mutlak) | per periode / berturut-turut | Rp | ia menutup ≥ 1 shift | "jumlah selisih sebulan ≤ Rp20.000 → Rp100.000" |
| **Hari telat** | per periode / berturut-turut | hari | ada hari hadir | "sebulan tanpa telat → Rp100.000" |
| **Izin + sakit + alpha** | per periode / berturut-turut | hari | jabatan diabsen QR | "3 periode berturut-turut tanpa izin & sakit" |
| **Alpha** | per periode / berturut-turut | hari | jabatan diabsen QR | — |
| **Persen tiap ukuran rapor** (Kehadiran, Tepat waktu, Tugas rutin, Kerapian display, Ketelitian kasir, Target omzet) | per periode / berturut-turut | % | sama dengan "belum ada data" rapor | "Kerapian display ≥ 95% → Rp50.000" |

- **Selisih kasir**: bagian orang itu dari `cash_shortages` (pembagian yang sama dengan slip); **Ditiadakan** = 0;
  **Tak wajar** tidak dihitung (hari yang hanya punya shift tak wajar = tanpa data); **dalam toleransi** dihitung
  angka aslinya, karena batas aturan sudah menjadi toleransinya (§9 no.3).
- **Menit telat**: telat yang **dimaafkan lewat penjelasan** = 0 (sama dengan rapor dan slip).
- **Izin + sakit**: izin biasa & mendadak, sakit bersurat & tanpa surat, alpha. **Cuti dan izin duka tidak dihitung**
  (§9 no.4).
- Penjualan promo menyusul F4-5. Kehilangan barang tidak pernah jadi angka (KIN-17). Nilai keseluruhan rapor
  bukan angka syarat (rapor tidak membawa uang, KIN-06).

## 3. Data F4-4a (migrasi hris `0071`)

Tidak ada hapus (trigger), hanya versi baru / berhenti mulai tanggal.

- **`measured_bonus_rules`**: `id`, `name` ("Kasir teliti harian"), `created_by`, `created_at`.
- **`measured_bonus_rule_versions`**: `rule_id`, `metric_code`, `comparator` (`LTE`/`LT`/`EQ`/`GTE`),
  `threshold` (bilangan; persen boleh satu angka di belakang koma), `span` (`DAY`/`PERIOD`/`STREAK`),
  `streak_periods` (2–12, hanya STREAK), `amount` (Rp bulat > 0, per hari terpenuhi / per periode / per pencapaian),
  `fund` (`OFFICE`/`DISCIPLINE_FUND`, **wajib**), `position_ids` (≥ 1, bukan jabatan GM/Pemilik), `branch_id`
  (kosong = semua cabang), `from_date`, `stopped_from` (kosong = jalan), `reason`, `announcement_id`, `by`, `at`.
  Versi yang berlaku pada tanggal D = `from_date` terbesar ≤ D dan belum berhenti. Pemeriksa server + trigger:
  rentang cocok dengan angka (§2), STREAK wajib `streak_periods`, sumber dana terisi.
- Hak baru: `measured_bonus.manage` (buat/ubah/hentikan aturan, **ownerOnly**, dibenihkan Pemilik/GM, KIN-48, 59);
  `measured_bonus.view` (lihat aturan & hasil: HR ALL, Pemilik/GM). Kepala toko/gudang dan Finance tidak diberi.

### Kapan perubahan aturan boleh berlaku (PRI-29, 35, spec v3 §3.2)

| Perubahan | Paling cepat |
|---|---|
| Aturan baru, nominal naik, syarat dilonggarkan | **besok** |
| Nominal turun, syarat diperketat, aturan dihentikan, penerima dikurangi | **7 hari** lagi |

Untuk rentang **per periode / berturut-turut**, versi yang dipakai adalah versi yang berlaku pada **tanggal 25**
(akhir periode); untuk **per hari**, versi hari itu (WAJ-04). Tiap simpan membuat **draf Papan** bersasaran
jabatan + cabang penerima (pola F4-3a, tautan "Buka draf dan terbitkan").

## 4. Penilai (satu fungsi murni, KIN-60, 61)

`evaluateRule(version, person, periodFacts, history)` di `rules/measured-bonus.ts` (dites), dipanggil server
`evaluateMeasuredBonuses(employeeIds, periodStart, today)`:

1. **Per hari** (KIN-60): untuk tiap hari di periode yang **punya data** angka itu bagi orang itu, dan pada hari itu
   jabatan + cabangnya (riwayat penempatan **hari itu**, GAJ-28) termasuk penerima versi hari itu → terpenuhi bila
   lolos pembanding. Hari tanpa data tidak gagal, tidak terpenuhi. Hasil = banyak hari terpenuhi × nominal hari itu
   (nominal bisa beda antar hari bila versi berganti di tengah periode), plus daftar hari (tanggal, angka, lolos/tidak).
   Berlaku juga untuk periode tidak penuh (KIN-11d).
2. **Per periode**: hanya bila periode dijalani **penuh** (tanda "periode tidak penuh" rapor) dan jabatan + cabang
   **tempat paling lama** (sama dengan rapor, KIN-58) termasuk penerima. Angka tanpa data → "belum ada data", tidak
   terpenuhi.
3. **Berturut-turut** (KIN-61): periode ini terpenuhi (seperti per periode) + baca hasil resmi periode-periode
   sebelumnya untuk **aturan yang sama** (orang boleh pindah cabang/jabatan selama tempat barunya termasuk
   penerima aturan itu): hitungan = 1 + hitungan periode lalu bila periode lalu terpenuhi dan belum menghasilkan
   bonus; periode tidak penuh, tidak terpenuhi, atau tidak termasuk penerima → mulai dari 0. Bonus saat hitungan
   mencapai N, lalu **mulai dari nol** (bonus di periode ke-3, ke-6, ke-9 …). Periode sebelum aturan berlaku tidak
   ikut dihitung.
4. **GM tidak pernah, Pemilik tidak menerima Bonus Terukur** (GAJ-83); pintu tulis Gaji tetap menolaknya.
5. **Siapa dinilai**: orang yang **punya rapor** periode itu (F4-3 §4). Layar aturan memperingatkan bila jabatan +
   cabang penerima belum punya Kriteria Rapor: "Orang di jabatan ini tidak akan dinilai sampai punya kriteria rapor"
   (§9 no.2).

**Perkiraan** (F4-4a, KIN-16): dihitung saat layar dibuka, tidak disimpan (sama dengan keputusan F4-3 §9 no.7).
Untuk berturut-turut, perkiraan memakai hasil resmi periode lalu + periode berjalan sejauh ini.

## 5. Layar F4-4a

| Layar | Menu | Siapa | Isi |
|---|---|---|---|
| **Aturan Bonus Terukur** (KIN-L10) | Pengaturan › Kinerja › Bonus Terukur | `measured_bonus.view` lihat; `.manage` ubah | PC. Tabel: nama, kalimat aturan ("Selisih kasir hari itu ≤ Rp5.000 → Rp10.000 per hari"), penerima, sumber dana, berlaku mulai, terjadwal, berhenti mulai. Tombol **Aturan baru**, **Ubah**, **Hentikan mulai**, **Riwayat**. |
| **Aturan Bonus Baru / Ubah** (KIN-L11, 5 langkah) | dari L10 | `measured_bonus.manage` | 1 nama + angka (daftar §2) → rentang yang cocok saja; 2 pembanding + batas + (berturut-turut) N periode; 3 nominal + **sumber dana** (Tersedia Dana Disiplin tampil); 4 penerima jabatan (tanpa GM/Pemilik) + cabang, peringatan "belum punya kriteria rapor"; 5 berlaku mulai (paling cepat besok / 7 hari menurut §3) + alasan ≥ 15 huruf + draf Papan → periksa kalimat aturan, tombol ditahan 3 detik. |
| **Kinerja Saya** (tambahan) | Saya › Kinerja Saya | pemilik rapor | Kartu **Bonus Terukur — perkiraan**: per aturan yang berlaku baginya: kalimat aturan, "Sejauh ini 18 dari 20 hari terpenuhi — perkiraan Rp180.000" / "Belum terpenuhi: 2 hari telat (syarat 0)" / "Berturut-turut: periode ke-2 dari 3". Tanpa aturan: kartu tidak tampil. |
| **Rapor Seseorang** (tambahan) | Kantor › Kinerja › Rapor | `performance.report.view` + `measured_bonus.view` | Bagian yang sama versi kantor, dengan rincian hari. Kepala cabang tidak melihat nominal. |

## 6. Resmi saat Tetapkan (F4-4b, migrasi hris `0072`, KIN-16, 62, 64)

- **`onReportFinalized(tx, reportIds)`** diisi: untuk tiap rapor yang ditetapkan, nilai semua aturan yang berlaku
  bagi orang itu di periode itu **dari salinan rapor dan data saat itu**, dalam transaksi Tetapkan yang sama.
- **`measured_bonus_results`** (hanya bertambah): `rule_id`, `version_id` (versi tanggal 25 / versi terakhir yang
  dipakai), `employee_id`, `period_start`, `report_id`, `met`, `days_met` (per hari), `streak_count`, `awarded`
  (bonus lahir), `amount`, `evidence` jsonb (angka + kalimat), `superseded_by` (hasil koreksi). Unik (aturan, orang,
  periode, report_id). **`measured_bonus_result_days`**: `result_id`, `day`, `value`, `met`, `version_id`.
- **Buku Bonus**: `bonus_entries.kind` ditambah **`MEASURED`** + kolom `measured_rule_id`, `measured_result_id`.
  Satu baris per aturan per orang per periode bila `awarded` dan `amount > 0`: status **PENDING (Menunggu)**,
  `fund` dari aturan, `base_amount` = banyak hari / 1 pencapaian, `occurred_on` = tanggal 25 periode itu,
  `origin_key` = `MEASURED:<rule>:<orang>:<periode>` (kunci sama → tidak dobel). Ditulis lewat pintu tulis baru
  `recordMeasuredBonus(tx, …)` di modul Gaji (satu-satunya penulis kind MEASURED); nominal dihitung pintu tulis
  dari versi aturan (WAJ-04). Penerima di luar jabatan penerima bonus Gaji → **Ditahan** seperti jenis lain.
- **Persetujuan Bonus › tab Bonus Terukur** (KIN-64): per periode, dikelompokkan **per aturan**: orang, angka bukti,
  rincian hari, nominal; **Sahkan semua di aturan ini** atau sahkan/tolak satu, alasan wajib untuk tolak. Hak
  `bonus.approve` (HR; tidak untuk dirinya sendiri; §9 no.6). Sumber **Dana Disiplin**: jumlah yang disahkan dicek
  `disciplineFundProblem` dalam transaksi berkunci — kurang → ditolak seluruhnya dengan sisa saldo. Disahkan →
  masuk slip periode itu (atau berikutnya bila sudah terkunci, tagihan luar slip bila sudah Dibayar — mekanisme L4d
  yang ada). Orangnya diberi tahu ("Bonus Terukur 'Kasir teliti harian' disahkan: 18 hari, Rp180.000").
- **Rapor › tab Hasil Penilaian** (KIN-L12): per periode per aturan: dinilai, terpenuhi, bonus lahir, jumlah Rp,
  status di Buku Bonus; klik → rincian orang + hari. `measured_bonus.view`.
- Kinerja Saya dan Rapor Seseorang membaca **hasil resmi** sesudah ditetapkan ("Ditetapkan: 18 hari terpenuhi,
  Rp180.000 — Menunggu pengesahan / Disahkan / Masuk slip").
- Kartu antrean Persetujuan Bonus yang sudah ada ikut menghitung baris MEASURED yang Menunggu.

## 7. Koreksi (F4-4b, KIN-10, 63, GAJ-90)

Catatan Koreksi rapor (F4-3b) memanggil titik sambung yang sama → aturan dinilai ulang → hasil baru menggantikan
hasil lama (`superseded_by`). Perbandingan per aturan per orang:

| Lama → baru | Baris lama belum disahkan (Menunggu/Ditahan) | Disahkan, slip belum ditutup | Sudah masuk slip tertutup / dibayar di luar slip |
|---|---|---|---|
| **tidak → terpenuhi** | — | — | baris baru **bonus susulan** (Menunggu, slip berikutnya, keterangan "periode asal …") |
| **terpenuhi → tidak** | **Ditolak** otomatis, alasan = catatan koreksi | **Dibatalkan**, alasan = catatan koreksi | baris **koreksi bonus** minus (`flag = CORRECTION`, Disahkan, slip berikutnya) |
| **nominal berubah** (mis. 18 → 20 hari) | baris lama Ditolak + baris baru Menunggu | baris lama Dibatalkan + baris baru Menunggu | baris selisih: plus = susulan Menunggu, minus = koreksi bonus |

- Koreksi minus Dana Disiplin tidak dicek saldo (mengembalikan uang ke dana). Orangnya diberi tahu perubahan bonusnya.
- **Berturut-turut**: koreksi periode lama tidak menilai ulang periode-periode sesudahnya otomatis; layar koreksi
  menulis "periode sesudahnya memakai hitungan lama — koreksi juga bila perlu" (§9 no.7).
- Hasil yang dibuat koreksi berlaku untuk hitungan berturut-turut periode berikutnya.

## 8. Tes & uji owner

**Tes aturan (vitest, wajib KIN-50)**: per hari — hari tanpa data tidak gagal/terpenuhi, penerima dari jabatan +
cabang hari itu, versi berganti di tengah periode, Ditiadakan = 0, tak wajar keluar, telat dimaafkan = 0; per
periode — periode tidak penuh tidak dinilai, tempat paling lama, "belum ada data" tidak terpenuhi; berturut-turut —
3 periode → bonus, periode ke-4 mulai dari nol (bonus lagi di ke-6), periode tidak penuh memutus, pindah ke tempat
yang termasuk penerima tidak memutus, pindah ke tempat di luar penerima memutus; pembanding ≤ < = ≥ dan nilai mutlak
selisih; rentang tidak cocok dengan angka ditolak; GM/Pemilik bukan penerima; kapan berlaku besok vs 7 hari.
F4-4b: kunci anti-dobel (Tetapkan dua kali / koreksi tidak membuat baris kedua), Dana Disiplin kurang ditolak,
tiga jalur koreksi + nominal berubah.

**Tes integrasi DB**: trigger tolak hapus/ubah aturan, versi, hasil, rincian hari; Tetapkan menulis baris MEASURED
Menunggu; sahkan → slip periode itu memuatnya.

**Uji owner (staging)**:
- **F4-4a**: Pengaturan › Kinerja › Bonus Terukur → **Aturan baru** "Sebulan tanpa telat": Hari telat = 0, per
  periode, Rp100.000, Uang kantor, Kasir semua cabang, mulai besok (coba hari ini → ditolak). Aturan kedua "Kasir
  teliti harian": selisih kasir hari itu ≤ Rp5.000, per hari, Rp10.000, Dana Disiplin. Coba pilih GM sebagai
  penerima → tidak ada. Besoknya: akun kasir › Kinerja Saya → kartu perkiraan dengan hari terpenuhi; Rapor
  Seseorang → rincian hari. Turunkan nominal → paling cepat 7 hari.
- **F4-4b** (mode uji staging): Tetapkan rapor kasir itu → Rapor › Hasil Penilaian; Gaji › Persetujuan Bonus › tab
  Bonus Terukur → Sahkan semua di aturan ini; Dana Disiplin dikecilkan dulu → pengesahan ditolak. Catatan Koreksi
  yang membuat syarat tidak lagi terpenuhi → baris Dibatalkan; Buku Bonus menampilkan riwayatnya.

## 9. Keputusan owner (disetujui 2026-11-29, semua sesuai saran)

1. **Pecah dua langkah**: F4-4a aturan + perkiraan → F4-4b resmi + persetujuan + koreksi. Saran 💡: ya.
2. **Yang dinilai hanya orang yang punya rapor** (jabatan + cabangnya punya Kriteria Rapor), karena penilaian resmi
   lahir saat rapor ditetapkan. Layar aturan memperingatkan bila penerimanya belum punya kriteria. Saran 💡: ya.
3. **Selisih kasir "dalam toleransi"** dihitung angka aslinya untuk Bonus Terukur (batas aturan = toleransinya);
   Ditiadakan = 0; Tak wajar tidak dihitung. Saran 💡: ya. (Rapor tetap menganggap toleransi = tanpa selisih.)
4. **"Tanpa izin & sakit"** = izin biasa + izin mendadak + sakit (bersurat maupun tidak) + alpha; **cuti dan izin
   duka tidak dihitung**. Saran 💡: ya. Bila sakit bersurat dokter juga tidak mau dihitung, sebutkan.
5. **Perkiraan dihitung saat layar dibuka** (tanpa mesin malam), sama dengan rapor. Saran 💡: ya.
6. **Pengesahan Bonus Terukur oleh HR** (`bonus.approve`, sama dengan grooming), bukan hanya Pemilik/GM — karena
   aturannya sudah ditulis Pemilik/GM dan dinilai mesin. Saran 💡: ya. Alternatif: hanya Pemilik/GM seperti Bonus Bebas.
7. **Koreksi periode lama tidak menilai ulang hitungan berturut-turut periode sesudahnya otomatis** (dikoreksi
   manual bila perlu), supaya satu koreksi tidak diam-diam mengubah bonus banyak periode. Saran 💡: ya.
8. **Batas berlaku perubahan**: aturan baru / nominal naik paling cepat besok; nominal turun / syarat diperketat /
   dihentikan paling cepat 7 hari (spec v3 §3.2). Saran 💡: ya.

Data yang **diisi owner saat menyiapkan tayang** (tidak ditanyakan sekarang): daftar aturan Bonus Terukur, angka
batas, nominal, dan sumber dananya.

## 10. Klaim & alur (sesudah disetujui)

- F4-4a: klaim `apps/hris/modules/performance/**`, `app/(app)/settings/performance/**`, `app/(app)/my-performance/**`,
  `app/(app)/performance/**`, `lib/nav.ts`, `lib/new-features.ts`, `modules/access/rules/actions.ts`,
  `packages/hris-db/src/schema/performance.ts` + `index.ts` + **kunci migrasi `hris`** (0071) lewat
  `docs/claim-f4-4a-measured-bonus-rules` ke staging; worktree `feat/hris-f4-4a-measured-bonus-rules` dari
  `origin/dev_hris`. Baca saja: attendance, payroll, employees, announcements.
- F4-4b: klaim yang sama + `modules/payroll/server/bonus.ts` + pintu tulis baru `measured-bonus.ts`,
  `modules/payroll/ui/**` (tab Persetujuan Bonus), `packages/hris-db/src/schema/payroll.ts`, `modules/attention/**`,
  `modules/notifications/**` + kunci `hris` (0072); worktree `feat/hris-f4-4b-measured-bonus-award`.

## 11. Bukan lingkup

Angka Penjualan promo (F4-5); Bonus Kinerja bertingkat, Ranking Disiplin, Tabungan Loyalitas (KIN-18, ditunda);
mesin malam perkiraan; layar Kesehatan Mesin; aturan per nama orang; nilai keseluruhan rapor sebagai syarat;
penilaian ulang otomatis berantai periode sesudahnya.
