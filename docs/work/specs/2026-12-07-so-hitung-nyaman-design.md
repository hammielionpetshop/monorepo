# SO verifikasi kantor — Tahap 1: Hitung SO nyaman + SO Dasar

> **Ralat owner 7 Des (sesudah uji staging): aturan SO Dasar DIBATALKAN.** Sistem berjalan seperti biasa, tanpa tanda "SO Dasar" dan tanpa pengecualian potongan; potongan SO diatur owner sendiri di slip gaji. Bagian SO Dasar di bawah (§2.2, tanda di layar, tes) tidak dikoding/dihapus. Yang tayang hanya layar Hitung SO lebih nyaman + view barcode (hris 0087).


Tanggal: 2026-12-07. Lanjutan [Penjaga Produk + SO Bulanan](2026-12-03-penjaga-produk-so-bulanan-design.md).
Status: dikoding di branch `feat/hris-so-hitung-nyaman` (HRIS), belum tayang staging.

## 1. Keputusan owner yang dipakai (7 Des 2026)

- Periode SO 26 Nov–25 Des 2026 = **SO Dasar**: angka yang disetujui kantor = stok yang disepakati, **tanpa potongan**.
  Potongan mulai periode 26 Des 2026–25 Jan 2027.
- Layar Hitung SO dibuat lebih nyaman; isi layar diserahkan ke saran Claude.
- Tahap 2–4 (urutan disetujui owner): tombol "Pakai hitungan kantor" di SO Bulanan Back Office, bonus pool per cabang +
  denda barang tidak dihitung, tanda salah kirim/scan + Lacak Selisih.

## 2. Yang dikerjakan di Tahap 1

### 2.1 Layar Saya › Hitung SO (HRIS, HP karyawan)

| Bagian | Isi |
|---|---|
| Kotak cari | nama, SKU, **atau barcode**. Barcode/SKU persis + Enter (alat scan berperilaku seperti keyboard) langsung membuka barang itu. |
| Tombol **Scan** | kamera HP (fitur `BarcodeDetector` browser, ada di Chrome Android). HP yang tidak mendukung: tombol tidak tampil, cari tetap bisa diketik. Kamera hanya dipakai di HP, tidak ada foto yang disimpan. |
| Garis kemajuan | per cabang: "x dari y barang terkirim · sisa n barang · sisa n hari" (hari dihitung ke batas tgl 25). |
| Pilihan tampilan | Belum dihitung / Hitung ulang / Sudah terkirim / Semua, beserta jumlahnya. Bila ada hitung ulang, layar membuka di "Hitung ulang". Saat mencari, semua barang ikut dicari. |
| Urutan | dikelompokkan per kategori (urutan kategori lalu nama, seperti sebelumnya). |
| Isian jumlah | kotak angka besar, keyboard angka HP, tombol − dan + besar. |
| Tanda SO Dasar | kotak keterangan bila periode = SO Dasar. |

Tetap: **hitung buta** (stok sistem tidak pernah tampil; barcode bukan angka stok), satu barang dikirim satu per satu,
hitung ulang tidak menampilkan isian pertama, laporan barang rusak menunggu tetap ditandai.

### 2.2 Aturan SO Dasar (gaji)

- `SO_BASELINE_PERIODS = ['2026-11-26']` di `apps/hris/modules/payroll/rules/so-variance.ts`.
- Barang SO Bulanan dari periode SO Dasar **tidak pernah** masuk Selisih SO di slip, walau disetujui sesudah 25 Des
  (dulu: masuk periode menurut tanggal disetujui → persetujuan sesudah 25 Des akan kena potong di periode Januari).
- Denda terlambat SO Bulanan untuk periode SO Dasar = Rp0 (tafsir Claude atas "tanpa potongan"; denda saat ini memang Rp0).
- Potongan › Selisih SO menampilkan kotak "SO Dasar — tanpa potongan" untuk periode itu.
- Bonus Tugas Hitung Bantuan (helper gudang) **tidak** diubah — itu bonus, bukan potongan.

### 2.3 Teknis

- Migrasi hris `0087_so_barcodes.sql`: view baca `hris.pos_product_barcodes` (barcode utama `petshop.products.barcode`
  + `petshop.product_barcodes`, hanya produk BARANG). Tidak ada tabel/data yang diubah. Stub tes diperbarui.
- `myCountScreen` mengirim `barcodes`, `today`, `baseline`.
- Tes: unit `isSoBaseline`; integrasi SO-4 dipindah ke periode 2027 (2026-11-26 sekarang SO Dasar) + tes baru SO Dasar
  (disetujui 10 Des dan 27 Des 2026 → tidak ada potongan maupun denda, layar kantor rowCount 0).
- Panduan: menu Hitung SO belum punya Panduan (tombol `Guide`). Ditawarkan ke owner, belum dibuat.

## 3. Analisa usulan alur owner (7 Des 2026 dini hari)

Usulan owner: karyawan hitung → kirim → kantor cek; yang cocok dengan sistem = aman; yang tidak cocok → hitung ulang
**1 kali** → masih beda → kantor datang ke toko, karyawan menghitung langsung **disaksikan kantor** → bila angkanya
tetap sama, penjaga **mengakui** barang itu hilang.

Penilaian Claude: **cocok dan adil**, dan hampir semua sudah ada di sistem:

| Langkah owner | Sudah ada? | Catatan |
|---|---|---|
| Karyawan hitung, kirim | Ya (SO-2) | buta, satu per satu |
| Kantor lihat cocok/tidak | Ya (SO-3) | Back Office › SO Bulanan menampilkan selisih; yang cocok ditekan Setujui |
| Hitung ulang 1 kali | Ya (SO-3) | aturan sekarang "maksimal 2 kali hitung" = 1 kali hitung ulang, persis usulan owner |
| Kantor datang, hitung disaksikan | **Belum** → Tahap 2 | tombol "Pakai hitungan kantor": kantor mengisi angka hasil hitung bersama |
| Penjaga mengakui | **Belum** → usul tambahan Tahap 2 | lihat 3.1 |

### 3.1 Usul tambahan untuk Tahap 2 (menunggu jawaban owner)

1. **Tombol "Setujui semua yang cocok"** di SO Bulanan Back Office — menghemat waktu kantor; hanya barang selisih 0.
2. **Hitung disaksikan** = jalan resmi ketiga sesudah hitung ulang: kantor mengisi angka + nama saksi + catatan.
   Angka ini yang mengubah stok dan menjadi dasar tanggungan.
3. **Pengakuan penjaga di HRIS**: sesudah hitung disaksikan, penjaga melihat "Barang X kurang 2 pcs (hitung bersama
   tgl …, saksi …)" lalu menekan **Saya mengakui**. Pertanyaan ke owner: bila penjaga tidak menekan dalam 3 hari,
   apakah dianggap mengakui? (saran Claude: ya, dianggap mengakui, supaya gaji tidak tertahan).
4. Bila hitung bersama **berbeda** dari hitungan ke-2 penjaga → hitungan penjaga salah → tidak dapat bonus barang itu
   (sudah sesuai keputusan Tahap 3); selisih dihitung dari angka hitung bersama.
5. Kunjungan kantor dikumpulkan: satu kunjungan per cabang untuk semua barang yang masih beda, supaya hemat waktu.
6. Untuk SO Dasar (Desember) alur sama, hanya tanpa potongan.
