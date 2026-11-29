# WIP

Last updated: 2026-11-29
Owner: repo session state

WIP hanya berisi fokus dan langkah berikutnya. Riwayat rilis ada di `apps/backoffice/CHANGELOG.md`
(dan `apps/hris/CHANGELOG.md`), rincian tiap pekerjaan di spec/plan-nya, dan WIP panjang sebelum
dirapikan 2026-11-14 tersimpan di riwayat Git (`git show 265d0f0f:docs/work/WIP.md`).

## Current Focus

- Backoffice 1.107.140 (**tayang produksi**): **Diskon PO (Rp)** (`feat/po-diskon`, migrasi petshop `0073` `purchase_orders.discount_amount`; permintaan owner 2026-11-25): kolom Diskon rupiah di Buat/Ubah Isi PO dan Cocokkan Harga Faktur; diskon dibagi rata persentasenya ke semua barang — modal turun, hutang supplier proporsional barang bagus yang datang, harga klaim retur supplier ikut; Total PO (dan ambang persetujuan Owner) = sesudah diskon. Staging `ed552d31` (deploy run 45448119448 sukses); uji owner di deployment staging: "sudah aman" (2026-11-25, skenario tidak dirinci); izin rilis owner: "ok push ke main" (2026-11-25).
- Backoffice 1.107.139 (**tayang produksi**): **PO Internal — selisih terima jelas terlihat** (`fix/ibt-selisih-terima-tampil`, tanpa migrasi; keluhan kasir/admin 2026-11-24 "koreksi qty penerima tidak berfungsi", kasus IBT-20261123-0003 Toko Depan — cek DB produksi baca-saja: backend benar (retur otomatis RTN-20261123-0001, stok balik ke Toko Pusat, utang = nilai diterima; 12 kasus sejak pertengahan Okt cocok), yang membingungkan tampilannya): status "Diterima – Ada Selisih", qty terima 0 tampil "0", kolom Selisih + baris diwarnai, Nilai Dikirim/Diterima/Tidak Diterima di POS, kotak keterangan + nomor retur selisih (Back Office: tautan ke nota Bulk Sale). Label di halaman Panduan masih "Diterima Sebagian" (di luar lingkup). Staging `6c2f7f72` (deploy run 45436043172 sukses sesudah `STAGING_BO_AUTH_BRIDGE_UNTIL` diperpanjang ke 2026-12-01 12:00 WIB atas izin owner — batas check-env 7 hari, owner minta 1 bulan); uji owner di deployment staging (IBT-20261026-0002): "ok sudah aman" (2026-11-24, skenario tidak dirinci); izin rilis owner: "jalankan di produksi" (2026-11-24).
- Backoffice 1.107.138 (**tayang produksi**): **Satuan PO Internal divalidasi + Riwayat Satuan + Pemeriksaan Satuan** (`fix/ibt-create-uom-validation`, `feat/uom-change-audit`, tanpa migrasi; permintaan owner 2026-11-19 dari kasus TRX-20261104-2629 — VITACIK tercatat "Box" Rp0 lewat IBT-20261103-0001): PO Internal menolak satuan yang tidak dimiliki produk, form POS memberi peringatan & tanda merah per baris; tambah/ubah/hapus konversi, salin konversi, dan ubah master Satuan Ukur tercatat di Audit Log (grup Satuan Produk) dan tab Riwayat Satuan di detail produk; menu Master Data › Pemeriksaan Satuan (Owner/GM/Manager) mendaftar baris transaksi/PO Internal bersatuan tidak valid (produksi 2026-11-19: 37 baris transaksi, 9 baris IBT). Pemicu di sisi form yang mengirim "Box" untuk VITACIK tidak terbukti; penolakan server kini mencatat log `satuan tidak sesuai master produk`. Staging `9b14b2c0` (deploy run 44469519197 sukses 13:08 WIB); owner: "ok aman" (dikirim sebelum deploy itu selesai) lalu, sesudah diminta uji ulang, "ok rilis" (2026-11-19; skenario tidak dirinci). **Berikutnya (owner):** putuskan koreksi untuk baris di Pemeriksaan Satuan, termasuk TRX-20261104-2629.
- Backoffice 1.107.137 (**tayang produksi**): **Tinjau Modal & Margin — cari, filter, cetak lembar ACC, ubah harga di tab Margin** (`fix/cost-review-search`, tanpa migrasi; permintaan owner 2026-11-17): cari produk & filter cabang/sumber (Harga Jual, Modal), filter jenis harga & kondisi (Margin), tombol Cetak / PDF lembar ACC owner di ketiga tab; tab Margin per barang dengan semua harga jual, bisa disimpan langsung (harga di bawah modal ditolak — jual rugi pakai diskon). Ditambah **Simpan PDF** A4 berhalaman di preview Bulk Sale & keranjang Kasir (`feat/bulk-sale-preview-pdf`). Staging `8a5c4881` (deploy sukses 2026-11-17); uji owner di deployment staging: "saya sudah check dan aman kedua nya" (2026-11-17, skenario tidak dirinci); izin rilis owner: "ok push" (2026-11-17).
- **Fase 3 (fitur pendukung HRIS)** — owner cukup mengetik "lanjutkan fase 3". PRD `hris_planning/PRD/fase_3/`
  (langkah F3-1..F3-5). **F3-1 Antrean Berantai** (spec `specs/2026-11-15-f3-1-antrean-berantai-design.md`,
  `feat/hris-f3-1-queue`, migrasi hris `0058`) terintegrasi ke dev_hris dan staging; **lolos uji owner di staging
  2026-11-15** (deployment `1df61f1b`, run `43661721129`; owner: "saya sudah uji"); ikut rilis HRIS. Catatan
  implementasi: catatan tampil > 90 hari dibuang saat akun menekan OK berikutnya (bukan mesin terjadwal).
  **F3-2 Pengumuman Darurat** (spec `specs/2026-11-15-f3-2-pengumuman-darurat-design.md`, disetujui owner
  2026-11-15; `feat/hris-f3-2-emergency`, migrasi hris `0059`) terintegrasi ke dev_hris dan staging —
  **lolos uji owner di staging 2026-11-15** (deployment `1c87151c`, run `43710630098`; owner: "sudah saya check dan ok"); ikut rilis HRIS. Tes aturan 11 + integrasi DB 7 lulus; typecheck root lulus.
  **F3-3 Papan Perubahan Aturan** (spec `specs/2026-11-15-f3-3-papan-perubahan-aturan-design.md`, disetujui owner
  2026-11-15, dipecah F3-3a/F3-3b). **F3-3a** (`feat/hris-f3-3a-rule-board`, migrasi hris `0060`: papan Berlaku/Riwayat,
  tulis perubahan aturan, persetujuan uang lewat pengajuan `rule_announcement`, ralat/tarik, kartu Beranda + antrean
  RULE) terintegrasi ke dev_hris dan staging — **lolos uji owner di staging 2026-11-16** (deployment `c597c884`, run `43722009105`; owner memilih "F3-3a sudah lolos uji", skenario tidak dirinci); ikut rilis HRIS. Tes aturan 10 +
  integrasi DB 9 lulus; typecheck root lulus. Catatan implementasi: kolom `message` = "Sekarang"; konsep yang sudah
  dikirim untuk disetujui dibatalkan dari Pengajuan Saya (status konsep "Ditolak / dibatalkan").
  **F3-3b Wajib umumkan** (spec §4, `feat/hris-f3-3b-must-announce`, migrasi hris `0061`: langkah Pengumuman saat
  pengaturan `mustAnnounce`/tarif ritase disimpan, tarik ↔ batal nilai, usulan HR membawa konsep, daftar §4.3)
  terintegrasi ke dev_hris dan staging — **lolos uji owner di staging 2026-11-28** ("ok aman", skenario tidak dirinci); ikut rilis HRIS. Tes integrasi DB 6 +
  settings/announcements/trip-wages lulus; typecheck root lulus; klaim/kunci `hris` dilepas. Catatan implementasi di
  spec §4.4. **F3-4 Pindahan Pengingat** — spec konsep `specs/2026-11-28-f3-4-pindahan-pengingat-design.md`
  (dipecah F3-4a kartu→jendela, F3-4b kartu baru dari pengingat lonceng, F3-4c sekali baca + migrasi hris `0062`);
  **disetujui owner 2026-11-28** ("ok saya setuju", 4 keputusan §8 sesuai saran). **F3-4a** (`feat/hris-f3-4a-queue-kinds`,
  tanpa migrasi: `queue.kind` menggabung kartu sejenis jadi satu jendela, 26 jenis baru §3.1 dengan syarat waktu dari modul,
  naik ke Pemilik/GM lewat `liveHolderIds` bila penerima tidak ada/cuti > 2 hari, `logisticsQueueAges`, `useQueueHold` di
  Laporan Pulang/langkah trip driver + Tutup/Bayar slip) terintegrasi ke dev_hris dan staging 2026-11-28 — **lolos uji owner di staging
  2026-11-28** (deployment `3a9b84ea`; owner: "ok sudah aman", skenario tidak dirinci); ikut rilis HRIS. Tes aturan 16 lulus; SQL baru dicoba di DB lokal; typecheck root lulus; klaim dilepas.
  Catatan implementasi: pemegang hak tidak dibedakan per cabang (cukup satu di mana pun); jendela gabungan tanpa kata benda
  (mis. kasbon diperiksa + diputuskan) menjajarkan judul kartunya. **F3-4b** (`feat/hris-f3-4b-new-cards`, tanpa migrasi,
  spec §5: kartu + jendela `payslip-held` slip belum ditutup per periode/minggu dengan siap/tertahan → HR + Pemilik/GM,
  `payslip-unpaid` slip lewat jatuh bayar belum Dibayar → Pemilik/GM, `end-report` Laporan Pulang belum diisi → driver; lonceng
  lama tetap) terintegrasi ke dev_hris dan staging 2026-11-28 — **lolos uji owner di staging 2026-11-28** (deployment `f197fc93`;
  owner: "ok sudah aman", skenario tidak dirinci); ikut rilis HRIS. Tes aturan
  18 lulus; typecheck root lulus; fungsi kartu baru belum dicoba ke DB lokal (Docker mati); klaim dilepas. Catatan implementasi:
  penyelesai penahan slip (HOLD_LABELS) semuanya HR/Pemilik/GM, jadi tidak ada penerima tambahan; kartu tidak membuat kerangka
  slip; mode uji staging membuka jendela tutup periode lalu. **F3-4c** (`feat/hris-f3-4c-once-queue`, migrasi hris `0062`:
  kolom `notifications.popup_acked_at` + penjaga trigger membolehkannya diisi sekali; `ONCE_GROUPS` 15 jenis Tabel C dalam 3
  kelompok Gaji dan potongan / Jadwal / Hak; satu jendela per kelompok sesudah tugas, OK menandai popup + terbaca di lonceng;
  kabar > 7 hari tidak dimunculkan) terintegrasi ke dev_hris dan staging 2026-11-28 — **lolos uji owner di staging 2026-11-28**
  (deployment `1e698b35`; owner: "sesi sebelum nya, sudah ok", skenario tidak dirinci); ikut rilis HRIS. Tes aturan 22 lulus; migrasi + penjaga dicoba dalam transaksi rollback di DB lokal; typecheck root lulus;
  klaim + kunci `hris` dilepas. Kelompok "Kegagalan penting" (cadangan gagal) belum ada sumber kabarnya di kode. **F3-5 Menu Panduan** — spec konsep
  `specs/2026-11-28-f3-5-panduan-design.md` (dipecah F3-5a Pedoman Lapor + migrasi hris `0063`, F3-5b Panduan Karyawan +
  `0064`, F3-5c isi awal panduan dimuat tersembunyi); **disetujui owner 2026-11-28** ("ok", 6 keputusan §8 sesuai saran).
  **F3-5a Pedoman Lapor** (`feat/hris-f3-5a-report-guide`, migrasi hris `0063`: tabel `report_guides` + 24 baris isi awal dari
  `guideLine` lama yang dihapus dari kode, halaman Panduan › Pedoman Lapor + Pengaturan › Ubah Pedoman Lapor, aksi
  `report_guide.manage` Pemilik/GM, baris pedoman di kepala isian pengajuan dibaca dari tabel) terintegrasi ke dev_hris dan
  staging 2026-11-29 — **lolos uji owner di staging 2026-11-29** (deployment `9de2a94c`; owner: "ok", skenario tidak dirinci); ikut rilis HRIS. Tes aturan + integrasi DB 6 lulus (nonaktif tak
  tampil di isian, dobel aktif satu jenis 409, hak, riwayat, urutan); typecheck root lulus; klaim + kunci `hris` dilepas.
  **F3-5b** Panduan Karyawan (`feat/hris-f3-5b-guide-pages`, migrasi hris `0064`: `guide_pages` + `guide_page_versions` berblok tak bisa diubah/dihapus (trigger) + `guide_images`; aksi `guide.manage` dibenihkan HR/Admin HR; menu Panduan › Panduan Karyawan, ubah di `/guides/manage` lewat kartu di Kantor › Pengumuman; Aturan Potongan jadi halaman tetap di daftar, menu terpisah dihapus) terintegrasi ke dev_hris dan staging 2026-11-29 — **lolos uji owner di staging 2026-11-29** (deployment `efa3b417`; owner: "sudah aman dan ok", skenario tidak dirinci); ikut rilis HRIS. Tes aturan + integrasi DB 6 lulus; typecheck root lulus; klaim + kunci `hris` dilepas. Catatan implementasi: halaman baru langsung tampil (bisa disembunyikan); halaman untuk semua jabatan ikut di atas; halaman tetap tidak bisa disembunyikan. **F3-5c** isi awal Panduan (`feat/hris-f3-5c-guide-seed`, tanpa migrasi: 17 halaman draf di `apps/hris/scripts/guide-seed/pages.ts`, skrip `guide-seed.ts` menulis SQL satu transaksi, aman diulang, halaman tersembunyi pembuat "Sistem (isi awal)") terintegrasi ke dev_hris dan staging 2026-11-29; SQL dicoba di DB lokal (17 dimuat, jalan kedua 0, rollback); typecheck root lulus; klaim dilepas. **Lolos uji owner 2026-11-29** (owner: "ok sudah aman", skenario tidak dirinci); ikut rilis HRIS. Agent tidak menjalankan SQL isi awal di `petshop_staging`; produksi: SQL yang sama sebagai langkah rilis HRIS yang disetujui owner. **Fase 3 selesai.**
- **Fase 4 Kinerja (HRIS)** — owner cukup mengetik "lanjutkan fase 4". PRD `hris_planning/PRD/fase_4/`. **F4-1 Tugas** — spec konsep `specs/2026-11-29-f4-1-tugas-design.md` (dipecah F4-1a tugas rutin + Lapor Tugas berfoto + jatah + Kemajuan Tim, migrasi hris `0065`; F4-1b sekali jalan + Periksa Laporan Akhir + pengingat, `0066`); **disetujui owner 2026-11-29** ("ok setuju lanjutkan", 7 keputusan §9 sesuai saran). **F4-1a** Tugas rutin (`feat/hris-f4-1a-tasks`, migrasi hris `0065`: Master Judul berversi, tugas harian/mingguan/per periode per jabatan per cabang, mode individu/tim + PIC, Lapor Tugas berfoto kamera saja 1–4 foto, jarak sebelum→sesudah 5 menit, foto > 2 menit ditolak, batalkan s.d. 23.59, mesin `task-chain-fall` 00.06 WIB + crontab, Kemajuan Tim, kartu Beranda menunggu foto sesudah; fungsi jatah `taskQuota` membaca status hari lewat `taskDayStatuses` baru di modul Kehadiran — sumber kartu Rekap, ikut hari ini; `LiveCamera` pindah ke `components/live-camera.tsx`) terintegrasi ke dev_hris dan staging 2026-11-29 — **lolos uji owner di staging 2026-11-29** (deployment `6e6d5ef3`; owner: "pekerjaan sebelumnya sudah ok", skenario tidak dirinci); ikut rilis HRIS. Tes aturan 15 + integrasi DB 7 lulus; typecheck root, lint, migrations:check, changelog:check lulus; klaim + kunci `hris` dilepas. Catatan implementasi: tambahan di luar klaim awal (kecil): `modules/attendance/server/review.ts` + `index.ts` (`taskDayStatuses`), `infra/apps/cron/crontab`; orang yang jabatannya tidak diabsen QR (mis. Pemilik/GM, driver) tidak punya jatah tugas; pengaturan masa simpan foto belum dibuat (foto tidak dibuang sampai F4-3). **F4-1b** Tugas sekali jalan (`feat/hris-f4-1b-once-tasks`, migrasi hris `0066`: `tasks.kind = ONCE` + `due_date`, sasaran jabatan per cabang atau orang tertentu (`task_target_people`), lapor progres + laporan akhir (`task_reports.stage`), Periksa Laporan Akhir `/tasks/review` (Setuju / Minta revisi, `task_final_reviews`, hak `task.final.review` HR ALL + kepala BRANCH, pembuat tugas selalu boleh, bukan pelapornya), Ubah tenggat berjejak (`task_due_changes`), tab Sekali jalan di Tugas Saya, pengaturan `tasks.final_review_flag_workdays` (3), kegagalan `task-chain-fall` → pemberitahuan Pemilik/GM) terintegrasi ke dev_hris (`40e01778`) dan staging 2026-11-29 — **lolos uji owner di staging 2026-11-29** (deployment `fea8cbe8`; owner: "yang sebelum nya sudah ok", skenario tidak dirinci); ikut rilis HRIS. Tes aturan 17 baru (32 tugas) + integrasi DB 11 lulus; typecheck root, lint, migrations:check, changelog:check lulus; klaim + kunci `hris` dilepas. Catatan implementasi: pengingat (§7) dibuat sebagai kartu antrean yang dihitung saat Beranda dibuka (pola F3-4), **tanpa mesin `task-reminders`**, jadi "sekali per jatah" = jendela sejenis sekali sehari; jam pulang dibaca dari shift terjadwal (`plannedShiftHours` baru di `modules/attendance/server/check.ts`, di luar klaim awal, kecil); "hari kerja terakhir" mingguan/periode = hari terakhir kalender jatah (Minggu / tgl 25) dan sehari sebelumnya, karena jadwal libur ke depan tidak dibaca; "3 hari kerja" menunggu diperiksa = Senin–Sabtu; Terlambat dibandingkan dengan tenggat yang berlaku saat laporan akhir pertama dikirim; tugas tim sekali jalan hanya bersasaran jabatan per cabang; laporan akhir yang sudah diperiksa tidak bisa dibatalkan. **F4-2 Rak & penjagaan** — spec konsep `specs/2026-11-29-f4-2-rak-penjagaan-design.md` (dipecah F4-2a Rak + migrasi hris `0067`, F4-2b tanda janggal & Tidak Sah + `0068`), **disetujui owner 2026-11-29** ("ok", 6 keputusan §9 sesuai saran). **F4-2a** Rak (`feat/hris-f4-2a-racks`, migrasi hris `0067`: `racks` + `rack_versions` berversi (penanggung jawab boleh kosong, jadwal tiap hari kerja / N× seminggu, berlaku mulai tanggal), `rack_reports` + `rack_report_photos` dengan penjaga trigger yang sama dengan laporan tugas, hak `rack.manage` HR/Admin HR + `rack.view` kepala toko/gudang BRANCH, fungsi jatah `rackQuota` (`rules/rack.ts`), Pengaturan › Daftar Rak, Kantor › Tugas › Kerapian Display, bagian Rak saya di Tugas Saya, kartu `rack-no-pic`, gugur rak ikut mesin `task-chain-fall`, pengingat rak di kartu `task-routine-due`) terintegrasi ke dev_hris dan staging 2026-11-29 — **lolos uji owner di staging 2026-11-29** (deployment `d196403f`; owner: "sudah lolos", skenario tidak dirinci); ikut rilis HRIS. Tes aturan 9 baru + integrasi DB 5 baru (tugas 11 tetap lulus); typecheck root, lint, migrations:check, changelog:check lulus; klaim + kunci `hris` dilepas. Catatan implementasi: rute foto `/api/tasks/photos/[fileId]` dipakai juga untuk foto rak; penanggung jawab yang pindah cabang otomatis membuat rak "tanpa penanggung jawab" mulai tanggal pindah; sisa hari kerja untuk pengingat "N× seminggu" dibaca dari shift terjadwal. **F4-2b** Penjagaan (`feat/hris-f4-2b-report-guard`, migrasi hris `0068`: `report_flags` + `report_decisions` hanya bertambah (trigger), kolom `dhash` di foto tugas/rak, fungsi SQL `report_is_invalid` dipakai `taskQuota`/`rackQuota`, hak `task.flag.review` kepala toko/gudang BRANCH + HR ALL dan `task.invalid.set` HR ALL, pengaturan `tasks.flag_lookback_days`/`flag_similar_bits`/`flag_outside_shift_minutes`; tanda dinilai server di transaksi yang membuat laporan Selesai; sidik dHash dihitung kamera HP (`LiveCamera` mengirim 9×8 abu-abu); Kantor › Tugas › Laporan Bertanda, putuskan juga dari daftar laporan Kemajuan Tim/Kerapian Display; kartu `task-flagged` + `task-invalid-proposed`; kabar `task.report_invalid` masuk kelompok sekali baca "Hak saya") terintegrasi ke dev_hris dan staging 2026-11-29 — **lolos uji owner di staging 2026-11-29** (deployment `5f0707cf`; owner: "ok sudah aman", skenario tidak dirinci); ikut rilis HRIS. Tes aturan 14 baru + integrasi DB 4 baru (tugas 11 + rak 5 tetap lulus); typecheck root, migrations:check, changelog:check lulus; klaim + kunci `hris` dilepas. Catatan implementasi: `distanceMeters` diekspor dari pintu modul attendance (di luar klaim, satu baris); orang tanpa shift terjadwal (termasuk jabatan non-QR) selalu bertanda "di luar jam shift" sesuai spec; HR/Pemilik/GM tidak mendapat kartu bertanda (hanya usulan), kepala cabang yang mendapatnya; tes `lib/changelog.test.ts` sudah gagal sebelum langkah ini (kunci tanda Baru `/tasks/review`, `/tasks/racks` bukan menu nav). **F4-3 Rapor** — spec konsep `specs/2026-11-29-f4-3-rapor-design.md` (dipecah F4-3a Rapor Perkiraan + migrasi hris `0069`, F4-3b Tetapkan & koreksi + `0070`), **disetujui owner 2026-11-29** ("ok", 10 keputusan §9 sesuai saran). **F4-3a** Rapor Perkiraan (`feat/hris-f4-3a-report-estimate`, migrasi hris `0069`: `performance_measures` (7 ukuran; Penjualan promo menunggu F4-5), `criteria_groups` + `criteria_items` berlaku mulai periode (jumlah bobot 100 dijaga trigger tertunda, tidak dihapus, nonaktif mulai periode), `sales_targets`, `task_report_marks` (tanda masuk rapor bertanggal; tanda lama jadi baris awal), view `hris.pos_branch_daily_sales` (rumus BO Laba Rugi), hak `performance.self.view` / `performance.report.view` / `performance.criteria.manage`; modul baru `modules/performance` dengan satu fungsi `computeReports`; Saya › Kinerja Saya, Kantor › Rapor + Rapor Seseorang, Pengaturan › Kriteria Rapor (tab Target Omzet, Daftar Ukuran)) terintegrasi ke dev_hris dan staging 2026-11-29 — **lolos uji owner di staging 2026-11-29** (deployment `53c68295`; owner: "yang sebelum nya sudah ok", skenario tidak dirinci); ikut rilis HRIS. Tes aturan 18 + integrasi DB 4 baru lulus (tugas/rak 75 tetap lulus); typecheck, lint, migrations:check, changelog:check lulus; klaim + kunci `hris` dilepas. Catatan implementasi: pengumuman Papan dibuat sebagai **draf** (tautan "Buka draf dan terbitkan") lewat `createDraft` modul announcements, bukan langkah Wajib umumkan F3-3b yang terikat pengaturan/tarif; menu Kinerja Saya tampil untuk semua pemegang hak (tanpa rapor: keterangan kosong); Ketelitian kasir dibaca langsung dari tabel Minus Kas modul Gaji (`cash_shortages` + view shift POS), shift yang belum disalin mesin `cash-shortage-sync` terhitung tanpa selisih sampai tersalin; tes view-vs-BO diganti tes view pada data stub; tes `lib/changelog.test.ts` (kunci Baru `/tasks/review`) masih gagal sejak F4-1b. **F4-3b** Tetapkan & koreksi (`feat/hris-f4-3b-report-finalize`, migrasi hris `0070`: `performance_reports` berversi FINAL/CORRECTED + `performance_report_lines` + `performance_slot_counts` (salinan jatah tugas/rak, satu tabel untuk keduanya) + `performance_corrections` + `task_photo_purges`, semuanya hanya bertambah; fungsi SQL `hris.period_start_of` / `hris.performance_finalized`; hak `performance.finalize` HR ALL; pengaturan `tasks.photo_retention_after_report_days` (60); Kantor › Rapor › **Tetapkan Rapor** (`/performance/finalize`, siap / bertanda / tidak bisa, tombol ditahan), Tetapkan satu dari Rapor Seseorang, pilihan Versi, **Catatan Koreksi** (`/performance/[id]/correct`, 3 langkah, Tidak sah boleh diubah dari sana), Kinerja Saya/Rapor membaca salinan, Tidak sah terkunci sesudah ditetapkan, kabar `performance.finalized`/`performance.corrected` di kelompok sekali baca "Hak saya", kartu `performance-unfinalized` mulai 07.00 tgl 29, mesin `task-photo-purge` 03.00 WIB + crontab, foto terbuang tampil "Foto sudah dibuang"; titik sambung `onReportFinalized` kosong untuk F4-4/F4-5) terintegrasi ke dev_hris dan staging 2026-11-29 — **lolos uji owner di staging 2026-11-29** (deployment `dbfb53f6`; owner: "saya sudah test yang sebelum nya", skenario tidak dirinci); ikut rilis HRIS. Tes aturan 8 baru + integrasi DB 3 baru (F4-3a 4 + penjagaan 4 tetap lulus); typecheck root, migrations:check, changelog:check lulus; klaim + kunci `hris` dilepas. Catatan implementasi: **mode uji staging** (penanda sama dengan mode uji tutup slip) membuka Tetapkan untuk **periode berjalan** juga, karena kriteria pertama paling awal periode berjalan sehingga periode lalu tidak punya rapor; rapor bertanda juga bila ada hari "belum ditentukan"; rapor HR (jabatan pemegang `performance.finalize`) hanya ditetapkan Pemilik/GM; tulisan "rapor periode ini sudah ditetapkan" di Kemajuan Tim/Kerapian Display **belum dibuat** (layar itu tetap hidup); Catatan Koreksi ditolak bila hitungan sekarang tidak lagi menghasilkan rapor. **F4-4 Bonus Terukur** — spec konsep `specs/2026-11-29-f4-4-bonus-terukur-design.md` (dipecah F4-4a aturan + perkiraan, migrasi hris `0071`; F4-4b resmi saat Tetapkan + tab Bonus Terukur di Persetujuan Bonus + koreksi, `0072`), **disetujui owner 2026-11-29** ("ok", 8 keputusan §9 sesuai saran). **F4-4a** Aturan + perkiraan (`feat/hris-f4-4a-measured-bonus-rules`, migrasi hris `0071`: `measured_bonus_rules` (berhenti mulai tanggal, sekali) + `measured_bonus_rule_versions` berversi tanggal berlaku (angka dari Daftar Angka di `rules/measured-bonus.ts`, pembanding, batas, rentang hari/periode/berturut-turut, nominal, sumber dana wajib, jabatan + cabang penerima tanpa Pemilik/GM), trigger tolak hapus/ubah isi versi, hak `measured_bonus.view` (HR ALL) + `measured_bonus.manage` (ownerOnly); Pengaturan › Kinerja › tab **Bonus Terukur** (`/settings/performance/bonus`, 5 bagian, peringatan jabatan tanpa Kriteria Rapor, draf Papan `affectsMoney`), aturan baru/naik paling cepat besok, merugikan/berhenti paling cepat 7 hari; kartu **Bonus Terukur — perkiraan** di Kinerja Saya + Rapor Seseorang (dihitung saat layar dibuka, `estimateBonuses`)) terintegrasi ke dev_hris (`a62d4773`) dan staging 2026-11-29 — **lolos uji owner di staging 2026-11-29** (deployment `4fbda124`; owner: "ok sudah ok", skenario tidak dirinci; langkah "besoknya" kartu perkiraan belum tentu dicoba); ikut rilis HRIS. Tes aturan 18 baru + integrasi DB 1 baru (F4-3 tetap lulus, 52 tes modul performance); typecheck root, lint, migrations:check, changelog:check lulus; klaim + kunci `hris` dilepas. Catatan implementasi: berhenti disimpan di `measured_bonus_rules.stopped_from` (bukan per versi); "menit telat hari itu" = 0 bila ≤ toleransi atau dimaafkan; ukuran persen hanya terbaca bila ukuran itu ada di kriteria rapor jabatan orang itu; hitungan berturut-turut belum punya riwayat resmi sampai F4-4b (perkiraan mulai dari periode ini); `cashierShifts`/`placementDays` di `compute.ts` diekspor, `CashierShift.closedOn` ditambah. **F4-4b** Resmi + Persetujuan + koreksi (`feat/hris-f4-4b-measured-bonus-award`, migrasi hris `0072`: `measured_bonus_results` + `measured_bonus_result_days` hanya bertambah (hasil lama hanya diberi `superseded_by`), `bonus_entries.kind` + `MEASURED` dengan `measured_rule_id`/`measured_result_id`; `onReportFinalized(tx, items, actor)` menulis hasil dari penilaian yang dihitung sebelum transaksi (`prepareMeasured`), pintu tulis Gaji `recordMeasuredBonus` (satu-satunya penulis MEASURED, aturan murni `planMeasured` untuk tiga jalur koreksi + nominal berubah), Persetujuan Bonus › tab **Bonus Terukur** (Sahkan semua di aturan ini / satu, Tolak/Batalkan; Dana Disiplin dicek `disciplineFundProblem`), Rapor › **Hasil Penilaian Bonus Terukur** (`/performance/bonus-results`), Kinerja Saya / Rapor Seseorang membaca hasil resmi + status Buku Bonus, berturut-turut memakai riwayat resmi, catatan di Catatan Koreksi) terintegrasi ke dev_hris (`10c8d2b6`) dan staging 2026-11-29 — **tayang staging, menunggu uji owner** spec §8 F4-4b. Tes aturan 9 baru + integrasi DB 1 baru (performance + bonus + funds 243 tes lulus); typecheck root, migrations:check, changelog:check lulus; lint file yang diubah bersih (lint penuh gagal karena error lama di `payroll/ui/other-deduction-form.tsx`, bukan dari langkah ini); klaim + kunci `hris` dilepas. Catatan implementasi: bukti angka + rincian hari di tab Bonus Terukur diisi halaman dari modul Kinerja (`measuredEvidence`) supaya modul Gaji tidak membaca tabel Kinerja; susulan/koreksi masuk periode berjalan (tanggal hari koreksi); orang di luar daftar gaji bulanan → Ditahan, GM/Pemilik tanpa baris; pemberitahuan ke orangnya saat disahkan dan saat koreksi mengubah bonusnya (penetapan pertama tidak memberi kabar bonus terpisah); tes integrasi slip memuat baris MEASURED belum ditambah (slip membaca semua baris Disahkan tanpa memandang jenis).
  Catatan: `dev_hris` belum menarik rilis BO 1.107.135–136 dari `main` (merge memberi konflik journal migrasi
  petshop + `apps/backoffice/lib/new-features.ts`); selesaikan terpisah sebelum rilis HRIS.
- ⚠️ Jangan commit dengan `git -c core.autocrlf=false` di Windows: 2026-11-15 itu menyimpan 1591 file sebagai CRLF
  di staging (dipulihkan 9dd6b94a). Sesudah commit, cek `git show --stat HEAD`.
- **Fase 2 Keuangan & Susunan Web — fitur selesai dibangun.** Owner cukup mengetik "lanjutkan fase 2"
  (bisa dari komputer lain; sumbernya dokumen ini). Status per langkah F2-1 s.d. F2-7b ada di tabel
  [PRD Fase 2 README](../hris_planning/PRD/fase_2/README.md#status-langkah-2026-11-14); semua spec sudah
  disetujui owner dan semua pertanyaan PRD sudah dijawab di spec. Bagian Back Office sudah produksi
  (1.107.118–1.107.136); bagian HRIS, Logistik, Finance, dan Gateway lolos uji di staging dan menunggu
  rilis HRIS.
- **Keputusan owner 2026-11-14 soal HRIS ke produksi:** tanpa uji banding dengan sistem lama (slip
  memakai format HRIS baru, sistem lama tidak dibahas), tanpa runbook hari pindah, tanpa jadwal tetap —
  dikerjakan bertahap. Rilis `dev_hris` → `main`, cutover akun pusat, muat data karyawan, isi
  gaji/jadwal/QR, dan hari pindah **ditunda sampai owner memutuskan**. Finance, Gateway, dan web
  Logistik **ikut ke produksi** saat rilis HRIS. Domain produksi sudah ada (wildcard DNS
  `*.hammielion.com` → VPS), tinggal situs Caddy saat rilis.
- **Uji pulihkan backup** `petshop_20261114_224306.sql.gz` ke DB sementara (bukan staging) berhasil
  2026-11-14: 0 galat, jumlah baris & total transaksi sama; DB sementara dihapus. Celah: backup hanya DB
  (foto upload/HRIS tidak ikut) dan hanya disimpan di VPS yang sama.
- HRIS Fase 1 (L0–L8) dan Logistik penuh (LT1–LT5 + 6 perbaikan, backlog
  [`2026-11-08-perbaikan-logistik-hris.md`](backlog/2026-11-08-perbaikan-logistik-hris.md) — antrean
  selesai) lolos uji owner di staging; belum produksi.

## Lolos uji owner 2026-11-28

Owner menjawab daftar uji (skenario tidak dirinci):
- **F2-6f Tutup Bulan + Koreksi bulan lalu** (spec `specs/2026-11-12-f2-6f-tutup-bulan-design.md`): "aman";
  ikut rilis HRIS. Menutup bulan baru sungguhan baru bisa dicoba **mulai 1 Desember 2026** — belum tercakup
  jawaban ini. BO-nya (`0070`/`0071`) sudah produksi 1.107.136 dalam keadaan tidak aktif.
- **Kelola Kategori Pengeluaran Kasir + Biaya Rutin nominal berubah** (`feat/expense-category-manage`,
  migrasi petshop `0072`, **tayang produksi 1.107.136**): "aman".
- **F3-3b Wajib umumkan** (`feat/hris-f3-3b-must-announce`, migrasi hris `0061`): "ok aman"; ikut rilis HRIS.
- **Alamat halaman HRIS/Logistik/Finance ke bahasa Inggris** (`feat/english-routes`): "aman"; ikut rilis HRIS.
- **Backoffice 1.107.141 Detail PO Total Diterima** (`feat/po-received-total`, tayang produksi): owner "fitur yang tadi
  menunggu saya test, sudah aman" (2026-11-28, sesudah dijelaskan ulang; dibaca sebagai fitur ini — satu-satunya
  yang tersisa di daftar tunggu hari itu; skenario tidak dirinci).

## Menunggu uji owner

- Rilis lama **tayang produksi — menunggu uji owner**: 1.107.113 (Grooming Ditahan + shortcut langkah
  Pengiriman) dan 1.107.106 (rincian Minus Kasir per cabang). HRIS L2a (komponen & kerangka tampilan,
  `/komponen`) tercatat menunggu uji owner di staging.

## Next Actions

- **Owner (data produksi):** saldo awal 7 Tempat Uang (ditunda, owner tidak di kantor); Bebaskan Hutang
  PO-20261110-0006 & PO-20261111-0007 (Rumah Petshop); Biaya Rutin listrik/air per
  cabang (butuh nominal); cocokkan satu hari nyata setoran dua toko (F2-3); baca Pratinjau Utang Lama
  sebelum menekan Jalankan pelunasan susulan (Owner sendiri, bukan agent).
- **Staging:** `STAGING_BO_AUTH_BRIDGE_UNTIL` berlaku s.d. **2026-12-01 12:00 WIB**; sesudahnya deploy
  staging gagal sampai dikosongkan/diperpanjang atas izin owner.
- **Sebelum rilis HRIS ke produksi** (saat owner memutuskan): cutover akun pusat mengikuti
  `docs/ops/auth-pusat.md` (persetujuan owner terpisah; masa stabil 30 hari dari cutover);
  `CASH_SHORTAGE_FROM`, `BONUS_FROM`, `PAYSLIP_FROM` diganti ke periode gaji HRIS pertama (spec L4c/L4d/L4e
  §11); muat data karyawan (L2g, Excel sumber di tangan owner); situs Caddy produksi untuk
  `app.`/`finance.`/`logistik.`/`hris.hammielion.com`.
- **Tugas teknis untuk developer owner** (backup foto + salinan luar server, proteksi GitHub, pengerasan
  server, persiapan produksi HRIS, utang teknis): [`backlog/2026-11-14-tugas-dev.md`](backlog/2026-11-14-tugas-dev.md).
- Usulan agent yang ditunda owner ("nanti saja", 2026-11-14): panduan pengguna Fase 2 (Setor Tunai, Hitung Kas,
  Tutup Bulan, Tempat Uang, Biaya Rutin, Aset, Halaman Awal).
- Pemindahan role DB produksi (order-web lalu backoffice) dikerjakan terpisah setelah persetujuan owner.
- Sebelum melanjutkan fitur produk, periksa papan klaim terbaru dan backlog tunda owner; jangan mengambil
  status lama sebagai klaim aktif.

## Open Decisions

- Cutover akun pusat: login ulang sekali atau jembatan token lama, kebijakan fallback, umur sesi BO
  setelah JWT habis, dan sesi lain saat perubahan password normal. Domain sudah diputuskan di spec
  F2-7a/F2-7b; PIN hanya BO/POS serta HRIS idle 30 hari sudah diputuskan.
- Kembalikan Modal: pilihan "hanya barang yang modalnya naik" belum diputuskan owner (sekarang
  "kembalikan semua").
- Proteksi GitHub dan penguncian gerbang CI/deploy belum dikonfigurasi/diverifikasi.

## Deferred / Parked

- Promo P5 (grooming gratis makanan pilihan) belum dimulai; `docs/work/backlog/2026-10-12-promo-otomatis.md`.
- Terima Barang Tahap 2 (barang gratis, diskon nota/per item/bertingkat, bonus di luar PO) perlu spec.
- Rekonsiliasi stok/batch lama dan tindak lanjut hitung fisik: `docs/work/backlog/2026-10-03-hasil-rekonsiliasi-stok.md`.
- Keputusan tunda/bahas owner: `docs/work/backlog/2026-10-11-daftar-tunda-owner.md`. Jangan mengangkat
  kembali hal yang sengaja ditunda sebelum owner membukanya.
- Validasi cetak pada perangkat asli, konfigurasi OTP sungguhan/WAHA, dan pemeriksaan data produk oleh
  admin masih memerlukan pihak terkait; cek ulang status sebelum bertindak.
- Temuan Juli (seed permission/RBAC, integrasi kas pelunasan, audit pembayaran supplier, polish portal)
  belum diaudit ulang; rujukan `docs/work/plans/2026-07-13-rbac-manual-role-matrix-verification.md`.
- Tes `unloading-pay` "lebih bayar: terima pengembalian" di `dev_hris` gagal karena tanggal tes dipatok
  2026-11-07 vs `now()` DB; belum diperbaiki.

## Source Of Truth

- Aturan development: `AGENTS.md`; entry point Claude: `CLAUDE.md`; referensi teknis: `docs/agents/project-reference.md`.
- Klaim/kunci/peta domain: `docs/agents/claims.md` dari staging terbaru.
- Dokumen kerja: `docs/work/README.md`, `docs/work/{specs,plans,backlog}/`.
- PRD: Fase 1 `docs/hris_planning/PRD/fase_1/README.md`, Fase 2 `docs/hris_planning/PRD/fase_2/README.md`.
- Perubahan produk: `apps/backoffice/CHANGELOG.md` + `changelog.d/`, `apps/hris/CHANGELOG.md` + `changelog.d/`.
- Glosarium: `docs/glosarium-bisnis.md`; staging: `infra/staging/README.md`; perawatan server & akun pusat: `docs/ops/`.

## Notes For New Session

- Rujukan HRIS/Finance/Gateway di WIP ini adalah konteks lintas branch: buka dari `origin/dev_hris`/
  `origin/staging` bila file belum ada pada checkout `main`.
- `docs/progress-tracker.md` dan `docs/outstanding-bo-tasks.md` bertanda BASI; `_bmad-output/` lokal saja.
- Koreksi `docs/koreksi-ibt-20261006-0004.sql` sudah dijalankan 2026-10-08; jangan diulang. Status koreksi
  shift 344 harus diperiksa sebelum tindakan produksi.
- Pelunasan piutang bukan pendapatan baru di Laba Rugi; penjualan kredit sudah diakui saat transaksi.
- Cek Vercel di PR rilis selalu gagal (preview lama, bukan jalur produksi); yang wajib: verifikasi + db-migrations.
