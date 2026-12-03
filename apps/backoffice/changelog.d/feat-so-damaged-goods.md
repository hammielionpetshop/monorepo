### Added
- **Laporan Barang Rusak dari HRIS (Penjaga Produk tahap 6).** Karyawan bisa melapor barang rusak/kedaluwarsa lewat HP
  (menu HRIS Saya › Lapor Barang Rusak, foto wajib per barang). Laporan masuk ke antrean **Approval Barang Rusak** yang
  sama dengan laporan dari kasir, ditandai "(lewat HRIS)". Kiriman ulang dari HP tidak membuat laporan dobel.
- **Tombol "Tutup menu SO di kasir"** di halaman Stock Opname (hanya Owner/GM). Saat ditutup, kasir tidak bisa membuat
  SO dari POS; Owner/GM tetap bisa. Setiap perubahan tercatat di log audit.

### Changed
- Alasan **"Hilang"** dihapus untuk laporan barang rusak baru (tinggal Rusak dan Kedaluwarsa). Barang hilang menjadi
  minus SO penjaganya. Laporan lama beralasan Hilang tetap tampil apa adanya.
- **SO Bulanan:** barang yang masih punya Laporan Barang Rusak menunggu keputusan **tidak bisa disetujui** dulu
  (tombol Setujui nonaktif, pesan jelas). Putuskan laporannya dulu, baru setujui SO-nya.
