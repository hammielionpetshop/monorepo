# F4-5 Penjualan Promo: Produk & Target, Tarif, Lapor dari Nota POS, Pemeriksaan, Capaian, Bonus per Pcs — rancangan

Status: **disetujui owner 2026-11-29** ("ok", 10 keputusan §9 sesuai saran). F4-5a mulai dikoding.

Sumber: PRD Fase 4 `04-penjualan-promo.md` (seluruhnya), `00-ringkasan-fase-4.md` §6, §9; v3 KIN-19 s.d. 26,
KIN-65 s.d. 71, GAJ-26, 28, 46, 50; spec Kinerja v3 §3.3 (KIN-L13 s.d. L19).
Dibangun di atas F4-3 (`computeReports`, ukuran `PROMO` yang masih "menunggu F4-5", Tetapkan Rapor), F4-4b
(titik sambung `onReportFinalized`, pola pintu tulis `recordMeasuredBonus`, tab di Persetujuan Bonus) dan Buku
Bonus L4d, kode `origin/staging` 2aae9d8e.

## 0. Pembagian F4-5

| Langkah | Isi | Migrasi | Bagian |
|---|---|---|---|
| **F4-5a** | **Produk promo sampai diperiksa**: Produk Promo (produk POS, cabang + target, jabatan pelapor, berlaku per periode), Isi Tarif (Pemilik/GM, draf Papan), **Lapor Penjualan Promo** dari HP dengan **memilih nota POS**, Laporan Promo Saya + Batalkan, tanda tidak cocok nota, **tab Promo** di Persetujuan Bonus (Setujui / Koreksi jumlah / Tolak), Capaian per Cabang (sementara) | hris `0073` | §2–§6 |
| **F4-5b** | **Uang**: **Pastikan Capaian Promo** per cabang per periode (sebelum Tetapkan Rapor), baris **Bonus Promo** lahir Disahkan ke Buku Bonus (pcs × tarif, × 50% bila telat), laporan susulan langsung ke slip berikutnya, ukuran rapor **Penjualan promo** menyala, kartu perkiraan dua tarif di Kinerja Saya | hris `0074` | §7–§8 |

F4-5a didahulukan supaya owner bisa membuat satu produk promo contoh dan pramuniaga langsung melapor dari HP;
uang baru lahir di F4-5b. Keduanya web HRIS (alur `dev_hris`), masing-masing dengan fragment changelog HRIS +
tanda Baru.

## 1. Keadaan sekarang (kode `origin/staging` 2aae9d8e)

- **POS di database yang sama**: `petshop.transactions` (`trx_number` unik, `branch_id`, `status`
  COMPLETED / VOIDED / PENDING_VOID, `created_at`) dan `transaction_items` (`product_id`, `uom_id`, `qty`,
  `is_removed`); retur di `return_items` (`transaction_item_id`, `qty`); satuan besar di
  `product_uom_conversions.ratio` (1 satuan besar = ratio × satuan dasar). HRIS sudah punya view `hris.pos_products`
  (barang aktif/nonaktif), `hris.pos_product_units`, `hris.kasir_branches` (cabang HRIS ↔ cabang POS).
- **Promo diskon POS** (`petshop.promos` + `promo_conditions` / `promo_rewards`) terpisah dan tidak disentuh (PRD §6).
- **Rapor**: ukuran `PROMO` sudah ada di Daftar Ukuran berstatus **WAITING** ("Menyala di langkah F4-5"); `combine`
  sudah membuang ukuran kosong dari bobot.
- **Buku Bonus**: `bonus_entries.kind` GROOMING / DELIVERY / TYPED / MEASURED; status, `origin_key` anti-dobel,
  slip periode terkunci → periode berikutnya, tagihan luar slip — mekanisme L4d. Persetujuan Bonus punya tab per jenis
  (tab `measured` dari F4-4b).
- **Tetapkan Rapor** (F4-3b): siap / bertanda / tidak bisa, mode uji staging boleh periode berjalan.

## 2. Produk promo (F4-5a, KIN-19, 65)

- **Produk dipilih dari daftar produk POS** (`hris.pos_products`, cari nama / SKU), tidak diketik. Produk POS yang
  dinonaktifkan tetap tampil di promo yang sudah berjalan.
- **Satu produk promo** = satu produk POS. Isinya **berlaku per periode gaji** (26–25):
  - cabang + **target pcs per cabang** (satu atau beberapa cabang toko);
  - **jabatan yang boleh melapor** (pilihan; kosong = semua jabatan yang punya hak lapor, §5);
  - **dua tarif per pcs**: target cabang **tercapai** / **belum tercapai** (Rp bulat, tarif belum ≤ tarif tercapai).
- **"Pcs" = satuan dasar produk** di POS. Nota bersatuan besar dihitung `qty × ratio` (mis. 1 Box isi 12 = 12 pcs).
  Layar menulis satuan dasarnya ("pcs", "sak", …) apa adanya.
- **HR** (`promo.manage`) membuat produk, cabang, target, jabatan; **Pemilik/GM** (`promo.rate.set`, ownerOnly)
  mengisi tarif. Tanpa tarif berstatus **Menunggu tarif** dan **belum bisa dilapori**.
- **Kapan berlaku**: produk baru paling cepat **periode berjalan**; mengubah target / cabang / jabatan / tarif dan
  **Nonaktifkan** berlaku **periode berikutnya** (KIN-19). Tidak ada hapus; tiap perubahan = versi baru bertanggal
  periode + alasan.
- **Isi Tarif** membuat **draf Papan** (pola F4-3a, `affectsMoney`) bersasaran jabatan pelapor di cabang-cabang itu.
- 💡 Layar menulis **"Sedang dipromo di POS"** bila produk itu termasuk syarat/hadiah promo diskon POS yang aktif pada
  periode itu (PRD §6, hanya keterangan).

## 3. Data F4-5a (migrasi hris `0073`)

Semua hanya bertambah (trigger tolak hapus/ubah isi), kecuali status laporan yang hanya maju lewat keputusan.

- **`promo_products`**: `id`, `pos_product_id`, `name` (salinan nama saat dibuat), `created_by`, `created_at`.
- **`promo_product_versions`**: `promo_product_id`, `from_period` (tanggal 26), `active` (false = nonaktif mulai
  periode ini), `position_ids` (kosong = semua), `reason`, `by`, `at`; unik (`promo_product_id`, `from_period`).
  **`promo_version_targets`**: `version_id`, `branch_id`, `target_pcs` (> 0). Versi periode P = `from_period` terbesar ≤ P.
- **`promo_rate_versions`**: `promo_product_id`, `from_period`, `rate_met`, `rate_unmet`, `announcement_id`, `reason`,
  `by`, `at`. Tarif periode P = `from_period` terbesar ≤ P; tanpa baris = Menunggu tarif.
- **`promo_sales_reports`**: `id`, `employee_id`, `promo_product_id`, `branch_id` + `position_id` (penempatan pelapor
  pada tanggal nota), `receipt_on` (tanggal nota), `period_start` (periode tanggal nota), `pos_transaction_id`
  (kosong bila nota diketik dan tidak ditemukan), `receipt_no` (nomor nota, huruf besar tanpa spasi), `qty_claimed`,
  `late` (lewat batas 3 hari), `photo_file_id` (pilihan), `submitted_at`, `status` PENDING / APPROVED / REJECTED /
  CANCELLED, `cancelled_at`. **Unik (`receipt_no`, `promo_product_id`) selama tidak Ditolak/Dibatalkan** (penjaga
  dobel semua pelapor, KIN-23, 68).
- **`promo_report_decisions`**: `report_id`, `decision` APPROVE / CORRECT / REJECT, `qty_approved` (CORRECT: ≠
  `qty_claimed`, ≥ 0; APPROVE: = klaim), `reason` (wajib untuk CORRECT / REJECT, ≥ 10 huruf), `flags` jsonb (tanda saat
  diputuskan), `by`, `at`; satu keputusan per laporan (keputusan final, §9 no.8). Klaim awal tetap di laporan.
- **Pengaturan bertanggal** (registry pengaturan HRIS): `promo.report_days` = 3, `promo.late_cut_percent` = 50,
  `promo.review_flag_workdays` = 3.
- **View baru** `hris.pos_receipt_lines`: per baris nota POS: `transaction_id`, `trx_number`, `kasir_branch_id`,
  `sale_on` (tanggal WIB), `status`, `product_id`, `qty_base` (`qty × ratio`, baris `is_removed` = 0) dan `returned_base`
  (jumlah retur yang tidak dibatalkan, satuan dasar). View `hris.pos_active_discount_promos` (produk + periode aktif)
  untuk keterangan "Sedang dipromo di POS".
- **Hak**: `promo.manage` (HR ALL; Pemilik/GM dari full_access), `promo.rate.set` (ownerOnly), `promo.view` (kepala
  toko/gudang BRANCH, baca), `promo.report` (SELF: semua jabatan **kecuali Finance**; produk yang bisa dipilih tetap
  disaring jabatan + cabang, §5), `promo.review` (HR ALL; Pemilik/GM). **Finance tidak diberi apa pun** (KIN-25).

## 4. Batas lapor (KIN-21, 67)

| Lapor pada | Hasil |
|---|---|
| s.d. **23.59 hari ke-3** sesudah tanggal nota (nota 14 → s.d. 17 23.59) | biasa |
| sesudahnya, s.d. **tanggal 25 periode berikutnya** sesudah periode tanggal nota | diterima, bertanda **Telat**: bonus dipotong 50% |
| lewat itu | **ditolak**: "Nota 20 Oktober sudah terlalu lama (paling lambat 25 Desember)." |

- Tanggal nota tidak boleh setelah hari ini. Angka 3 hari dan 50% dibaca dari pengaturan yang berlaku pada **tanggal
  lapor**.
- Nota periode lalu masuk produk **yang berlaku pada tanggal nota** (KIN-22); bonusnya lewat jalur susulan (§7).

## 5. Lapor Penjualan Promo (F4-5a, KIN-L16, KIN-66, 68; PRD §4)

**Produk yang bisa dipilih** = produk promo yang **bertarif**, berlaku pada **tanggal nota**, di **cabang penempatan
pelapor pada tanggal itu** (riwayat penempatan, GAJ-28), dan jabatannya pada tanggal itu termasuk jabatan pelapor.

Langkah (HP):
1. **Tanggal nota** (bawaan hari ini) → daftar produk promo yang bisa dipilih.
2. **Pilih nota** (PRD §4: foto tidak wajib): daftar nota POS cabang itu pada tanggal itu **yang memuat produk promo
   itu** (nomor, jam, jumlah pcs di nota), terbaru di atas, bisa dicari nomornya; nota yang sudah dilapori untuk produk
   itu tampil abu-abu "sudah dilaporkan". **Nota tidak ada di daftar** → boleh mengetik nomornya (mis. nota belum
   tersinkron), laporan bertanda.
3. **Jumlah pcs** (bawaan = pcs di nota dikurangi retur), **foto struk** pilihan (kamera atau galeri).
4. **Periksa**: "2 pcs Royal Canin 2 kg, nota TRX-20261114-0123 tanggal 14 November. Perkiraan bonus Rp10.000 bila
   target cabang tercapai, Rp5.000 bila belum." Bila telat: "Lewat 3 hari: bonus dipotong 50%." → **Kirim**.

**Tanda untuk pemeriksa** (KIN-68; tidak menolak otomatis, dihitung ulang saat kartu dibuka dan disalin ke keputusan):

| Tanda | Kapan |
|---|---|
| Nota tidak ditemukan | nomor tidak ada di POS |
| Nota cabang lain / tanggal lain | cabang POS atau tanggal nota tidak sama dengan isian |
| Produk tidak ada di nota | nota ada, produknya tidak |
| Jumlah melebihi nota | klaim > pcs di nota − retur |
| Nota dibatalkan | status nota VOIDED / PENDING_VOID |
| Pelapor bukan di cabang itu hari itu | tidak ada absen / jadwal di cabang itu tanggal nota (penempatan tetap cocok) |

**Laporan Promo Saya** (KIN-L17): daftar tanggal nota, produk, jumlah (dan koreksinya), status, alasan tolak, Telat,
perkiraan / nominal bonus (F4-5b); **Batalkan** untuk yang belum diperiksa (nota + produk itu bisa dilapor ulang).

## 6. Pemeriksaan (F4-5a, KIN-24, 25, 69; KIN-L18)

- **Gaji › Persetujuan Bonus › tab Promo** (`promo.review`): kartu per laporan: pelapor, cabang, produk, jumlah, tanggal
  + nomor nota, isi nota POS (baris produk itu, jumlah, retur), foto bila ada, tanda (§5) + laporan lain dengan nota
  yang sama (produk lain). Tombol **Setujui**, **Koreksi jumlah** (jumlah baru + alasan), **Tolak** (alasan); tombol
  **Berikutnya**. Saring periode, cabang, bertanda.
- Tidak untuk laporannya sendiri (KIN-49). Pelapor diberi tahu keputusan + alasannya (kabar sekali baca "Hak saya").
- **Kartu antrean** `promo-review-waiting`: laporan menunggu > 3 hari kerja (Senin–Sabtu, pola F4-1b) untuk pemegang
  `promo.review`; `promo-no-rate`: produk Menunggu tarif untuk Pemilik/GM.
- **Capaian per Cabang** (KIN-L19, tab di Penjualan Promo): per cabang per produk: target, disetujui, menunggu,
  persen, "tarif yang akan berlaku" (sementara sampai dipastikan, F4-5b).

## 7. Pastikan capaian & Bonus Promo (F4-5b, migrasi hris `0074`, KIN-20, 26, 70, 71; PM3)

- **Tercapai** per cabang per produk per periode = jumlah pcs **disetujui** (setelah koreksi) dari laporan yang tanggal
  notanya di periode itu, semua pelapor di cabang itu, **≥ target** cabang.
- **Pastikan Capaian Promo** (§9 no.4): bagian baru di atas layar **Tetapkan Rapor** (`performance.finalize`), per
  periode per cabang: target, disetujui, tercapai/belum, tarif. Tombol **Pastikan** per cabang (atau semua yang siap):
  - boleh mulai **07.00 tanggal 29** (sesudah batas 3 hari laporan nota tgl 25; mode uji staging: periode berjalan);
  - **ditahan** bila cabang itu masih punya laporan **Menunggu** bernota di periode itu ("3 laporan belum diperiksa");
  - menyimpan **`promo_achievements`** (hanya bertambah, unik per produk + cabang + periode): target, pcs disetujui,
    `met`, tarif yang dipakai, `by`, `at` — **tidak berubah sesudahnya** (KIN-70).
  - Rapor orang di cabang yang punya produk promo **tidak bisa ditetapkan** sebelum capaian cabangnya dipastikan
    ("Capaian promo cabang Raja belum dipastikan").
- **Buku Bonus** (`bonus_entries.kind` + **`PROMO`**, kolom `promo_report_id`): saat Pastikan, **satu baris per laporan
  disetujui** di cabang + produk itu: `base_amount` = pcs disetujui, nominal = pcs × tarif tercapai / belum, × (100 −
  50)% bila Telat (dibulatkan ke bawah ke rupiah), status **APPROVED (lahir disahkan)**, `fund` = Uang kantor,
  `occurred_on` = tanggal 25 periode itu, `origin_key` = `PROMO:<laporan>`. Ditulis lewat pintu tulis baru
  **`recordPromoBonus(tx, …)`** di modul Gaji (satu-satunya penulis kind PROMO). Penerima di luar daftar penerima bonus
  Gaji → **Ditahan**, GM/Pemilik tanpa baris (pola F4-4b). Pcs disetujui 0 → tanpa baris.
- **Laporan disetujui sesudah dipastikan** (susulan, KIN-22, 71): barisnya langsung ditulis saat disetujui, memakai
  capaian yang sudah dipastikan, masuk **slip periode berjalan** (atau berikutnya bila terkunci), keterangan "periode
  asal 26 Okt–25 Nov". Susulan **tidak mengubah** tercapai.
- Pelapor diberi tahu saat baris bonusnya lahir ("Bonus promo Royal Canin 2 kg: 2 pcs, Rp10.000").

### Rapor & perkiraan (F4-5b)

- Ukuran **Penjualan promo** menyala (status `ACTIVE`): persen = rata-rata per produk dari min(100, pcs disetujui cabang
  ÷ target) untuk cabang **tempat paling lama** orang itu (KIN-58); cabang tanpa produk promo periode itu = belum ada
  data. Perkiraan memakai pcs disetujui sejauh ini; salinan rapor memakai capaian yang dipastikan.
- **Kinerja Saya** kartu **Penjualan Promo**: kemajuan cabang ("Cabang Raja 140 dari 200 pcs"), pcs disetujui saya,
  **perkiraan dua tarif** sebelum dipastikan ("Rp70.000 bila tercapai, Rp35.000 bila belum"), nominal resmi sesudahnya.
- Finance hanya melihat total bonus di uraian slip (sudah begitu di L4e; jenis Promo tampil sebagai satu jumlah).

## 8. Tes & uji owner

**Tes aturan (vitest, wajib KIN-50)**: batas 3 hari s.d. 23.59 & potongan 50% (pembulatan), batas akhir periode
berikutnya ditolak dengan kalimat tanggal, nota masa depan ditolak, produk yang bisa dipilih (tanggal nota, cabang +
jabatan pada tanggal itu, bertarif, nonaktif mulai periode), versi berlaku per periode, pcs satuan besar × ratio, retur
mengurangi pcs nota, enam tanda §5, nota + produk unik (Ditolak/Dibatalkan membebaskan), Koreksi jumlah menyimpan klaim
awal, pemeriksa bukan pelapor. F4-5b: tercapai ≥ target per cabang per produk, dipastikan tidak berubah oleh susulan,
satu baris Buku Bonus per laporan disetujui (Pastikan dua kali tidak dobel), susulan ke periode berjalan, Pastikan
ditahan bila ada laporan menunggu, ukuran rapor rata-rata per produk dibatasi 100.

**Tes integrasi DB**: trigger tolak hapus/ubah versi, tarif, laporan, keputusan, capaian; indeks unik nota + produk;
view nota POS (satuan besar, retur, nota batal) pada data stub; Pastikan menulis baris PROMO Disahkan dan slip periode
itu memuatnya.

**Uji owner (staging)**:
- **F4-5a**: akun HR: Kantor › Kinerja › Penjualan Promo → **Produk baru**: satu produk POS, cabang Raja target 10 pcs,
  jabatan Pramuniaga + Kasir, mulai periode berjalan → status Menunggu tarif; akun Pemilik/GM: **Isi tarif** Rp5.000 /
  Rp2.500 → draf Papan. Buat satu nota POS berisi produk itu di cabang Raja. Akun pramuniaga Raja di HP: Kerja Harian ›
  Laporan Promo → tanggal hari ini → pilih nota → jumlah → Kirim; lapor nota yang sama lagi → abu-abu "sudah
  dilaporkan"; ketik nomor nota asal-asalan → bertanda "Nota tidak ditemukan"; Batalkan satu. Akun HR: Gaji ›
  Persetujuan Bonus › tab Promo → Setujui satu, Koreksi jumlah satu, Tolak satu → pramuniaga melihat alasannya.
- **F4-5b** (mode uji staging): Kantor › Rapor › Tetapkan Rapor → bagian Capaian Promo: cabang Raja ditahan selama ada
  laporan menunggu → periksa semua → **Pastikan** → Buku Bonus berisi baris Promo Disahkan per laporan; setujui laporan
  susulan sesudahnya → baris langsung lahir dengan keterangan periode asal, capaian tetap; Kinerja Saya pramuniaga →
  kartu Penjualan Promo.

## 9. Keputusan owner (disetujui 2026-11-29, semua sesuai saran)

1. **Pecah dua langkah**: F4-5a produk + tarif + lapor + periksa → F4-5b pastikan capaian + Buku Bonus + rapor.
   Saran 💡: ya.
2. **Pelapor memilih nota dari daftar nota POS** cabangnya pada tanggal itu (jumlah terisi dari nota); nomor boleh
   diketik bila notanya tidak ada di daftar, laporan bertanda. Foto struk pilihan, boleh dari galeri. Saran 💡: ya.
3. **"Pcs" = satuan dasar produk**; nota bersatuan besar dihitung isi satuan dasarnya, retur mengurangi. Saran 💡: ya.
4. **Capaian dipastikan per cabang lewat tombol Pastikan** di layar Tetapkan Rapor (mulai tgl 29, ditahan selama ada
   laporan menunggu), dan rapor orang di cabang berpromo menunggu capaian dipastikan — bukan diam-diam saat rapor
   pertama ditetapkan, karena capaian milik cabang, rapor milik orang. Saran 💡: ya.
5. **Pemeriksa = HR, Pemilik, GM** (`promo.review`), tidak untuk laporannya sendiri; kepala toko hanya melihat.
   Saran 💡: ya. Alternatif: kepala toko ikut memeriksa laporan cabangnya.
6. **Yang boleh melapor**: semua jabatan kecuali Finance mendapat hak dasar, lalu disaring jabatan pelapor tiap produk
   (kosong = semua). Saran 💡: ya.
7. **Bonus promo lahir Disahkan** (tanpa pengesahan kedua), karena tiap laporan sudah diperiksa satu per satu; dari
   **Uang kantor**. Saran 💡: ya. Bila ingin dari Dana Disiplin atau dipilih per produk, sebutkan.
8. **Keputusan pemeriksa final**: sesudah Setujui/Koreksi/Tolak tidak dibuka lagi; salah setuju dibetulkan lewat
   **Koreksi Bonus** di Buku Bonus yang sudah ada (GAJ-50). Retur sesudah disetujui tidak otomatis memotong bonus.
   Saran 💡: ya.
9. **Tanda "Pelapor bukan di cabang itu hari itu"** dibaca dari absen/jadwal hari itu, hanya tanda (pelapor tetap boleh
   melapor sesuai penempatannya). Saran 💡: ya.
10. **Batas berlaku**: produk baru paling cepat periode berjalan; ubah target/cabang/jabatan/tarif dan nonaktif mulai
    periode berikutnya (KIN-19). Saran 💡: ya.

Data yang **diisi owner saat menyiapkan tayang** (tidak ditanyakan sekarang): daftar produk promo, cabang, target, dan
tarifnya.

## 10. Klaim & alur (sesudah disetujui)

- F4-5a: klaim modul baru `apps/hris/modules/promo/**`, `app/(app)/performance/promo/**`, `app/(app)/promo-reports/**`,
  `app/(app)/bonuses/approvals/**` (tab Promo), `modules/payroll/ui/**` (tab), `lib/nav.ts`, `lib/new-features.ts`,
  `modules/access/rules/actions.ts`, `modules/attention/**`, `modules/notifications/**`, registry pengaturan,
  `packages/hris-db/src/schema/promo.ts` + `index.ts` + **kunci migrasi `hris`** (0073) lewat
  `docs/claim-f4-5a-promo-reports` ke staging; worktree `feat/hris-f4-5a-promo-reports` dari `origin/dev_hris`. Baca saja:
  employees (penempatan), attendance, announcements, POS (view).
- F4-5b: klaim yang sama + `modules/performance/**` (ukuran PROMO, Tetapkan Rapor), `modules/payroll/server/**` (pintu
  tulis `promo-bonus.ts`), `packages/hris-db/src/schema/payroll.ts` + kunci `hris` (0074); worktree
  `feat/hris-f4-5b-promo-bonus`.

## 11. Bukan lingkup

Promo diskon POS (tetap di backoffice); bonus "persen dari harga" (KIN-20); grooming (jalurnya sendiri, GAJ-61);
membuka ulang keputusan pemeriksa; potongan otomatis karena retur sesudah disetujui; Penjualan promo sebagai angka
syarat Bonus Terukur (bisa ditambah kemudian ke Daftar Angka F4-4); layar Kesehatan Mesin; Catatan Rapat (F4-6).
