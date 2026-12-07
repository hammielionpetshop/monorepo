# SO verifikasi kantor — Tahap 2a: Hitung Kantor disaksikan

Tanggal: 2026-12-07 · Branch: `feat/so-hitung-kantor` · Lanjutan dari
[2026-12-07-so-hitung-nyaman-design.md](2026-12-07-so-hitung-nyaman-design.md) §3.1 dan
[2026-12-03-penjaga-produk-so-bulanan-design.md](2026-12-03-penjaga-produk-so-bulanan-design.md).

## 1. Masalah

Di SO Bulanan (Back Office) kantor hanya bisa **Setujui** (stok dibetulkan ke angka penjaga) atau **Hitung Ulang**
(orang yang sama, sekali). Bila hitungan ke-2 penjaga masih salah, kantor terpaksa menyetujui angka yang salah — dan
angka itu yang dipakai slip gaji. Kantor juga tidak punya jalan menghitung barang yang tidak dihitung penjaga selain SO
biasa di POS, yang tidak masuk tanggungan penjaga.

## 2. Keputusan owner (7 Des 2026)

| No | Pertanyaan | Keputusan |
|---|---|---|
| 1 | Kapan Hitung Kantor boleh dipakai | Kapan saja selama barang belum diputuskan, termasuk sebelum/saat menunggu hitung ulang |
| 2 | Barang yang tidak dihitung penjaga | Boleh dihitung kantor dari layar yang sama |
| 3 | Simpan angka kantor | Langsung **Disetujui** (stok berubah saat itu), dengan jendela konfirmasi wajib |
| 4 | Saksi | Wajib minimal 1; pilih karyawan cabang; penghitung barang otomatis tercantum |
| 5 | Pengakuan penjaga (Tahap 2b) | 3 hari tidak ditekan = dianggap mengakui; tombol **Keberatan** (alasan wajib) hanya catatan, potongan tetap diatur owner di slip |
| 6 | Pembagian | 2a (Back Office) tayang sebelum 26 Des; 2b (pengakuan di HRIS) **dibatalkan 8 Des** (rancangan disimpan di bawah) |

Tidak ada "Setujui semua yang cocok": barang yang cocok sudah otomatis berstatus **Cocok** (`MATCHED`).

## 3. Rancangan

### 3.1 Data (migrasi petshop `0085`)

Kolom baru di `petshop.stock_opname_items` (semua boleh kosong, baris lama tidak berubah):
`office_counted_at`, `office_counted_by_id` (→ users), `office_system_qty`, `office_physical_qty`, `office_variance_qty`,
`office_witnesses` (nama, dipisah koma), `office_note`.

Hitungan penjaga (`physical_qty`, `recount_*`) tidak pernah ditimpa — dipakai Tahap 3 (bonus: hitungan penjaga beda dari
kantor = tidak dapat bonus barang itu). Barang yang hanya dihitung kantor: baris baru dengan kolom hitungan diisi angka
kantor (kolom itu wajib tidak kosong) dan `counted_by_hris_employee_id` kosong.

### 3.2 Alur (`officeCountMonthly`, `POST /api/bo/stock-opnames/[id]/monthly/office-count`, hak `stock_opname.approve`)

1. SO harus masih `DRAFT`/`PENDING`; barang harus `PENDING` (atau belum ada di SO); bukan produk jasa.
2. Ditahan bila barang punya Laporan Barang Rusak yang masih menunggu (sama dengan Setujui).
3. Stok sistem dibaca saat itu (dikunci), selisih = angka kantor − stok; `applySOStockAdjustment` membetulkan stok.
4. Baris ditandai `APPROVED` (pemutus = pengguna kantor), nilai selisih (`variance_cost_value`) mengikuti angka kantor,
   catatan keputusan "Hitung kantor, saksi: …", dan jejak `STOCK_OPNAME_ITEM_OFFICE_COUNT` di audit log.
5. Permintaan hitung ulang yang masih terbuka selesai dengan sendirinya (barang sudah diputuskan; HRIS tidak lagi
   menampilkannya, kiriman hitung ulang ditolak).

### 3.3 Layar Back Office › SO Bulanan

- Tombol **Hitung kantor** di setiap barang yang masih `PENDING` (Perlu diputuskan dan Menunggu hitung ulang).
- Penyaring baru **Belum dihitung penjaga**: barang toko (aktif, bukan jasa, stok tidak nol atau terjual 90 hari — sama
  dengan `hris.pos_branch_products`) yang belum ada di SO, dengan kotak cari.
- Jendela wajib: jumlah fisik (satuan dasar), saksi (centang dari akun kasir aktif cabang + penghitung barang tercentang
  otomatis, atau ketik nama lain), catatan opsional, peringatan barang; tombol **Simpan & setujui**.
- Kolom tabel baru **Hitung kantor**; Selisih akhir dan Sistem mengikuti angka kantor bila ada.

Catatan: Back Office tidak membaca data penjagaan HRIS, jadi "penjaga otomatis tercantum" diwujudkan sebagai
penghitung barang (penjaga yang mengirim hitungan ke-1/ke-2) yang tercentang otomatis.

### 3.4 HRIS (migrasi hris `0091`, view baca saja)

`hris.pos_so_monthly_items.variance_qty` = selisih kantor bila ada, lalu hitung ulang, lalu hitungan pertama. Kolom baru
di belakang: `office_counted_at`, `office_variance_qty`, `office_witnesses`, `counted_by_hris_employee_id`,
`guard_variance_qty` (selisih menurut hitungan terakhir penjaga; kosong bila penjaga tidak menghitung). Slip gaji
(Selisih SO) otomatis memakai angka kantor tanpa perubahan kode.

Urutan rilis: migrasi hris `0090` (Pelamar Diterima, `feat/hris-pelamar-diterima`) harus sudah di produksi atau ikut
rilis yang sama — nomor migrasi tidak boleh melompat dan `0091` dibuat sesudahnya.

## 4. Risiko dan pembatalan

- **Tinggi**: menyentuh stok dan dasar potongan gaji. Backup DB sebelum rilis.
- Migrasi hanya menambah kolom kosong (petshop) dan mengganti view (hris); membatalkan = kembalikan view `0083`, kolom
  boleh dibiarkan. Stok yang sudah dibetulkan lewat Hitung Kantor tidak dibalik otomatis (sama dengan Setujui biasa).

## 5. Tahap berikutnya

- **2b — DIBATALKAN owner 8 Des 2026 (rancangan disimpan, tidak dikoding):** selisih SO cabang tertentu akan
  memakai cara menanggung *Dibagi rata*, sehingga pengakuan per penjaga tidak diperlukan. Rancangan semula:
  **2b** (kata kunci "lanjut SO verifikasi kantor tahap 2b"): di HRIS › Hitung SO penjaga melihat hasil hitung kantor
  (barang, selisih, tanggal, saksi) → **Saya mengakui** / **Keberatan** (alasan wajib, hanya catatan); 3 hari tanpa
  jawaban = dianggap mengakui. Memakai kolom view `0091`.
- **3**: bonus pool per cabang + denda 1,5× tarif barang tidak dihitung (memakai `guard_variance_qty` vs selisih kantor).
