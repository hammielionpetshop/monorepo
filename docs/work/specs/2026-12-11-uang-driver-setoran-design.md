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

- Transfer (tahap 3). Kurang serah dibaca HRIS + notifikasi, Terima Uang HRIS disembunyikan (tahap 4). Bila cara bayar dikoreksi
  di Logistik sesudah diterima, penerimaan harus dibatalkan dulu (pemeriksaan otomatisnya tahap 4).
