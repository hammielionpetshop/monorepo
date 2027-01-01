/**
 * Tanda "Baru" HRIS (permintaan owner 2026-11-01, sama dengan kasir `apps/backoffice/lib/new-features.ts`).
 * Tanda tampil selama pengaturan "Tanda Baru tampil" (awal 7 hari) sejak tanggalnya, lalu hilang sendiri.
 *
 * WAJIB tiap update HRIS yang menambah menu atau bagian halaman baru: tambah satu baris di sini.
 * - Kunci = `href` menu persis seperti di `lib/nav.ts`, atau `fitur/...` untuk bagian di dalam halaman
 *   (dipasang dengan `<NewBadge feature="fitur/..." />`).
 * - Nilai = tanggal WIB `YYYY-MM-DD`: tanggal tayang staging selama HRIS belum rilis; diganti tanggal
 *   rilis produksi di branch rilis.
 */
export const NEW_FEATURES: Record<string, string> = {
  'fitur/cabang-biaya-bongkaran': '2026-12-16', // Pengaturan: cabang yang menanggung biaya bongkaran (tanggal = tayang staging, diganti tanggal rilis)
  'fitur/titip-bayar-nota-lama': '2026-12-16', // Terkirim: titip bayar nota lama terpisah dari cara bayar; diterima di BO Uang Driver
  'fitur/slip-hari-dibetulkan': '2026-12-15', // slip mingguan: tanda Dibetulkan + keterangan uangnya ikut gaji bulanan
  // Foto profil Tahap 1–4 (owner 12 Des 2026; tanggal = rilis produksi HRIS 1.33.0)
  'fitur/foto-profil': '2026-12-12', // foto di Karyawan › halaman orang + Profil Saya, klik diperbesar
  'fitur/ganti-foto-sendiri': '2026-12-12', // Tahap 2: tombol Ganti foto di Profil Saya + Riwayat foto profil di halaman orang (HR)
  'fitur/ganti-email-login': '2026-12-12', // Tahap 4: Email login di Profil Saya + kotak Email login di pengajuan Ubah data diri
  // Siapkan Kiriman Tahap 1 (owner 11 Des 2026; tanggal = tayang staging, diganti tanggal rilis produksi)
  'fitur/status-siapkan-kiriman': '2026-12-11', // status Belum disiapkan / Sedang disiapkan / Sudah siap di Surat Jalan + rincian trip
  'fitur/perbantuan-siapkan-kiriman': '2026-12-11', // tombol Perbantuan di Siapkan Kiriman
  // Alur internal Tahap 1 (owner 14 Des 2026; tanggal = tayang staging, diganti tanggal rilis produksi)
  'fitur/siapkan-kiriman-internal': '2026-12-14', // pesanan internal lewat truk masuk Siapkan Kiriman
  // Siapkan Kiriman Tahap 3 (owner 11 Des 2026)
  'fitur/beranda-siapkan-kiriman': '2026-12-11', // kartu Beranda nota belum disiapkan / kiriman yang sedang Anda siapkan
  'fitur/siapkan-kiriman-kurir': '2026-12-11', // nota Diantar kurir cabang di Siapkan Kiriman (owner 12 Des 2026: semua karyawan cabang)
  'fitur/siap-barang-trip-saya': '2026-12-11', // status barang siap di Trip Saya saat Ambil barang
  // Kurir = semua karyawan cabang Tahap 2 (owner 12 Des 2026; tanggal = tayang staging, diganti tanggal rilis produksi)
  'fitur/perbantuan-antar-sendiri': '2026-12-12', // kotak Perbantuan di Antar Sendiri: antar nota kurir cabang lain
  'fitur/izin-groomer': '2026-12-12', // kurir tahap 4: Izin Groomer di Data Karyawan; kasir memilih groomer dari karyawan ber-izin
  'fitur/kurir-bonus-foto': '2026-12-12', // kurir tahap 3: nota kurir satu daftar, bonus ongkir ke yang memotret Terkirim (Foto 2)
  // Logistik tahap 5: menu Logistik kantor 20 jadi 8, lima bertab (owner 9 Des 2026; tanggal = tayang staging)
  '/logistics/pengiriman': '2026-12-09',
  '/logistics/antar-cabang': '2026-12-11', // Siapkan Kiriman Tahap 1: menu samping jadi "Pengiriman Toko"
  '/logistics/uang-toko': '2026-12-09',
  '/logistics/toko': '2026-12-09',
  '/logistics/mobil': '2026-12-09',
  // Kantor tahap 2: Persetujuan, Karyawan, Kehadiran, Toko & Kinerja jadi menu bertab (owner 8 Des 2026; tanggal = tayang staging)
  '/kantor/persetujuan': '2026-12-08',
  '/kantor/karyawan': '2026-12-08',
  '/kantor/pelamar': '2026-12-08',
  '/kantor/jadwal-cabang': '2026-12-08',
  '/kantor/periksa-absen': '2026-12-08',
  '/kantor/rekap-kehadiran': '2026-12-08',
  '/kantor/pantau-tim': '2026-12-08',
  '/kantor/tugas-tim': '2026-12-08',
  '/kantor/rapor': '2026-12-08',
  // Saya: menu pribadi digabung jadi menu bertab + tombol Saya | Kantor (owner 8 Des 2026; tanggal = tayang staging)
  '/saya/tugas': '2026-12-08',
  '/saya/jadwal': '2026-12-08',
  '/saya/kehadiran': '2026-12-08',
  '/saya/pengajuan': '2026-12-08',
  '/saya/stok': '2026-12-08',
  '/saya/gaji': '2026-12-08',
  '/saya/info': '2026-12-08',
  // Kantor › Penggajian: 3 menu bertab menggantikan 31 menu gaji (owner 8 Des 2026; tanggal = tayang staging)
  '/penggajian/staf': '2026-12-08',
  '/penggajian/driver': '2026-12-08',
  '/penggajian/lepas': '2026-12-08',
  // Tampilan Gaji Saya Opsi A + C: gaji utama, diterima sebulan, jadwal tiap Selasa + tanggal 1 (owner 8 Des 2026; tanggal = tayang staging)
  'fitur/gaji-saya-sebulan': '2026-12-08',
  // Gaji 2 jenis tahap 4: uang mingguan di Pendapatan Saya + Buku Panduan 3 menu gaji (owner 7 Des 2026; tanggal = tayang staging)
  'fitur/uang-mingguan-saya': '2026-12-07', // kartu Uang mingguan + slip mingguan sendiri di Pendapatan Saya
  // Pelamar Kerja: link/QR lamaran umum + cek status + Pengaturan Lowongan (owner 7 Des 2026; tanggal = tayang staging)
  '/recruitment': '2026-12-07',
  '/recruitment/posting': '2026-12-07',
  // Alasan telat saat absen + foto absen bisa diperbesar (owner 3 Des 2026; tanggal = tayang staging)
  'fitur/alasan-telat-saat-absen': '2026-12-03', // kotak "Ada kendala?" di layar Absen sesudah Masuk telat
  'fitur/alasan-pulang-cepat-saat-absen': '2026-12-04', // jendela peringatan + alasan wajib saat Pulang sebelum shift selesai
  'fitur/foto-absen-perbesar': '2026-12-03', // klik foto di Foto Absen Hari Ini untuk melihat besar
  // Buku Panduan di tiap menu Pengaturan + Gaji Standar per cabang (owner 3 Des 2026; tanggal = tayang staging)
  'fitur/buku-panduan-pengaturan': '2026-12-03', // tombol Buku Panduan + pop-up pertama kali buka di 24 halaman Pengaturan
  'fitur/gaji-standar-cabang': '2026-12-03', // pilihan cabang di Pengaturan › Gaji Standar
  // Formulir data karyawan wajib + email login @hammielion.com (tanggal = tayang staging; diganti tanggal rilis produksi)
  '/employees/onboarding': '2026-12-02',
  'fitur/link-pendaftaran': '2026-12-02', // kartu Link pendaftaran di Karyawan › Formulir Data Karyawan
  '/accounts/login-policy': '2026-12-02',
  // F3-5b Panduan Karyawan (tayang staging 2026-11-29)
  '/guides': '2026-12-02',
  'fitur/ubah-panduan': '2026-12-02', // kartu Panduan Karyawan di Kantor › Pengumuman
  // F3-5a Pedoman Lapor (tayang staging 2026-11-28)
  '/guides/report': '2026-12-02',
  '/settings/report-guides': '2026-12-02',
  // F3-3a Papan Perubahan Aturan (tayang staging 2026-11-15)
  '/rule-board': '2026-12-02',
  'fitur/papan-perubahan-aturan': '2026-12-02', // tab Perubahan aturan di Kantor › Pengumuman + kartu Beranda
  'fitur/wajib-umumkan': '2026-12-02', // F3-3b langkah Pengumuman saat menyimpan pengaturan/tarif ritase wajib umumkan
  // F3-2 Pengumuman Darurat (tayang staging 2026-11-15)
  '/announcements': '2026-12-02',
  'fitur/pengumuman-darurat': '2026-12-02', // jendela Darurat di antrean
  // F2-7b web Logistik di alamat sendiri: kotak pintas Trip Saya di Beranda HRIS (tayang staging 2026-11-14)
  'fitur/web-logistik': '2026-12-02',
  // F2-7a tombol Pindah web ke gateway (tayang staging 2026-11-14)
  'fitur/pindah-web': '2026-12-02',
  // L2e Pengaturan bertanggal (tayang staging 2026-11-01)
  '/settings/general': '2026-12-02',
  '/settings/positions': '2026-12-02',
  'fitur/saran-role-kasir': '2026-12-02', // role terisi dari saran jabatan di kartu Akses kasir
  'fitur/tugas-lapangan-otomatis': '2026-12-02', // tanda "Otomatis (jabatan …)" di Izin tugas lapangan
  // Apa yang baru + tanda Baru (tayang staging 2026-11-01)
  '/whats-new': '2026-12-02',
  // L2f-1 Mesin Pengajuan, Pemberitahuan, Beranda (tayang staging 2026-11-01)
  '/requests': '2026-12-02',
  '/approvals': '2026-12-02',
  '/notifications': '2026-12-02',
  '/settings/request-types': '2026-12-02',
  'fitur/ajukan-ubah-data-diri': '2026-12-02', // tombol Ajukan perubahan di Profil saya
  'fitur/beranda-perlu-perhatian': '2026-12-02', // kartu Perlu perhatian di Beranda
  // L2f-2 (tayang staging 2026-11-01)
  'fitur/usulan-pengaturan-jabatan': '2026-12-02', // catatan + tombol Usulkan di Pengaturan Jabatan
  'fitur/buat-kode-lupa-password': '2026-12-02', // tombol di kartu Akun halaman orang
  // L3a Jam Kerja & Jadwal (tayang staging 2026-11-01)
  '/schedule': '2026-12-02',
  // L3b Absen dan Istirahat (tayang staging 2026-11-01)
  '/clock-in': '2026-12-02',
  '/attendance/assistance': '2026-12-02',
  '/attendance/todays-photos': '2026-12-02',
  '/attendance/schedule': '2026-12-02',
  '/attendance/closed-days': '2026-12-02',
  '/attendance/qr': '2026-12-02',
  '/settings/work-hours': '2026-12-02',
  // L3c Tinjau, Koreksi, dan Rekap (tayang staging 2026-11-02)
  '/attendance/review': '2026-12-02',
  '/attendance/corrections': '2026-12-02',
  '/attendance/day-notes': '2026-12-02',
  '/attendance/recap': '2026-12-02',
  '/my-attendance': '2026-12-02',
  'fitur/foto-absen-pilih-tanggal': '2026-12-02', // pilihan tanggal di Foto Absen Hari Ini
  'fitur/beranda-tinjau-absen': '2026-12-02', // kartu "Absen menunggu tinjauan" di Beranda
  // L3d Laporan Pulang, Serah Terima, Lapor Masalah (tayang staging 2026-11-02)
  '/handovers': '2026-12-02',
  '/report-problem': '2026-12-02',
  '/attendance/handovers': '2026-12-02',
  '/attendance/problem-reports': '2026-12-02',
  'fitur/laporan-pulang': '2026-12-02', // kartu "Laporan Pulang menunggu" di Absen
  'fitur/sudah-pindah-cabang': '2026-12-02', // pertanyaan "Sudah pindah cabang?" di Absen
  // L3e Libur dan Tukar (tayang staging 2026-11-02)
  '/days-off': '2026-12-02',
  '/swaps': '2026-12-02',
  '/attendance/days-off': '2026-12-02',
  '/attendance/work-requests': '2026-12-02',
  'fitur/beranda-libur': '2026-12-02', // kartu jatah libur, ajakan tukar, diminta masuk, pengganti di Beranda
  'fitur/jadwal-libur': '2026-12-02', // tanda Libur di Jadwal & Shift, Jadwal Saya, dan status Libur terjadwal di rekap
  // L3f Izin, Sakit, dan Cuti (tayang staging 2026-11-02)
  '/absence/submit': '2026-12-02',
  '/leave': '2026-12-02',
  '/absence/doctor-notes': '2026-12-02',
  '/attendance/on-behalf': '2026-12-02',
  'fitur/libur-cabang-tidak-masuk': '2026-12-02', // tab Tidak masuk di Libur Cabang
  'fitur/cabut-persetujuan': '2026-12-02', // tombol Cabut persetujuan di Persetujuan
  'fitur/sisa-cuti-orang': '2026-12-02', // kartu Sisa cuti + Sesuaikan sisa di halaman orang
  'fitur/beranda-surat-dokter': '2026-12-02', // kartu surat dokter belum disusulkan / izin menunggu di hari H
  // L3g Perlu Dijelaskan dan alpha (tayang staging 2026-11-02)
  '/clarifications': '2026-12-02',
  '/attendance/clarifications': '2026-12-02',
  '/attendance/missed-clock-in-habits': '2026-12-02',
  'fitur/ajukan-terlambat': '2026-12-02', // tombol Ajukan terlambat untuk lupa absen yang lewat batas
  'fitur/beranda-perlu-dijelaskan': '2026-12-02', // kartu hal perlu dijelaskan / tidak masuk berturut-turut di Beranda
  'fitur/status-alpha': '2026-12-02', // status Alpha di Catatan Hari Kerja, Rekap, Kehadiran Saya
  // L3h Lembur (tayang staging 2026-11-02)
  '/overtime': '2026-12-02',
  '/attendance/overtime': '2026-12-02',
  'fitur/ini-lembur': '2026-12-02', // jendela Ini lembur? di Absen sesudah Laporan Pulang
  'fitur/beranda-lembur': '2026-12-02', // kartu lembur belum diklaim di Beranda
  // L4a Komponen Gaji (tayang staging 2026-11-02)
  '/payroll': '2026-12-02',
  '/settings/salary-components': '2026-12-02',
  '/settings/standard-pay': '2026-12-02',
  'fitur/gaji-di-halaman-orang': '2026-12-02', // kartu Gaji di halaman orang
  'fitur/beranda-belum-ada-gaji': '2026-12-02', // kartu Belum ada gaji di Beranda
  '/payroll/waivers': '2026-12-02', // L4b Tiadakan Potongan
  '/settings/deductions-overtime': '2026-12-02', // L4b Potongan & Lembur
  'fitur/aturan-potongan': '2026-12-02', // L4b Aturan Potongan (sejak F3-5b di dalam daftar Panduan Karyawan)
  'fitur/hitungan-kehadiran': '2026-12-02', // tab Hitungan di Gaji Seseorang
  // L4c-1 Kehilangan Barang dan Minus Kas (tayang staging 2026-11-03)
  '/deductions/lost-items': '2026-12-02',
  '/deductions/cash-shortages': '2026-12-02',
  '/settings/loss-liabilities': '2026-12-02',
  'fitur/tautan-akun-kasir': '2026-12-02', // Tautan Akun Kasir di Minus Kas
  // L4c-2 Potongan Lain, Keberatan, urutan potongan (tayang staging 2026-11-03)
  '/deductions/other': '2026-12-02',
  '/settings/other-deduction-types': '2026-12-02',
  'fitur/tab-potongan': '2026-12-02', // tab Potongan di Gaji Seseorang
  'fitur/keberatan-potongan': '2026-12-02', // Keberatan Potongan dari pemberitahuan
  // L4d-1 Buku Bonus grooming dan ongkir (tayang staging 2026-11-03)
  '/bonuses/approvals': '2026-12-02',
  '/bonuses/ledger': '2026-12-02',
  '/settings/bonus-types': '2026-12-02',
  'fitur/tab-bonus': '2026-12-02', // tab Bonus di Gaji Seseorang
  'fitur/kartu-bonus': '2026-12-02', // kartu bonus grooming dan ongkir di Aturan Potongan
  // L4d-2 Bonus Bebas, Dana Disiplin & Dana Tidak Hadir (tayang staging 2026-11-03)
  'fitur/catat-bonus-bebas': '2026-12-02', // layar Catat Bonus Bebas
  '/funds': '2026-12-02',
  'fitur/bonus-bebas': '2026-12-02', // tab Bonus Bebas di Persetujuan Bonus
  'fitur/jenis-bonus-ketik': '2026-12-02', // jenis ketik di Jenis Bonus
  'fitur/kartu-dana-disiplin': '2026-12-02', // kartu Dana Disiplin di Aturan Potongan
  // L4e-1 Periode Slip, Tutup Slip, dan Cetak (tayang staging 2026-11-03)
  '/payroll/periods': '2026-12-02',
  'fitur/slip-gaji': '2026-12-02', // layar Slip, Tutup, dan Cetak
  'fitur/tab-slip': '2026-12-02', // tab Slip di Gaji Seseorang
  // L4e-2 Buka kembali, slip terakhir, Piutang Lain, Koreksi Periode Lalu (tayang staging 2026-11-03)
  '/payroll/receivables': '2026-12-02',
  'fitur/buka-kembali-slip': '2026-12-02', // Buka kembali / Minta buka kembali + riwayat versi di layar Slip
  'fitur/tutup-lebih-cepat': '2026-12-02', // Tutup lebih cepat slip terakhir
  'fitur/koreksi-periode-lalu': '2026-12-02', // tab Koreksi Periode Lalu di halaman periode
  'fitur/hapuskan-sisa': '2026-12-02', // Hapuskan sisa di Potongan Lain
  // L4f-1 Bayar Slip, Jadwal Bayar, Daftar Transfer, Sumber Uang (tayang staging 2026-11-03)
  '/payroll/pay-schedule': '2026-12-02',
  '/settings/money-sources': '2026-12-02', // F2-1b: kini daftar baca Tempat Uang Back Office (semula 2026-11-03)
  'fitur/bayar-slip': '2026-12-02', // tombol Bayar, kotak Pembayaran di Slip, angka Dibayar di periode
  'fitur/daftar-transfer': '2026-12-02', // Daftar Transfer + unduh CSV
  // L4f-2 Bayar di luar slip, Ringkasan Gaji (tayang staging 2026-11-03)
  'fitur/bayar-luar-slip': '2026-12-02', // kartu Bayar di luar slip di Jadwal Bayar
  'fitur/ringkasan-gaji': '2026-12-02', // tab Ringkasan di halaman periode + bentuk Finance
  // L4g-1 Pendapatan Saya, Slip Saya (tayang staging 2026-11-03)
  '/earnings': '2026-12-02',
  'fitur/unduh-slip-saya': '2026-12-02', // Unduh beberapa slip di Pendapatan Saya
  'fitur/beranda-urusan-gaji': '2026-12-02', // kartu Urusan gaji Anda di Beranda
  // L4g-2 Keberatan slip, Tautkan pembetulan, Pembetulan gaji periode lalu (tayang staging 2026-11-03)
  'fitur/keberatan-slip': '2026-12-02', // kartu Keberatan slip di Slip Saya
  'fitur/keberatan-slip-putuskan': '2026-12-02', // isi khas keberatan slip di Persetujuan + Tautkan pembetulan
  'fitur/beranda-keberatan-slip': '2026-12-02', // kartu keberatan menunggu pembetulan di Beranda
  'fitur/pembetulan-gaji': '2026-12-02', // tombol Pembetulan gaji periode lalu di Gaji Karyawan
  // L4g-3 Akses terbatas mantan karyawan, Total Diterima per Orang (tayang staging 2026-11-03)
  '/payroll/total-received': '2026-12-02',
  // L5a Kasbon: ajukan sampai uang diberikan + cicilan di slip (tayang staging 2026-11-03)
  '/advances': '2026-12-02',
  '/payroll/advances': '2026-12-02',
  'fitur/cicilan-kasbon-di-slip': '2026-12-02', // baris Kasbon (kelompok d) di slip, Slip Saya, dan cetak
  'fitur/kasbon-sesudah-diberikan': '2026-12-02', // L5b: Minta tunda, Terima pelunasan, Ubah jadwal, Hapus utang
  'fitur/uang-kasbon': '2026-12-02', // tab Uang Kasbon + CSV
  'fitur/kasbon-khusus': '2026-12-02', // tombol Kasbon Khusus di Gaji › Kasbon
  // L6 Logistik Minimal (tanggal tayang staging; diganti tanggal rilis produksi di branch rilis).
  '/my-trips': '2026-12-02',
  'fitur/trip-saya-tab-selesai': '2026-12-10', // Trip Saya: tab Berjalan/Selesai + posisi layar tetap (tanggal tayang staging)
  '/logistics/trips': '2026-12-02',
  '/logistics/trip-counts': '2026-12-02',
  '/logistics/vehicles-routes': '2026-12-02',
  '/attendance/trip-attendance': '2026-12-02',
  'fitur/titik-garasi': '2026-12-02', // titik garasi + pagar uji di Mobil & Rute
  'fitur/beranda-trip': '2026-12-02', // kartu trip menggantung / pagar uji di Beranda
  '/settings/trip-rates': '2026-12-02',
  '/settings/wage-types': '2026-12-02',
  '/payroll/trip-wages': '2026-12-02',
  'fitur/beranda-upah-ritase': '2026-12-02', // kartu upah ritase belum bertarif / perlu dilihat di Beranda
  'fitur/slip-mingguan': '2026-12-02', // daftar minggu upah di Periode Slip + halaman satu minggu
  'fitur/beranda-upah-minggu-ini': '2026-12-02', // kartu Upah minggu ini di Beranda
  'fitur/kasbon-mingguan': '2026-12-02', // kasbon driver & kenek: cicilan per minggu upah (langkah Serahkan Uang)
  '/payroll/driver-fines': '2026-12-02', // Denda Driver & Kenek (L7c)
  '/settings/fine-types': '2026-12-02', // Jenis Denda (L7c)
  // L8a Laporan Bongkaran (tayang staging 2026-11-04)
  '/payroll/unloading': '2026-12-02', // Laporan Bongkaran: daftar, Laporan baru, rincian, Barang lain
  'fitur/bongkaran-berat': '2026-12-02', // Berat per Satuan + Berat berubah
  'fitur/beranda-bongkaran': '2026-12-02', // kartu bongkaran belum dibayar / perlu dilihat / berat berubah di Beranda
  '/employees/casual-workers': '2026-12-02', // Pekerja Lepas (KAR-L28)
  // L8b Bayar Bongkaran (tayang staging 2026-11-04)
  'fitur/bongkaran-bayar': '2026-12-02', // Bayar, Tanyakan dulu, Koreksi, Batalkan, Batal bayar, Lebih bayar, Per orang
  'fitur/pendapatan-bongkaran': '2026-12-02', // kartu Upah bongkaran + Uang belum saya terima di Pendapatan Saya
  'fitur/bongkaran-draft-po': '2026-12-02', // Asal barang (PO yang ada / datang dulu → Draft PO kasir) + kotak PO di Rincian
  // L9a Data awal final (tayang staging 2026-11-04)
  '/settings/go-live-readiness': '2026-12-02',
  'fitur/kasbon-bawaan': '2026-12-02', // tombol Bawaan sistem lama di Gaji › Kasbon
  // L9b Uji banding (tayang staging 2026-11-04)
  '/payroll/comparison': '2026-12-02',
  'fitur/legacy-code': '2026-12-02', // Kode lama, NIK, hubungan kontak darurat (L9c)
  // LT1a Surat Jalan + Data Toko (tayang staging 2026-11-04)
  '/logistics/delivery-notes': '2026-12-02',
  '/logistics/stores': '2026-12-02',
  'fitur/surat-jalan-di-trip': '2026-12-02', // langkah Surat jalan di form trip + bagian Surat jalan di rincian trip / Trip Saya
  'fitur/rekap-lewat-trip': '2026-12-02', // tabel Lewat trip di Rekap Kehadiran
  // LT1b-2a Alur trip HP driver (tayang staging 2026-11-04)
  '/logistics/fuel': '2026-12-02',
  'fitur/trip-hp-driver': '2026-12-02', // Siap Kirim, Terkirim/Kirim Besok/Gagal, Foto bak kosong, Sampai Garasi + amper, Laporan Pulang trip
  'fitur/beranda-logistik-tindak-lanjut': '2026-12-02', // kartu Beranda bensin, mobil perlu perhatian, surat jalan perlu keputusan
  // LT1b-2b Titik toko (tayang staging 2026-11-04)
  // LT1b-3 Uang dan laporan di toko (tayang staging 2026-11-05)
  '/logistics/store-money': '2026-12-02',
  '/logistics/store-reports': '2026-12-02',
  'fitur/cara-bayar-toko': '2026-12-02', // cara bayar + bukti transfer saat Terkirim, Lapor masalah di kunjungan
  'fitur/titik-toko': '2026-12-02',
  // LT2a Barang kembali + tertunda (tayang staging 2026-11-05)
  '/logistics/returned-goods': '2026-12-02',
  'fitur/logistics-delivery-notes-pending': '2026-12-02',
  // LT2b Potong nota + koreksi uang (tayang staging 2026-11-05)
  '/logistics/cashier-entries': '2026-12-02',
  'fitur/potong-nota': '2026-12-02', // keputusan Potong nota / Retur BO / Tidak dipotong di Laporan Toko, pilihan Harga beda di Lapor masalah
  'fitur/janji-bayar': '2026-12-02', // janji bayar sisa saat Bayar sebagian / Tempo, koreksi cara bayar salah tekan
  'fitur/nota-berubah-kasir': '2026-12-02', // pemberitahuan nota berubah / dibatalkan di kasir sesudah masuk trip, Tetap antar, kartu Beranda
  // LT3a Laporan Muat (tayang staging 2026-11-05)
  '/logistics/load-reports': '2026-12-11',
  // LT3b Antar sendiri (tayang staging 2026-11-05)
  '/logistics/self-delivery': '2026-12-02',
  'fitur/antar-sendiri-bonus': '2026-12-02', // tanda foto antar belum lengkap di bonus ongkir
  // LT3c Antar sendiri kantor (tayang staging 2026-11-05)
  '/logistics/self-delivery/office': '2026-12-02',
  'fitur/beranda-antar-sendiri': '2026-12-02', // kartu Beranda: antar belum kembali, Gagal perlu keputusan, tunai belum diterima
  'fitur/antar-sendiri-uang': '2026-12-02', // Lapor masalah + Koreksi cara bayar di tujuan antar sendiri
  '/logistics/money-checks': '2026-12-11', // Kurang Serah Uang Driver (dulu Terima Uang): kurang serah dari penerimaan BO › Uang Driver
  'fitur/uang-toko-antar-sendiri': '2026-12-02', // Uang dari Toko memuat antar sendiri (saringan sumber + cabang)
  'fitur/rincian-retur': '2026-12-02', // nama + jumlah + satuan barang retur di Lapor masalah // Pasang titik / Laporkan titik salah di kunjungan, tab Titik menunggu, kartu Titik toko, Buka peta, jarak Terkirim
  // LT5a Bensin + Dashboard + Di luar titik (tayang staging 2026-11-06)
  '/logistics/dashboard': '2026-12-02',
  '/logistics/off-site': '2026-12-02',
  '/logistics/reports': '2026-12-02', // LT5b Laporan Logistik (tayang staging 2026-11-06)
  '/logistics/store-deposits': '2026-12-02', // A1 titipan toko (tayang staging 2026-11-08)
  'fitur/laporan-logistik-saring': '2026-12-02', // C saringan cabang/mobil di Laporan Logistik
  'fitur/foto-muat-surat-jalan': '2026-12-02', // C foto Laporan Muat di surat jalan + tanda belum ada foto muat
  'fitur/pemeriksa-kasir': '2026-12-02', // B1+B2 nomor retur BO dicek ke kasir + nilai retur, potong nota terlihat di kasir
  'fitur/titipan-toko': '2026-12-02', // A1 Lunas + titip / Titip saja, periksa di Terima Uang, pakai di Perlu dicatat di kasir
  '/logistics/return-pickups': '2026-12-02', // A2 tugas jemput retur (tayang staging 2026-11-08)
  'fitur/jemput-retur': '2026-12-02', // A2 jemput retur di form trip, rincian trip, Trip Saya
  'fitur/kurang-serah-tindak-lanjut': '2026-12-02', // B3 kurang serah → Potongan Lain / ganti tunai / tidak dipotong (tayang staging 2026-11-08)
  '/logistics/vehicle-rental': '2026-12-02', // F2-5b Sewa Mobil per ritase (tayang staging 2026-11-11)
  'fitur/sewa-mobil-pengaturan': '2026-12-02', // F2-5b kepemilikan + tarif sewa di Mobil & Rute
  'fitur/pengingat-berantai': '2026-12-02', // F3-1 jendela pengingat berantai (antrean)
  'fitur/pengingat-pindahan': '2026-12-02', // F3-4a kartu Perlu perhatian lain menjadi jendela + naik ke Pemilik/GM
  'fitur/kabar-sekali-baca': '2026-12-02', // F3-4c kabar pribadi gaji/jadwal/hak muncul sekali sebagai jendela
  'fitur/pengingat-slip-laporan-pulang': '2026-12-02', // F3-4b kartu + jendela slip belum ditutup / belum Dibayar, Laporan Pulang
  '/tasks/mine': '2026-12-02', // F4-1a Tugas Saya: lapor tugas rutin berfoto (tayang staging)
  '/tasks': '2026-12-02', // F4-1a Tugas (daftar kantor) + Kemajuan Tim
  '/settings/task-titles': '2026-12-02', // F4-1a Master Judul tugas
  'fitur/tugas-sekali-jalan': '2026-12-02', // F4-1b Tugas Saya › Sekali jalan + pengingat tugas di Beranda (tayang staging)
  'fitur/periksa-laporan-akhir': '2026-12-02', // F4-1b tombol Periksa Laporan Akhir di Kantor › Tugas + kartu Beranda
  '/settings/racks': '2026-12-02', // F4-2a Daftar Rak
  'fitur/kerapian-display': '2026-12-02', // F4-2a tombol Kerapian Display di Kantor › Tugas
  'fitur/rak-saya': '2026-12-02', // F4-2a Rak saya + Lapor Rak di Tugas Saya
  'fitur/laporan-bertanda': '2026-12-02', // F4-2b Laporan Bertanda + Usulkan / Tetapkan Tidak sah
  '/my-performance': '2026-12-02', // F4-3a Kinerja Saya (rapor Perkiraan)
  '/performance': '2026-12-02', // F4-3a Rapor (daftar kantor) + Rapor Seseorang
  '/settings/performance': '2026-12-02', // F4-3a Kriteria Rapor, Target Omzet, Daftar Ukuran
  'fitur/tetapkan-rapor': '2026-12-02', // F4-3b Tetapkan rapor, Tetapkan semua yang siap, Catatan Koreksi
  'fitur/bonus-terukur': '2026-12-02', // F4-4a Pengaturan › Bonus Terukur + kartu perkiraan di Kinerja Saya / Rapor Seseorang
  '/promo-reports': '2026-12-02', // F4-5a Kerja Harian › Laporan Promo (lapor dari nota kasir)
  '/performance/promo': '2026-12-02', // F4-5a Kantor › Penjualan Promo (produk, target, tarif, capaian)
  'fitur/promo-periksa': '2026-12-02', // F4-5a Persetujuan Bonus › tab Promo
  'fitur/pastikan-capaian-promo': '2026-12-02', // F4-5b Tetapkan Rapor › Capaian Promo + kartu Penjualan Promo di Kinerja Saya
  '/stock/guards': '2026-12-04', // SO-1 Kantor › Penjaga Produk (pembagian barang pola ular)
  '/my-products': '2026-12-04', // SO-1 Saya › Produk Saya (barang jagaan, tanpa angka stok)
  '/stock/count': '2026-12-04', // SO-2 Saya › Hitung SO (hitung buta lewat HP)
  'fitur/hitung-so-nyaman': '2026-12-07', // SO verifikasi kantor Tahap 1: cari barcode/Scan kamera, filter, kemajuan
  'fitur/buka-so-bulanan': '2026-12-04', // SO-2 Penjaga Produk › Buka SO Bulanan + kemajuan hitung
  '/stock/damaged': '2026-12-04', // SO-6 Saya › Lapor Barang Rusak (foto per barang, Laporan Saya)
  '/deductions/so-variance': '2026-12-04', // SO-4 Potongan › Selisih SO (selisih SO Bulanan ke slip)
  'fitur/selisih-so-pengaturan': '2026-12-04', // SO-4 Tanggungan Kehilangan › tab Selisih SO Bulanan
  'fitur/tugas-hitung-bantuan': '2026-12-04', // SO-5 Hitung SO › Tugas Bantuan (kepala gudang) + Penjaga Produk (kantor)
  'fitur/bonus-terukur-resmi': '2026-12-02', // F4-4b Persetujuan Bonus › tab Bonus Terukur + Rapor › Hasil Penilaian
  '/meeting-notes': '2026-12-02', // F4-6 Saya › Catatan Rapat
  '/meeting-notes/office': '2026-12-02', // F4-6 Kantor › Catatan Rapat (tulis, terbit, versi, tarik, tindak lanjut)
  'fitur/bensin-dibayar-dari': '2026-12-14', // Bensin: Dibayar dari + Tanggal bayar, otomatis mengurangi saldo di Finance
  '/payroll/settle': '2026-12-08', // Penggajian tahap 2: Pelunasan Gaji (bayar gaji penuh sampai tanggal)
  '/payroll/weekly-pay': '2026-12-06', // Gaji 2 jenis tahap 2: bayar uang mingguan staf tiap Selasa
  '/payroll/weekly-rates': '2026-12-06', // Gaji 2 jenis tahap 1: isian gaji total + tarif harian uang mingguan di satu layar
  'fitur/libur-acc': '2026-12-08', // Libur Menunggu ACC: geser sendiri sebelum ACC (Pilih Libur) + tombol ACC di Libur Cabang
  'fitur/libur-tolak-monopoli': '2026-12-08', // Libur tahap 2a: tombol Tolak + peringatan monopoli di Libur Cabang
  'fitur/libur-dadakan': '2026-12-08', // Libur tahap 2b: libur dadakan (hari ini/besok) dengan peringatan denda di Pilih Libur
  'fitur/libur-berdekatan': '2026-12-15', // Pilih Libur: boleh berdekatan dengan denda, libur dadakan wajib ACC, aturan singkat
  'fitur/libur-jadi-sakit': '2026-12-15', // Libur Cabang: tombol Ubah jadi sakit (HR, Pemilik, GM)
  'fitur/masuk-di-hari-libur': '2026-12-12', // Absen: Saya tetap masuk hari ini di hari libur sendiri (libur hangus, Kompensasi libur)
  'fitur/surat-jalan-mulai-pakai': '2026-12-09', // Logistik Tahap 2: tanggal mulai pakai + tab Perlu dicek / Selesai sebelum Logistik di Surat Jalan
  'fitur/catat-kasir-otomatis': '2026-12-09', // Logistik Tahap 3a: Perlu dicatat di kasir dicentang otomatis bila catatan kasir ditemukan
  'fitur/titipan-isi-deposit': '2026-12-09', // Logistik Tahap 3b: titipan toko dicatat sebagai Isi Deposit Pelanggan kasir
  'fitur/kasir-followups': '2026-12-09', // Logistik Tahap 3b: uang toko belum masuk kasir + Batal kirim → batalkan nota di kasir
  'fitur/hak-dasar-jabatan': '2026-12-10', // Perbaikan Logistik Tahap 2: tombol Isi hak dasar di Hak Akses Jabatan (jabatan baru otomatis diberi)
  'fitur/pesan-trip': '2026-12-10', // Perbaikan Logistik Tahap 5: pesan kantor ↔ awak trip (wajib dibaca)
  'fitur/trip-saya-upah': '2026-12-10', // Perbaikan Logistik Tahap 6: Rupiah upah per trip + total minggu di Trip Saya
  'fitur/tambah-nota-berjalan': '2026-12-10', // Tambah surat jalan yang lupa ke trip yang sudah berangkat
  'fitur/logistik-jalan-keluar': '2026-12-10', // Perbaikan Logistik Tahap 7: mode uji coba + Jalan keluar driver
  'fitur/kunci-absen': '2026-12-13', // Kunci absen 7 hari tidak masuk + Buka kunci di Data Karyawan + batas izin/sakit 3 hari kerja
  'fitur/slip-bongkaran': '2026-12-29', // Laporan Bongkaran: Slip Upah Bongkaran, cetak slip, dan tombol Panduan
  '/logistics/bongkaran': '2026-12-29', // Logistik › Laporan Bongkaran (pintu kedua ke halaman yang sama)
  'fitur/bongkaran-cek-po': '2026-12-29', // Laporan Bongkaran Baru langkah 1: peringatan PO supplier yang masih menunggu barang
  'fitur/bongkaran-foto-galeri': '2026-12-29', // Laporan Bongkaran Baru langkah 4: foto dari kamera atau galeri
  'fitur/gaji-periode-lalu': '2026-12-30', // Ubah Gaji: gaji pertama boleh mulai satu periode lalu yang slipnya belum ditutup
  'fitur/persen-kantor-periode-lalu': '2027-01-01', // Tanggungan Kehilangan: isi/betulkan persen kantor satu periode lalu
  'fitur/betulkan-gaji-periode-lalu': '2027-01-01', // Ubah Gaji: betulkan gaji periode lalu selama slip belum ditutup
  'fitur/promosi-periode-lalu': '2027-01-01', // Promosi Training: mulai periode berjalan/lalu oleh Pemilik/GM
  'fitur/tiadakan-kehilangan': '2027-01-01', // Tiadakan Potongan: bagian kehilangan barang per orang
  'fitur/wajib-klarifikasi': '2027-01-01', // Absen: wajib menjawab kenapa tidak masuk sebelum tombol Masuk terbuka
  'fitur/slip-pdf': '2027-01-01', // Slip: pratinjau dan unduh PDF dengan semua rincian terbuka, termasuk slip perkiraan
  'fitur/tujuan-berikutnya': '2026-12-10', // Logistik Tahap B: Menuju ke sini (tujuan berikutnya) di Trip Saya, terlihat kantor
};

function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Kunci yang tanda Barunya tampil pada `today`: tanggal ≤ hari ini < tanggal + lama tampil. */
export function activeNewFeatures(features: Record<string, string>, today: string, days: number): string[] {
  return Object.entries(features)
    .filter(([, date]) => date <= today && today < addDays(date, days))
    .map(([key]) => key);
}
