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

## Tahap 2 — `feat/hris-siapkan-kiriman-foto` (bertumpuk di atas Tahap 1, izin owner 11 Des)

Tanpa migrasi.

- **Penyimpanan foto di HP** `apps/hris/lib/photo-drafts.ts`: IndexedDB `hris-photo-drafts`, satu catatan per langkah
  (kunci mis. `trip:<id>:deliver:<visit>`, `self:<trip>:finish`, `prep:<report>`), isi beberapa slot foto. Ditulis tiap
  foto berubah, dihapus sesudah langkah tersimpan di server, sesudah tombol Batal, atau otomatis lewat 3 hari. Gagal
  menyimpan (mode privat/HP penuh) → foto tetap dipakai dari memori seperti sebelumnya. Isian teks (alasan, cara bayar)
  tidak disimpan.
- Dipakai di Trip Saya (Berangkat, kunjungan, Terkirim + bukti transfer + foto masalah, titik toko, Laporan Pulang,
  belanja, ambil barang per nota, Menuju/Sampai Garasi), Lapor masalah, Jemput retur, Antar Sendiri (Foto 1/2/3,
  Kirim Besok/Gagal, titik toko). Foto yang dipulihkan diberi tahu ("… foto … dipulihkan dari HP").
- **Tahan tombol Kembali** `modules/logistics/ui/hold-back.tsx`: selama langkah terbuka ada entri riwayat tambahan
  (state Next.js disalin); Kembali → jendela "Keluar dari langkah ini?" (Tetap di sini / Keluar). Trip Saya, Antar
  Sendiri, Siapkan Kiriman (saat kamera terbuka atau foto masih dikirim).
- **Siapkan Kiriman kamera tetap terbuka**: tiap jepretan masuk antrean di HP (slot NOTE/GOODS), dikirim satu per satu
  (nota dulu); batas 5/20 dihitung termasuk antrean; gagal → kotak merah Coba kirim lagi / Buang foto belum terkirim;
  Sudah siap mati selama antrean belum kosong.
- Buku Panduan `/my-trips` dan `/logistics/load-reports` diperbarui (langkah "Baru (12 Des 2026)" → ganti tanggal rilis
  produksi di branch rilis).
- Di luar cakupan (layar kantor/gudang): rincian trip kantor, Barang Kembali gudang.

### Uji owner (Tahap 2)

1. Siapkan Kiriman: Foto nota → jepret 2 kali tanpa menutup kamera → keduanya tampil; Foto barang → jepret 3 kali.
2. Saat mengirim, matikan data HP → jepret → kotak merah; nyalakan data → Coba kirim lagi → terkirim.
3. Trip Saya (akun uji staging ujidriver): Terkirim → jepret 2 foto barang → keluar aplikasi (tutup tab/geser) →
   buka lagi → tekan Terkirim di toko yang sama → 2 foto dipulihkan.
4. Di langkah mana pun tekan tombol Kembali HP → muncul Keluar dari langkah ini?; Tetap di sini tidak menutup langkah.
5. Tekan Batal lalu buka langkah yang sama → foto tidak muncul lagi. 6. Baca Buku Panduan Trip Saya & Siapkan Kiriman.

## Tahap 3 (belum)

Nota "Diantar kurir cabang" hanya ke pengantar yang dipilih kasir, kartu Beranda, status di HP driver (Ambil barang di Toko Pusat).
