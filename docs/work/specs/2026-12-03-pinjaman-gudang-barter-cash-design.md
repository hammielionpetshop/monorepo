<!-- markdownlint-disable MD013 -->

# Pinjaman Gudang & Barter Cash (uang laci kasir yang bukan biaya)

Tanggal: 2026-12-03 · Status: **DIBATALKAN owner 2026-12-05** (PG-1..PG-4; kode PG-1 + PG-4 dikeluarkan dari staging, tidak pernah tayang produksi — lihat `docs/work/WIP.md`); keputusan owner 2026-12-03 di §7 ·
Dasar: [F2-2 Setoran](2026-11-08-f2-2-setoran-design.md), [F2-3 Pelunasan Otomatis](2026-11-08-f2-3-pelunasan-otomatis-design.md),
[F2-4 Supplier & Arus Kas](2026-11-09-f2-4-supplier-arus-kas-design.md), [F2-6 Modul Finance](2026-11-12-f2-6-modul-finance-design.md)

| Tahap | Branch (dasar `origin/main`) | Migrasi | Isi | Risiko |
|---|---|---|---|---|
| **PG-1** | `feat/pinjaman-gudang-laporan` | tidak | Pengaturan "kategori khusus", halaman Pinjaman Gudang (saldo per toko), laporan Barter Cash, Laba Rugi Finance tidak menandai kategori ini "belum jelas" | rendah (hanya baca) |
| **PG-2** | `feat/pinjaman-gudang-bayar-supplier` | petshop | Hutang Supplier: "Dibayar dari → Pinjaman laci Toko X" | tinggi (uang/hutang) |
| **PG-3** | `feat/pinjaman-gudang-potong-utang` | petshop | Pinjaman yang lunas ikut memotong utang internal toko ke Gudang (rantai F2-3) | tinggi — **hanya bila owner memilih §7 no. 1 = Ya** |
| **PG-4** | `feat/barter-cash-noncash` | tidak | Barter masuk hitungan verifikasi non-tunai shift (uang masuk rekening) | sedang |

Tiap tahap = satu worktree, klaim, staging, uji owner, PR. HRIS tidak disentuh.

## 1. Masalah

Laci kasir toko kadang mengeluarkan uang yang **bukan biaya toko**:

1. **Pinjaman Gudang** — uang laci dipakai membayar supplier untuk PO **Gudang** (contoh: jagung,
   ziolit, grit). Owner: "uang kasir itu nanti akan kembali ke gudang, ini hanya masalah pencatatan".
2. **Barter Cash** — pelanggan/kenalan mentransfer (QRIS/transfer bank) ke rekening toko lalu
   mengambil tunai dari laci. Uang toko tidak berkurang, hanya pindah dari laci ke rekening.

Keadaan sekarang (diperiksa kode `origin/main` 31ad78ea dan data 2026-12-02/03):

- Pengeluaran kasir disimpan di `shift_expenses`; kas yang harus disetor =
  hitungan kasir setelah pengeluaran (`deposit-rules.ts` `shiftDepositCash`). Jadi uang pinjaman
  dan barter **otomatis tidak ikut disetor** — tutup shift & setoran sudah pas.
- Pengeluaran kasir **tidak** disalin ke Pendapatan & Pengeluaran (F2-4 §3.4).
- Bayar supplier menolak Laci (`supplier-payables/_source.ts`), sehingga admin terpaksa memilih
  "Kas Tunai Toko" untuk pembayaran yang uangnya dari laci → saldo Kas Tunai Toko salah dan
  pembayaran tercatat dua kali (sekali di kasir, sekali di Hutang Supplier).
- Sisi uang masuk barter (QRIS/transfer) tidak tercatat di mana pun. Pemetaan metode bayar →
  rekening per cabang sudah ada (`payment_method_money_places`).
- Laba Rugi Finance menandai pengeluaran kasir yang kategorinya belum dipasangkan sebagai
  "belum jelas jenisnya" — kategori pinjaman/barter akan ikut ditandai.

Yang **sudah** dikerjakan owner di produksi (data, tanpa kode, 2026-12-02): kategori Pengeluaran
Kasir "Pinjaman Gudang" dan empat "Barter Cash – <metode>" (QRIS, Transfer BCA, dan dua metode
rekening), semuanya **tidak** dipasangkan ke kategori Arus Kas (benar: bukan biaya). Per
2026-12-03 belum dipakai kasir.

## 2. Keputusan owner yang sudah ada (2026-12-02)

1. Kasir sering tidak tahu PO mana → cukup catat kategori "Pinjaman Gudang" + keterangan
   supplier/barang + foto nota.
2. Pinjaman **harus punya saldo per toko** yang berkurang saat dibayar.
3. Pelunasan = **dianggap lunas lewat setoran** toko: saldo turun **otomatis saat setoran yang
   memuat shift itu diverifikasi**.
4. Dihitung **mulai sekarang**; catatan November tidak ikut.
5. Barter: kategori sementara **per metode bayar** (rekening ditentukan otomatis oleh metode +
   cabang). "bang toni" = barter cash.

## 3. PG-1 — Pengaturan, halaman Pinjaman Gudang, laporan Barter (tanpa migrasi)

### 3.1 Pengaturan "kategori khusus"

Disimpan di `app_settings` kunci `special_expense_categories` (JSON), diubah Owner/GM di
tab **Pengaturan** halaman Shift › Pinjaman & Barter (`/warehouse-loans`):

```json
{ "loans": [ { "categoryId": <id Pinjaman Gudang>, "borrowerBranchId": <id cabang Gudang> } ],
  "loanStartDate": "2026-12-03",
  "barter": [ { "categoryId": <id>, "paymentMethodId": <id metode> }, … ] }
```

- Identitas lewat **id**, bukan nama, supaya mengganti nama kategori tidak merusak hitungan.
- Kategori khusus hanya boleh disambungkan ke kategori Arus Kas berjenis **Bukan biaya**
  (`report_kind = NON_COST`, seperti Prive Owner) atau tidak disambungkan; sambungan ke kategori biaya ditolak.
- Peminjam lebih dari satu (owner 2026-12-03: "akan ada kemungkinan" pinjaman selain Gudang):
  satu kategori per peminjam. Halaman di §3.2 menampilkan saldo per toko **per peminjam**.
- Cabang peminjam tidak bisa memakai kategori pinjamannya sendiri di lacinya sendiri
  (kasir Gudang membayar supplier Gudang = bukan pinjaman). Ditolak saat kasir menyimpan.

### 3.2 Halaman Back Office › Keuangan › Pinjaman Gudang (dan peminjam lain)

Status tiap catatan **dihitung**, tidak disimpan (tidak ada tabel baru):

| Status | Syarat |
|---|---|
| Masih di toko (shift berjalan) | shift belum ditutup — kasir masih bisa mengubah/menghapus catatan |
| Belum disetor | shift ditutup, belum ada di setoran aktif |
| Menunggu verifikasi setoran | shift ada di `cash_deposit_shifts` aktif, setoran `PENDING` |
| **Lunas** | setoran yang memuat shift itu `VERIFIED` (koreksi setoran mengikuti setoran pengganti) |

- Ringkasan atas: saldo belum lunas per toko + jumlah catatan; peringatan bila catatan tanpa foto.
- Daftar: tanggal, toko, kasir, keterangan, nominal, foto, status, nomor setoran (tautan).
- Hanya catatan sejak `startDate`. Hak lihat: Owner/GM/Finance (izin yang sama dengan Setoran).
- Karena status dihitung, membatalkan/mengoreksi setoran otomatis mengembalikan status pinjaman.

### 3.3 Laporan Barter Cash

Halaman kecil (atau tab di halaman yang sama): per cabang, per metode, per hari — jumlah barter
dan rekening tujuan (dari `payment_method_money_places`). Tanda ⚠️ bila metode itu tidak
dipetakan ke rekening untuk cabang tersebut (mis. QRIS Toko Depan saat ini).

### 3.4 Laba Rugi Finance

Role DB Finance sengaja tidak boleh membaca `app_settings` (menyimpan rahasia), jadi Finance tidak
membaca pengaturan ini. Gantinya tanpa kode: sambungkan kategori kasir pinjaman/barter ke kategori
Arus Kas **Bukan biaya** (mis. "Pinjaman Gudang (laci)", "Barter Cash (laci)") di Kategori Kas →
Laba Rugi tidak menghitung dan tidak menandainya "belum jelas jenisnya".

## 4. PG-2 — Hutang Supplier dibayar dari pinjaman laci (migrasi)

- "Dibayar dari" mendapat pilihan **Pinjaman laci toko** → pilih satu/lebih catatan Pinjaman
  Gudang yang belum dipakai (boleh sebagian). Tidak memotong saldo Tempat Uang mana pun
  (uangnya sudah keluar dari laci dan sudah diperhitungkan saat tutup shift).
- Tabel baru `supplier_payment_loan_links` (pembayaran supplier ↔ `shift_expenses`, nominal);
  tidak diubah/dihapus — batal bayar = baris pembalikan, seperti pola F2-3.
- Halaman Pinjaman Gudang menampilkan "Dipakai untuk PO …" atau "Belum dicocokkan ke PO".
- Opsional (owner lebih suka isian tidak wajib): mencocokkan ke PO hanya membantu pemeriksaan,
  tidak memengaruhi status Lunas.
- Data lama yang terlanjur dobel ("Kas Tunai Toko" untuk uang laci) **tidak** diubah otomatis;
  dirapikan lewat batal bayar + bayar ulang oleh Owner/GM bila owner mau.

## 5. PG-3 — Pinjaman lunas memotong utang internal toko ke Gudang (bila disetujui)

Masalah yang diselesaikan: toko berutang ke Gudang untuk barang kiriman (IBT). F2-3 memakai
setoran toko untuk melunasi utang itu. Bila laci sudah meminjamkan uang ke Gudang, setoran toko
**lebih kecil** sebesar pinjaman → utang toko ke Gudang tampak lebih besar dari seharusnya, padahal
uangnya sudah diterima Gudang (dalam bentuk supplier Gudang yang dibayar).

Usul: saat setoran diverifikasi, di transaksi DB yang sama, pinjaman lunas pada shift-shift
setoran itu diperlakukan **seperti setoran langsung ke Gudang**: memotong utang internal toko
**kepada Gudang** paling lama dulu (baris `deposit_settlements` sumber baru `WAREHOUSE_LOAN`), sisa
= setoran bebas toko ke Gudang. Koreksi/batal setoran = pembalikan bernilai negatif (pola F2-3).
Tidak membuat catatan Pendapatan & Pengeluaran.

## 6. PG-4 — Barter masuk hitungan non-tunai

`computeNoncashExpected` (shift, metode M) = pembayaran transaksi metode M **+ barter kategori
metode M di shift itu**. Akibatnya saat Finance memverifikasi non-tunai, uang barter yang masuk
rekening ikut terhitung dan saldo rekening benar (perpindahan uang yang sudah ada). Ditampilkan
terpisah di layar verifikasi ("termasuk barter Rp…"). Catatan: verifikasi non-tunai **belum
pernah dipakai** di produksi — manfaat PG-4 baru terasa setelah Finance mulai memakainya.

**Status 2026-12-04:** dikerjakan lebih dulu dari PG-2/PG-3 atas keputusan owner (temuan verifikasi
non-tunai "lebih transfer" harus beres lewat PG-4, tanpa penolong sementara). Branch
`feat/barter-cash-noncash` bertumpuk di atas PG-1, rilis produksi bersama PG-1. Hanya baris shift
(pelunasan BO tanpa shift tidak punya laci → tanpa barter); shift yang masih berjalan tidak
diantrekan. Barter yang sudah diverifikasi lalu dihapus/diubah kasir tampil "angka sistem berubah
sesudah diverifikasi" (perilaku yang sudah ada).

## 7. Keputusan owner 2026-12-03

1. **PG-3**: **Ya** (owner: "ikuti saran anda") — pinjaman Gudang yang lunas dihitung sebagai
   pembayaran utang toko ke Gudang.
2. **Urutan** PG-1 → PG-2 → PG-3 → PG-4: **disetujui**.
3. **Peminjam lain**: "akan ada kemungkinan" → pengaturan mendukung lebih dari satu peminjam.
   Kategori "Pinjaman Kantor" sempat dibuat di DB produksi lalu dihapus lagi hari yang sama
   (owner: "tidak usah saja, saya keliru"; belum pernah dipakai).
4. **EDC** untuk barter: **tidak perlu**.

## 8. Uji

- Unit: status pinjaman dari kombinasi shift/setoran (termasuk batal & koreksi), validasi
  pengaturan, penolakan kategori khusus dipasangkan ke Arus Kas, penolakan di laci Gudang.
- Integrasi (PG-2/PG-3): bayar/batal bayar, verifikasi/koreksi setoran → saldo utang internal.
- Uji owner di staging dengan data salinan produksi sebelum PR ke `main`.

## 9. Cara membatalkan

- PG-1: tanpa migrasi; cukup kembalikan versi aplikasi. Pengaturan bisa dikosongkan.
- PG-2/PG-3: tabel/baris baru saja; batal = baris pembalikan. Backup DB sebelum rilis produksi.
