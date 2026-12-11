<!-- markdownlint-disable MD013 -->

# Siapkan Kiriman (Laporan Muat Toko → daftar otomatis)

Keputusan owner 11 Des 2026 (rincian percakapan di berkas serah-terima lokal). Tiga tahap, **dirilis sekaligus** sesudah Tahap 3
(owner 11 Des 2026). Tahap 2–3 dibangun bertumpuk di atas branch Tahap 1 atas izin owner.

## Tahap 1 — `feat/hris-siapkan-kiriman`

- Menu samping Logistik "Antar Cabang" → **Pengiriman Toko**; tab Laporan Muat Toko → **Siapkan Kiriman** (alamat tetap `/logistics/load-reports`). Tab Antar Sendiri tidak diganti nama di tahap ini.
- Daftar **Belum disiapkan** dihitung langsung dari kasir (`logistics.pos_branch_sales`): cabang kasir yang saklarnya `logistics.load_report_on` = Ya, `delivery_method = TRUCK`, tidak batal, bertanggal sejak `logistics.load_prep_from` (isi awal 12 Des 2026, ubah ke tanggal rilis lewat Pengaturan), belum ada di kiriman yang berlaku. Tanpa tabel antrean; nota batal / ubah cara kirim otomatis keluar.
- **Mulai siapkan** membuat `load_reports` satu nota (DRAFT) dengan penanggung jawab (`holder_*`). **Ambil alih** mengganti penanggung jawab. Riwayat di `load_report_events` (START, TAKEOVER, CLOSE_NO_PHOTO).
- Hak menyiapkan: penempatan di cabang itu (semua jabatan), Perbantuan yang berlaku, atau Pemilik/GM / hak `logistics.load_report.create` lingkup ALL. Hak lihat tetap `logistics.load_report.view`.
- **Perbantuan** (`logistics.load_helps`): wajib absen Masuk hari itu; berlaku sampai absen Pulang atau 23.59 WIB (dihitung saat dibaca, tanpa job); satu cabang sekaligus; Selesai bantu; tanpa persetujuan/uang. Nama penanggung jawab tampil "bantuan dari <cabang>".
- **Tutup tanpa foto** (hak baru `logistics.load_report.close`: Kepala Toko BRANCH, Kepala Gudang ALL, Pemilik/GM full access): nota Belum disiapkan → kiriman langsung DONE tanpa foto; kiriman DRAFT → DONE. Alasan wajib (`no_photo_reason`).
- Status 3 tingkat di Surat Jalan dan rincian trip (`prepStates`): Belum disiapkan / Sedang disiapkan · nama (bantuan dari …) / Sudah siap · n foto (atau tanpa foto). Hanya keterangan: trip/driver tidak ditahan.
- Migrasi: logistics 0030 (kolom holder/no_photo_reason, tabel load_report_events & load_helps, isi holder laporan lama), hris 0096 (pengaturan tanggal mulai + hak Tutup tanpa foto).
- Buku Panduan `/logistics/load-reports` (tombol di halaman daftar dan rincian).

### Jalan keluar (exit plan)

Batal siapkan (alasan) · Ambil alih · nota batal/ubah cara kirim di kasir keluar daftar sendiri (yang sudah disiapkan diberi tanda) · status tidak mengunci trip/driver · foto susulan · Tutup tanpa foto · saklar cabang Tidak mematikan semuanya.

### Langkah rilis (bersama Tahap 2–3)

1. Backup DB produksi. 2. Merge PR rilis (migrasi jalan otomatis). 3. Owner di Pengaturan: **Siapkan Kiriman mulai tanggal** = tanggal rilis, **Siapkan Kiriman di cabang** Toko Pusat = Ya.

### Uji owner (Tahap 1)

1. Kasir Toko Pusat buat nota Truk berpelanggan → muncul di Belum disiapkan. 2. Karyawan Toko Pusat (mis. Groomer) Mulai siapkan → foto nota + barang → Sudah siap. 3. Akun lain Ambil alih. 4. Karyawan Gudang absen Masuk → Perbantuan → bisa Mulai siapkan; nama tampil "bantuan dari Gudang". 5. Kepala Gudang lihat status di Surat Jalan. 6. Tutup tanpa foto oleh Kepala Toko/Gudang. 7. Baca Buku Panduan.

## Tahap 2 (belum)

Kamera tetap terbuka (foto berkali-kali, pola `photo-set` driver) + foto driver/kurir tersimpan di HP saat dijepret + tahan tombol Kembali.

## Tahap 3 (belum)

Nota "Diantar kurir cabang" hanya ke pengantar yang dipilih kasir, kartu Beranda, status di HP driver (Ambil barang di Toko Pusat).
