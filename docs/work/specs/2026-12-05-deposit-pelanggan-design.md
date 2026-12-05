# Deposit Pelanggan (Tahap 4 temuan piutang)

Tanggal: 2026-12-05 · Branch `feat/deposit-pelanggan` (ditumpuk di atas `feat/putihkan-piutang`, karena layar kerjanya
ada di sana) · Migrasi petshop `0082` · Status: Tahap 4a lolos uji owner di staging (5 Des, "cocok"). Tahap 4b:
branch `feat/deposit-pelanggan-pakai` (ditumpuk di atas `feat/deposit-pelanggan`) · migrasi petshop `0083`.

## Latar

Temuan owner 4 Des butir 4: lebih bayar pelanggan harus bisa jadi **deposit**. Keputusan owner 4 Des (final desain):
deposit hanya berlaku di **cabang itu**, isi deposit murni boleh, deposit **otomatis dipakai dulu** "seperti pembayaran
internal", struk kasir menulis "dibayar dari deposit" + sisa deposit, retur nota yang dilunasi deposit → kembali ke
deposit, daftar Laporan Piutang memuat pelanggan yang punya piutang **atau** deposit.

## Pembagian tahap (disetujui owner 5 Des)

- **4a — uang masuk deposit** (sesi ini): tombol Isi Deposit + lebih bayar di layar Pelunasan Piutang, kolom Deposit di
  daftar, uangnya ikut laci shift / verifikasi non-tunai / Finance, Batalkan isi deposit (Owner/GM).
- **4b — deposit dipakai otomatis**: nota piutang baru (3 titik lahir: `transaction-service`, `transaction-edit-service`,
  `api/bo/customers/[id]/debts` manual) dipotong deposit dulu; tanda "Deposit Rp X" saat kasir memilih pelanggan; struk
  "dibayar dari deposit" + sisa; retur nota yang dibayar deposit → kembali ke deposit; kasir boleh Isi Deposit dari
  menu Piutang POS.
- **4c — pengembalian deposit** (refund ke pelanggan).
- **4a dan 4b dirilis ke produksi bersamaan**: tanpa 4b, deposit dan piutang baru bisa hidup bersamaan.

## Keputusan owner 5 Des (jawaban atas usul analisa)

1. Uang lebih melunasi nota terbuka lain cabang itu yang tidak dicentang dulu (tertua), baru sisanya deposit — deposit
   dan piutang tidak pernah hidup bersamaan di satu cabang.
2. Yang boleh mengisi deposit = yang boleh menerima pelunasan piutang (non Owner/GM hanya cabangnya sendiri).
3. 4a hanya dari Back Office; kasir POS menyusul di 4b.
4. Keterangan isi deposit tidak wajib.

## Rancangan data

- Tabel `customer_deposit_entries` (nama bukan "deposit" saja karena dipakai setoran kasir): `customer_id`,
  `branch_id` (wajib), `kind`, `amount`, `payment_method_id`, `shift_id`, `proof_photo_url`, `note`, `created_by`,
  `voided_*`. Saldo = SUM(amount) baris tidak dibatalkan per (pelanggan, cabang). 4a hanya `TOPUP` (amount > 0, wajib
  metode bayar); jenis pemakaian/pengembalian ditambah migrasi 4b/4c. Trigger menolak DELETE. Grant baca Finance.
- Kunci advisory per (pelanggan, cabang) — pola Saldo Internal RI7 (`internal-credit-service.ts`).
- Rencana 4b: pemakaian deposit TIDAK dicatat di `debt_payments` (±20 pembaca uang) melainkan kolom baru di
  `customer_debts` (meniru `written_off_amount` Tahap 3) + baris pemakaian negatif di buku deposit.

## Alur 4a

- **Isi Deposit** (`POST /api/bo/customers/[id]/deposit`, `branchId`, `amount`, `paymentMethodId`, `note?`,
  `proofPhotoUrl?`): metode DEBT ditolak; shift seperti pelunasan (tunai → `resolveShiftId`, non-tunai → shift terbuka
  bila ada). Dalam satu transaksi: nota terbuka pelanggan di cabang itu dilunasi dari yang tertua (baris `debt_payments`
  biasa), sisanya satu baris `TOPUP`.
- **Lebih bayar** (`pay-bulk` + `overpayToDeposit.branchId`, wajib dengan `debtIds`, semua nota dicentang dari cabang
  itu, tidak bisa bersama `writeOffRemainder`): nota dicentang dilunasi, kelebihan masuk alur Isi Deposit di atas.
- **Batalkan isi deposit** (`POST /api/bo/customers/[id]/deposit/[entryId]/void`, Owner/GM, alasan wajib): ditolak bila
  saldo cabang itu sudah kurang dari nominalnya (terpakai, berlaku sesudah 4b).

## Pembaca uang yang ikut diubah

Laci: `shift-debt-cash` (baris "Isi deposit" di daftar pelunasan → tutup shift, struk settlement, Riwayat Shift),
`shift-day-recap`, `cashier-variance-service`, `dashboard-service` (perkiraan kas). Non-tunai: `deposit-service`
`computeNoncashExpected`, `deposit-queries` `listNoncashRows`. Finance: `deposit-bridge/sources.ts` (baris C
"Isi deposit pelanggan"), `pending-funds/sources.ts`. Laporan "pelunasan piutang" (report-service, dashboard "pelunasan
tunai hari ini") sengaja tidak memasukkan isi deposit.

## Tampilan

- Layar Pelunasan Piutang: kotak **Saldo Deposit cabang ini** + tombol **Isi Deposit** (jendela wajib, menjelaskan
  bagian yang melunasi nota dulu), tabel riwayat isi deposit dengan **Batalkan** (Owner/GM); jendela konfirmasi
  **uang lebih** (nota dicentang lunas, ke nota lain, ke deposit). Halaman piutang lama tanpa cabang tidak punya deposit.
- Laporan Piutang per pelanggan: kolom **Deposit**; pemegang deposit tanpa nota terbuka selalu tampil.

## Uji

- Integrasi DB lokal `lib/services/customer-deposit.integration.test.ts` (lebih bayar → nota lain → deposit, penolakan,
  Isi Deposit tunai masuk laci, cabang lain & metode Hutang ditolak, non-tunai tanpa shift di verifikasi, batal
  Owner/GM + tolak hapus) — terdaftar di `vitest.stock-integration.config.ts`.

## Tahap 4b — deposit dipakai otomatis (5 Des)

Keputusan owner 5 Des: (2) deposit hanya terpakai bila kasir memilih metode **Hutang** — bayar penuh tunai/non-tunai
tidak menyentuh deposit; (3) void dan koreksi nota diperlakukan seperti retur: bagian deposit kembali ke deposit;
(4) hutang manual Master Data juga dipotong deposit; (5) Isi Deposit dari kasir = semua kasir yang bergabung di shift.

- **Data (migrasi 0083):** `customer_debts.deposit_applied_amount` (≥ 0); `customer_deposit_entries` + `debt_id`,
  `return_id`, jenis `USE` (amount < 0, `debt_id` wajib, tanpa metode bayar) dan `RESTORE` (amount > 0, `debt_id`
  wajib). Invarian: `remaining = total − paid − written_off − deposit_applied`. Pemakaian tidak menulis
  `debt_payments` dan bukan uang masuk; semua pembaca uang (laci, verifikasi non-tunai, Finance) tetap menyaring
  `kind = 'TOPUP'`.
- **Satu fungsi pemakai** `applyDepositToOpenDebtsInTx` (saldo → nota terbuka cabang itu, tertua dulu; status
  `PARTIAL`/`PAID`). Dipanggil sesudah: nota Hutang kasir (`transaction-service`), koreksi nota
  (`transaction-edit-service`: bagian deposit lama dikembalikan utuh dulu lalu dipakai ulang), hutang manual, dan setiap
  saldo kembali (void, retur, batal pemutihan) — supaya deposit dan piutang tidak hidup bersamaan.
- **Retur:** urutan potong sisa tagihan → bagian diputihkan → bagian deposit (`RESTORE` + `return_id`) → baru refund
  tunai. Layar retur menghitung bagian deposit sebagai "memotong piutang" (bukan tunai). **Batal retur:** bagian
  deposit ditarik lagi (`USE`) sebatas saldo yang masih ada; kekurangannya kembali jadi sisa tagihan.
- **Void:** bagian deposit kembali utuh (`RESTORE`), nota `VOIDED`, `deposit_applied_amount = 0`.
- **Kunci:** void/retur/edit mengunci saldo deposit (`lockDepositForTransactionInTx`) sebelum mengunci baris piutang —
  urutan sama dengan Isi Deposit.
- **Kasir:** tanda "Deposit pelanggan Rp …" di layar bayar (`GET /api/pos/customers/[id]/deposit`); struk pertama
  mencetak "Dibayar dari deposit" + "Sisa deposit" (`depositReceiptRows`, tiga jalur cetak). Menu Piutang kasir:
  saldo deposit, cari semua pelanggan, uang > piutang → `POST /api/pos/customers/[id]/deposit` (Isi Deposit; wajib
  kasir aktif di shift, `requireCashierShiftForPos`).
- **Batas yang diketahui:** cetak ulang struk dari riwayat belum memuat baris deposit (hanya struk pertama); Master
  Data › detail pelanggan belum menampilkan bagian deposit per nota.
- **Uji:** `lib/services/customer-deposit-use.integration.test.ts` (9 skenario: kasir, saldo lebih, void, void →
  lunasi nota lain, retur + batal, batal retur saat saldo terpakai, edit nota, hutang manual, Isi Deposit kasir) +
  unit `retur-debt.test.ts` dan `escpos-receipt.test.ts`.

## Tahap 4c — pengembalian deposit (5 Des)

- **Keputusan owner 5 Des:** hanya **Owner/GM**; uang keluar **tunai dari laci shift berjalan ATAU non-tunai dari
  rekening toko** (dipilih saat mengembalikan, foto bukti opsional untuk non-tunai); **boleh sebagian** (maks. saldo
  cabang itu); tombol **hanya di Back Office** (layar Pelunasan Piutang, kotak Saldo Deposit); alasan wajib; ada
  "Batalkan" pengembalian (Owner/GM, beralasan).
- **Data (migrasi 0084):** baris `customer_deposit_entries` kind `REFUND` — `amount < 0`, `payment_method_id` wajib,
  `debt_id`/`return_id` kosong (CHECK `customer_deposit_entries_refund`). Alasan disimpan di `note`. Shift: sama
  dengan Isi Deposit (`resolveDepositShiftId` — tunai wajib shift, membuka shift BACKOFFICE bila belum ada; non-tunai
  menempel ke shift terbuka bila ada).
- **Layanan:** `refundCustomerDepositInTx` (kunci saldo, tolak bila nominal > saldo) dan
  `voidCustomerDepositTopUpInTx` kini juga menerima REFUND: batal pengembalian menambah saldo lalu memanggil
  `applyDepositToOpenDebtsInTx` (aturan 4b: deposit & piutang tidak hidup bersamaan). Batal Isi Deposit tetap
  ditolak bila saldo < nominal (termasuk karena sudah dikembalikan). API: `POST /api/bo/customers/[id]/deposit/refund`.
- **Pembaca uang:** semua pembaca yang menjumlah TOPUP kini menjumlah `kind IN ('TOPUP','REFUND')` sehingga hasilnya
  bersih: laci (`shift-debt-cash` baris "Kembali deposit" bernominal negatif, `shift-day-recap`,
  `cashier-variance-service`, dashboard perkiraan kas), verifikasi non-tunai (`deposit-service`
  `computeNoncashExpected`, `deposit-queries`), Finance (`deposit-bridge` baris "Pengembalian deposit pelanggan",
  `pending-funds`).
- **Uji:** `lib/services/customer-deposit-refund.integration.test.ts` (5 skenario: tunai sebagian + laci, penjaga
  peran/alasan/saldo/metode, transfer tanpa shift → verifikasi non-tunai bersih, batal pengembalian → lunasi nota
  terbuka + batal isi deposit ditolak, aturan DB).
- **Batas yang diketahui:** pengembalian non-tunai yang membuat angka sistem verifikasi non-tunai suatu shift/hari
  negatif tetap tampil apa adanya (uang keluar lebih besar dari yang masuk di metode itu).

## Di luar lingkup / berikutnya

- Migrasi 0082–0084 butuh 0078–0081 di kandidat rilis (`migrations:check` hanya lulus pada kandidat yang memuat semuanya).
- Rilis produksi: Tahap 2 + 3 + 4a + 4b + 4c sekaligus (migrasi 0078–0084, backup DB).
