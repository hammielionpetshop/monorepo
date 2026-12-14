<!-- markdownlint-disable MD013 -->

# Alur pesanan internal mengikuti barangnya

Keputusan owner 14 Des 2026. Dua tahap, satu tahap satu rilis.

## Masalah (cek produksi 14 Des 2026, baca saja)

- Nota hasil PO Internal menyimpan cara kirim di `inter_branch_transfers.delivery_method`; notanya sengaja kosong supaya Surat Jalan tidak dobel. Siapkan Kiriman hanya membaca nota, sehingga 5 dari 5 PO Internal lewat truk sejak 12 Des tidak pernah muncul.
- Belum disiapkan tidak melihat surat jalan: 26 dari 30 nota di daftar sudah Terkirim, semuanya dari Gudang (saklar menyala untuk semua cabang sejak 11 Des).

## Alur tujuan (disetujui owner)

| Langkah | Siapa | Status |
|---|---|---|
| Buat PO | Toko tujuan | Menunggu persetujuan |
| Terima PO, buat dan cetak nota | Kasir cabang pengirim | Perlu disiapkan |
| Siapkan barang + foto | Karyawan cabang pengirim | Siap diambil |
| Ambil barang | Driver | Dalam perjalanan |
| Tekan Terkirim | Driver | Terkirim, menunggu dicek toko |
| Hitung barang, tekan Terima | Toko tujuan | Diterima |

- "Dalam perjalanan" dimulai saat driver mengambil, bukan saat selesai disiapkan.
- "Terkirim" dari driver tidak pernah menjadi "Diterima": stok dan utang internal toko tujuan lahir dari jumlah yang dihitung toko.
- Kiriman dari Gudang tanpa langkah siapkan: Dalam perjalanan saat trip Berangkat. Saklar Siapkan Kiriman cabang Gudang = Tidak (owner, lewat Pengaturan).

## Tahap 1 — `feat/hris-siapkan-kiriman-internal`

- Migrasi logistics `0034`: view `pos_branch_sales` membaca cara kirim nota internal dari PO Internal-nya + kolom `transfer_id`, `transfer_number`, `transfer_status`. `pos_truck_sales` / `pos_truck_transfers` tidak berubah, jadi Surat Jalan tidak dobel. Tidak ada data yang diubah.
- Nota internal lewat truk masuk Belum disiapkan sejak notanya dibuat (status PO `APPROVED`), bertanda Pesanan internal.
- Nota keluar dari daftar (`goneSql`) bila: ada kejadian `LOADED` (Ambil barang selesai); nota asal garasi di trip yang sudah Berangkat; surat jalan Terkirim / Perlu keputusan / Batal kirim; PO Internal diterima atau dibatalkan; nota kurir sedang dibawa atau Terkirim di Antar Sendiri. Status `ON_TRIP` saja tidak dipakai karena terpasang sejak trip Draft.
- Sekali dimuat, nota tidak kembali ke daftar walau Kirim Besok.
- Surat Jalan dan Trip Saya menampilkan status siapkan PO Internal (`transferPrepStates`).
- Panduan `/logistics/load-reports`: dua langkah baru, keterangan Kirim belum ditekan, dan driver lupa Ambil barang.

### Uji owner

1. Toko Raja buat PO Internal ke Toko Pusat; kasir Toko Pusat memprosesnya jadi nota, pilih Dikirim truk Gudang, jangan tekan Kirim → muncul di Siapkan Kiriman bertanda Pesanan internal dan "kasir belum menekan Kirim".
2. Tekan Kirim → tulisan itu hilang; pesanan tampil di Surat Jalan bertanda Belum disiapkan.
3. Karyawan Toko Pusat Mulai siapkan → foto → Sudah siap; Surat Jalan ikut berubah.
4. Nota Truk biasa dimasukkan ke trip yang belum berangkat → masih di Belum disiapkan. Driver Berangkat lalu Ambil barang → nota hilang dari daftar.
5. Nota lama yang sudah Terkirim tidak lagi ada di daftar.
6. Baca Panduan Siapkan Kiriman.

## Tahap 2 — status PO mengikuti driver (belum dikerjakan)

- Surat Jalan dan trip menerima PO Internal yang notanya sudah jadi, sebelum Dalam perjalanan.
- Ambil barang (atau Berangkat untuk Gudang) mengubah PO menjadi Dalam perjalanan lewat pintu internal Back Office, memakai logika Kirim yang sudah ada (`qty_shipped` dari nota). HRIS tetap tidak menulis ke kasir.
- Kondisi yang wajib ditangani: driver lupa atau HP mati (Kepala Toko/Kepala Gudang mengubah manual dengan alasan); pintu Back Office gagal (dicoba ulang, driver tidak tertahan); nota dibatalkan sesudah dimuat; Kirim Besok/Gagal; toko menerima sebelum driver menekan Terkirim; Ambil sendiri tetap lewat tombol Kirim kasir; PO yang sedang berjalan saat rilis selesai dengan cara lama.
- Stok dan utang tidak berubah waktunya: pengirim berkurang saat nota dibuat, penerima bertambah saat Terima.
