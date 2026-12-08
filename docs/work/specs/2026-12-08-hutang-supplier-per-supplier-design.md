# Hutang Supplier per supplier (seperti layar Piutang)

Status: Tahap 1 (branch `feat/bo-hutang-supplier-per-supplier`) tayang staging 65deb5ca, lolos uji owner 2026-12-08, rilis Backoffice 1.107.158 — tayang produksi, menunggu uji coba di toko.

## Keputusan owner (2026-12-08)

1. Daftar = baris supplier yang bisa dibuka/ditutup; di bawahnya satu baris per cabang
   (jumlah tagihan, tagihan tertua, lewat jatuh tempo, sisa) dengan tombol **Buka** ke layar kerja supplier + cabang.
   Ada filter cabang dan supplier. Tampilan lama tetap ada sebagai **Per tagihan**.
2. Saldo supplier (kelebihan retur) boleh dipakai memotong tagihan dari layar kerja.
3. Bertahap, Panduan menu dibuat sekalian.
4. Satu transfer untuk tagihan dua cabang dicatat dua kali (sekali per layar cabang) dengan foto bukti yang sama — **oke**.
5. Saldo supplier tetap satu saldo per supplier untuk semua cabang (bukan per cabang) — **oke**; dipakai di cabang A ikut mengurangi yang terlihat di cabang B.

## Tahap 1 (tanpa migrasi, tanpa API baru)

- `supplier-payables/page.tsx` + `_lib/load-supplier-payables.ts`: pemuatan data dipindah ke satu fungsi; parameter `only` menyaring satu supplier + satu cabang (lingkup cabang user tetap berlaku).
- `_lib/payable-state.ts`: aturan status tagihan (belum lunas, menunggu faktur, bisa dibebaskan, terlambat) + `groupPayablesBySupplier`. Tagihan lunas/dihapus tidak dihitung; tagihan menunggu faktur ditulis terpisah sebagai perkiraan. Tes: `payable-state.test.ts`.
- `_components/supplier-groups-table.tsx`: tabel bertingkat; tombol Buka semua/Tutup semua.
- `supplier/[supplierId]/page.tsx?branch=<id>`: layar kerja; user satu cabang dikunci ke cabangnya. Memakai `SupplierPayablesClient` mode `workScope` (kolom/filter supplier & cabang disembunyikan, penyimpanan filter terpisah). Bayar masih per tagihan lewat jendela lama.
- Link `?q=` dari detail PO otomatis pindah ke tampilan Per tagihan.
- NewBadge `fitur/hutang-supplier-per-supplier` (tanggal disamakan dengan tanggal rilis produksi).

## Panduan (baru)

`_components/supplier-payables-guide.tsx`:
- Daftar (6 langkah): pilih tampilan, ringkasan angka, cari & saring, baris supplier + saldo, baris cabang, Buka.
- Layar kerja (7 langkah): layar satu supplier di satu cabang (termasuk cara mencatat transfer untuk dua cabang), saldo di supplier, tab, jatuh tempo, Catat Pembayaran, Riwayat, Bebaskan Hutang.
Peran dari kode: menu `OWNER, GM, MANAGER, FINANCE`; bayar `payable.pay` (sama); bebaskan `payable.supplier_waive` (Owner/GM).

## Tahap 2 — Bayar Sekaligus (branch `feat/bo-hutang-supplier-bayar-sekaligus`, tanpa migrasi)

Keputusan owner 2026-12-08 (sesi Tahap 2):
- Uang **lebih** dari sisa tagihan yang dicentang (sesudah dipotong saldo) **ditolak** — tidak ada lebih bayar/uang muka ke supplier.
- Saldo Supplier dipakai lewat centang **"Potong Saldo Supplier dulu"**: saldo menutup tagihan paling lama lebih dulu, lalu uang melanjutkan. Satu tagihan bisa mendapat dua baris pembayaran (`SALDO SUPPLIER` + metode uang).

Teknis:
- Rumus murni `apps/backoffice/lib/supplier-payable-alloc.ts` (`planSupplierBulkPayment`, diuji) dipakai layar (pratinjau Pembagian) dan server. Urutan: `supplier_payables.created_at` lalu `id`.
- API `POST /api/bo/supplier-payables/pay-bulk` (izin `payable.pay`, pengguna satu cabang hanya cabangnya): satu transaksi DB — kunci supplier (bila pakai saldo) lalu `FOR UPDATE` baris tagihan; tolak bila tagihan bukan supplier/cabang itu, sudah lunas/dihapus, atau masih menunggu harga faktur; tolak bila saldo berubah dari yang terlihat (`expectedCredit`); per tagihan `UPDATE` bersyarat seperti bayar per tagihan, lalu baris `supplier_payable_payments` (+ `supplier_credit_entries` PAKAI untuk bagian saldo). Foto bukti, No. Bukti, Tempat Uang, tanggal, keterangan sama untuk semua tagihan.
- Layar: kolom centang + kotak **Bayar Sekaligus** (`supplier-bulk-pay-panel.tsx`) di atas tab layar kerja; jendela wajib pilih bila kurang (Periksa lagi / Ya, simpan). Bayar per tagihan tetap ada. Pemuat "Dibayar dari" dipisah ke `use-money-source.ts` (dipakai juga jendela per tagihan, perilaku sama).
- Pemutihan (Bebaskan Hutang) tetap per tagihan; tidak ada di Bayar Sekaligus.
- Panduan layar kerja: langkah baru **Centang tagihan** dan **Bayar Sekaligus**; langkah Saldo dan Catat Pembayaran (per tagihan) disesuaikan.

## Uji owner Tahap 2

Status: tayang staging 1af8e252, lolos uji owner di staging 2026-12-08; dirilis Backoffice 1.107.159 — tayang produksi, menunggu uji coba di toko.

1. Buka layar kerja satu supplier yang punya ≥2 tagihan belum lunas. Centang 2 tagihan, isi uang kurang dari sisa → Pembagian mulai tagihan paling lama; Simpan → jendela "Uang kurang" → Ya, simpan. Cek Riwayat tiap tagihan dan sisa hutangnya.
2. Isi uang lebih dari sisa tagihan dicentang → tidak bisa disimpan (pesan merah).
3. Supplier dengan Saldo: centang "Potong Saldo Supplier dulu" + Isi pas → semua lunas; Riwayat tagihan tertua berisi 2 baris (Saldo Supplier + uang); saldo berkurang.
4. Baca Panduan layar kerja (langkah Centang tagihan & Bayar Sekaligus).

## Uji owner Tahap 1

1. Back Office › Pembelian › Hutang Supplier: tampilan Per supplier muncul; klik nama supplier → baris cabang; angka cocok dengan tampilan Per tagihan (filter supplier + cabang yang sama).
2. Tombol Buka → layar kerja; tab dan Catat Pembayaran / Riwayat / Bebaskan Hutang berjalan seperti sebelumnya.
3. Buka kedua tombol Panduan dan baca langkahnya.
