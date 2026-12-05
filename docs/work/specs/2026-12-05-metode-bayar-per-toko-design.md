# Metode bayar per toko + Setor Tunai jelas — desain

Tanggal: 2026-12-05 · Branch: `feat/metode-bayar-per-toko` · Tanpa migrasi.

## Masalah
Semua metode bayar muncul di semua toko, jadi kasir bisa memilih metode yang uangnya tidak pernah masuk
ke rekening toko itu (mis. "BRI IRMA" di Toko Raja). POS › Setor Tunai menampilkan semua rekening aktif,
padahal setoran Toko Raja/Markas selalu ke satu rekening tetap.

## Keputusan owner (5 Des 2026)
- Solusi B: layar bayar kasir hanya menampilkan metode yang ditautkan ke Tempat Uang di toko itu
  (`payment_method_money_places`). Tunai & Piutang selalu tampil.
- Toko Raja & Markas: setoran selalu ke rekening tetap toko itu (terkunci).
- Toko lain (Pusat/Depan/Gudang/…): Setor Tunai tetap dibuka, boleh memilih semua rekening aktif
  kecuali rekening tetap Raja/Markas. Bawaan tetap brankas kantor (diantar ke kantor).
- Toko PLASTIK & HQ tidak dibahas dulu: toko tanpa tautan sama sekali tetap melihat semua metode.
- Nama metode pendek tanpa nama orang (lihat Langkah data).

## Aturan di kode (`apps/backoffice/lib/pos-payment-scope.ts`)
- `paymentMethodsForBranch`: CASH/DEBT + metode bertaut di cabang; cabang tanpa tautan → semua.
  Dipakai `getPosPaymentMethods(branchId)` di halaman POS Jual, Grooming, Piutang. Riwayat/laporan tetap
  membaca tabel lengkap. Cache 5 menit (`pos-master-data`), jadi perubahan tautan terlihat ≤ 5 menit.
- `cashDepositBanksForBranch`: tujuan bawaan cabang (`cash_deposit_defaults`) berupa rekening → terkunci;
  selain itu semua rekening kecuali tujuan bawaan cabang lain. Dipakai di GET dan POST
  `/api/pos/cash-deposits` (server menolak rekening terlarang). Verifikasi Finance di BO tidak dibatasi.
- Tidak menyentuh `apps/pos-desktop` (dibekukan) maupun `/api/pos/bootstrap` (hanya dipakai desktop).
- Server transaksi tidak menolak metode di luar daftar (antrean offline lama tetap bisa masuk).

## Langkah data (terpisah, perlu izin owner; staging lalu produksi sesudah rilis)
Lewat BO › Master Data › Metode Pembayaran dan BO › Pengaturan › Tempat Uang (atau SQL ber-audit):
1. Ganti nama: TRANSFER BCA → `BCA`, BRI IRMA → `BRI IR`, BRI ELAN → `BRI EL` (EDC BRI, EDC BCA, QRIS tetap).
2. Metode baru `BRI SAE` (BANK_TRANSFER), ditautkan di Toko Raja & Toko Markas → BRI saepulloh.
   Dibuat SESUDAH rilis (sebelum rilis akan muncul di semua toko).
3. Lepas tautan BRI IR di Toko Raja & Markas.
4. Gudang: lepas tautan EDC BCA (dan QRIS — konfirmasi owner).

## Uji owner
Lihat langkah uji di laporan sesi / PR rilis.
