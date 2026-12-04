# Settlement per Laci (multi-kasir satu toko)

Tanggal: 2026-12-04 · Status: disetujui owner 2026-12-04; dikerjakan satu tahap per sesi · Migrasi petshop (Tahap 0 & 1)

## Masalah

Satu cabang hanya boleh punya satu shift `OPEN`, jadi satu angka uang fisik per cabang
(`shifts.total_closing_cash_real`). Toko yang punya dua komputer dan dua laci (Toko Pusat)
menghitung dua laci sebagai satu. Bila ada minus, Laporan Minus Kasir (Backoffice) dan Kurang
Kas (HRIS) membaginya proporsional ke semua kasir sehari itu, tanpa tahu laci mana yang
kurang. Pelunasan piutang tunai dari Backoffice juga masuk ke "shift terbuka cabang" tanpa
pilihan laci.

## Keputusan owner (2026-12-04, tiga putaran)

1. Estafet shift 1 → 2 tidak diubah (settle → cetak → Serah Terima → shift berikutnya), hanya
   berlaku per laci.
2. Pengaturan per toko **Jumlah laci: 1 / 2**. Bila 2, nama bawaan **Laci Retail** dan
   **Laci Reseller**, nama bisa diganti. Jumlah laci hanya bisa diubah saat semua laci toko itu
   tertutup.
3. Kasir memilih laci saat mulai shift (buka laci + isi modal). Akun berikutnya yang login
   ditanya mau gabung laci mana yang sudah terbuka, atau buka laci lain yang masih tertutup
   (kasir telat). Kasir yang gabung: uangnya milik laci itu, nama kasir tetap tercatat per nota.
4. Pindah laci harus logout dulu (tidak ada dua sesi sekaligus).
5. Tiap laci settle sendiri dan setor ke Finance sendiri.
6. Minus **tetap dibagi proporsional** menurut porsi UANG TUNAI yang diterima tiap kasir (bukan
   jumlah nota) — sama seperti sekarang, hanya kini per laci (satu laci = satu shift).
   Alasan owner: kasir utama yang menyerahkan laci ke kasir pembantu menanggung risikonya.
7. Pelunasan piutang dan penjualan grosir (bulk sale) dari Backoffice masuk laci yang ditentukan
   pengaturan toko ("uang dari Backoffice masuk Laci ..."), bawaan Laci Reseller.
8. Kasir di Laci Retail yang memakai harga Reseller/Grosir cukup diberi **peringatan**, tidak
   diblokir.
9. Tahap 0 boleh dikerjakan lebih dulu: klarifikasi minus. Sudah ada di HRIS: (a) ditanggung
   kasir (Kurang Kas → potong gaji), (b) murni kerugian toko (Keberatan Potongan disetujui).
   Yang dibuat: (c) **pengeluaran tak tercatat** bisa ditambahkan ke shift yang sudah tutup,
   minus dihitung ulang, HRIS ikut menyesuaikan.

## Tahap 0 — Pengeluaran Susulan (klarifikasi minus jenis c)

**Ide:** kasir lupa mencatat pengeluaran (mis. beli galon, bayar parkir) sehingga laci tampak
minus. Pengeluaran itu boleh dicatat belakangan, dengan bukti dan persetujuan; minus shift
itu lalu berkurang otomatis di Backoffice dan HRIS.

Alur:
1. Di Backoffice › Riwayat Shift › detail shift yang sudah tutup: tombol **Ajukan Pengeluaran
   Susulan** (kategori, jumlah, kasir pelaku, keterangan wajib, foto bukti opsional).
2. Pengajuan menunggu persetujuan **Owner/GM** (popup wajib pilih: Setujui / Tolak beralasan).
   Selama menunggu, angka minus belum berubah.
3. Disetujui → pengeluaran masuk ke `shift_expenses` shift itu bertanda susulan; kas sistem
   shift (`total_closing_cash_expected`) berkurang sejumlah itu; selisih tutup shift dihitung
   ulang. Angka asli saat settle disimpan di kolom tersendiri (tidak hilang), perubahan dicatat
   di Audit Log.
4. Laporan Minus Kasir membaca angka baru. HRIS Kurang Kas menyesuaikan pada sinkron berikutnya:
   baris yang belum disahkan ikut berubah; baris yang sudah **disahkan** tidak ditimpa, hanya
   diberi catatan "Angka POS berubah ..." (perilaku HRIS yang sudah ada) untuk ditinjau HR.
5. Pengeluaran susulan yang sudah disetujui tidak bisa dihapus/diubah; salah = dibatalkan
   beralasan oleh Owner/GM (kas sistem kembali seperti semula).

Batasan:
- Hanya shift POS yang sudah tutup (CLOSED / FORCE_CLOSED). Shift masih OPEN tetap memakai
  Pengeluaran Kasir biasa.
- Uang setoran tidak berubah (setoran memakai hitungan fisik kasir), jadi data Finance aman.

Data (migrasi petshop `0078`):
- Tabel baru `shift_late_expenses`: `shift_id`, `cashier_id`, `category_id`/`category_custom`,
  `amount`, `note`, `proof_image`, `status` (PENDING | APPROVED | REJECTED | CANCELLED),
  `requested_by/at`, `decided_by/at`, `decision_reason`, `shift_expense_id` (baris di
  `shift_expenses` yang dibuat saat disetujui), `cancelled_by/at`, `cancel_reason`.
- `shift_expenses.late_expense_id` (nullable) penanda baris susulan.
- `shifts.settled_cash_expected` (nullable): salinan kas sistem saat settle, diisi saat
  susulan pertama disetujui (data lama tidak perlu diisi ulang).
- Hak baru `shift.late_expense.request` (Finance, Kepala Toko, Admin) dan keputusan dibatasi
  peran OWNER/GM.

## Tahap 1 — Pengaturan laci & shift menempel ke laci

Data (migrasi petshop `0079`):
- Laci = baris `money_places` jenis `DRAWER` (sudah ada, satu per cabang). Indeks unik
  `uq_money_places_drawer_branch` diganti unik per (cabang, `drawer_slot`); kolom baru
  `drawer_slot` (1 | 2). Laci yang sudah ada = slot 1. Laci kedua dibuat saat toko diubah ke
  2 laci; tidak pernah dihapus, hanya nonaktif saat toko kembali ke 1 laci.
- `branches.drawer_count` (1 | 2, bawaan 1) dan `branches.backoffice_drawer_slot` (bawaan 2
  bila 2 laci).
- `shifts.money_place_id` → laci. Shift lama diisi laci slot 1 cabangnya. Indeks unik baru:
  satu shift OPEN per laci (menggantikan aturan "satu per cabang" yang selama ini hanya dijaga
  kode).
- `shift_number` dihitung per laci per hari (estafet & `canHandover` per laci).
- Nama: saat diubah ke 2 laci, slot 1 → "Laci Retail <cabang>", slot 2 → "Laci Reseller
  <cabang>"; bisa diganti di Pengaturan › Tempat Uang (khusus laci: hanya nama). Saat 1 laci,
  nama tetap "Laci Kasir <cabang>" seperti sekarang.
- Menu: Pengaturan › Cabang (atau Tempat Uang) → **Jumlah laci** dan **Uang dari Backoffice
  masuk laci**. Ditolak bila masih ada shift OPEN di cabang itu.

## Tahap 2 — Layar kasir

- Cara POS menentukan "shift saya": dari sesi kasir yang ACTIVE (`shift_cashier_sessions`),
  bukan lagi "shift OPEN cabang". Berlaku di halaman kasir, Shift, Settlement, Riwayat, Piutang,
  Grooming, Barang Rusak.
- Toko 1 laci: tampilan sama persis seperti sekarang.
- Toko 2 laci, kasir belum di shift mana pun: layar **Pilih Laci** berisi dua kartu besar.
  Laci terbuka → tombol "Gabung" (nama kasir yang sudah di dalam ditampilkan). Laci tertutup →
  "Buka laci ini" + modal awal (saran modal dari serah terima laci yang sama).
- Nama laci besar di kepala layar kasir dan tercetak di struk, struk settle, dan rekap harian.
- Logout = sesi berhenti; login lagi → Pilih Laci lagi (pindah laci).
- Peringatan (popup wajib pilih, tidak memblokir) bila nota di Laci Retail memakai harga
  RESELLER/GROSIR: "Ini laci Retail. Lanjutkan dengan harga Reseller?" Tidak muncul di toko
  1 laci.
- Pelunasan piutang di POS masuk laci kasir yang sedang login.
- Settle, Serah Terima, rekap hari: per laci. Rekap hari menampilkan dua laci terpisah.

## Tahap 3 — Backoffice

- `findOpenShiftId` / `resolveShiftId`: cari shift OPEN di laci pengaturan "uang dari Backoffice";
  bila tidak ada, buka shift BACKOFFICE di laci itu (perilaku sekarang, kini per laci). Tidak
  lagi melempar `MULTIPLE_OPEN_SHIFTS`. Dipakai bulk sale & pelunasan piutang Backoffice.
- Riwayat Shift, Dashboard, Staf, Tutup Paksa, Tutup Otomatis 23.59: menampilkan/menangani per
  laci (nama laci di tiap baris).
- Setoran: satu setoran = satu laci (shift dari laci lain tidak bisa digabung); uang keluar dari
  laci shift itu.
- Laporan Minus Kasir dan HRIS Kurang Kas: rumus tidak berubah. Tampilan diberi nama laci
  (HRIS butuh view baca tambahan, migrasi hris kecil — bisa ditunda bila tidak perlu).

## Tahap 4 — Uji

- Claude: tes logika (hitung ulang minus Tahap 0, pilih laci, satu shift OPEN per laci, laci
  Backoffice, setoran satu laci), lalu staging.
- Owner di staging: skenario Pusat 2 laci (Syifaa Retail, Dicky Reseller, Rizal gabung, kasir
  telat buka laci kedua, logout pindah laci, pelunasan BO, settle & setor per laci), dan satu
  toko 1 laci untuk memastikan tidak ada yang berubah.

## Risiko & pembatalan

- Uang dan shift: **berisiko tinggi**. Backup DB produksi sebelum rilis.
- Tahap 0 hanya menambah tabel/kolom; tanpa disetujui siapa pun, angka tidak berubah.
- Tahap 1 menempelkan shift lama ke laci slot 1; selama toko masih 1 laci, perilaku sama.
  Pusat diubah ke 2 laci hanya setelah uji staging lolos dan saat semua laci tertutup.
  Membatalkan: kembalikan Pusat ke 1 laci (laci kedua nonaktif, data tetap).

## Jawaban owner (2026-12-04)

1. Pengaju Pengeluaran Susulan: Owner, GM, Manager (Admin/Kepala Toko), Finance — bukan kasir. Penyetuju: Owner/GM.
2. Batas waktu: sampai slip gaji periode shift itu ditutup di HRIS; sesudahnya lewat Keberatan Potongan.
3. Pengaturan Jumlah laci di Pengaturan › Cabang.

## Catatan implementasi Tahap 0 (`feat/shift-late-expense` + `feat/hris-payslip-lock`)

- Migrasi petshop `0078_shift_late_expenses`: tabel `shift_late_expenses` (trigger tolak DELETE),
  `shift_expenses.late_expense_id`, `shifts.settled_cash_expected`, hak `shift.late_expense.request`
  (OWNER, GM, MANAGER, FINANCE).
- Disetujui: baris `shift_expenses` bertanggal waktu tutup shift, catatan diawali `[Susulan]`;
  `total_closing_cash_expected` −jumlah, `total_variance` dihitung ulang dari hitungan fisik,
  rincian kasir (`total_expenses`, `expected_cash`) ikut; porsi uang tunai (`total_sales_cash`) tidak
  berubah sehingga pembagian minus tetap proporsional. Dibatalkan sesudah disetujui: kebalikannya,
  baris `shift_expenses` susulan dihapus (data tetap di pengajuan + Audit Log).
- Batas slip: Back Office bertanya ke HRIS `GET /api/internal/payslip-lock?closedOn=&posUserIds=`
  (kunci internal). HRIS tidak dikonfigurasi = tidak terkunci (lokal); gagal/lambat = ajuan ditolak
  sementara. Terkunci bila kasir shift (lewat Tautan Akun Kasir) punya slip DITUTUP untuk periode
  yang memuat tanggal tutup shift.
- Tampilan: panel di detail Riwayat Shift (shift POS tertutup) + pita "menunggu keputusan" di atas
  halaman; menu Riwayat Shift dibuka untuk MANAGER (cakupan cabang sendiri).
- Tes: `lib/services/shift-late-expense.integration.test.ts` (setujui/batal/tolak/hapus ditolak/
  shift OPEN ditolak/kasir tanpa penjualan).

## Catatan implementasi Tahap 1 (`feat/multi-laci-pengaturan`, bercabang dari `feat/shift-late-expense`)

- Migrasi petshop `0079_multi_drawer`: `money_places.drawer_slot` (1/2, wajib untuk DRAWER; laci lama = 1; insert DRAWER
  tanpa slot diisi 1 oleh trigger), indeks unik laci jadi per (cabang, slot); `branches.drawer_count` &
  `branches.backoffice_drawer_slot` (CHECK slot ≤ jumlah laci); `shifts.money_place_id` NOT NULL (shift lama → laci slot 1;
  trigger `shifts_drawer_guard` mengisi slot 1 bila kosong dan menolak laci cabang lain); indeks unik
  `uq_shifts_open_per_drawer` (satu shift OPEN per laci). Trigger nama laci: ganti nama cabang hanya mengubah laci bernama
  bawaan (Laci Kasir/Retail/Reseller <cabang>).
- Layanan `lib/services/branch-drawer-service.ts` + `PUT /api/bo/settings/branches/[id]/drawers` (hak `branch.manage`):
  ubah ke 2 laci membuat/mengaktifkan laci slot 2 ("Laci Reseller <cabang>"), laci 1 bernama bawaan jadi "Laci Retail
  <cabang>"; kembali ke 1 laci menonaktifkan slot 2 (tidak dihapus) dan uang Backoffice kembali ke laci 1. Jumlah laci
  & laci Backoffice ditolak bila ada shift OPEN di cabang; nama boleh diganti kapan saja. Dicatat di Audit Log
  (`BRANCH_DRAWER_SETTINGS`).
- Tampilan: kotak **Laci Kasir** di Pengaturan › Cabang (popup Atur Laci wajib pilih Simpan/Batal). Tempat Uang
  menampilkan laci "atur di Cabang".
- Pembuka shift (POS `POST /api/pos/shifts`, `resolveShiftId` Backoffice) menempelkan shift ke laci slot 1 dan menghitung
  nomor shift per laci. Setoran mengambil laci slot 1. Pencarian "shift OPEN per cabang" belum diubah (Tahap 2–3), jadi
  cabang yang diubah ke 2 laci sebelum Tahap 2–3 tayang tetap berjalan seperti 1 laci. **Tahap 1 dirilis ke produksi
  bersama Tahap 2–3**, bukan sendiri.
- Tes: `lib/services/branch-drawer.integration.test.ts` (7 tes).

## Catatan implementasi Tahap 2 (`feat/multi-laci-kasir`, bercabang dari `feat/multi-laci-pengaturan`, tanpa migrasi)

- Layanan `lib/services/pos-drawer-shift.ts`: `findCashierOpenShift` (shift OPEN tempat kasir punya sesi ACTIVE;
  toko 1 laci tetap mengembalikan shift OPEN cabang), `getPosShiftContext` (kartu laci + serah terima per laci),
  `leaveDrawerOnLogout` (toko 2 laci: sesi kasir di shift OPEN cabang → STOPPED), `getCashierDrawerName`,
  `getShiftDrawerLabel`.
- POS: halaman kasir (layar Pilih Laci `components/pos/drawer-picker-client.tsx`), Shift, Settlement, Riwayat,
  Grooming, pelunasan piutang POS memakai shift kasir. `POST /api/pos/shifts` menerima `drawerSlot`; toko 2 laci
  menolak laci yang sudah terbuka, toko 1 laci tetap menolak shift kedua cabang. Gabung laci menghentikan sesi kasir
  di shift OPEN lain cabang itu. Sinkron nota offline menerima kasir yang pernah bergabung di shift (sesi boleh
  STOPPED) selama shift masih OPEN — supaya nota offline sebelum logout tidak ditolak.
- Logout/keluar otomatis/Serah Terima di toko 2 laci menghentikan sesi kasir (login lagi → Pilih Laci). Toko 1 laci
  tidak diubah.
- Nama laci (toko 2 laci) di kepala layar kasir, baris `Laci` struk penjualan (cetak baru dari layar bayar; cetak
  ulang dari Riwayat belum), dan struk settlement. Rekap hari/estafet (`shift-day-recap.ts`) per laci.
- Peringatan wajib pilih di Laci Retail (laci 1, toko 2 laci) bila pelanggan/baris memakai harga RESELLER/GROSIR.
- Barang Rusak POS menampilkan entri semua shift OPEN cabang (urusan toko, bukan uang laci).
- Belum (Tahap 3): pelunasan & bulk sale Backoffice (`findOpenShiftId` masih melempar `MULTIPLE_OPEN_SHIFTS` bila 2
  laci terbuka), Riwayat Shift/Dashboard/Tutup Paksa/Tutup Otomatis/Setoran per laci.
- Tes: `lib/services/pos-drawer-shift.integration.test.ts` (4 tes).

## Catatan implementasi Tahap 3 (`feat/multi-laci-backoffice`, bercabang dari `feat/multi-laci-kasir`, tanpa migrasi)

- `lib/services/shift-resolver.ts`: `getBackofficeDrawerId` (toko 1 laci = laci 1; toko 2 laci = `branches.backoffice_drawer_slot`),
  `findOpenShiftId` mencari shift OPEN di laci itu saja (tidak lagi `MULTIPLE_OPEN_SHIFTS`), `resolveShiftId` membuka shift
  BACKOFFICE di laci itu bila belum ada; tabrakan dengan kasir yang membuka laci yang sama pada saat bersamaan (indeks unik
  satu shift OPEN per laci) dibaca ulang. Dipakai Bulk Sale & pelunasan piutang Backoffice.
- Setoran: `lockEligibleShifts` menolak shift dari laci berbeda dalam satu setoran; perpindahan uang setoran keluar dari laci
  shift-nya (bukan selalu laci 1). `listUndepositedShifts` membawa `moneyPlaceId` + `drawerName` (cabang 2 laci); POS Setor
  Tunai & BO Terima Setoran memilih laci dulu bila ada lebih dari satu (`lib/deposit-drawers.ts`).
- Riwayat Shift: API daftar & detail membawa `drawerName` (cabang 2 laci atau shift di laci 2); kolom Cabang, judul detail,
  Detail Hari, cetak struk settlement memuat nama laci; estafet dikelompokkan per (cabang, laci, hari).
- Dashboard: kartu status per laci untuk cabang 2 laci; Kas di tangan dari semua shift OPEN. Staf: shift OPEN didahulukan.
- POS Piutang: `hasOpenShift` dari shift laci kasir (`findCashierOpenShift`).
- Tutup Paksa & Tutup Otomatis 23.59 sudah per shift (tidak diubah). Laporan Minus Kasir & HRIS Kurang Kas: rumus tidak
  berubah; nama laci di tampilan HRIS ditunda (butuh view HRIS baru, tidak perlu untuk pembagian per laci).
- Tes: `lib/services/multi-laci-backoffice.integration.test.ts` (5 tes), `lib/deposit-drawers.test.ts`, tambahan di
  `shift-history-groups.test.ts`; mock `app/api/bo/bulk-sales/route.test.ts` disesuaikan.
