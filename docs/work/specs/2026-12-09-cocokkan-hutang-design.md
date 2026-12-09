# Cocokkan Hutang Supplier — desain

Tanggal: 2026-12-09 · Branch: `feat/bo-cocokkan-hutang` · Migrasi petshop `0089`
Rangkaian Cek Akhir Bulan: Tahap 1 Posisi Akhir Bulan (1.107.160) → **Tahap 2 Cocokkan Hutang** → Tahap 3 halaman Cek Akhir Bulan → Tahap 4 Buku Pinjaman → Tahap 5 saran bayar per laku.

## Tujuan

Owner ingin angka hutang supplier di sistem "real" sebelum dipakai untuk cek akhir bulan dan saran bayar.
Caranya: membandingkan sisa hutang di sistem dengan rekap/tagihan dari supplier pada tanggal yang sama, dan
menyimpan hasilnya sebagai catatan.

## Keputusan owner (2026-12-09, ikut semua saran)

1. Dicocokkan per **supplier × cabang** (mengikuti layar kerja Hutang Supplier yang sudah ada).
2. Selisih ≠ 0 boleh disimpan sebagai **Selisih** dengan catatan wajib.
3. Centang per nota ("ada di rekap") dan isi No. Faktur ikut, keduanya tidak wajib.
4. Hutang tanpa barang (nota sebelum sistem / lupa input) **ditunda** — lihat dulu hasil cocok pertama.
5. Yang boleh: **Owner/GM** (hak `payable.reconcile`); foto rekap tidak wajib.
6. Uji staging dulu.
7. Owner minta **exit plan** bila ada masalah (bagian di bawah).

## Hitungan sisa per tanggal

Sisa nota pada akhir hari `asOfDate` WIB (`lib/services/supplier-reconcile-calc.ts`):

- nota dengan `supplier_payables.created_at` < 00.00 WIB hari berikutnya ikut;
- dikurangi semua `supplier_payable_payments` (semua metode, termasuk Retur/Saldo Supplier) dengan `paid_at` sebelum batas itu;
- nota WAIVED yang dibebaskan sebelum batas (waktu dari audit `SUPPLIER_PAYABLE_WAIVED`; tanpa audit = dianggap sudah) = 0;
- nominal nota memakai `total_amount` sekarang (Ubah Isi PO sesudah tanggal rekap ikut terhitung — tidak bisa diputar ulang);
- nota dengan harga faktur belum lengkap ditandai **Perkiraan**.

Server menghitung ulang saat menyimpan (angka layar tidak dipercaya).

## Data (migrasi 0089, hanya menambah)

- `supplier_reconciliations`: supplier, cabang, `as_of_date`, `supplier_balance`, `system_balance`, `difference` (= sistem − supplier, CHECK), `status` MATCHED/DIFFERENT (CHECK selaras difference), `note` (wajib bila DIFFERENT, CHECK), `proof_photo_url`, `checklist_used`, pembuat.
- `supplier_reconciliation_items`: salinan nota terbuka saat dicatat (No. PO, No. Faktur, sisa, `in_supplier_recap`).
- `supplier_reconciliation_cancellations`: Batalkan beralasan (≥ 5 huruf), satu per catatan.
- Ketiganya ditolak UPDATE/DELETE oleh trigger `guard_supplier_reconciliation`.
- Hak `payable.reconcile` untuk OWNER & GM (juga di `seed/permissions.ts`).
- Saklar `app_settings.supplier_reconcile_enabled` (kosong/selain `false` = aktif).

Satu-satunya tulisan di luar tabel cocok: `purchase_orders.invoice_number` yang masih kosong diisi dari jendela
cocok (tidak menimpa), dengan audit `PO_INVOICE_NUMBER_FILLED`. Audit lain: `SUPPLIER_RECONCILED`,
`SUPPLIER_RECONCILE_CANCELLED`, `SUPPLIER_RECONCILE_ENABLED/DISABLED`.

## Tampilan

- Layar kerja `/purchase-orders/supplier-payables/supplier/[id]?branch=`: kotak **Cocokkan dengan Rekap Supplier** di atas daftar tagihan — status terakhir, tombol, riwayat (3 terakhir + tampilkan semua), Batalkan.
- Jendela cocok: wajib pilih (tidak tertutup klik di luar), kotak wajib memakai `required` (aturan kotak wajib).
- Daftar Hutang Supplier (Per supplier): tanda di baris cabang — Cocok per … / Selisih Rp … per … / Belum dicocokkan.
- Saklar Matikan/Nyalakan di kanan atas daftar (Owner/GM) dengan jendela konfirmasi.
- API: `GET/POST /api/bo/supplier-payables/reconcile`, `POST …/reconcile/[id]/cancel`, `PUT …/reconcile/setting`.

## Panduan menu yang diubah

`supplier-payables-guide.tsx`: daftar — langkah baru **Tanda Cocok / Selisih** dan **Saklar fitur**; layar kerja — langkah baru **Cocokkan dengan Rekap Supplier** (7 langkah) dan **Batalkan catatan cocok**, contoh tampilan memakai angka 3.300.000 vs 3.000.000.

## Exit plan

1. **Saklar tanpa deploy**: Matikan di daftar Hutang Supplier → tombol & tanda hilang, catatan tetap. Darurat: `update petshop.app_settings` / insert key `supplier_reconcile_enabled` = `false` (izin owner).
2. **Hanya membaca hutang**: dijaga tes integrasi (`supplier-reconcile.integration.test.ts`: angka `supplier_payables` sebelum = sesudah).
3. **Migrasi tambah-saja**: batal rilis = revert PR di main → deploy ulang; tabel baru dibiarkan (tidak dipakai, aman). Tidak perlu restore DB.
4. **Backup prod** sebelum rilis (`pra-rilis-bo-<versi>-*.dump`); restore hanya jalan terakhir.
5. Catatan salah → **Batalkan** beralasan, bukan hapus.
6. Sesudah rilis dicek: Hutang Supplier, Catat Pembayaran, Bayar Sekaligus normal; total sisa hutang sama dengan sebelum rilis.

## Uji owner (staging)

1. Keluar lalu masuk lagi (hak baru).
2. Hutang Supplier → Per supplier → buka satu supplier → Buka cabang → kotak Cocokkan muncul.
3. Cocokkan dengan angka yang sama dengan "Menurut sistem" → tersimpan Cocok; tanda hijau di daftar.
4. Cocokkan dengan angka beda tanpa catatan → kotak Catatan merah; isi catatan → tersimpan Selisih.
5. Batalkan catatan Selisih → dicoret, tanda di daftar kembali ke Cocok.
6. Isi No. Faktur di nota kosong → muncul di detail PO.
7. Matikan saklar → tombol & tanda hilang; Nyalakan → kembali.
8. Baca Panduan daftar & layar kerja.
9. Pastikan sisa hutang & pembayaran tidak berubah.

## Di luar lingkup

Hutang awal tanpa barang (ditunda), saldo lebih supplier (`supplier_credit_entries`, saat ini 0) tidak ikut hitungan cocok, saran bayar terkunci sebelum cocok (Tahap 5).

## Rilis

Status: tayang staging e1301e6a (commit fitur 4cbb98f5), lolos uji owner di staging 2026-12-09 ("yang sebelumnya sudah
aman, lanjutkan"; skenario tidak dirinci). Dirilis Backoffice 1.107.161 (migrasi petshop `0089`) — tayang produksi,
menunggu uji coba di toko. Hak baru `payable.reconcile` → Owner/GM keluar lalu masuk lagi. Exit plan: saklar
`supplier_reconcile_enabled` OFF, atau revert PR (tabel baru dibiarkan). Berikutnya: Tahap 3 Cek Akhir Bulan.
