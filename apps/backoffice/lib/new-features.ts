/**
 * Tanda "Baru" di menu / kotak fitur (permintaan owner 2026-10-11): supaya staf tahu ada fitur
 * yang baru rilis. Tanda tampil selama `NEW_BADGE_DAYS` hari sejak tanggal rilis, lalu hilang
 * sendiri — entri lama tidak perlu dihapus, tapi boleh dibersihkan sesekali.
 *
 * Cara pakai saat merilis fitur baru: tambahkan satu baris di `NEW_FEATURES` dengan kunci =
 * `href` menu (persis seperti di sidebar / navigasi POS) atau kunci bebas untuk kotak di dalam
 * halaman, dan nilai = tanggal rilis (WIB, `YYYY-MM-DD`).
 */
export const NEW_BADGE_DAYS = 7

export const NEW_FEATURES: Record<string, string> = {
  'fitur/uang-driver-pelunasan': '2026-12-18', // tab Ringkasan Uang Driver (rilis produksi 2026-12-18)
  'fitur/uang-driver-filter': '2026-12-16', // baris Filter di tab Uang Driver (rilis produksi 1.107.173)
  'fitur/transaksi-filter-tier': '2026-12-16', // filter Tier di Riwayat Transaksi (rilis produksi 1.107.173)
  'fitur/pindah-web': '2026-12-02', // tombol Pindah web F2-7a (hanya mode central; rilis produksi 1.107.142)
  'fitur/po-filter-periode': '2026-10-31',
  'fitur/transaksi-filter-kasir': '2026-10-31',
  'fitur/piutang-filter-periode': '2026-10-31',
  'fitur/piutang-per-pelanggan': '2026-12-05', // Laporan Piutang per pelanggan + layar kerja centang nota
  'fitur/hutang-supplier-bayar-sekaligus': '2026-12-08', // Hutang Supplier Tahap 2: Bayar Sekaligus di layar kerja
  'fitur/hutang-supplier-per-supplier': '2026-12-08', // Hutang Supplier per supplier + layar kerja supplier+cabang (tanggal disamakan dengan tanggal rilis produksi)
  'fitur/deposit-pelanggan': '2026-12-05', // Deposit Pelanggan 4a: Isi Deposit + lebih bayar jadi deposit + kolom Deposit
  'fitur/putihkan-piutang': '2026-12-05', // Putihkan sisa piutang (Owner/GM) + kolom Akumulasi Diputihkan
  'fitur/po-cari-produk': '2026-11-01', // kotak Cari Nama Produk di daftar Purchase Order
  'fitur/so-detail-cari-produk': '2026-11-01', // kotak cari nama produk/SKU di Detail Hasil Stock Opname
  'fitur/langkah-pengiriman': '2026-11-04', // langkah Pengiriman sebelum layar bayar kasir: ambil sendiri / kurir + pengantar + ongkir / truk (samakan dengan tanggal rilis saat merge)
  'fitur/cara-kirim': '2026-11-04', // pilihan wajib Cara kirim (bayar, Bulk Sale, Kirim PO Internal) + kolom/saringan Riwayat Transaksi + Ubah cara kirim (samakan dengan tanggal rilis saat merge)
  'fitur/utang-lama-jalankan': '2026-11-08', // tombol Jalankan pelunasan susulan + penyaring Utang lama, F2-3b-2
  'fitur/periksa-harga-jual': '2026-11-10', // tab Harga Jual Perlu Diperiksa di Tinjauan Modal & Margin (samakan dengan tanggal rilis saat merge)
  'fitur/utang-lama-pratinjau': '2026-11-08', // tombol Utang Lama di Utang Internal, F2-3b-1
  '/cash-counts': '2026-11-13', // menu Keuangan › Hitung Kas F2-6e-1 (rilis produksi 1.107.135)
  '/assets': '2026-11-12', // menu Keuangan › Aset F2-6d-1 (rilis produksi 1.107.134)
  '/recurring-costs': '2026-11-12', // menu Keuangan › Biaya Rutin F2-5a (tanggal rilis produksi)
  'fitur/pindah-dana': '2026-11-09', // Arus Kas › Pindah Dana F2-4c
  '/cash-flow/transfers': '2026-11-09', // menu Pindah Dana F2-4c
  'fitur/arus-kas-rapi': '2026-11-09', // Arus Kas F2-4b: tanggal uang, untuk bulan, Tempat Uang, batal beralasan, jenis kategori
  'fitur/dibayar-dari-supplier': '2026-11-09', // isian Dibayar dari (Tempat Uang) di form bayar supplier, F2-4a
  'fitur/ganti-satuan-dasar': '2026-11-02', // Migrasi Satuan Stok jadi Ganti Satuan Dasar 1 klik (samakan dengan tanggal rilis saat merge)
  'fitur/riwayat-satuan': '2026-11-19', // tab Riwayat Satuan di detail produk (samakan dengan tanggal rilis saat merge)
  'fitur/po-diskon': '2026-11-25', // kolom Diskon (Rp) di Buat/Edit PO & Cocokkan Harga Faktur (rilis produksi 1.107.140)
  'fitur/pengaturan-laci': '2026-12-05', // Pengaturan Laci Kasir (1/2 laci) di Pengaturan Cabang, multi laci Tahap 1 (rilis produksi 1.107.147)
  'fitur/pengeluaran-susulan': '2026-12-05', // Pengeluaran Susulan di detail Riwayat Shift (rilis produksi 1.107.147)
  'fitur/po-total-diterima': '2026-11-25', // Total Diterima + penjelasan Total Diterima vs Total pesanan di detail PO (rilis produksi 1.107.141)
  // Back Office — menu samping
  '/purchase-orders': '2026-10-10', // alur PO baru (tahap PO, harga menyusul)
  '/purchase-orders/supplier-payables': '2026-10-11', // Hutang Supplier (10 Okt) + foto bukti transfer (11 Okt)
  '/purchase-orders/retur': '2026-10-11', // Retur ke Supplier + Retur Internal
  '/purchase-orders/internal/payables': '2026-10-11', // Saldo Internal otomatis
  '/shift-history': '2026-10-11', // Riwayat Shift digabung per estafet
  '/cashier-variance': '2026-11-02', // laporan Minus Kasir (samakan dengan tanggal rilis saat merge)
  '/reports/receivables': '2026-12-05', // Laporan Piutang per pelanggan + putihkan + Deposit Pelanggan (sebelumnya foto bukti transfer 2026-10-11)
  '/reports/debt-payments': '2026-10-11', // "Lihat bukti"
  '/master-data/pets': '2026-10-12', // Data Kucing (jasa grooming)
  '/settings/groomers': '2026-10-12', // daftar groomer (jasa grooming)
  '/settings/money-places': '2026-11-08', // Tempat Uang + tautan metode bayar per cabang, F2-1a (rilis 1.107.118)
  '/deposits': '2026-11-08', // menu Setoran, F2-2 (samakan dengan tanggal rilis saat merge)
  '/master-data/uom-check': '2026-11-19', // Pemeriksaan Satuan (samakan dengan tanggal rilis saat merge)
  // POS
  '/pos/cash-deposits': '2026-11-08', // POS › Setor Tunai, F2-2 (samakan dengan tanggal rilis saat merge)
  '/pos/produk': '2026-10-11', // Retur Barang di menu Produk
  '/pos/grooming': '2026-10-12', // tab Grooming (terima kucing, karcis, delivery)
  '/pos/ongkir': '2026-11-04', // menu Ongkir: riwayat ongkir & pengantar cabang (samakan dengan tanggal rilis saat merge)
  '/pos/produk/retur': '2026-10-11',
  // Kotak di dalam halaman
  'retur-supplier-luar': '2026-10-11',
  'retur-internal': '2026-10-11',
  'retur-internal/barang-dikembalikan': '2026-10-11',
  'retur-internal/revisi-harga-beli': '2026-10-11',
  // Tambahan di dalam halaman (owner 2026-10-11: yang baru di dalam halaman juga ditandai,
  // supaya jelas APA yang baru — bukan hanya menunya)
  'fitur/foto-bukti-transfer': '2026-10-11', // kotak Foto Bukti Transfer + tautan "Lihat bukti"
  'fitur/daftar-pilih-kiriman': '2026-10-11', // daftar pilih kiriman di form Retur Internal
  'fitur/saldo-internal': '2026-10-11', // kotak Saldo Internal di Hutang Piutang Internal
  'fitur/estafet-shift': '2026-10-11', // baris Estafet di Riwayat Shift
  'fitur/po-belum-ada-harga': '2026-10-10', // tab Belum Ada Harga di daftar PO
  'fitur/kucing-pelanggan': '2026-10-12', // daftar kucing di detail pelanggan
  'fitur/jenis-produk-jasa': '2026-10-12', // pilihan Jenis (Barang / Jasa Grooming) di form produk
  '/reports/ongkir': '2026-11-04', // laporan Riwayat Ongkir (ongkir + pengantar + bonus) (samakan dengan tanggal rilis saat merge)
  '/reports/grooming': '2026-10-12', // Riwayat Grooming & Bonus (laporan jasa, bonus groomer & pengantar)
  'fitur/ganti-groomer': '2026-10-12', // tombol Ganti groomer di Riwayat Grooming
  'fitur/piutang-grooming': '2026-10-12', // tanda Grooming di Laporan Piutang
  'fitur/nilai-gratis-ongkir': '2026-10-12', // Pengaturan nilai gratis ongkir (ongkir standar) di Groomer & Pengantar
  'fitur/groomer-dari-hris': '2026-12-12', // kurir tahap 4: daftar groomer kasir dari Izin Groomer HRIS
  'fitur/kurir-klaim-di-hris': '2026-12-12', // kurir tahap 3: kasir tidak memilih pengantar, pengantar klaim bonus di HRIS
  'fitur/antar-barang-pengantar': '2026-10-12', // pilih pengantar saat ada ongkir di layar bayar + laporan antar barang
  'fitur/diskon-per-barang': '2026-10-13', // tombol Diskon per barang di keranjang kasir
  '/reports/discount-history': '2026-10-13', // laporan Riwayat Diskon
  'fitur/mesin-berat': '2026-10-12', // berat satuan besar dihitung otomatis (tab Satuan) + tanda Belum ada berat
  '/promos': '2026-10-15', // layar Promo otomatis (daftar, buat, nonaktifkan) — rilis P2
  'fitur/saklar-promo': '2026-10-15', // saklar darurat "matikan semua promo" di layar Promo — rilis P2
  'fitur/promo-kasir': '2026-10-15', // tanda promo otomatis pada baris keranjang kasir — rilis P2
  '/reports/promo': '2026-10-15', // Laporan Promo (efektivitas + peringkat toko) — rilis P2
  'fitur/promo-kuota': '2026-10-18', // kotak Batas kuota & stok di form Promo — rilis P3 (samakan tanggal ini dengan tanggal rilis P3)
  'fitur/promo-gratis': '2026-10-18', // bentuk "Beli X gratis Y" & "Bundling" di form Promo — rilis P4 (samakan tanggal ini dengan tanggal rilis P4)
  'fitur/ibt-tidak-dipenuhi': '2026-10-18', // penegasan item tidak dipenuhi di Transfer Internal (samakan dengan tanggal rilis saat merge)
  'fitur/pelunasan-filter-metode': '2026-10-18', // filter metode bayar di Riwayat Pelunasan (samakan dengan tanggal rilis saat merge)
  'fitur/pelunasan-nota-klik': '2026-10-18', // Nota Asal bisa diklik → detail nota di tab baru (samakan dengan tanggal rilis saat merge)
  'fitur/pelunasan-nota-popup': '2026-12-12', // Nota Asal dibuka sebagai jendela detail (hanya lihat) di halaman Riwayat Pelunasan, bukan tab baru (rilis 1.107.165)
  'fitur/nonaktif-customer': '2026-10-21', // tombol Aktifkan/Nonaktifkan status customer di Manajemen Customer (samakan dengan tanggal rilis saat merge)
  'fitur/so-ringkasan-selisih': '2026-10-21', // kotak Perkiraan Nilai Selisih + filter barang plus/minus di Review SO Besar (samakan dengan tanggal rilis saat merge)
  'fitur/so-hitung-ulang': '2026-10-21', // tombol Hitung Ulang di detail SO Besar yang sudah disetujui (samakan dengan tanggal rilis saat merge)
  'fitur/diskon-persen': '2026-10-21', // pilihan "Diskon %" di popup Diskon per barang (samakan dengan tanggal rilis saat merge)
  'fitur/penjualan-per-tier': '2026-10-22', // rincian per kelas harga (Retail/Reseller/Grosir) + margin di Penjualan per Produk (samakan dengan tanggal rilis saat merge)
  'fitur/laba-rugi-per-tier': '2026-10-22', // bagian Penjualan & Laba Kotor per Kelas Harga di Laporan Laba Rugi (samakan dengan tanggal rilis saat merge)
  'fitur/karcis-grooming-klik': '2026-10-24', // nomor karcis di Riwayat Grooming bisa diklik → detail nota di tab baru (samakan dengan tanggal rilis saat merge)
  'fitur/promo-nota-klik': '2026-10-24', // angka "Nota" di Laporan Promo bisa diklik → pop-up daftar nota (samakan dengan tanggal rilis saat merge)
  'fitur/so-input-satuan': '2026-10-25', // tombol "⊞ Satuan" di kolom Fisik SO Besar — ketik qty per satuan (1 SAK + 2 PCS) (samakan dengan tanggal rilis saat merge)
  'fitur/so-selesaikan-manual': '2026-10-25', // tombol "Selesaikan SO Besar" — SO Besar tak lagi tertutup otomatis (samakan dengan tanggal rilis saat merge)
  'fitur/so-laporan-tab-ditolak': '2026-10-25', // tab "Ditolak" terpisah di Laporan Stock Opname (samakan dengan tanggal rilis saat merge)
  'fitur/shift-trx-klik': '2026-10-25', // angka "Trx" di Breakdown Kasir (Detail Shift) bisa diklik → pop-up daftar nota (samakan dengan tanggal rilis saat merge)
  'fitur/laba-rugi-trx-klik': '2026-10-25', // angka "Jml Transaksi" per kelas harga di Laba Rugi bisa diklik → pop-up daftar nota (samakan dengan tanggal rilis saat merge)
  'fitur/detail-tier-inisial': '2026-10-25', // inisial kelas harga (ret/res/gro) di samping subtotal item di Detail Transaksi (samakan dengan tanggal rilis saat merge)
  'fitur/transaksi-tier-kolom': '2026-10-25', // kolom Tier (inisial kelas harga per nota) di Riwayat Transaksi + popup Transaksi per kasir (samakan dengan tanggal rilis saat merge)
  'fitur/shift-pelunasan-piutang': '2026-10-27', // tab Pelunasan Piutang + rincian rekonsiliasi Kas Expected di Detail Shift (samakan dengan tanggal rilis saat merge)
  'fitur/mutasi-stok-pihak': '2026-11-02', // kolom Pelanggan / Tujuan + nomor referensi bisa diklik di Mutasi Stok (samakan dengan tanggal rilis saat merge)
  'fitur/batalkan-po': '2026-11-05', // tombol Batalkan PO + panduan di detail PO Supplier (samakan dengan tanggal rilis saat merge)
  'fitur/grooming-tahan': '2026-11-05', // tombol Tahan (karcis dulu, nota menyusul) di tab Grooming + tahanan di Sedang Dikerjakan (samakan dengan tanggal rilis saat merge)
  'fitur/promo-kelompok-campur': '2026-11-05', // tombol Kelompok campur (rasa/aroma bebas) di form promo (samakan dengan tanggal rilis saat merge)
  'fitur/promo-salin-ubah-tanggal': '2026-11-10', // tombol Salin jadi promo baru + Ubah tanggal di daftar Promo — rilis 1.107.123
  'fitur/po-dari-bongkaran': '2026-11-06', // Draft PO dari Laporan Bongkaran HRIS + lampiran foto surat jalan di detail PO (samakan dengan tanggal rilis saat merge)
  'fitur/ubah-isi-po': '2026-11-06', // tombol Ubah Isi PO / Tambah Barang + Buat PO Tambahan di detail PO Supplier (samakan dengan tanggal rilis saat merge)
  'fitur/pelunasan-otomatis': '2026-11-08', // F2-3: ringkasan sisa utang per cabang + kolom Umur di Utang Internal (samakan dengan tanggal rilis saat merge)
  'fitur/batal-bayar-utang-internal': '2026-11-11', // tombol Batalkan pembayaran manual di Riwayat Utang Internal (samakan dengan tanggal rilis saat merge)
  'fitur/po-kembalikan-modal': '2026-11-11', // tombol Kembalikan Modal di detail PO Selesai (samakan dengan tanggal rilis saat merge)
  'fitur/po-barang-kembali': '2026-11-11', // centang Barang kembali (tidak mengubah modal) di form Buat PO (samakan dengan tanggal rilis saat merge)
  'fitur/po-duplikat': '2026-11-11', // tombol Duplikat PO di detail PO Batal/Ditolak (samakan dengan tanggal rilis saat merge)
  'fitur/po-cari-supplier': '2026-11-11', // kolom Cari Supplier di filter daftar Purchase Order (samakan dengan tanggal rilis saat merge)
  'fitur/bebaskan-hutang-supplier': '2026-11-11', // tombol Bebaskan Hutang + tab Dihapus di Hutang Supplier (samakan dengan tanggal rilis saat merge)
  'fitur/po-dokumen-harga': '2026-11-11', // centang Tampilkan harga di PDF/foto PO Supplier (samakan dengan tanggal rilis saat merge)
  'fitur/saldo-awal-tempat-uang': '2026-11-12', // kolom Saldo awal 1 Nov 2026 di Tempat Uang, F2-6a-1 (rilis 1.107.132)
  'fitur/koreksi-bulan-lalu': '2026-11-14', // Koreksi bulan lalu di Arus Kas, F2-6f-3
  'fitur/kelola-kategori-kasir': '2026-11-14', // tambah/ganti nama/nonaktifkan kategori Pengeluaran Kasir di Kategori Kas
  'fitur/biaya-rutin-nominal-berubah': '2026-11-14', // centang Nominal berubah tiap bulan di Biaya Rutin
  'fitur/so-bulanan': '2026-12-04', // SO Bulanan dari penjaga produk HRIS: halaman periksa + Hitung Ulang (SO-3)
  'fitur/hitung-kantor': '2026-12-08', // SO Bulanan: Hitung Kantor disaksikan (verifikasi kantor Tahap 2a)
  'fitur/promo-paket': '2026-12-03', // bentuk Paket Harga Spesial + kartu slot di form Promo, S3 promo slot
  'fitur/panduan-setoran': '2026-12-05', // tombol Panduan di semua tab & jendela Setoran + petunjuk di Riwayat Shift (rilis produksi 1.107.149)
  'fitur/panduan-uang-shift': '2026-12-05', // Buku Panduan bab Uang Shift Harian (rilis 1.107.152)
  '/reports/month-end-position': '2026-12-09', // Posisi Akhir Bulan (rilis 1.107.160)
  '/purchase-orders/supplier-payables/reconcile': '2026-12-09', // Cocokkan Hutang Supplier (rilis 1.107.161)
  'fitur/uang-driver-batal-nota': '2026-12-14', // Uang Driver: Batalkan per nota/toko (rilis produksi 1.107.171)
  'fitur/uang-driver-tanya-tandai': '2026-12-16', // pertanyaan uang dari konsumen/driver saat pelunasan + koreksi catatan driver
  'fitur/titip-bayar-nota-lama': '2026-12-16', // Uang Driver Tahap 2: titipan toko untuk nota lama + peringatan di layar pelunasan
  'fitur/uang-driver-per-nota': '2026-12-16', // Uang Driver: Terima per nota + serahkan ke laci cabang
  'fitur/uang-driver': '2026-12-11', // tab Uang Driver di Setoran, tahap 1 baca-saja
  'fitur/salin-harga-ke-cabang': '2026-12-14', // Manajemen Harga: salin harga jual satu produk ke cabang lain (rilis 1.107.170)
  'fitur/po-internal-ikut-driver': '2026-12-14', // PO Internal truk: Dalam Pengiriman dari driver + tandai manual beralasan
  'fitur/jasa-penitipan': '2026-12-22', // Data Produk: jenis Jasa Penitipan (tanggal diganti tanggal rilis produksi)
  '/reports/hotel': '2026-12-22', // Laporan › Riwayat Hotel Kucing (tanggal diganti tanggal rilis produksi)
  'fitur/batal-bayar-supplier': '2026-12-30', // Hutang Supplier › Riwayat: Batalkan pembayaran (samakan dengan tanggal rilis produksi)
  'fitur/hotel-kucing': '2026-12-22', // Grooming › tab Hotel (tanggal diganti tanggal rilis produksi)
}

const DAY_MS = 24 * 60 * 60 * 1000

/** Tanggal rilis dihitung dari pukul 00.00 WIB hari itu. */
export function isNewFeature(key: string, now: Date = new Date()): boolean {
  const releasedOn = NEW_FEATURES[key]
  if (!releasedOn) return false
  const start = new Date(`${releasedOn}T00:00:00+07:00`).getTime()
  if (Number.isNaN(start)) return false
  const t = now.getTime()
  return t >= start && t < start + NEW_BADGE_DAYS * DAY_MS
}
