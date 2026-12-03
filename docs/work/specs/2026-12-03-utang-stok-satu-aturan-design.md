# Satu aturan pelunasan Utang Stok (Oversell)

Tanggal: 2026-12-03 · Branch: `fix/utang-stok-satu-aturan` · Tanpa migrasi

## Masalah

Utang stok (`stock_shortfalls`) lahir saat barang terjual melebihi stok tercatat; selalu
tertaut ke nota asal. Pelunasan (`settleOpenShortfalls`) hanya dipakai PO, terima IBT, void,
dan Stock Opname/penyesuaian naik. Jalur barang masuk lain menambah batch utuh tanpa melunasi,
sehingga utang lama menggantung dan barang berikutnya yang datang membuat batch (dasar Nilai
Stok) lebih besar dari fisik. Void melunasi utang tertua (FIFO), bukan utang nota yang di-void,
sehingga nota batal tetap tercatat berutang (data produksi: 280 kali nota lain, 51 kali sendiri).

## Keputusan owner (2026-12-03)

1. Satu aturan: barang masuk lewat jalan apa pun melunasi utang stok dulu.
2. Barang yang kembali dari sebuah nota (void, retur pelanggan, koreksi nota) melunasi utang
   nota itu sendiri dulu, baru utang lain yang tertua.
3. Batal retur pelanggan saat stok sistem tidak cukup: tahap ini tetap ditolak (pilihan A)
   dengan pesan sederhana. Tahap 2 (terpisah, perlu migrasi): pembatalan jadi pengajuan,
   SO Harian otomatis untuk barang itu (dihitung kasir bertugas, operasional tidak berhenti),
   Owner/GM memutuskan setelah hitungan masuk, selisih plus/minus tercatat di Hasil Stock
   Opname. Tahap 3: minus dikirim ke HRIS sebagai potongan karyawan.
4. Jangan write-off massal utang lama; write-off hanya untuk barang yang terbukti hilang.

## Perubahan

- `settleOpenShortfalls(..., preferTransactionId)`: utang dengan `source_transaction_id` sama
  diurutkan lebih dulu, lalu FIFO. Opsi `AddStockOptions.settleShortfallsPreferTransactionId`.
- Jenis pelunasan baru (`stock_shortfall_clearings.reference_type`, varchar 20):
  `CUSTOMER_RETURN` (referenceId = id nota yang diretur; `returns.id` UUID),
  `TRANSACTION_EDIT` (id nota), `INT_RETURN_CANCEL` (internal_returns.id),
  `SUP_RETURN_CANCEL` (supplier_returns.id), `TRANSFER_SHORTAGE` (inter_branch_transfers.id).
- Pemanggil: `void-service`, `retur-service` (termasuk retur otomatis selisih IBT bulk sale),
  `transaction-edit-service`, batal di `internal-return-service` & `supplier-return-service`,
  selisih IBT tanpa nota di `internal-transfers/[id]/status`.
- `api/bo/retur/[returnId]/cancel`: `InsufficientStockError` → 409 pesan sederhana.

## Invarian & dampak

`product_stocks.qty = SUM(batch) − SUM(utang terbuka)` tetap terjaga: pelunasan memindahkan
qty dari batch baru ke utang, agregat tetap naik penuh. Angka stok di layar tidak berubah;
yang berubah hanya catatan utang mana yang lunas dan isi batch (Nilai Stok). Data lama tidak
disentuh. Konsekuensi: barang retur yang sudah melunasi utang tidak lagi tersedia sebagai batch,
jadi batal retur lebih sering ditolak karena stok kurang — ditangani Tahap 2.

## Verifikasi

Tes integrasi `stock-fifo.integration.test.ts`: void melunasi utang sendiri dulu; retur
pelanggan melunasi utang nota asal lalu tertua tanpa batch hantu. Suite stok terkait (retur
supplier batal, retur internal, IBT bulk sale, retur batal, retur nilai bersih, cleanup) lulus.
