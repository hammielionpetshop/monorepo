# Deposit Pelanggan (Tahap 4 temuan piutang)

Tanggal: 2026-12-05 · Branch `feat/deposit-pelanggan` (ditumpuk di atas `feat/putihkan-piutang`, karena layar kerjanya
ada di sana) · Migrasi petshop `0082` · Status: Tahap 4a dikerjakan, menunggu uji owner di staging.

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

## Di luar lingkup / berikutnya

- 4b (kata kunci "lanjut deposit pelanggan 4b"), 4c pengembalian deposit.
- Migrasi 0082 butuh 0078–0081 di kandidat rilis (`migrations:check` hanya lulus pada kandidat yang memuat semuanya).
