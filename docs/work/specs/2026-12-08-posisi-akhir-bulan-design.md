# Posisi Akhir Bulan — desain (Tahap 1 rangkaian Cek Akhir Bulan)

Tanggal: 2026-12-08 · Branch: `feat/bo-posisi-akhir-bulan` · Migrasi petshop `0086`

## Latar

Owner ingin tiap akhir bulan memeriksa: stok semua cabang + piutang konsumen luar + uang (kas, bank, belum setor)
+ saldo lebih di supplier + aset − hutang supplier − gaji belum dibayar − titipan pelanggan − pinjaman = harta bersih
owner, lalu membandingkannya dari bulan ke bulan. Hutang/piutang antar cabang sendiri tidak dihitung.

Urutan yang disetujui owner (2026-12-08): 1 Posisi Akhir Bulan → 2 Cocokkan Hutang Supplier → 3 halaman Cek Akhir Bulan
→ 4 Buku Pinjaman & Cicilan → 5 Saran bayar supplier sesuai barang laku. Tahap 1 harus tayang produksi sebelum
31 Desember 2026, karena stok tanggal lampau tidak bisa dihitung ulang (batch hanya menyimpan sisa sekarang).

## Keputusan owner

- Nama menu **Posisi Akhir Bulan** (kata "foto"/"rekam" ditolak karena kurang profesional).
- Dicatat otomatis **tanggal 1 pukul 00.05 WIB** (= posisi tutup tanggal terakhir bulan lalu), **bulanan saja**.
- Penjadwal: pemeriksa tiap menit di proses Back Office (pola tutup shift otomatis), bukan container cron HRIS.
- Halaman di **Back Office › Laporan** (rumus stok ada di Back Office); uji staging dulu sebelum produksi.

## Rancangan

1. Tabel `month_end_positions` (kepala: tanggal posisi, jenis AUTOMATIC/MANUAL, waktu, pencatat, terlambat, alasan,
   ringkasan jsonb) dan `month_end_position_stocks` (cabang × produk: jumlah satuan dasar, nilai modal, jumlah bermodal 0,
   salinan nama produk/cabang/SKU/satuan). Trigger menolak UPDATE/DELETE. AUTOMATIC unik per tanggal, hanya tanggal
   terakhir bulan, mulai 2026-12-31. MANUAL wajib pencatat + alasan.
2. Nilai stok = Σ `qty_remaining × cost_price` batch (rumus layar Nilai & Stok Produk), termasuk produk nonaktif
   (dicatat terpisah di ringkasan).
3. Ringkasan: barang di jalan (IBT `IN_TRANSIT`, (dikirim − diterima) × modal saat kirim), utang stok terbuka,
   piutang luar vs antar cabang (`customers.is_internal_branch`), hutang supplier (UNPAID/PARTIAL, total − dibayar),
   saldo supplier (`supplier_credit_entries`), titipan pelanggan (`customer_deposit_entries` tidak batal), aset Dipakai
   (harga beli).
4. Tidak disalin: saldo Tempat Uang, setoran/dana belum cair, gaji — web Finance menghitungnya per tanggal (Tahap 3).
5. Semua angka dibaca dalam satu transaksi REPEATABLE READ + advisory lock, jadi stok dan ringkasan satu potret.
6. Penjadwal `startMonthEndPositionTimer` (instrumentation.ts): aktif di produksi atau `MONTH_END_POSITION_AUTO=true`;
   `false` mematikan. Jatuh tempo = tanggal terakhir bulan sebelum (sekarang − 5 menit) WIB. Server mati → dicatat saat
   menyala, tanda terlambat bila lewat 01.00 WIB tanggal 1. Hanya bulan terakhir yang dikejar.
7. Tombol **Catat Posisi Sekarang** (Owner/GM, alasan ≥ 5 huruf) → MANUAL, tanggal posisi = tanggal WIB saat itu.
8. `finance_app` diberi SELECT kedua tabel (untuk Tahap 3).

## Panduan

Menu baru dengan Panduan (`_components/month-end-position-guide.tsx`): letak & siapa, pencatatan otomatis,
kolom tabel, Rincian, Catat Posisi Sekarang, tidak bisa diubah/dihapus.

## Uji

- Unit: `lib/month-end-position-time.test.ts` (jam WIB, tanggal terakhir bulan, jatuh tempo, terlambat).
- Integrasi DB lokal: `lib/services/month-end-position.integration.test.ts` (nilai batch, modal 0, alasan wajib,
  satu otomatis per tanggal, tanggal otomatis tidak sah ditolak, ubah/hapus ditolak).
- Uji owner di staging: buka menu, baca Panduan, Catat Posisi Sekarang, cek Rincian per cabang = layar Nilai & Stok.

## Lanjutan uji owner (2026-12-09, migrasi petshop `0087`)

Temuan owner di staging: jumlah di Rincian tertulis dalam satuan terkecil ("6.600 PCS") — minta satuan besar.
Pertanyaan owner: apakah sebulan hanya sekali, bagaimana bila salah tekan, bagaimana bila hanya ingin melihat.
Keputusan owner (jawaban per nomor):

1. **Satuan besar disimpan saat dicatat** (pilihan A): kolom `month_end_position_stocks.qty_display`, dipecah
   terbesar → terkecil dengan `breakdownQty` (rumus Nilai & Stok Produk), bagian 0 tidak ditulis ("66 BAL",
   "66 BAL 50 PCS"). Jumlah satuan terkecil tetap tampil kecil di bawahnya. Catatan sebelum 0087 (kolom kosong)
   dihitung dengan isi per satuan saat halaman dibuka.
2. **Lihat Posisi Saat Ini** (`/reports/month-end-position/live`): hitungan sama (REPEATABLE READ, read only),
   tampilan sama dengan Rincian (`_components/position-view.tsx`), **tidak disimpan**.
3. **Batalkan catatan manual** (pilihan B): tabel `month_end_position_cancellations` (satu per catatan, alasan wajib,
   Owner/GM). Catatan asli tetap ada dan tampil dicoret "Dibatalkan" + siapa + alasan; tidak dipakai sebagai
   patokan. Trigger menolak pembatalan catatan AUTOMATIC dan menolak ubah/hapus pembatalan.
4. Catatan manual tetap boleh berkali-kali (Owner/GM); catatan otomatis tetap satu kali sebulan.

Panduan menu diperbarui (langkah Lihat Posisi Saat Ini, Batalkan, satuan besar). `finance_app` diberi SELECT tabel
pembatalan. Tes: unit `month-end-position-qty.test.ts` 3, integrasi 7 (termasuk tidak menyimpan & pembatalan).

## Asal stok per supplier (2026-12-09, migrasi petshop `0088`)

Permintaan owner: nilai stok per supplier di tiap produk. Keputusan owner (jawaban per nomor):

1. Tiap catatan Posisi ikut menyimpan **asal** sisa stok per cabang × produk: tabel
   `month_end_position_stock_sources` (`source_kind` SUPPLIER / BRANCH / UNKNOWN, salinan nama supplier / cabang
   pengirim, `qty_base`, `value`, `qty_display`). Di Rincian ada kolom **Asal**; produk dengan ≥2 asal diberi tanda
   "N supplier" (semua supplier) atau "N asal", klik → jumlah & nilai per asal.
2. Ringkasan **Nilai stok per supplier** (semua cabang & produk) + baris "Kiriman dari &lt;cabang&gt;" & "Tanpa asal",
   total = nilai stok semua cabang.
3. Kiriman antar cabang cukup "Kiriman dari Gudang" dsb.; pelacakan ke supplier asli = Tahap 5 (tambal jejak kirim
   Gudang→toko), **bukan** bagian ini.
4. Ikut rilis Posisi Akhir Bulan (sebelum 31 Desember 2026). Data lama tidak ditelusuri.

Aturan asal per batch (`product_stock_batches` dengan `qty_remaining > 0`): PO `EXTERNAL` dengan supplier → SUPPLIER;
PO bukan `EXTERNAL` (`purchase_orders.source_branch_id`) atau batch kiriman (`transfer_item_id` →
`inter_branch_transfers.source_branch_id`) → BRANCH; selain itu UNKNOWN. Nilai = Σ sisa × modal batch, sehingga
jumlah asal per baris = baris `month_end_position_stocks` (dicek tes integrasi). Dihitung dalam transaksi yang sama
(REPEATABLE READ) dengan catatan dan juga di Lihat Posisi Saat Ini. Penanda `summary.stock.sourcesRecorded = true`;
catatan sebelum 0088 tidak punya baris asal → tampil "asal stok tidak tercatat". Tabel dijaga trigger yang sama
(tolak ubah/hapus); `finance_app` diberi SELECT. Tes: unit `month-end-position-sources.test.ts` 4, integrasi 8.

Tampilan rincian asal (uji owner 2026-12-09, pilihan A): rincian tidak lagi berupa daftar kecil di sel kolom Asal,
tetapi baris "└ nama asal" di bawah baris produk (panah ▶/▼ di depan nama atau klik tanda "N asal"), jumlah & nilai
sejajar kolom Jumlah dan Nilai modal (`_components/product-rows.tsx`). Tanpa migrasi.
Uji owner berikutnya (2026-12-09): tanda kuning "N asal" dan deretan nama dinilai mengganggu; owner memilih **ide 1**
dari contoh kanvas: kolom Asal = asal bernilai terbesar + "+N lainnya" (redup) + garis warna tipis (biru supplier,
oranye kiriman cabang, abu-abu tanpa asal; `SOURCE_COLOR` di `month-end-position-sources.ts`); seluruh baris produk
≥2 asal bisa diklik; rincian per asal di panel lebih gelap dengan warna, keterangan jenis, persen, jumlah & nilai.

## Rilis

Status: tayang staging f860b1b2 (semua bagian: satuan besar, Lihat Posisi Saat Ini, Batalkan, asal stok, kolom Asal ide 1),
lolos uji owner di staging 2026-12-09 ("ok sudah aman, saya sudah check"; skenario tidak dirinci). Dirilis Backoffice
1.107.160 (migrasi petshop `0086`–`0088`) — tayang produksi, menunggu uji coba di toko. Catatan otomatis pertama: 1 Januari
2027 pukul 00.05 WIB (posisi 31 Desember 2026). Berikutnya: Tahap 2 Cocokkan Hutang Supplier; Tahap 5 tambal jejak kirim
Gudang→toko terpisah.
