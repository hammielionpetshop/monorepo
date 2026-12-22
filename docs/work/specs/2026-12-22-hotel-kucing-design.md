<!-- markdownlint-disable MD013 -->

# Hotel Kucing (penitipan) — terima, menginap, keluar & bayar

**Status:** disetujui owner 2026-12-22, termasuk usulan U1–U6. Tahap 1 (`feat/bo-jasa-penitipan`)
Tahap 2 (`feat/bo-hotel-kucing`), dan Tahap 3 (`feat/bo-laporan-hotel`) selesai dibangun, bertumpuk; ketiganya diuji owner bersama.
Catatan bangun Tahap 2: migrasi `0100`; Panduan baru di tab Hotel (14 langkah); bila nota dibuat ulang, bonus
groomer jatuh pada hari nota ulang dibuat.
**Tanggal:** 2026-12-22
**Domain:** Jasa & grooming (tab Grooming kasir) + POS & transaksi (pembuatan, batal, dan retur nota).
**Migrasi:** petshop, nomor berikutnya saat spec ditulis `0099` (cek ulang saat klaim).

## 1. Masalah

HOTEL CAT dijual sebagai barang biasa. Akibatnya stok minus dan muncul utang stok Rp 0 di tiap
penjualan. Tidak ada catatan kucing siapa yang sedang menginap, sejak kapan, makannya apa, dan kapan
dijemput. Jumlah hari dihitung kasir sendiri.

## 2. Keputusan owner

Oktober 2026:

1. Hotel adalah jasa, tanpa bonus.
2. Dibayar saat keluar menurut jumlah hari. Tidak ada DP; bayar nanti memakai piutang yang sudah ada.
3. Data saat masuk seperti grooming, ditambah tanggal masuk/keluar, makanan, dan mau di-grooming atau tidak.
4. Letaknya POS Kasir › Grooming › tab Hotel. Harga mengikuti tingkatan pelanggan.
5. Stok minus dan utang stok lama dibiarkan; owner yang membereskan (keputusan butir jasa, termasuk Hotel Cat).

22 Desember 2026:

6. Hari dihitung **per malam, minimal 1**. Masuk 22 keluar 24 = 2 hari; masuk dan keluar di hari yang sama = 1 hari. Tidak ada jam batas.
7. Grooming saat menginap masuk **satu nota saat keluar**. Groomer tetap dipilih dan bonusnya tetap jalan.
8. Makanan dari toko **dijual terpisah** sebagai barang biasa di nota keluar, stoknya berkurang.
9. Cabang yang menerima: **Toko Pusat, Toko Depan, Toko Markas, Toko Raja**.
10. Tanpa nomor dan tanpa batas kandang; cukup tampil jumlah kucing yang menginap.
11. Lewat rencana keluar: tanda merah "Lewat jadwal" + nomor telepon pemilik, hari terus dihitung.
12. Pengembalian uang lewat Retur dengan persetujuan Owner/GM, sama dengan grooming.

## 3. Usulan yang disetujui bersama spec ini (owner 2026-12-22)

- **U1. Harga** diambil saat kucing keluar (harga dan golongan pelanggan hari itu), sama dengan Grooming Ditahan. Saat masuk hanya tampil perkiraan.
- **U2. Nota hotel dibatalkan** (misalnya salah metode bayar): kucing tidak dianggap menginap lagi dan harinya tidak bertambah. Catatannya menjadi "Perlu nota ulang", dengan tanggal keluar terkunci, sampai dibuatkan nota baru atau dibatalkan beralasan.
- **U3. Kucing menginap tidak menahan tutup shift**, termasuk grooming yang dikerjakan selama menginap.
- **U4. Tanggal masuk mundur** boleh paling jauh 30 hari dengan alasan wajib. Dipakai untuk kucing yang sudah menginap ketika fitur ini tayang.
- **U5. Perpanjang menginap** = ubah rencana keluar lewat tombol; tanggal lama dan pengubahnya tercatat.
- **U6. Antar-jemput** kucing hotel belum dibuatkan alur sendiri. Ongkir tetap bisa ditambahkan lewat Tambah belanja sebagai antar barang.

## 4. Alur kasir

### 4.1 Terima

Tidak perlu shift terbuka karena belum ada uang.

1. Pilih atau daftarkan pemilik, lalu kucing (formulir yang sama dengan grooming).
2. Pilih jasa hotel, isi rencana keluar, kondisi, dan makanan: **dibawa pemilik** (jenis dan takaran wajib ditulis) atau **dari toko** (catatan boleh kosong).
3. Pilih mau di-grooming atau tidak. Bila ya, pilih jasanya. Groomer belum dipilih.
4. Simpan. Karcis 2 lembar tercetak (pemilik dan kandang) bernomor `HOTEL-<id>`. Satu catatan = satu kucing; dua kucing sepemilik = dua catatan.

Kucing yang masih menginap ditolak bila diterima lagi, di cabang mana pun.

### 4.2 Sedang Menginap

- Kartu per kucing: pemilik + telepon, tanggal masuk, rencana keluar, hari berjalan, perkiraan biaya, makanan, status grooming.
- Yang lewat jadwal di paling atas, bertanda merah. Judul tab memuat jumlah kucing.
- Tombol: **Keluar & Bayar**, **Catat Grooming**, **Ubah Rencana Keluar**, **Cetak Karcis**, **Batalkan** (alasan wajib).

### 4.3 Catat Grooming

- Pilih jasa grooming, groomer, dan kondisi saat dikerjakan. Karcis untuk groomer tercetak.
- Belum ada nota dan belum ada bonus. Bila salah, catatan dibatalkan dengan alasan lalu dibuat baru.
- Kucing yang diminta grooming tetapi belum dicatat: Keluar & Bayar bertanya dulu, "Catat sekarang" atau "Tidak jadi di-grooming".

### 4.4 Keluar & Bayar

Perlu shift terbuka.

1. Bila pemilik punya beberapa kucing menginap di cabang itu, kasir mencentang yang keluar (satu nota).
2. Tampil rincian: hotel (hari × harga) dan grooming per kucing.
3. Pilih **Lunas**, **Belum bayar (piutang)**, atau **Tambah belanja** (pindah ke keranjang Kasir untuk makanan dan barang lain).
4. Begitu nota tersimpan, kucing langsung tercatat keluar. Bila keranjang Tambah belanja ditinggal, kucing tetap tercatat menginap.

Jumlah hari dihitung ulang di server. Bila tanggal berganti di antara layar dibuka dan nota disimpan, nota ditolak dengan pesan untuk memuat ulang.

## 5. Status

| Status | Arti | Berikutnya |
|---|---|---|
| `MENGINAP` | Kucing di toko | `SELESAI` lewat nota, atau `DIBATALKAN` beralasan |
| `SELESAI` | Sudah keluar dan bernota | `PERLU_NOTA` bila notanya dibatalkan; `DIRETUR` bila baris hotelnya diretur penuh |
| `PERLU_NOTA` | Sudah keluar, nota dibatalkan, hari terkunci | `SELESAI` lewat nota baru, atau `DIBATALKAN` beralasan |
| `DIRETUR` | Uang hotel dikembalikan penuh | Kembali `SELESAI` bila returnya dibatalkan |
| `DIBATALKAN` | Tidak jadi / salah input | Akhir |

Retur sebagian hari tidak mengubah status. Tidak ada catatan yang dihapus.

Grooming pada nota yang dibatalkan mengikuti aturan sekarang: `grooming_orders` batal dan bonus gugur. Nota ulang membuat `grooming_orders` baru dari catatan grooming yang sama.

## 6. Data

**`products.product_kind`**: tambah `JASA_PENITIPAN`, label "Jasa Penitipan (tanpa stok)". Produk bernama persis `HOTEL CAT` ditandai lewat migrasi. Produk lain dibuat atau diganti Owner/GM di Data Produk.

**`hotel_stays`** (satu baris per kucing):

```text
id, branch_id, customer_id, pet_id, product_id
checked_in_at, checked_in_by_id, backdate_reason
planned_out_on (date), checked_out_at, checked_out_by_id
condition, food_source (PEMILIK | TOKO), food_note
grooming_requested, grooming_product_id
status, transaction_id, transaction_item_id, billed_days
cancelled_at, cancelled_by_id, cancel_reason, ticket_print_count
unik: pet_id selama status MENGINAP; transaction_item_id bila terisi
```

**`hotel_stay_groomings`** (grooming yang dikerjakan selama menginap):

```text
id, hotel_stay_id, product_id, groomer_id, condition
recorded_by_id, recorded_at, ticket_print_count
status (TERCATAT | DIBATALKAN), cancelled_by_id, cancelled_at, cancel_reason
```

Terima, ubah rencana keluar, batal, dan nota ulang juga masuk `audit_logs`.

Izin memakai `grooming.order.manage` yang sudah ada, jadi tidak ada izin baru. Cabang tidak diberi pengaturan tersendiri: hotel tersedia bila produknya punya harga di cabang itu, sama dengan jasa grooming. Harga di empat cabang butir 9 diperiksa sebelum rilis Tahap 2.

## 7. Titik sentuh kode

- `lib/product-kind.ts`: jenis baru. `isServiceKind` otomatis menganggapnya jasa, jadi stok, retur, batal, dan dokumen stok ikut aman.
- `transaction-service.ts`: baris membawa `hotel: { stayId }`. Dalam transaksi DB nota: kunci catatan, cocokkan pemilik/produk/jumlah hari, simpan, tandai `SELESAI`. Sesudah Tahap 2, jasa penitipan tanpa data ini ditolak.
- Grooming dari hotel lahir sebagai `grooming_orders` berstatus `DIAMBIL` dengan `picked_up_at` = waktu keluar. Buku Bonus HRIS membaca tanggal diambil, jadi bonus masuk pada hari kucing keluar tanpa mengubah HRIS, dan tutup shift tidak tertahan.
- Nota hotel tidak dianggap `groomingNota` untuk ongkir, supaya U6 tidak meminta alamat delivery grooming.
- `void-service.ts` dan `retur-service.ts` (proses dan batal retur): ubah status menginap di transaksi DB yang sama.
- `api/pos/{bootstrap,products,open-bills}`: Tahap 2 menutup hotel dari tab Kasir dan dari Tahan F8.
- `api/pos/transactions` (zod) dan `cart-store.ts` (`isServiceLine`) wajib mengenal `hotel`; bila tidak, datanya terbuang diam-diam atau qty bisa diubah di keranjang.
- Promo dan diskon per barang memakai mesin yang ada. Jasa boleh kena promo (glosarium), jadi hotel ikut.

## 8. Tahap

| Tahap | Isi | Yang bisa diuji owner | Risiko |
|---|---|---|---|
| 1 | Jenis Jasa Penitipan; HOTEL CAT ditandai jasa, **tetap dijual dari tab Kasir** | Jual HOTEL CAT: stok tidak berubah, tidak ada utang stok baru | Sedang |
| 2 | Tabel, aturan, dan layar tab Hotel lengkap; hotel ditutup dari tab Kasir | Seluruh bagian 4 | Tinggi (uang kasir) |
| 3 | Back Office: riwayat dan laporan hotel per cabang dan periode | Laporan cocok dengan nota | Rendah |

Tahap 2 dikerjakan dalam satu branch: server dan tesnya dulu, lalu layar. Penutupan dari tab Kasir harus tayang bersama layarnya, supaya toko tidak pernah kehilangan cara menjual hotel.

Akibat Tahap 1: HOTEL CAT tidak lagi bisa dijual lewat Bulk Sale (berlaku untuk semua jasa). Sebelum rilis dicek apakah pernah terjual lewat sana, dan apakah ada cabang dengan sisa stok positif; bila ada, dibicarakan dulu dengan owner.

## 9. Panduan, tanda Baru, changelog

- Tab Grooming belum punya Panduan. Tahap 2 membuat Panduan Hotel: Terima, Catat Grooming, Keluar & Bayar, Perpanjang, dan cara membetulkan bila salah. Panduan bagian grooming ditawarkan terpisah.
- Tab Hotel didaftarkan di `new-features.ts`; tiap tahap punya fragment changelog; kotak wajib memakai `RequiredGuard`.
- Glosarium "Hotel Cat (pending)" diperbarui di Tahap 1.

## 10. Pemeriksaan

- Tes unit: hitungan malam WIB (hari sama, lewat tengah malam, pergantian bulan).
- Tes DB: nota mengubah status; dua kasir bersamaan, yang kedua ditolak; jumlah hari dari layar salah ditolak; batal nota → `PERLU_NOTA` dengan hari terkunci → nota ulang; retur penuh dan pembatalannya; kucing sama tidak bisa menginap dua kali; grooming hotel berstatus `DIAMBIL`; stok tidak berubah.
- `pnpm typecheck`, `pnpm migrations:check`, `pnpm changelog:check`.
- Layar diuji owner di staging.

## 11. Rancangan Tahap 3: Riwayat Hotel Kucing

Back Office › Laporan › Riwayat Hotel Kucing (`/reports/hotel`), baca-saja, tanpa migrasi. Izin `grooming.report.view`
(Owner/GM/Manager), dibatasi cabang akun.

- **Pendapatan Hotel**: catatan `SELESAI` dan `DIRETUR` menurut tanggal nota. Pendapatan = baris hotel sesudah diskon (`netLineAmount`) − uang retur yang masih berlaku. Retur mengurangi tanggal nota asalnya, sama dengan Riwayat Grooming. Kucing yang diretur penuh tidak dihitung ekornya. Ada jumlah per cabang dan per jasa.
- **Sedang Menginap**: `MENGINAP` dan `PERLU_NOTA` saat ini, tanpa saringan tanggal.
- **Dibatalkan**: menurut tanggal batal, dengan alasannya.
- Grooming selama menginap hanya disebut namanya; uang dan bonusnya tetap di Riwayat Grooming & Bonus.
- Panduan baru 9 langkah; langkah terakhir Panduan tab Hotel ditambah kaitan ke halaman ini.

## 12. Di luar lingkup

Pesan tempat sebelum datang, DP, nomor/kapasitas kandang, pesan otomatis ke pemilik, alur antar-jemput hotel, dan pembersihan utang stok lama.
