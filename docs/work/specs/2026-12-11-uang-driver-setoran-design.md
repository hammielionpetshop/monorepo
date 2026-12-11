# Uang Driver di Back Office › Shift › Setoran — desain

Tanggal: 2026-12-11 · Branch tahap 1: `feat/bo-uang-driver` · Migrasi: logistics `0031`

## Latar & keputusan owner

- 2026-12-10: penerimaan uang driver pindah dari HRIS › Logistik › Terima Uang (belum pernah dipakai) ke
  Back Office › Shift › Setoran, tab baru **Uang Driver**. Trip belum Selesai **tampil tetapi terkunci**
  ("minta driver menyelesaikan trip"). Tanpa pengingat 2 jam.
- 2026-12-11 (semua pilihan yang disarankan):
  1. Uang **tunai** langsung ke **Tempat Uang kantor** pilihan Finance (seperti Terima Setoran), tidak lewat laci toko; piutang nota langsung lunas.
  2. **Transfer** dari toko ikut di Uang Driver: Finance mencocokkan dengan mutasi, memilih rekening, lalu Terima → piutang nota lunas.
  3. **Kurang serah**: Finance mengetik angka yang diterima; selisih kurang tercatat atas nama driver/PJ, ditindaklanjuti di HRIS. Gaji tidak dipotong otomatis.
  4. **Antar Sendiri** ikut di Uang Driver (tanda "Truk" / "Antar sendiri · cabang").

## Tahapan (satu tahap per sesi)

| Tahap | Isi | Risiko |
|---|---|---|
| 1 | Tab Uang Driver **baca-saja** (dokumen ini) | rendah, tanpa uang |
| 2 | Terima **tunai** → Tempat Uang kantor + pelunasan piutang per nota + selisih kurang atas nama pembawa; Batalkan beralasan | tinggi (migrasi petshop, jalur uang baru, semua pembaca Finance) |
| 3 | Terima **transfer** (pilih rekening, foto bukti), tidak dobel dengan Non-tunai/Dana Belum Cair | tinggi |
| 4 | HRIS ikut (kurang serah membaca penerimaan BO, menu Terima Uang HRIS disembunyikan) | sedang |
| 5 | Panduan lengkap + changelog BO/HRIS → staging → uji owner → rilis | rendah |

## Tahap 1 — tab baca-saja

### Data

- View `logistics.bo_driver_money` (migrasi logistics `0031`, dimiliki pemilik migrasi). Satu baris per cara bayar
  berlaku (`replaced_at` kosong) bermetode `CASH`, `TRANSFER`, `PARTIAL`:
  - truk: `visit_payments` dari trip `RUNNING`/`DONE`; pembawa = awak berperan DRIVER; nota dari `visit_note_bills`
    (tagihan > 0) + cabang kasir nota (`delivery_notes.origin_branch_id`);
  - antar sendiri: `self_trip_payments`; pembawa = PJ (`self_trips.employee_id`); Selesai = `DONE`/`CLOSED`;
    cabang = cabang kasir (`kasir_branch_id`); ikut tanda tunai sudah diserahkan di cabang (`cash_received_at`).
  - Hanya sejak tanggal mulai pakai Logistik (`logistics.config.go_live_on`; kosong = semua).
- View tidak membaca schema `hris` (di database baru migrasi logistics berjalan sebelum hris); orang disimpan sebagai
  id karyawan (`carrier_employee_id`, `crew_employee_ids`, `branch_cash_receiver_employee_id`).
- `packages/db-roles/src/roles.sql`: `bo_app` hanya mendapat `SELECT` view ini + `SELECT (id, name)` pada
  `hris.employees` untuk nama pembawa uang — tidak ada akses tabel logistics lain maupun data karyawan lain. Tes role CI ditambah.
- Kolom view = kontrak Back Office; mengubahnya lewat migrasi baru.

### Tampilan

- Back Office › Shift › Setoran › tab **Uang Driver** (izin `shift.deposit.verify`: Owner, GM, Finance), filter cabang
  yang sama dengan tab lain (akses satu cabang hanya melihat uang yang notanya milik cabangnya).
- Bagian **Belum diterima — trip Selesai** dan **Trip belum selesai — terkunci**, satu kotak per trip: nomor trip
  (tautan ke web Logistik untuk truk), Truk / Antar sendiri · cabang, pembawa uang, awak, total tunai & transfer;
  baris per toko: cara bayar, foto bukti transfer (dibuka di web Logistik/HRIS), nota + cabang + tagihan, uang
  dibawa/ditransfer, jam dicatat + umur hari. Merah = trip Selesai dan lebih dari 3 hari.
- Belum ada tombol Terima dan bagian "Sudah diterima" (tahap 2–3). Tidak ada uang, piutang, atau laporan Finance yang berubah.

### Panduan

- Tombol Panduan baru `driver-money-guide.tsx` (10 langkah: tujuan tab, kotak trip, jumlah, cara bayar, nota,
  dibawa/ditransfer, foto bukti, umur/merah, terkunci, kaitan). Diperbarui lagi di tahap 2–5.

### Uji owner (staging)

1. Buka Back Office › Shift › Setoran › tab Uang Driver; baca Panduan.
2. Buat trip truk uji di Logistik staging, catat Lunas cash / transfer / Bayar sebagian di toko, jangan Sampai Garasi:
   trip tampil di bagian terkunci.
3. Selesaikan trip (Sampai Garasi): trip pindah ke Belum diterima; jumlah tunai/transfer dan nota sesuai.
4. Antar sendiri dengan Lunas cash: tampil bertanda Antar sendiri · cabang.

### Batal

Tahap 1 tidak menulis data. Bila perlu dimatikan: hapus tab di rilis berikutnya; view boleh tetap ada (baca-saja,
dijaga trigger tolak tulis).

## Tahap 2 — Terima tunai trip truk

Keputusan owner 2026-12-11 (sesi tahap 2, semua pilihan yang disarankan):
1. Uang driver yang diterima Finance = **setoran cabang pemilik nota**: ikut pelunasan otomatis utang antar cabang, sama dengan Terima Setoran.
2. Tujuan hanya Tempat Uang **Tunai/Rekening yang dipegang Finance** (bukan laci, bukan yang dipegang toko/orang lain).
3. Nota yang ternyata **sudah dilunasi di kasir** (sisa piutang < bagian yang dibayar toko): tunai trip **ditahan**, Finance mencocokkan dulu.
4. **Antar sendiri tunai tetap lewat laci kasir cabang** (alur HRIS "Terima tunai" cabang → Setoran shift); di tab hanya keterangan. Ini menggantikan keputusan 11 Des butir 4 untuk tunai; transfer antar sendiri tetap ikut tahap 3.

### Data (migrasi petshop 0091)

- `driver_money_receipts`: satu baris per sekali Terima satu trip truk (`UD-YYMMDD-nn`); salinan trip, pembawa (id karyawan + nama),
  Tempat Uang + `held_by` (CHECK = FINANCE), `expected` (Σ dibayar toko), `received` (hitung fisik, ≤ expected), `shortfall` =
  selisih; ACTIVE/CANCELLED + alasan. Unik: satu penerimaan ACTIVE per trip.
- `driver_money_receipt_lines`: per nota — `debt_id`, cabang nota, `paid_amount` (pelunasan piutang), `cash_amount` (uang yang
  sampai, ≤ paid), `debt_payment_id`; batal mengisi `released_at`. Unik aktif per (cara bayar logistics, nota).
- `money_movements.source_type` + `deposit_settlements.source_type` ditambah `DRIVER_MONEY` (sumber = receipt id).
- `finance_app` SELECT kedua tabel baru (roles.sql).

### Aturan Terima (`receiveDriverCash`)

- Trip truk harus Selesai; cara bayar Lunas cash / Bayar sebagian. Tunai tiap toko dibagi ke nota urut, sebesar tagihan nota
  (`planCashReceipt`). Ditahan bila: piutang nota tidak ada/batal, sisa piutang < bagiannya, uang > tagihan, nota tidak tercatat.
- Kurang serah dibebankan dari nota terakhir ke depan (`allocateReceived`); piutang semua nota tetap lunas penuh.
- Satu transaksi DB: kunci piutang (FOR UPDATE) → receipt → `debt_payments` tunai **tanpa shift** per nota (catatan
  "Uang Driver UD-… · trip …") + status piutang → lines → per cabang nota: `money_movements` (dari kosong ke Tempat Uang) dan
  `settleFromVerifiedSource` → audit `DRIVER_MONEY_RECEIVE`.
- Batal (`cancelDriverMoneyReceipt`, Owner/GM, alasan wajib): void `debt_payments` + hitung ulang piutang, pembalikan
  `money_movements`, `reverseSettlements`, lines dilepas, status CANCELLED, audit `DRIVER_MONEY_CANCEL`. Trip bisa diterima lagi.
- Void pelunasan satu-satu (route pelanggan) ditolak bila pelunasan milik penerimaan aktif.

### Pembaca yang disesuaikan / dicek

| Pembaca | Akibat |
|---|---|
| Finance Saldo Tempat Uang & Arus Uang (`money/sources`) | baris baru `DRIVER_MONEY` "Uang driver UD-…" (masuk) |
| Utang Antar Cabang / Setoran bebas (`inter-branch-debts/sources`) | tanggal & nomor sumber `DRIVER_MONEY` |
| Setoran vs Untung (`deposit-bridge`) | pelunasan piutang (+) diimbangi setoran bebas; kurang serah masuk baris `variances` |
| Dana Belum Cair, antrean Non-tunai, Tunai belum disetor, kas shift, Dashboard | tidak berubah: `debt_payments` tunai tanpa shift tidak dibaca (filter metode non-tunai / join shift) |
| HRIS Perlu dicatat di kasir | pelunasan baru terbaca lewat `pos_debt_payments` (otomatis "sudah masuk POS") |

### Panduan

Langkah baru: Terima tunai, isi jendela, kurang serah, ditahan, antar sendiri lewat laci, Sudah diterima, Batalkan; langkah
pembuka & Kaitan diperbarui.

### Uji

- Tes: `driver-money-rules.test.ts` (pembagian & kurang serah), `driver-money.integration.test.ts` (Terima → lunas, uang per
  cabang, pelunasan otomatis, kurang serah; tolak Tempat Uang non-Finance & uang lebih; sekali per trip; Batalkan membalik
  semuanya & bisa diterima ulang; ditahan bila sudah dilunasi di kasir; tolak trip belum Selesai).
- Uji owner (staging, bersama tahap lain): trip truk uji Lunas cash + Bayar sebagian → Sampai Garasi → Terima tunai dengan
  angka kurang → cek Laporan › Piutang (lunas), Finance › Saldo Tempat Uang (masuk), Utang Antar Cabang, Setoran vs Untung
  (kurang serah) → Batalkan (Owner) → semua kembali → Terima lagi.

### Belum (tahap berikut)

- ~~Transfer (tahap 3)~~ → lihat Tahap 3. Kurang serah dibaca HRIS, Terima Uang HRIS jadi Kurang Serah Uang Driver (tahap 4, lihat di bawah). Bila cara bayar dikoreksi
  di Logistik sesudah diterima, penerimaan harus dibatalkan dulu (pemeriksaan otomatisnya tahap 4).

## Tahap 3 — Terima transfer per toko

### Keputusan owner (2026-12-11)

1. Sesudah **Terima transfer** di Uang Driver, transfer itu **masuk antrean Non-tunai biasa**; Finance mencocokkan mutasi /
   rekening di sana seperti pelunasan transfer lain di Back Office. Tidak ada jalur uang baru.
2. Diterima **per toko** (satu cara bayar logistics = satu penerimaan), bukan sekaligus per trip.
3. Transfer yang masuk **kurang** dari catatan driver: piutang nota lunas sebesar yang masuk, **sisanya tetap piutang toko**
   (bukan kurang serah driver). Belum ada di mutasi = biarkan menunggu (tidak diterima).

### Data (migrasi petshop 0091 diubah sebelum terbit)

0091 belum pernah diterapkan di staging/produksi, jadi diubah di tempat (bukan migrasi baru). DB lokal yang sudah memakai
0091 versi tahap 2 harus dipasang ulang (hapus 2 tabel + baris drizzle 0091, lalu `pnpm db:local:migrate`).

- `driver_money_receipts.kind` `CASH` | `TRANSFER`; `source` `TRUCK` | `SELF` (SELF hanya TRANSFER).
- CASH: `money_place_id` + `held_by = FINANCE` wajib, `payment_id`/`payment_method_id` kosong, satu yang berlaku per trip.
- TRANSFER: `payment_id` (visit_payments / self_trip_payments) + `payment_method_id` wajib, tanpa Tempat Uang,
  `shortfall_amount = 0`, `received_amount > 0` dan ≤ `expected_amount` (catatan driver); satu yang berlaku per
  (`source`, `payment_id`).
- `driver_money_receipt_lines.source` ditambah; unik baris aktif per (`source`, `payment_id`, `transaction_id`) karena id
  truk dan antar sendiri berasal dari tabel berbeda. Baris TRANSFER: `cash_amount = paid_amount`.

### Aturan Terima (`receiveDriverTransfer`)

- Trip Selesai; cara bayar `TRANSFER`; belum ada penerimaan transfer berlaku untuk toko itu.
- Metode bayar non-tunai (bukan CASH/DEBT) yang **ditautkan ke rekening di semua cabang nota** (`payment_method_money_places`).
  Pilihan di layar sudah disaring begitu.
- Uang masuk dibagi ke nota urut (sama dengan `planCashReceipt`, memakai angka yang masuk); ditahan bila nota sudah
  dilunasi di kasir / dibatalkan / tanpa nota. Akses satu cabang ditolak bila ada nota cabang lain.
- Per nota: `debt_payments` **tanpa shift**, metode pilihan, catatan "Uang Driver UD-… · transfer <toko> · trip …" →
  otomatis tampil di antrean Non-tunai baris `B<cabang>:<hari ini>:<metode>` dan Dana Belum Cair, persis pelunasan transfer
  BO. Tidak ada `money_movements` / `deposit_settlements` di langkah ini: keduanya terjadi saat baris Non-tunai diverifikasi.
- Batal (Owner/GM): fungsi batal yang sama — pelunasan dibatalkan, baris dilepas. Bila baris Non-tunai sudah diverifikasi,
  baris itu bertanda "angka berubah" (perilaku yang sudah ada untuk pelunasan BO yang dibatalkan).

### Pembaca

Tidak ada pembaca Finance yang diubah: pelunasan non-tunai tanpa shift sudah dibaca Non-tunai, Dana Belum Cair, Setoran vs
Untung. `deposit-bridge` baris kurang serah (`cash_amount − paid_amount`) bernilai 0 untuk transfer.
**Tahap 4 (HRIS kurang serah) wajib menyaring `kind = 'CASH'`.**

### Tampilan & Panduan

Tombol **Terima transfer** di kolom "Dibawa / ditransfer" tiap toko (atau keterangan Ditahan / ✓ Diterima); jendela: rekening
(metode), uang masuk menurut mutasi, catatan, peringatan "sisa tetap piutang toko". Sudah diterima bertanda Tunai/Transfer.
Panduan: langkah pembuka, Terima transfer, isi jendela, Sudah diterima, Batalkan, Kaitan diperbarui.

### Uji

- Integrasi `driver-money.integration.test.ts` (+2): lunas sebagian → sisa piutang toko, tanpa shift & metode pilihan,
  tolak metode tak bertaut & uang lebih, baris Non-tunai bertambah, sekali saja, Batalkan → baris Non-tunai turun, terima ulang;
  ditahan bila sudah dilunasi di kasir.
- Uji owner (staging, bersama tahap lain): trip truk uji Lunas transfer (2 toko) + antar sendiri transfer → Selesai → Terima
  transfer satu toko dengan angka kurang → cek piutang (sisa), tab Non-tunai (baris cabang hari ini), Dana Belum Cair →
  Batalkan (Owner) → Terima lagi.


## Tahap 4 — HRIS ikut

Keputusan owner 2026-12-11 (sesi tahap 4, semua pilihan yang disarankan):
1. Menu HRIS **Terima Uang** disisakan tab Selisih saja dan diganti nama **Kurang Serah Uang Driver** (`/logistics/money-checks`).
2. Pemberitahuan kurang serah dari BO: cukup **kartu Beranda** HR/Finance (tanpa notifikasi baru BO→HRIS). Driver diberi tahu
   lewat notifikasi tindak lanjut yang sudah ada (ganti tunai / Potongan Lain).
3. Koreksi cara bayar di Logistik **ditolak** bila uangnya sudah diterima di BO (tunai atau transfer).
4. Batalkan penerimaan BO **ditolak** selama kurang serahnya sudah ditindaklanjuti di HRIS (Potongan Lain PENDING/ACTIVE atau
   catatan ganti tunai / tidak dipotong yang belum dibatalkan) — sama dengan aturan batal pemeriksaan Terima Uang lama.

### Data & hak

- View `logistics.pos_driver_money_lines` (ditambahkan di migrasi logistics 0031 yang belum terbit): baris penerimaan ACTIVE
  yang belum dilepas — kind, sumber + payment_id cara bayar logistics, nota, `paid_amount`, `cash_amount`, pembawa. hris_app
  membacanya lewat hak schema logistics (tanpa hak ke petshop). Stub tes HRIS `petshop-pos.sql` ditambah dua tabel penerimaan.
- bo_app: SELECT kolom penanda saja — `hris.other_deductions (money_check_source, money_check_payment_id, status)` dan
  `hris.short_handover_settlements (source, payment_id, voided_at)`.
- Tanpa migrasi hris: kurang serah BO memakai kunci yang sama dengan Terima Uang lama (`TRUCK`/`SELF` + id cara bayar), jadi
  Potongan Lain dan catatan tindak lanjut tersambung tanpa kolom baru.

### Perubahan HRIS

- `short-handovers.ts` `shortRows`: gabungan pemeriksaan Terima Uang lama + baris BO `kind = 'CASH'`, `cash < paid`; cara bayar
  yang masih punya pemeriksaan lama tidak dibaca dua kali. Catatan baris "Diterima Finance di BO UD-…".
- `money-checks.ts`: `paymentLock` (dipakai koreksi cara bayar truk & antar sendiri), `shortHandoverSummary` ikut baris BO.
- Halaman `/logistics/money-checks`: judul baru, selalu tab Selisih. Pemeriksaan Titipan Toko pindah ke `/logistics/store-deposits`.
- Beranda: kartu "uang toko belum diperiksa" & "nota belum masuk POS" dihapus; kartu titipan menuju Titipan Toko. Dashboard
  Logistik: baris "Uang toko belum diperiksa" & "Nota belum masuk POS" dihapus.
- Menu hub label + NewBadge `/logistics/money-checks` (tanggal staging, diganti tanggal rilis produksi). Fragment HRIS.

### Belum / tahap 5

- Laporan Logistik (angka "Terperiksa" dan "Belum diperiksa") masih membaca Terima Uang lama → sesudah rilis "Belum diperiksa"
  terus bertambah. Putuskan di tahap 5: baca penerimaan BO, atau hapus baris itu.
- "Perlu dicatat di kasir" daftar uang toko hanya dari pemeriksaan lama (akan kosong sendiri). Halaman Kurang Serah belum punya
  Panduan HRIS (tawarkan ke owner). API simpan pemeriksaan Terima Uang lama masih ada (tanpa tombol di layar).

### Uji

- HRIS `money-checks.integration.test.ts` (7 tes, termasuk tahap 4) + `store-payments` + `self-delivery-money` lulus di DB lokal.
- BO `driver-money.integration.test.ts` 6/6 (termasuk Batalkan ditolak bila ganti tunai HRIS masih berlaku).
- Tes role (CI): bo_app hanya kolom penanda, hris_app membaca view tanpa petshop.

## Tahap 5 — Laporan Logistik, Panduan, staging

### Keputusan owner (2026-12-11)

1. Laporan Logistik membaca penerimaan BO (bukan menghapus kolom uang).
2. Halaman HRIS Kurang Serah Uang Driver diberi Buku Panduan.
3. Data prod boleh dicek baca-saja sebelum rilis (nota trip yang sudah dilunasi manual di kasir → tampil "ditahan").

### Perubahan

- View `logistics.pos_driver_money_lines` (0031, diubah sebelum terbit) menambah `receipt_expected` / `receipt_received` dari
  penerimaan, supaya transfer dibaca sekali per penerimaan (dicatat driver vs masuk rekening).
- `server/logistics-report.ts`: fakta pemeriksaan per cara bayar = pemeriksaan Terima Uang lama bila masih ada, selain itu
  penerimaan BO (tunai per nota: dilaporkan = bagian nota, masuk = tunai diterima, kurang serah atas nama pembawa; transfer per
  penerimaan, tanpa kurang serah). Tidak pernah keduanya untuk satu cara bayar (sama dengan Kurang Serah).
- `rules/logistics-report.ts`: `cashAtStore` — tunai antar sendiri tanpa pemeriksaan lama masuk lewat laci kasir cabang, jadi tidak
  dihitung "Belum diterima Finance". Kolom: Sudah diterima Finance: dilaporkan / masuk, Belum diterima Finance.
- Panduan HRIS `/logistics/money-checks` (settings-guides) + tombol Buku Panduan. Label hak `logistics.money_check.do` dan pesan
  ganti tunai tidak lagi menyebut Terima Uang. Panduan BO: rujukan langkah Ditahan dibetulkan, kaitan ke Laporan Logistik.
- Perbaikan akhir baris: berkas tahap 4 sempat tersimpan CRLF di indeks → dikembalikan LF (isi sama).

### Tanggal mulai Uang Driver (keputusan owner 2026-12-11, sesudah cek prod)

- Cek prod baca-saja 11 Des: go_live Logistik 10 Des; 2 trip tunai 10 Des sudah dilunasi manual di kasir DAN sudah dicentang di
  Terima Uang lama (3 baris money_checks — menu lama ternyata sempat dipakai); 1 trip 11 Des masih berjalan. Tanpa batas
  tanggal, trip lama seperti itu tampil "Ditahan" selamanya.
- `app_settings` key `driver_money_settings` = `{"startDate":"YYYY-MM-DD"}`. Cara bayar dengan `recorded_at` (WIB) sebelum
  tanggal itu tidak dibaca `selectRows` → tidak tampil di daftar dan Terima tunai/transfer ditolak (pesan menyebut tanggal mulai).
  Kosong = tanpa batas (perilaku tahap 1–4) + baris kuning pengingat.
- Owner/GM mengisi lewat baris paling atas tab Uang Driver (`PUT /api/bo/deposits/driver-money/settings`, alasan wajib, paling jauh
  31 hari ke depan, audit `DRIVER_MONEY_START_DATE`). Tanpa migrasi (tabel app_settings sudah ada).
- Saat rilis prod: Owner/GM mengisi tanggal mulai = hari rilis (atau hari Finance mulai menerima lewat BO). Trip yang cara bayarnya
  dicatat sebelum itu tetap dilunasi di kasir seperti biasa.
- Laporan Logistik HRIS tidak memakai tanggal ini: cara bayar lama yang sudah dicentang di Terima Uang tetap terbaca dari
  money_checks; yang dilunasi di kasir tanpa pemeriksaan tampil di "Belum diterima Finance".

### Uji

- HRIS `money-checks.integration.test.ts` 8 tes (baru: Laporan membaca BO, pemeriksaan lama tidak dihitung dua kali, Batalkan
  BO mengembalikan "Belum diterima"), `logistics-report.test.ts` 12 tes (baru: `cashAtStore`), panduan.
