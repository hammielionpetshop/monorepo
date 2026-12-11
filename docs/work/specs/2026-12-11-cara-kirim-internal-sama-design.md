# Cara kirim nota PO Internal sama dengan konsumen luar (Bulk Sale)

Tanggal: 2026-12-11 · Branch: `feat/bo-cara-kirim-internal-sama` · Migrasi petshop `0090`

## Masalah (keluhan kasir, disampaikan owner)

Di Bulk Sale, cara memilih pengiriman berbeda antara konsumen luar dan internal:

| | Konsumen luar | Internal (nota dari PO Internal) |
|---|---|---|
| Kapan ditanya | Jendela Tinjau Bulk Sale | Tidak ditanya; baru saat Kirim PO Internal (POS/Back Office) |
| Pilihan | Ambil sendiri / Dikirim truk Gudang | Truk Gudang / Kirim sendiri |

## Keputusan owner (2026-12-11)

Internal cukup **Ambil sendiri / Dikirim truk Gudang**, sama persis dengan konsumen luar, ditanya di tempat yang sama.

## Rancangan

- `lib/delivery-method.ts`: `TRANSFER_DELIVERY_CHOICES = PICKUP, TRUCK` (yang bisa dipilih); `TRANSFER_DELIVERY_METHODS` tetap memuat `SELF` hanya sebagai data lama. `resolveShipDeliveryMethod` memakai pilihan yang sudah tersimpan.
- Bulk Sale: jendela Tinjau selalu menampilkan pilihan yang sama. Untuk nota PO Internal, jawaban disimpan di `inter_branch_transfers.delivery_method` (bersama penautan nota → PO Internal di `TransactionService`), `transactions.delivery_method` tetap kosong supaya Logistik HRIS tidak membaca nota dan PO Internal yang sama dua kali (`pos_truck_sales` vs `pos_truck_transfers`).
- HRIS tidak berubah: `pos_truck_transfers` hanya masuk antrean saat status `IN_TRANSIT`, jadi pilihan Truk yang tersimpan sejak Bulk Sale (status `APPROVED`) belum tampil sebelum Kirim.
- Kirim PO Internal (POS laci PO Internal, POS Kirim Sekarang, Back Office detail): bila sudah tersimpan, hanya ditampilkan (`ChosenTransferDelivery`); bila belum (PO Internal lama yang sudah dijual sebelum rilis, atau kasir POS), ditanya dengan pilihan yang sama.
- Ubah cara kirim PO Internal: hanya Ambil sendiri / Dikirim truk Gudang; boleh sebelum dikirim karena cara kirim sudah ada sejak Bulk Sale.
- Migrasi 0090: pemeriksaan `chk_inter_branch_transfers_delivery_method` menerima `PICKUP`, `TRUCK`, `SELF`. Tidak mengubah data. Batal: kembalikan pemeriksaan lama hanya bila tidak ada baris `PICKUP`.
- Struk/surat jalan: Ambil sendiri tidak dicetak (sama dengan konsumen luar); Truk dicetak tebal.

## Panduan

Halaman Bulk Sale dan PO Internal belum punya tombol Panduan; ditawarkan ke owner sebagai pekerjaan terpisah.

## Uji owner (staging)

1. Back Office › Transaksi › Bulk Sale › Ambil PO Internal → isi → Simpan: jendela Tinjau menampilkan Ambil sendiri / Dikirim truk Gudang, sama dengan konsumen luar.
2. Pilih salah satu → simpan → POS › PO Internal (atau Back Office › PO Internal › detail) → Kirim: cara kirim tampil, tidak ditanya lagi.
3. Back Office › PO Internal › detail › Ubah cara kirim: pilihannya Ambil sendiri / Dikirim truk Gudang.
4. Bila memilih Dikirim truk Gudang: sesudah Kirim, PO Internal muncul di HRIS › Logistik seperti biasa.

## Rilis

Lolos uji owner di staging 2026-12-11 ("ok sudah aman", 4 langkah di atas; staging 104d404a). Dirilis sebagai Backoffice 1.107.162 (`release/bo-cara-kirim-internal`). Pemeriksaan sebelum rilis: fitur ini belum ada di main (Tinjau Bulk Sale dulu `askDelivery={!sourceIbt}`), tidak ada klaim/branch lain yang mengerjakan hal sama, migrasi 0090 tidak bentrok; cetak cara kirim di struk (1.107.116) sudah cocok (Ambil sendiri tidak dicetak).
