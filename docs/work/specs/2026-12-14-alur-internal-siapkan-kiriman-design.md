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

## Tahap 2 — status PO mengikuti driver (branch `feat/internal-order-driver-status`)

Berlaku hanya untuk PO Internal yang sudah jadi nota dan cara kirimnya truk Gudang. Stok dan utang tidak berubah waktunya: pengirim berkurang saat nota dibuat, penerima bertambah saat Terima.

**Alur**
- `logistics.pos_truck_transfers.flow_status` = `READY` sejak notanya jadi; Surat Jalan dan trip menerimanya sebelum Dalam perjalanan. Belum ada nota = `NOT_READY`, tidak bisa masuk trip.
- `logistics.bo_transfer_departures` berisi PO yang barangnya sudah dibawa tetapi belum Dalam perjalanan: Ambil barang selesai, atau trip Berangkat untuk asal yang tidak punya langkah Ambil barang (Gudang). Hanya kejadian sesudah nota yang sekarang dibuat yang dihitung.
- Sesudah Ambil barang, Berangkat, atau kantor menambah nota ke trip berjalan, HRIS memanggil `POST /api/internal/hris/transfer-departed`. Back Office memeriksa sendiri ke view itu, lalu memakai logika Kirim yang sama (`qty_shipped` dari nota). HRIS tidak menulis ke kasir.

**Kondisi tak terduga**
- Pintu Back Office gagal: langkah driver tetap tersimpan; pekerjaan `logistics-kasir-check` mencoba lagi tiap 10 menit; Surat Jalan bertanda "Status di kasir menyusul".
- Driver lupa atau HP mati: POS Kasir › PO Internal › "Barang sudah dibawa, driver lupa" (izin `internal_transfer.approve`: Kepala Toko, GM, Owner) atau Back Office › PO Internal › Kirim, keduanya wajib alasan 5 huruf dan tercatat `IBT_SHIPPED_MANUAL`. Dari driver tercatat `IBT_SHIPPED_BY_DRIVER`.
- Nota dibatalkan sesudah dimuat: trip menandai batal; nota baru tidak mewarisi Ambil barang yang lama.
- Kirim Besok/Gagal: status tetap Dalam perjalanan karena barang sudah keluar dari cabang pengirim; surat jalannya mengikuti alur tertunda yang sudah ada.
- Toko menekan Terima sebelum driver menekan Terkirim: Terima tetap berlaku; surat jalan menjadi Diterima.
- Ambil sendiri tetap lewat tombol Kirim kasir. PO yang sudah Dalam perjalanan saat rilis selesai dengan cara lama; PO truk yang notanya sudah jadi tetapi belum dikirim mengikuti driver.

**Panduan yang diubah**: Siapkan Kiriman (langkah kasir menekan Kirim diganti status mengikuti driver, Terima, dan driver lupa) dan Trip Saya (Ambil barang/Berangkat mengubah status PO).

**Uji owner**
1. Buat PO Internal ke Toko Pusat, proses jadi nota, pilih Dikirim truk Gudang. PO langsung ada di Surat Jalan; statusnya belum Dalam Pengiriman.
2. Masukkan ke trip, Berangkat, lalu selesaikan Ambil barang di HP driver. Status PO menjadi Dalam Pengiriman.
3. Ulangi dengan asal Gudang: status berubah saat Berangkat.
4. Driver lupa: login Kepala Toko, POS Kasir › PO Internal, tandai sudah dibawa dengan alasan; cek Audit Log. Login kasir biasa: tombolnya tidak ada.
5. Ambil sendiri: tombol Konfirmasi Pengiriman tetap bekerja seperti dulu.
6. Toko tujuan menghitung dan menekan Terima; stok bertambah saat itu.
7. Baca Panduan Siapkan Kiriman dan Trip Saya.
