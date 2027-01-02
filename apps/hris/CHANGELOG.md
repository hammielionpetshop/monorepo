# Changelog HRIS

Semua perubahan HRIS yang sudah dirilis ke produksi. Ditulis otomatis oleh
`pnpm changelog:release <versi> --app hris` dari potongan di `changelog.d/`; jangan diedit tangan.
Perubahan yang sudah tayang di staging tetapi belum dirilis tampil di halaman **Apa yang baru**
sebagai "Sedang diuji".

## [1.46.0] - 2027-01-01

### Added
- **Wajib menjawab kenapa tidak masuk**: karyawan yang kemarin tidak masuk tanpa pengajuan harus menjawab dulu (sakit, izin mendadak, atau lupa absen) di menu Absen sebelum bisa absen Masuk. Setelah terkirim, tombol Masuk langsung terbuka tanpa menunggu keputusan.

## [1.45.0] - 2027-01-01

### Changed
- **Khusus periode 26 Nov – 25 Des, setiap orang mendapat 4 hari libur walaupun tidak mengajukan**. Hari tidak masuk yang masuk jatah ini tidak dipotong, dan tanggalnya tertulis di slip gaji.
- **Peringatan di slip gaji**: mulai periode 26 Desember libur wajib diajukan lewat menu Pilih Libur. Hari tidak masuk tanpa pengajuan dihitung alpha dan dipotong.
- **Marketing dan Finance bisa mengajukan izin, sakit, atau cuti** dari menu Pengajuan. Keputusannya tetap oleh orang lain, bukan diri sendiri.
- **Persen kantor kehilangan barang periode 26 Nov – 25 Des** diisi: Toko Pusat 87%, Toko Raja 57% (dibagi rata), Toko Depan dan Toko Markas 100%.

### Fixed
- **Marketing dan Finance sekarang dinilai alpha, izin, dan sakit seperti karyawan lain**. Sebelumnya hari tanpa absen mereka hanya tertulis "Belum ditentukan" dan tidak dipotong. Yang tidak diabsen tetap hanya Pemilik dan GM.
- **Hari kosong sejak 26 November diperiksa ulang satu kali**. Orangnya mendapat pemberitahuan dan punya 3 hari untuk menjelaskan (sakit, izin mendadak, atau lupa absen) lewat menu Perlu Dijelaskan; tanpa penjelasan dihitung alpha.

## [1.44.0] - 2027-01-01

### Added
- **Pratinjau & unduh PDF slip gaji**: dari halaman Slip, kantor bisa melihat bentuk slipnya dulu lalu menyimpannya sebagai PDF, termasuk slip yang masih perkiraan (diberi tanda PERKIRAAN).
- **Rincian bonus per kejadian** di slip: tanggal, jasa, nomor nota, persen, dan rupiahnya; tidak lagi hanya jumlah baris.
- **Persen kantor untuk periode lalu**: Pemilik/GM bisa mengisi atau membetulkan persen kantor kehilangan barang untuk periode berjalan dan satu periode lalu, selama belum ada slip periode itu yang ditutup. Yang menanggung diberi tahu bagian barunya. Panduan Tanggungan Kehilangan ikut diperbarui.
- **Tiadakan potongan kehilangan barang per orang**: di menu Tiadakan Potongan, Pemilik/GM bisa meniadakan bagian satu orang dengan alasan. Bagiannya ditanggung kantor; bagian orang lain tidak berubah. Bisa dibatalkan sebelum slipnya ditutup.
- **Promosi Training mulai periode lalu**: Pemilik/GM bisa memilih promosi berlaku mulai periode depan, periode berjalan, atau satu periode lalu, selama slip orang itu belum ditutup.

### Changed
- **Semua rincian terbuka di pratinjau dan PDF**: pendapatan tambahan, telat, denda, kehilangan barang, potongan lain, dan uang mingguan terlihat tanpa perlu diketuk.
- **Karyawan Training tidak ikut menanggung kehilangan barang**, sama seperti Selisih SO.

### Fixed
- **Karyawan yang berhenti di periode lalu** tidak lagi hilang dari Data Gaji: gajinya masih bisa diisi sampai slip terakhirnya ditutup.
- **Gaji periode lalu yang salah isi** bisa dibetulkan lewat Ubah Gaji selama slip orang itu belum ditutup.
- Jumlah bagian karyawan tidak pernah lagi melebihi nilai barang yang hilang karena pembulatan.

## [1.43.1] - 2026-12-30

### Fixed
- **Ubah Gaji** (Penggajian › Gajian Staf › Data Gaji › Gaji per Orang › nama orang): karyawan yang gajinya terlambat diisi kini bisa diberi gaji mulai **periode lalu**, supaya slip periode itu tidak tertahan "Belum ada gaji". Hanya Pemilik atau GM, hanya satu periode ke belakang, dan hanya bila orang itu belum punya gaji di periode itu dan slipnya belum ditutup. Gaji orang lain dan slip yang sudah ditutup tidak berubah.

## [1.43.0] - 2026-12-29

### Added
- **Laporan Bongkaran Baru** memperingatkan bila supplier masih punya PO yang menunggu barang. Pilih PO itu, atau centang **Bukan dari PO di atas** bila memang barang lain. Ini mencegah satu kiriman tercatat dua kali.
- Pemilik dan GM diberi tahu bila ada bongkaran **tanpa surat jalan** yang menunggu persetujuan mereka.
- Bila laporan gagal terkirim ke kasir, sistem mencoba lagi beberapa kali. Bila tetap gagal, pembuat laporan, Pemilik, dan GM diberi tahu, dan daftar laporan menampilkan tanda **Gagal kirim ke kasir** atau **Belum terkirim ke kasir**.
- **Laporan Bongkaran** juga ada di menu Logistik. Menu di Penggajian tetap ada.
- **Slip Upah Bongkaran**: buka **Laporan Bongkaran**, klik nomor laporan, dan slip ringkas tampil paling atas: barang, kg × tarif, bagian tiap orang, potongan lebih bayar, total upah, dan status bayar. Sesudah dibayar, slip menampilkan tanggal uang, siapa yang membayar, dan sumber uangnya.
- Tombol **Cetak / Simpan PDF** di slip bongkaran, supaya slip bisa disatukan dengan surat jalan.
- Tombol **Panduan** di Laporan Bongkaran (daftar dan rincian): langkah Kepala Gudang, Pemilik, dan Finance dari barang datang sampai upah dibayar.
- Langkah foto di **Laporan Bongkaran Baru** punya dua tombol: **Ambil dari kamera** dan **Pilih dari galeri**. Foto yang dipilih langsung terlihat dan bisa dibuang satu per satu.

### Changed
- Tab **Per orang** dan **Lebih bayar** beserta unduhannya di Laporan Bongkaran hanya untuk Finance, Pemilik, dan GM.
- Panduan Laporan Bongkaran diperbarui sesuai perubahan ini.
- Tombol **Bayar** di rincian Laporan Bongkaran pindah dari kotak Pembayaran ke bawah slip. Langkah membayarnya tetap sama. Tombol tidak tampil bila Finance sendiri yang membuat atau ikut bongkaran itu; sebabnya ditulis di bawah slip.

### Fixed
- Pesan "Lampirkan 1 sampai 5 foto" di Laporan Bongkaran Baru hilang begitu fotonya dipilih.

## [1.42.2] - 2026-12-21

### Fixed
- Sesudah menutup satu slip lewat **Tutup slip**, halaman tidak lagi berubah menjadi "404 This page could not be found". Hasil penutupan tetap tampil; tombol **Selesai** membuka slipnya (status Ditutup, tombol **Cetak** tersedia). Membuka ulang halaman tutup untuk slip yang sudah ditutup juga langsung membuka slipnya.

## [1.42.1] - 2026-12-21

### Fixed
- Tombol **Tutup slip** kembali bisa dipakai untuk slip gaji bulanan dan slip mingguan driver/kenek. Sejak 8 Desember 2026 tombol ini salah terbaca sebagai "Tutup lebih cepat", sehingga slip gagal ditutup dengan pesan "Tutup lebih cepat hanya untuk slip terakhir orang yang berhenti" atau "hanya oleh Pemilik atau GM". Sesudah slip ditutup, tombol **Cetak** (untuk menyimpan slip sebagai PDF) muncul seperti biasa.

## [1.42.0] - 2026-12-16

### Added
- Trip Saya › Terkirim: pertanyaan baru "Toko titip bayar nota lama?". Driver mencatat uang tunai untuk nota lama terpisah dari nota yang diantar, apa pun cara bayarnya (tunai, transfer, sebagian, atau tempo).
- Kurang Serah Uang Driver: titipan toko yang kurang saat diterima Finance ikut tampil dan bisa ditindaklanjuti.
- Panduan Titipan Toko.

### Changed
- Titipan Toko: uangnya sekarang diterima Finance di Back Office › Setoran › Uang Driver, tidak lagi diperiksa di HRIS lalu dicatat ulang di kasir. Titipan yang sudah diperiksa sebelumnya tetap diselesaikan di Perlu dicatat di kasir.
- Logistik › Laporan: uang toko yang catatannya sudah ditutup Finance di Back Office (sudah dibayar lewat kasir, transfer ternyata tidak ada, atau cara bayar dibetulkan) tidak lagi dihitung Belum diterima Finance.
- Logistik: cara bayar toko yang catatannya sudah ditutup di Back Office tidak bisa dikoreksi sebelum Finance membatalkan penutupannya.

### Removed
- Tombol Lunas + titip dan Titip saja di Terkirim, diganti pertanyaan titipan di atas.

## [1.41.1] - 2026-12-16

### Added
- **Pengaturan › Cabang yang menanggung biaya bongkaran**: Pemilik dan GM sekarang bisa melihat dan mengganti cabangnya sendiri. Buku Panduan Pengaturan ikut diperbarui.

### Fixed
- **Laporan Bongkaran tidak lagi berhenti di langkah foto surat jalan dengan pesan "Permintaan gagal"** saat cabang penanggung biaya belum diatur: sistem memakai cabang Gudang. Bila cabang Gudang tidak ada, pesannya menjelaskan apa yang harus diatur.

## [1.41.0] - 2026-12-15

### Added
- **Aturan libur singkat** tampil di Saya › Pilih Libur, dan akibat tiap tanggal (denda, perlu ACC) terlihat sebelum disimpan.
- **Libur boleh 2 hari berturut-turut, dengan denda Rp5.000.** Dulu jarak kurang dari 5 hari ditolak. Dendanya satu kali per kejadian, mulai libur 26 Desember 2026, dan bisa diubah di Pengaturan Potongan & Lembur. Libur yang dipindah kantor dan libur pengganti tidak didenda; saat tukar libur, dendanya untuk yang mengajak. Libur 3 hari berturut-turut ditolak.
- **Ubah jadi sakit** di Libur Cabang (HR, Pemilik, GM): libur yang ternyata sakit dicatat sakit dengan alasan, juga untuk tanggal yang sudah lewat. Jatah liburnya kembali.

### Changed
- **Libur dadakan (hari ini atau besok) harus di-ACC dulu.** Dulu langsung berlaku. Sekarang wajib alasan, dan selama belum di-ACC orangnya tetap masuk kerja. Kepala cabang bisa meng-ACC sampai 3 hari sesudah tanggalnya.
- **Tanggal yang pernah diajukan sakit tidak bisa diganti libur**, walaupun pengajuan sakitnya sudah dibatalkan. Kepala cabang melihat catatannya saat orang itu meminta libur dadakan.
- Formulir Sakit mengingatkan pilihan surat dokter, yang potongannya lebih ringan.

## [1.40.0] - 2026-12-15

### Changed
- **Slip uang mingguan menjelaskan hari yang absennya dibetulkan sesudah uangnya dibayar.** Dulu tanggalnya tetap dicoret "tidak hadir". Sekarang diberi tanda **Dibetulkan** dan keterangan bahwa uangnya tidak hilang: ikut gaji bulanan, lengkap dengan jumlah dan tanggalnya. Keterangan singkatnya juga tampil di Pendapatan Saya.
- **Notifikasi baru** saat absen dibetulkan (Koreksi Absen atau penjelasan lupa absen disetujui) dan minggunya sudah dibayar: memberi tahu uang hari itu diterima di mana.
- **Slip gaji bulanan:** hari dari minggu yang sudah dibayar tidak lagi disebut mungkin dibayar "Selasa nanti". Baris Koreksi periode lalu sekarang menyebut tanggal absen yang berubah.
- Panduan Pendapatan Saya dan Uang Mingguan ikut diperbarui. Hitungan gaji tidak berubah.

### Fixed
- **Halaman karyawan dan Sisa Cuti tidak lagi error untuk karyawan lama.** Sebelumnya halaman bisa gagal terbuka bila tahun cuti orang itu dimulai sebelum 1 Januari 2026. Tahun cuti lama yang tidak tercatat di HRIS sekarang tidak ditampilkan; tahun cuti berjalan yang dimulai sebelum 2026 memakai jatah pertama di Pengaturan.

## [1.39.0] - 2026-12-14

### Added
- **Logistik › Mobil › Bensin & Mobil: Dibayar dari dan Tanggal bayar.** Saat Isi nominal atau Catat bensin, Finance memilih uangnya diambil dari rekening atau kas mana dan kapan dibayar. Biaya masuk ke Untung / Rugi dan saldo tempat uang itu berkurang otomatis di Finance, jadi bensin mobil cukup dicatat sekali. Dulu bensin dari Logistik tidak mengurangi saldo.
- Tombol **Buku Panduan** di halaman Bensin & Mobil: langkah driver, Finance, dan Kepala Gudang, beserta cara membetulkan salah catat.

### Changed
- **Riwayat bensin** menampilkan kolom Dibayar dari. Ubah bisa membetulkan tanggal bayar dan tempat uangnya; catatan lama bertanda "Belum diisi" bisa dilengkapi lewat Ubah.
- Bensin di bulan yang sudah dikunci Finance tidak bisa ditambah, diubah, atau dibatalkan.
- Kotak wajib yang kosong di jendela bensin langsung ditandai merah.

## [1.38.0] - 2026-12-14

### Added
- **Pesanan internal masuk Siapkan Kiriman**: PO Internal yang dikirim truk (misalnya Toko Pusat ke Toko Raja) otomatis muncul di Belum disiapkan begitu kasir cabang pengirim membuat notanya, bertanda "Pesanan internal" dengan nomor PO-nya. Status siapnya juga terlihat di Surat Jalan dan Trip Saya.

### Changed
- **Status pesanan internal mengikuti driver**: PO Internal yang dikirim truk masuk Surat Jalan dan bisa dimasukkan ke trip begitu notanya jadi, tanpa menunggu kasir menekan Kirim. Statusnya di kasir berubah menjadi Dalam Pengiriman saat driver menyelesaikan Ambil barang, atau saat trip Berangkat untuk barang dari Gudang. Toko tujuan tetap menghitung dan menekan Terima.
- Bila kabar ke kasir gagal, driver tetap bisa lanjut. Surat Jalan memberi tanda "Status di kasir menyusul" dan sistem mencoba lagi sendiri.
- Panduan Siapkan Kiriman dan Trip Saya diperbarui.

### Fixed
- **Nota yang sudah dibawa atau terkirim tidak lagi tertinggal di Belum disiapkan**: nota keluar sendiri sesudah driver menyelesaikan Ambil barang, sesudah trip Berangkat untuk barang dari Gudang, atau sesudah toko tujuan menerima pesanan internal. Kartu pengingat di Beranda ikut berkurang.
- Panduan Siapkan Kiriman diperbarui: pesanan internal, kapan nota keluar dari daftar, dan bila driver lupa menekan Ambil barang.

## [1.37.0] - 2026-12-13

### Added
- **Kunci absen 7 hari tidak masuk**: karyawan yang tidak masuk 7 hari kerja berturut-turut (alpha, izin, atau sakit tanpa surat) dikunci absennya. Layar Absen menampilkan tulisan merah dan tombol absen hilang; pengajuan izin, sakit, atau cuti juga tidak bisa dibuat. Hari yang sudah absen Masuk tetap bisa Pulang. Hanya berlaku untuk tanda yang muncul sesudah pembaruan ini.
- **Buka kunci di Data Karyawan**: Pemilik dan GM membuka kunci dari halaman orangnya (kartu merah "Absen dikunci" › Buka kunci) dengan catatan wajib. Surat dokter yang menyusul tidak membuka kunci.

### Changed
- Izin dan sakit (dengan atau tanpa surat) paling lama **3 hari kerja per pengajuan**; perlu lebih lama, ajukan lagi. Cuti tahunan dan izin duka tidak ikut batas ini (pengaturan baru "Izin dan sakit paling lama per pengajuan").
- Di hari kerja ke-7 tidak masuk berturut-turut, izin dan sakit untuk hari itu tidak bisa diajukan. Datang dan absen Masuk menghentikan hitungan.
- Notifikasi "tidak masuk 7 hari kerja berturut-turut" untuk HR, Pemilik, dan GM kini menautkan ke halaman orangnya.
- Panduan: usulan teks Buku Panduan (Absen, Ajukan izin/sakit, Data Karyawan) dicatat di spec untuk diisi HR.

## [1.36.0] - 2026-12-12

### Added
- Data Karyawan › Izin tugas lapangan: izin baru **Groomer** (Beri izin / Cabut, seperti izin menyetir dan kenek). Karyawan ber-izin ini, dari cabang mana pun, yang bisa dipilih kasir sebagai groomer; bonus grooming langsung tertuju kepadanya. Daftar karyawan menampilkan tanda "Groomer". Groomer yang sudah dipasangkan sebelumnya otomatis mendapat izin ini.

### Changed
- Antar Sendiri: semua karyawan yang bisa absen boleh mengantar nota "Diantar kurir cabang" di cabangnya, tanpa hak jabatan khusus. Terima tunai ke laci tetap hanya jabatan yang berhak (tidak berubah).
- Siapkan Kiriman: nota "Diantar kurir cabang" tampil dan boleh disiapkan semua karyawan cabang itu, sama seperti nota Truk (tidak lagi hanya pengantar pilihan kasir).
- Perbantuan berlaku juga untuk Antar Sendiri: karyawan cabang lain yang menekan Perbantuan bisa mengantar nota kurir cabang yang dibantu; tunainya diserahkan ke laci cabang itu. Tombol Perbantuan juga ada di halaman Antar Sendiri, dan semua cabang yang punya kasir bisa dibantu.
- Antar Sendiri › kantor: calon PJ pengganti (Alihkan PJ) mengikuti aturan yang sama, termasuk yang sedang Perbantuan di cabang itu.
- Dua orang menekan bersamaan pada nota yang sama: pesan menyebut siapa yang sudah mengambil/membawa nota itu (dan jam Foto 1 untuk Antar Sendiri).
- Panduan Siapkan Kiriman diperbarui.
- Antar Sendiri: nota kurir tampil satu daftar (tidak lagi dipisah "Untuk Anda / Nota kurir lain"), tanpa nama pengantar dari kasir. Tanda "pengantar beda dengan kasir" tidak dipakai lagi untuk perjalanan baru.
- Bonus ongkir untuk nota baru diberikan kepada karyawan yang memotret Terkirim (Foto 2) di rumah pelanggan, tidak lagi kepada pengantar pilihan kasir. Ongkir yang belum Terkirim menunggu (tidak masuk "Belum dipasangkan"). Nota lama tetap mengikuti pasangan pengantar kasir.
- Antar Sendiri › kantor: peringatan "Pengantar di kasir belum dipasangkan" dihapus.

### Removed
- Menu Pasangkan Groomer & Pengantar (Pengaturan › Bonus) dan tombolnya di Persetujuan Bonus. Tab "Belum dipasangkan" menjadi "Tanpa karyawan" (hanya nama lama di kasir). Panduan Jenis Bonus ikut diperbarui.

## [1.35.0] - 2026-12-12

### Added
- Laporan masalah driver dan Antar Sendiri: kotak **Cari barang di nota** untuk nota yang panjang, dan saran nama dari daftar produk kasir untuk **barang tidak ada di nota** (ketik 2 huruf, tekan satuannya; nama dan satuan terisi sendiri). Panduan Trip Saya ikut diperbarui.

### Fixed
- **Trip Saya › Terkirim › Ada masalah?**: daftar barang dari nota toko sekarang muncul di langkah ini (sebelumnya hanya kotak ketik kosong). Barang dipilih dengan tombol + / −, namanya persis sama dengan nota, dikelompokkan per nomor nota.

## [1.34.1] - 2026-12-12

### Fixed
- **Gaji Saya** bisa dibuka lagi oleh semua karyawan: Pendapatan Saya (termasuk upah ritase driver/kenek di slip mingguan), rincian dan cetak slip, keberatan potongan/slip, serta Kasbon Saya (lihat, ajukan, minta tunda). Sebelumnya karyawan selain Pemilik, GM, Finance, Marketing, HR, dan Admin HR mendapat pesan "Anda tidak punya akses ke halaman ini". Tiap orang tetap hanya melihat datanya sendiri.

## [1.34.0] - 2026-12-12

### Added
- Absen: di hari libur sendiri ada tombol **Saya tetap masuk hari ini**. Karyawan mengisi alasan, lalu absen Masuk seperti biasa tanpa menunggu atasan. Libur hari itu hangus, masuk hari itu dihitung **Kompensasi libur** di slip, tidak dihitung telat atau pulang cepat, dan kepala cabang serta HR diberi tahu beserta alasannya.

## [1.33.0] - 2026-12-12

### Added
- Foto profil karyawan tampil di kepala halaman orang (Karyawan › klik nama) dan di Profil Saya. Klik foto untuk melihatnya besar. Foto hanya bisa dilihat orangnya sendiri serta atasan dan HR yang berhak melihat profilnya. Karyawan yang belum punya foto (mis. dari sistem lama) ditampilkan huruf awal namanya.
- Karyawan bisa mengganti foto profilnya sendiri: HRIS › Profil Saya › tombol **Ganti foto** (atau **Pasang foto** bila belum ada), lalu **Ambil dari kamera** atau **Pilih dari galeri**, lihat dulu, dan **Simpan foto**. Foto langsung berlaku tanpa persetujuan; foto diperkecil otomatis di HP supaya cepat terkirim.
- Ganti email login @hammielion.com yang salah ketik: HRIS › Profil Saya › Data identitas › **Ajukan perubahan** › kotak **Email login** (ketik sendiri atau klik usulan dari nama; hanya huruf kecil, boleh diakhiri angka). Berlaku setelah disetujui HR: masuk HRIS dan kasir memakai email baru dengan password yang sama, email lama langsung tidak bisa dipakai, HP yang sedang masuk tidak dikeluarkan. Email login kini juga tampil di Profil Saya.
- Kartu **Riwayat foto profil** di halaman orang (Karyawan › klik nama), hanya untuk yang berhak mengubah data orang itu (HR, Pemilik, GM): kapan foto diganti dan oleh siapa, foto lama bisa diperbesar dan dipakai lagi lewat tombol **Pakai lagi**.

### Changed
- Ganti nama karena salah ketik: Profil Saya › Data identitas › **Ajukan perubahan** (disetujui HR). Begitu disetujui — atau HR mengganti nama langsung di halaman orang — nama di aplikasi kasir (struk dan daftar kasir) ikut berganti otomatis. Username kasir tidak berubah; email login hanya berubah bila ikut diajukan. Bila kasir sedang tidak bisa dihubungi, perubahan di HRIS tetap tersimpan dan muncul peringatan untuk menyimpan ulang Akses kasir.

## [1.32.0] - 2026-12-11

### Changed
- Uang trip truk dan transfer toko sekarang diterima Finance di Back Office › Shift › Setoran › Uang Driver. Menu Logistik **Terima Uang** menjadi **Kurang Serah Uang Driver**: isinya kurang serah tunai yang dicatat Finance di Back Office, dengan tindak lanjut yang sama (Jadikan Potongan Lain, Sudah diganti tunai, Tidak dipotong). Gaji tetap tidak dipotong otomatis.
- Beranda dan Dashboard Logistik: kartu "uang toko belum diperiksa" dan "nota belum masuk POS" dihapus; kartu kurang serah tetap ada dan ikut menghitung kurang serah dari Back Office.
- Titipan toko yang menunggu diperiksa pindah ke menu **Titipan Toko**.
- Koreksi cara bayar toko ditolak bila uangnya sudah diterima Finance di Back Office; minta Owner/GM membatalkan penerimaannya dulu.
- Logistik › Laporan: kolom uang menjadi **Sudah diterima Finance: dilaporkan / masuk** dan **Belum diterima Finance**, dibaca dari penerimaan di Back Office › Setoran › Uang Driver (tunai antar sendiri yang masuk lewat laci kasir cabang tidak dihitung belum diterima).
- Halaman **Kurang Serah Uang Driver** punya tombol Buku Panduan: dari mana selisih datang, tiga pilihan tindak lanjut, dan siapa yang memutuskan.

## [1.31.0] - 2026-12-11

### Added
- Logistik › Pengiriman Toko › **Siapkan Kiriman**: nota kasir **Diantar kurir cabang** ikut masuk daftar Belum disiapkan, tetapi hanya tampil dan bisa disiapkan oleh **pengantar yang dipilih kasir** (dari cabang mana pun ia ditempatkan). Kepala Toko, Kepala Gudang, dan Pemilik tetap melihatnya untuk Tutup tanpa foto. Nota Truk dan nota kurir tidak digabung di satu kiriman.
- **Beranda**: kartu "… nota belum disiapkan" untuk karyawan cabang yang memakai Siapkan Kiriman (penempatan atau Perbantuan) dan untuk pengantar nota kurir; kartu "… kiriman sedang Anda siapkan" bila masih ada yang belum Sudah siap. Tanpa tanda merah; hilang sendiri.
- **Trip Saya** driver: di "Ambil barang di Toko Pusat" tampil keterangan barang siap ("2 dari 3 nota sudah siap") dan status tiap nota di langkah foto. Hanya keterangan, langkah tidak ditahan.
- Buku Panduan Siapkan Kiriman dan Trip Saya ikut diperbarui.
- Logistik › Pengiriman Toko › **Siapkan Kiriman**: kamera tetap terbuka, foto nota dan foto barang bisa dijepret berkali-kali tanpa membuka kamera lagi. Foto dikirim satu per satu; yang belum terkirim tersimpan di HP dan dikirim lagi saat kiriman dibuka (tombol **Coba kirim lagi** / **Buang foto belum terkirim** bila gagal).
- Trip Saya, Antar Sendiri, Lapor masalah, Jemput retur: foto langsung **tersimpan di HP** begitu dijepret. Keluar aplikasi tidak sengaja atau sinyal hilang tidak menghilangkan foto; buka langkah yang sama lagi, foto muncul kembali.
- Tombol **Kembali** HP selama langkah berfoto terbuka tidak langsung menutup langkah: muncul pertanyaan **Keluar dari langkah ini?**.
- Buku Panduan Trip Saya dan Siapkan Kiriman ikut diperbarui.
- Logistik › Pengiriman Toko › **Siapkan Kiriman** (dulu Laporan Muat Toko): nota kasir cara kirim Truk otomatis masuk daftar **Belum disiapkan**. Karyawan toko menekan **Mulai siapkan**, memfoto nota dan barang, lalu **Sudah siap**. Teman boleh membantu memfoto, **Ambil alih** bila penanggung jawab tidak melanjutkan, **Batal siapkan** dengan alasan.
- Semua karyawan yang ditempatkan di cabang yang memakai Siapkan Kiriman boleh menyiapkan, apa pun jabatannya. Karyawan cabang lain memakai tombol **Perbantuan** (wajib sudah absen Masuk; berlaku sampai absen Pulang atau 23.59).
- **Tutup tanpa foto** (alasan wajib) untuk Kepala Toko, Kepala Gudang, dan Pemilik bila barang sudah dikirim tanpa disiapkan di sistem.
- Surat Jalan dan rincian trip menampilkan status tiap nota: Belum disiapkan / Sedang disiapkan · nama / Sudah siap. Hanya keterangan, trip tidak ditahan.
- Pengaturan baru **Siapkan Kiriman mulai tanggal**; Buku Panduan halaman Siapkan Kiriman.

### Changed
- Menu samping Logistik "Antar Cabang" berganti nama menjadi **Pengiriman Toko**.

## [1.30.1] - 2026-12-10

### Changed
- Logistik › **Trip Saya**: **Sampai Garasi** tidak lagi memeriksa lokasi HP. Mobil bisa diparkir di toko, garasi, atau gudang, jadi driver/kenek cukup menekan Sampai Garasi lalu foto amper bensin; GPS mati atau jauh dari Gudang tidak menolak lagi. Lokasi HP tetap dicatat bila ada, dan jaraknya dari titik garasi tampil di Rincian trip sebagai catatan.

### Removed
- Logistik › Mobil & Rute: kartu **Pagar uji** (mematikan pemeriksaan titik garasi) dihapus karena pemeriksaan titik garasi sudah tidak ada. Mode uji coba tidak lagi membuka "Sampai Garasi dengan alasan"; mode uji coba tetap membuka foto dari galeri.

## [1.30.0] - 2026-12-10

### Added
- **Logistik › Trip Saya: tombol "Menuju ke sini".** Sebelum mencatat hasil di sebuah tujuan (Terkirim / Kirim Besok / Gagal, Barang sudah diambil, jemput retur, Belanja selesai), driver atau kenek menekan **Menuju ke sini** di tempat yang akan didatangi. Tombol hasil hanya muncul di tujuan yang sedang dituju. Pindah tujuan boleh (ada jendela "Pindah tujuan?"), jamnya tercatat.
- **Kantor melihat trip sedang menuju ke mana:** "Sedang menuju … sejak jam …" di kartu trip (Logistik › Trip, Absen Trip), Dashboard Logistik (Berjalan sekarang), dan Rincian trip; tujuan aktif diberi tanda **Sedang dituju**. Rincian trip memuat **Riwayat tujuan** (jam menuju dan jam pindah).
- Buku Panduan Logistik (Trip Saya) diperbarui dengan langkah Menuju ke sini.

### Changed
- Trip Saya dibagi dua tab: **Berjalan** (Siap Kirim, Berjalan, Menuju Garasi; trip yang sedang jalan paling atas) dan **Selesai** (trip yang sudah Sampai Garasi atau dibatalkan kantor selama 30 hari terakhir, terbaru di atas, per tanggal, dengan tombol Lihat rincian). Tab yang dipilih tetap diingat, dan sesudah menyimpan satu langkah (Terkirim, Belanja selesai, dan lain-lain) layar kembali ke posisi semula, tidak lompat ke atas. Panduan Trip Saya ikut diperbarui.

## [1.29.0] - 2026-12-10

### Added
- Logistik › Trip › Rincian trip: tombol **Tambah surat jalan** untuk trip yang sudah Berangkat. Kepala Gudang mencentang surat jalan yang lupa dimasukkan dari antrean Menunggu (bisa dicari nomor/toko/cabang) dan menulis alasan. Tujuannya langsung muncul di Trip Saya driver (langkah Ambil barang ikut dibuat bila notanya dari cabang lain), dan awak menerima pesan kantor yang wajib dibaca. Tidak bisa lagi sesudah awak Menuju Garasi; surat jalan yang salah masuk tetap memakai tombol Lepas. Panduan Trip Saya ikut diperbarui.
- Logistik › Mobil › Pengaturan (Mobil & Rute) dan halaman baru **Jalan keluar driver**: **Mode uji coba Logistik** yang dinyalakan Pemilik/GM sampai tanggal tertentu (paling lama 60 hari, mati sendiri). Selama menyala, HP awak yang kameranya tidak bisa dibuka boleh **memilih foto dari galeri**, dan **Sampai Garasi** tanpa GPS atau di luar titik garasi boleh lanjut dengan **alasan**.
- Logistik › Trip Saya: setiap layar langkah driver/kenek yang gagal disimpan kini punya tombol **Lanjut tanpa sistem** — awak menulis apa yang terjadi, tercatat untuk kantor, lalu kembali bekerja tanpa menunggu. Bila sistem benar-benar mati, layar memberi petunjuk lapor lewat WA ke Kepala Gudang.
- Logistik › **Jalan keluar driver** (dibuka dari Dashboard Logistik atau Mobil & Rute): daftar foto galeri, Sampai Garasi tanpa GPS, dan Lanjut tanpa sistem; Kepala Gudang menandai **Sudah dicek** sesudah membetulkan datanya. Dashboard Logistik menampilkan jumlah yang belum dicek, dan Kepala Gudang mendapat notifikasi tiap Lanjut tanpa sistem.
- Tombol **📖 Buku Panduan** baru di Logistik › Trip Saya (HP driver/kenek), Mobil & Rute, dan Jalan keluar driver: cara pakai langkah demi langkah dalam bahasa sederhana, termasuk apa yang harus dilakukan bila kamera, GPS, atau sistem gagal.
- Logistik › Trip Saya (HP driver/kenek): kotak **Upah minggu ini** — jumlah ritase dan belanja minggu upah berjalan beserta **total Rupiah**, dan tombol **Lihat rincian per trip** (tanggal, nomor trip, rute, Rupiah). Upah yang belum bertarif atau masih dihitung diberi tanda. Ada tautan ke slip minggu ini di Gaji Saya.
- Logistik › Trip Saya: kartu tiap trip menampilkan **Upah Anda di trip ini** (Rupiah ritase/upah belanja) sesudah trip selesai; sebelum Sampai Garasi tertulis "dihitung sesudah Sampai Garasi".
- Gaji Saya › tab Upah (slip mingguan): ringkasan "N ritase, N belanja = Rp…", dan tiap baris upah ritase kini menyebut nomor tripnya serta keterangannya (mis. Rp0 karena hari kerja, belum bertarif).
- Logistik › Pengiriman › Trip › Rincian trip: kotak **Pesan ke awak** (Kepala Gudang, Pemilik, GM) selama trip Siap Kirim atau Berjalan. Tiap pesan menampilkan jam dibaca tiap awak ("Dedi dibaca 08.05 · Eko belum dibaca"); pesan yang belum dibaca lebih dari 10 menit ditandai merah. Balasan awak yang baru diberi tanda **baru**, dan pemberitahuan dikirim ke kantor.
- Logistik › Trip Saya (HP driver/kenek): pesan dari kantor muncul **memenuhi layar** dan harus ditahan **Sudah saya baca** dulu; selama belum dibaca, langkah trip (Berangkat, Terkirim, Belanja, Ambil barang, Menuju Garasi, Sampai Garasi, dst.) tidak bisa disimpan. Langkah yang sedang diisi tidak hilang. Pesan baru dicek tiap 30 detik. Awak bisa membalas langsung di jendela pesan, atau kapan saja lewat tombol **Pesan** di kartu trip.
- Logistik › Pengiriman › Trip dan Dashboard Logistik: kartu trip menunjukkan jumlah pesan yang belum dibaca awak dan balasan awak yang belum dilihat.
- Logistik › Lapor masalah (Trip Saya dan Antar Sendiri): jenis baru **Salah nota** — toko memesan barang lain, tetapi nota tertulis salah dan barang dimuat sesuai nota. Pilih barang di nota yang tidak dipesan toko, lalu tulis barang yang sebenarnya dipesan (wajib). Tiap jenis masalah kini punya keterangan singkat di tombolnya.
- Pengaturan › Hak Akses Jabatan: bila jabatan belum punya semua hak dasar (absen sendiri, jadwal & kehadiran sendiri, profil, ganti password, Tugas Saya, dll.), muncul kotak kuning dengan tombol **Isi hak dasar**. Tombol hanya mencentang; simpan tetap lewat Periksa lalu tahan Simpan.

### Changed
- Logistik › Trip Saya › Ambil barang di toko: tiap nota yang harus difoto kini menampilkan **nama toko/konsumen tujuan** (tulisan besar) dengan nomor TRX di bawahnya, diurutkan per nama toko; judul langkah menjadi "Foto barang untuk <nama toko> (nota TRX-…)". Keterangan foto per nota di Rincian trip juga menyebut nama tokonya.
- Logistik › Trip Saya › Terkirim (HP driver/kenek): langkah di toko sekarang berurutan — **Foto barang yang diturunkan → Cara bayar → "Ada masalah?" → (bila ada) jenis masalah + barang dari nota → Periksa lalu simpan**. Laporan masalah ikut terkirim ke kantor bersama Terkirim. Bila laporannya gagal terkirim, Terkirim tetap tersimpan dan ada tombol Kirim ulang atau Lewati (lapor nanti lewat Lapor masalah di kartu toko).
- Logistik › layar HP driver/kenek (Berangkat, Terkirim, Kirim Besok, Gagal, Belanja, Ambil barang, Pasang titik toko, Jemput retur, Lapor masalah, Menuju Garasi, Sampai Garasi, Laporan Pulang): tiap layar menulis **"Langkah x dari y"**, tugas layar itu, dan kotak **"Yang difoto: …"**.
- Logistik › Trip Saya (HP driver/kenek): foto bongkar saat Terkirim, Kirim Besok, atau Gagal sekarang boleh **1 sampai 10 foto**. Foto tampil berurutan bernomor; foto yang salah bisa dihapus sebelum disimpan.
- Logistik › Trip Saya › Belanja selesai: sesudah foto nota supplier, driver mengambil **1 sampai 5 foto barang belanjaan** (langkah 1 dari 2, lalu 2 dari 2).
- Logistik › Trip Saya › Barang sudah diambil: sekarang **satu foto untuk setiap nota** dari cabang itu (mis. "1 dari 3 nota"), bukan satu foto untuk semua.
- Logistik › rincian trip (kantor): semua foto di atas tampil — Foto 1, Foto 2, …; foto ambil barang diberi nomor notanya; foto barang belanja tampil di sebelah foto nota.
- Pengaturan › Cabang & Jabatan: jabatan baru otomatis diberi 14 hak dasar diri sendiri, supaya pemegangnya langsung bisa absen (tidak lagi lahir tanpa hak seperti kasus jabatan Helper). Hak kerja tambahan tetap diatur di Hak Akses Jabatan. Buku Panduan kedua halaman ikut diperbarui.
- Foto di layar Logistik (foto bongkar, bukti transfer, struk bensin, foto awak, foto bak, foto laporan, dll.) sekarang langsung tampil kecil di halaman; klik foto untuk melihatnya besar di jendela pada halaman yang sama (tidak lagi membuka tab baru). Tutup dengan ×, klik di luar foto, atau Esc. Bila foto gagal dimuat, ada tautan "Coba buka di tab baru".

### Fixed
- Logistik › Trip Saya: keterangan minggu tidak lagi selalu tertulis "mulai Jumat"; hari awal dan akhir minggu upah mengikuti pengaturan Hari awal minggu upah.
- Gaji Saya › tab Upah: tulisan lama "Ritase dan bongkaran akan tampil di sini setelah fitur gaji driver tersedia" diganti petunjuk yang benar.
- Logistik › Trip Saya › Terkirim: kotak uang tunai "Lunas + titip" dan "Titip saja" kini hanya menerima angka.
- Logistik › Pengiriman › Surat Jalan: kotak cari (nomor nota / nama toko) dan saringan cabang asal / rute sekarang mencari di **semua** nota, bukan hanya 300 nota terlama. Nota baru yang sebelumnya tidak pernah ketemu kini muncul.

## [1.28.0] - 2026-12-09

### Added
- Logistik › Perlu dicatat di kasir › **Titipan toko: Isi Deposit di kasir**: titipan yang sudah diperiksa muncul di sini, lalu dicentang sendiri (paling lama 10 menit) bila di kasir ada Isi Deposit toko itu dengan nominal sama. Bila nominalnya beda, atau yang ditemukan hanya pelunasan biasa, baris diberi tanda **Cocokkan** dan dicentang manual dengan **Sudah dicatat**.
- Logistik › Perlu dicatat di kasir › **Uang toko belum masuk kasir**: uang dari driver / antar sendiri yang sudah diperiksa di Terima Uang tetapi Pelunasan Piutang nota itu di kasir belum penuh. Baris hilang sendiri sesudah pelunasannya masuk.
- Logistik › Perlu dicatat di kasir › **Batal kirim: batalkan nota di kasir**: kiriman truk / antar sendiri yang diputuskan Batal kirim tetapi notanya masih berlaku di kasir. Baris hilang sendiri sesudah nota dibatalkan di kasir. Bila nota tetap berlaku (mis. toko ambil sendiri), tekan **Tidak perlu dibatalkan** dan isi alasannya. Ada kartu Beranda untuk daftar ini.
- Logistik › Perlu dicatat di kasir: tiap 10 menit sistem memeriksa kasir dan **mencentang sendiri** baris yang sudah dicatat di sana. Potong nota dicentang bila nota kasir dikurangi tepat sebesar potongannya atau piutang nota itu diputihkan sebesar potongannya; Retur BO dicentang bila Retur Penjualan nota itu sudah dibuat (nomor returnya diisi sendiri); Pakai titipan dicentang bila Pelunasan Piutang nota itu sebesar nominalnya sudah ada. Catatan kasir harus dibuat sesudah keputusannya.
- Baris yang dicentang sistem diberi tanda **Dicentang otomatis**. Bila di kasir ada catatan tetapi nominalnya beda atau ada lebih dari satu, baris diberi tanda **Cocokkan** dan tetap dicentang manual dengan tombol **Sudah dicatat** seperti biasa.
- Logistik › Surat Jalan: kotak **Tanggal mulai pakai Logistik** di paling atas (Pemilik/GM). Selama kosong, Surat Jalan berjalan seperti biasa; tombol **Kosongkan tanggal** mengembalikannya kapan saja.
- Sesudah tanggal diisi, nota truk sebelum tanggal itu dibagi ke tab baru **Selesai sebelum Logistik** (sudah dibayar atau dicicil) dan **Perlu dicek** (belum dibayar, PO Internal masih di jalan). Di Perlu dicek, centang banyak nota sekaligus lalu pilih **Sudah dikirim di luar sistem** (alasan wajib) atau **Belum dikirim**. Salah pilih? Tekan **Kembalikan**.
- Nota sesudah tanggal mulai yang sudah lunas di kasir diberi tanda **Sudah dibayar di muka**. Kalau lebih dari 3 hari belum terkirim, tandanya menjadi **Lunas, belum dikirim?** (jumlah hari bisa diubah). Pembayaran tidak lagi dianggap sudah dikirim.

### Changed
- Menu **Logistik** untuk kantor diringkas dari 20 menu menjadi 8: **Dashboard Logistik**, **Pengiriman** (tab Trip, Surat Jalan, Jemput Retur, Barang Kembali), **Antar Cabang** (tab Laporan Muat Toko, Antar Sendiri, Antar Sendiri · Kantor), **Uang Toko** (tab Uang dari Toko, Terima Uang, Titipan Toko, Perlu dicatat di kasir), **Toko** (tab Data Toko, Laporan Toko, Di Luar Titik), **Mobil** (tab Bensin & Mobil, Sewa Mobil; Mobil & Rute di tombol Pengaturan), **Ritase**, dan **Laporan Logistik**.
- Isi tiap halaman dan siapa yang boleh membukanya tidak berubah; tautan lama dan tautan di pemberitahuan tetap bisa dibuka. Tab yang tidak boleh dibuka seseorang tidak tampil.
- Logistik › Trip Saya dan Antar Sendiri › **Lapor masalah**: driver tidak perlu mengetik nama barang lagi. Sesudah memilih jenis masalah, isi nota tampil dan driver cukup menekan **+** / **−** pada barang yang bermasalah (paling banyak sebanyak jumlah di nota). Barang yang tidak ada di nota tetap bisa diketik lewat **+ Barang tidak ada di nota**. Foto tetap wajib.
- Jenis laporan sekarang: **Salah muat**, **Kurang / lupa muat**, **Rusak**, **Retur (dibawa pulang)**, **Harga beda**, **Lainnya**. Salah muat, Kurang, Rusak, dan Retur wajib memilih barang; Salah muat wajib menulis barang yang seharusnya dikirim. Kotak yang belum diisi ditandai merah saat menekan Kirim laporan.
- Logistik › Laporan Toko: barang yang dilaporkan tampil untuk semua jenis laporan (sebelumnya hanya Retur); barang ketikan diberi tanda "(di luar nota)".
- Logistik › Titipan Toko: titipan toko sekarang dicatat di **Deposit Pelanggan kasir** (satu buku, tidak ada catatan kedua di HRIS). Sesudah uang titipan diperiksa di Terima Uang, Finance mencatatnya sebagai **Isi Deposit** toko itu di Back Office. Halaman Titipan Toko menampilkan saldo Deposit Pelanggan kasir per cabang (hanya dibaca). Tombol **Pakai untuk nota** dan **Kembalikan tunai** dihapus dari HRIS; keduanya dikerjakan di Back Office.
- Logistik › Perlu dicatat di kasir: tombol **Sudah dicatat** tidak lagi abu-abu saat nomor / keterangan kosong; menekannya menunjukkan kotak yang wajib diisi (merah).
- Absen Pulang tidak lagi ditolak bila pengantar lupa Foto 3 (kembali di cabang) di Antar Sendiri. Bila semua tujuan sudah Foto 2 dan nota yang terkirim sudah lunas di kasir, perjalanan ditutup otomatis bertanda "Ditutup otomatis (lupa Foto 3)"; tunai yang sudah dicatat tetap diterima laci cabang. Bila masih ada tujuan belum Foto 2 atau nota belum lunas, perjalanan tetap berjalan dan Kepala Toko diberi tahu. Pengantar melihat peringatan saat Pulang, dan peringatan diulang saat absen Masuk berikutnya.

## [1.27.0] - 2026-12-08

### Added
- Pilih Libur: **libur dadakan**. Sesudah jendela ditutup, hari ini (bila belum absen masuk) dan besok bisa dipilih dengan tanda kuning "Dadakan · denda" dan jendela peringatan "Ganti tanggal / Tetap ambil libur dadakan". Libur langsung berlaku dan kepala cabang diberi tahu.
- Bila jatah penuh, satu libur lain (juga yang sudah di-ACC) boleh dilepas untuk diganti libur dadakan.
- Slip gaji: baris Denda kehadiran memuat **Libur dadakan** per libur yang benar-benar terjadi (mulai periode 26 Des 2026) dan **Monopoli libur** (sekarang Rp0, hanya peringatan). Keduanya bisa ditiadakan Pemilik/GM. Denda dadakan batal bila kantor menolak, mengubah, atau mencabut liburnya sebelum tanggalnya.
- Pengaturan Potongan & Lembur: "Denda libur dadakan" dan "Denda monopoli libur" bisa diatur.

### Changed
- Libur Cabang: libur dadakan tampil dengan asal "Libur dadakan" dan tanda ⚠️. Panduan Karyawan (Memilih libur dan tukar libur, Libur cabang) ikut diperbarui.

## [1.26.0] - 2026-12-08

### Added
- Libur Cabang: tombol **Tolak** untuk libur yang masih Menunggu ACC (alasan wajib). Orangnya diberi tahu dan memilih tanggal lain.
- Peringatan **memonopoli libur**: memilih hari yang sama dua minggu berturut-turut, atau Sabtu/Minggu yang sama dua periode berturut-turut, memunculkan jendela peringatan "Ganti tanggal / Tetap simpan". Pilihan tetap boleh disimpan.
- Libur Cabang: nama bertanda ⚠️ bila liburnya melanggar aturan; saat ACC ditanya "tetap boleh?", dan ACC semua bisa memilih "ACC yang tidak melanggar saja".

### Changed
- Aturan akhir pekan dihitung per hari: per periode paling banyak 1 libur di hari Sabtu **dan** 1 libur di hari Minggu (sebelumnya 1 untuk Sabtu dan Minggu digabung). Sabtu dan Minggu di minggu yang sama tetap ditolak karena jarak antar libur.

## [1.25.0] - 2026-12-08

### Added
- **ACC libur** di Kantor › Jadwal Cabang › Libur Cabang: kepala cabang, HR, Pemilik, dan GM bisa meng-ACC libur pilihan karyawan satu per satu (ketuk namanya › ACC) atau sekaligus lewat tombol **ACC semua**. Nama di kalender bertanda ✓ bila sudah di-ACC dan "tunggu ACC" bila belum. Karyawan diberi tahu saat liburnya di-ACC.
- **Status ACC kantor** di Saya › Pilih Libur: tiap tanggal libur menunjukkan "Sudah ACC · terkunci" atau "Menunggu ACC · masih bisa digeser".

### Changed
- Pilih Libur: libur yang **belum di-ACC kantor** kini bisa dilepas atau digeser sendiri kapan pun sebelum tanggalnya tiba, juga sesudah jendela memilih ditutup (tanggal barunya tetap paling cepat 2 hari dari hari ini). Libur yang sudah di-ACC terkunci; geser lewat Tukar dengan teman atau minta kepala cabang. Libur tetap langsung berlaku sejak disimpan, ACC hanya mengunci.
- Ubah langsung oleh kantor otomatis berstatus sudah ACC; tukar libur membawa status ACC libur lama masing-masing.

## [1.24.2] - 2026-12-08

### Fixed
- Pilih Libur: jendela "Sebagian tanggal ditolak" tidak lagi langsung hilang sesudah Simpan, jadi alasan tiap tanggal yang ditolak bisa dibaca.
- Pilih Libur: melepas tanggal libur langsung membuka tanggal di dekatnya (jarak antar libur dan jatah akhir pekan dihitung dari pilihan yang sedang dicentang), tidak perlu Simpan dua kali untuk menggeser libur.
- Tanda "tidak memilih libur" dan dendanya baru berlaku mulai periode 26 Des – 25 Jan. Tanda periode 26 Nov – 25 Des diabaikan karena jendela memilihnya sudah tutup sebelum HRIS dipakai.

## [1.24.1] - 2026-12-08

### Changed
- **Slip Uang Mingguan** dan **slip Pelunasan Gaji**: kalimat bayar tidak lagi menyebut sumber uang kantor (brankas/rekening kantor). Cukup tanggal, cara bayar, dan siapa yang membayar, misalnya "Dibayar 8 Desember 2026, tunai oleh Fauzan Rahman." Sumber uang tetap tercatat dan tampil di daftar pembayaran kantor.

## [1.24.0] - 2026-12-08

### Changed
- Menu **Kantor** dirampingkan (tahap 2): menu yang urusannya sama digabung jadi satu menu bertab. Halamannya tetap sama, hanya letaknya yang berubah.
  - **Persetujuan** (selalu di atas): tab Menunggu Keputusan dan Isikan atas Nama.
  - **Karyawan**: menu Karyawan (tab Daftar Karyawan, Formulir Data Karyawan) dan Pelamar Kerja (Pengaturan Lowongan lewat tombol Pengaturan).
  - **Kehadiran**: Jadwal Cabang (Jadwal & Shift, Libur Cabang, Minta Masuk di Hari Libur, Hari Tutup, Perbantuan), Periksa Absen (Tinjau Absen, Foto Hari Ini, Absen Trip, Koreksi Absen), Rekap Kehadiran (Rekap, Catatan Hari Kerja, Serah Terima Tim), dan Pantau Tim (Perlu Dijelaskan Tim, Lembur Tim, Kebiasaan Lupa Absen).
  - **Toko & Kinerja**: Tugas Tim (Daftar Tugas, Kemajuan Tim, Kerapian Display, Periksa Laporan Akhir, Laporan Bertanda; Judul Tugas dan Daftar Rak lewat tombol Pengaturan) dan Rapor (Rapor, Penjualan Promo; Kriteria Rapor lewat tombol Pengaturan).
- Tiap tab tetap mengikuti hak akses masing-masing: tab yang tidak boleh Anda buka tidak muncul.

## [1.23.0] - 2026-12-08

### Changed
- Pendapatan Saya › Ringkasan (karyawan bergaji mingguan + bulanan): kotak "Gaji utama Anda" (gaji sebulan dan tarif uang mingguan), kartu "Yang Anda terima bulan ini" (gaji utama + bonus − potongan = diterima dalam sebulan, dibagi uang mingguan dan gaji bulanan), dan jadwal "Kapan uangnya diterima" tiap Selasa sampai gaji bulanan tanggal 1. Minggu yang belum lewat diperkirakan dari jadwal kerja (tanda ±).
- Slip Uang Mingguan: rumus "hari hadir × tarif", kotak tanggal hadir (dicoret = tidak hadir), dan untuk slip milik sendiri bagian "Hubungan dengan gaji sebulan".

## [1.22.0] - 2026-12-08

### Added
- Menu baru **Pelunasan Gaji** di Penggajian › Gajian Staf › tab Bayar Gaji (Pemilik/GM). Gaji penuh sampai tanggal tertentu dihitung sistem: gaji × hari kalender ÷ hari periode, ditambah pendapatan lain, dikurangi potongan dan uang yang sudah diterima. Layar menampilkan status Karyawan/Training dan lama bekerja. Bayar banyak orang sekaligus dari satu Tempat Uang; uangnya tercatat di aplikasi Finance. Ada slip pelunasan yang bisa dicetak, dan salah bayar bisa dibatalkan.
- Gaji bulanan tanggal 1 otomatis dikurangi pelunasan yang sudah dibayar, jadi potongan tidak dipotong dua kali. Hari kerja yang sudah dilunasi tidak dibayar lagi lewat Uang Mingguan.

## [1.21.1] - 2026-12-08

### Fixed
- Menyimpan atau membatalkan pengaturan kini berhasil lagi. Sebelumnya di langkah **Periksa** muncul "Data tidak valid." sejak kotak Alasan dihapus. Ini terjadi di Pengaturan umum (mis. batas telat yang wajib dijelaskan), radius Lokasi Absen, Potongan & Lembur, Tanggungan Kehilangan (persen kantor & Selisih SO), dan persen Jenis Bonus.

## [1.21.0] - 2026-12-08

### Changed
- Menu dibagi dua lewat tombol **Saya | Kantor** di atas menu. **Saya** berisi urusan Anda sendiri, **Kantor** berisi urusan mengelola orang lain (Persetujuan, Penggajian, Kehadiran tim, Logistik, Pengaturan). Karyawan yang tidak punya menu Kantor tidak melihat tombol ini.
- Menu pribadi dirampingkan dari 24 menu jadi menu bertab: **Tugas Saya** (Tugas Hari Ini, Rapor Saya), **Jadwal & Libur Saya** (Jadwal, Pilih Libur, Tukar Libur & Shift), **Kehadiran Saya** (Rekap, Perlu Dijelaskan, Lembur, Serah Terima), **Pengajuan Saya** (Daftar Pengajuan, Ajukan Izin/Sakit/Cuti, Sisa Cuti, Susulkan Surat Dokter), **Stok Saya** (Produk Saya, Hitung SO, Lapor Barang Rusak), **Gaji Saya** (Pendapatan, Kasbon), dan **Info & Aturan** (Catatan Rapat, Perubahan Aturan, Panduan Karyawan, Pedoman Lapor, Apa yang baru). Isi dan cara kerja tiap halaman tidak berubah.
- Kotak **Cari menu** tetap menemukan nama menu lama (mis. "Sisa Cuti", "Kasbon Saya") dan membuka tab tempatnya.
- Buku Panduan yang menyebut letak menu ikut diperbarui.

### Fixed
- Menu **Pengembang › Komponen** (halaman uji tampilan) tidak lagi tampil untuk semua karyawan; kini hanya untuk pengelola akun.

## [1.20.0] - 2026-12-08

### Changed
- Menu gaji dirampingkan: 31 menu gaji yang tersebar di Kantor dan Pengaturan sekarang ada di satu kelompok **Penggajian** dengan 3 menu — **Gajian Staf**, **Gajian Driver & Kenek**, dan **Gajian Pekerja Lepas & Bongkar Muat**. Tiap menu punya tab (mis. Gajian Staf: Bayar Gaji, Slip, Data Gaji, Potongan, Bonus, Laporan) dan tombol **Pengaturan** di kanan atas yang memuat pengaturan gajian itu. Isi dan cara kerja tiap halaman tidak berubah; Sumber Uang tetap di menu Pengaturan, Uji Banding pindah ke kelompok Sistem.
- Kotak **Cari menu** tetap menemukan nama menu lama (mis. "Kasbon", "Tarif Ritase") dan membuka tab tempatnya sekarang.
- Buku Panduan dan pesan yang menyebut letak menu gaji ikut diperbarui ke letak baru.

## [1.19.0] - 2026-12-08

### Changed
- **Selisih SO memakai hitungan kantor bila ada.** Bila kantor menghitung sendiri barang SO Bulanan (Hitung kantor disaksikan di Back Office), selisih kantor itu yang masuk Potongan › Selisih SO dan slip gaji, bukan hitungan penjaga.

## [1.18.0] - 2026-12-07

### Added
- Pendapatan Saya › Ringkasan: kartu **Uang mingguan** berisi tiap minggu Selasa–Senin periode itu: sudah diterima tanggal berapa dan lewat apa, atau akan dibayar Selasa kapan. Uang mingguan yang sudah diterima ikut angka "Sudah diterima".
- Karyawan bisa membuka dan mencetak **slip uang mingguan miliknya sendiri** (ketuk satu minggu di Pendapatan Saya, atau ketuk notifikasi "Uang mingguan … sudah dibayar").
- **Buku Panduan** di menu Gaji & Uang Mingguan, Uang Mingguan, dan Pendapatan Saya (muncul sendiri saat pertama kali dibuka).

### Changed
- Slip gaji bulanan yang dilihat **karyawan sendiri** (Pendapatan Saya, Slip Saya) selama masih Perkiraan hanya berisi gaji **sampai hari ini**: gaji sebulan × hari kalender yang sudah berjalan ÷ jumlah hari periode, dikurangi potongan dan uang yang sudah diterima. Angka bersihnya = gaji yang belum diterima. Layar kantor tetap menampilkan hitungan sebulan penuh; slip yang sudah ditutup tidak berubah.
- Kartu gaji bulanan di Pendapatan Saya bernama "Gaji bulanan (sisa sesudah uang mingguan)" bila orangnya menerima uang mingguan.

### Fixed
- Penjelasan di Gaji & Uang Mingguan tidak lagi menyebut "menggantung 1 minggu" dan "Tahap ini baru menyimpan angka" (uang mingguan dibayar Selasa untuk minggu yang baru selesai).

## [1.17.0] - 2026-12-07

### Added
- Pelamar Kerja: kotak centang di tab Baru dan Dipanggil interview. Centang beberapa pelamar (atau "Centang semua") lalu tekan **Panggil interview** atau **Tolak** sekaligus.
- Panggil interview sekaligus memakai satu jadwal untuk semua: bawaan **besok jam 10.00 WIB**, tempat terisi dari yang terakhir dipakai (boleh berisi link Google Maps). Sesudah disimpan muncul daftar tombol **Kirim undangan WA** per pelamar.
- Pesan WA undangan otomatis: "Selamat pagi/siang/sore/malam {nama}, Anda diundang interview ..." — sapaan mengikuti jam saat tombol ditekan.
- **Nilai tes** matematika (total jawaban benar) tampil di kartu pelamar dan rincian; daftar bisa diurutkan **Nilai tes tertinggi**.

## [1.16.0] - 2026-12-07

### Added
- Pelamar Kerja: pelamar berstatus **Diterima** kini punya tombol **Buat link data karyawan**. Link pribadi (berlaku 7 hari, sekali pakai) dikirim lewat WA; pelamar melengkapi data karyawan di hari pertama kerja dengan data lamaran sudah terisi (foto lamaran dipakai bila tidak diganti).
- Formulir data karyawan: formulir dari pelamar diberi tanda "Dari pelamar kerja", isian yang berbeda dari lamaran ditandai kuning beserta isi lamarannya, dan saat Setuju jabatan sesuai posisi lamaran + status Training sudah terpilih.

## [1.15.0] - 2026-12-07

### Changed
- Kotak wajib di menu **Absen**, **Pengajuan** dan **Karyawan** kini ditunjukkan langsung: tekan Lanjut/Simpan/Kirim saat ada kotak yang belum diisi, layar menggulir ke kotak itu dan menandainya merah dengan pesannya. Tombol yang dulu abu-abu karena kotak kosong sekarang bisa ditekan dan langsung menunjuk kotak yang kurang (termasuk pilihan shift/cabang/teman dan foto surat dokter). Berlaku di: Ajukan izin/sakit/cuti (juga atas nama orang lain), layar Absen (pilih shift lain, perbantuan, alasan pulang cepat), Laporan Pulang, alasan telat, Perlu Dijelaskan, susulan surat dokter, klaim lembur, Lapor Masalah & tambah keterangan, tukar libur/shift, libur pengganti, libur cabang, minta masuk, hari tutup, jadwal shift, koreksi absen & balik koreksi, tinjau absen, catatan pola absen, sesuaikan sisa cuti, keputusan pengajuan (setujui/tolak/batalkan/cabut), serta Karyawan (penempatan, nonaktifkan/aktifkan lagi, cabut izin, tunda promosi, pekerja lepas, ganti password, ubah identitas, persetujuan pendaftaran).
- Kotak wajib di menu **Gaji** dan **Kasbon** kini ditunjukkan langsung: tekan Lanjut/Simpan saat ada kotak yang belum diisi, layar menggulir ke kotak itu dan menandainya merah dengan pesannya (mis. "Minimal 15 huruf"). Tombol yang dulu abu-abu karena kotak kosong sekarang bisa ditekan dan langsung menunjuk kotak yang kurang. Berlaku di: Bonus Lepas, Potongan Lain (formulir & jendela batal/hapuskan/jadwal ulang), Denda Sopir, Kehilangan Barang, Minus Kas manual & pengesahan, Ubah Gaji, Pembetulan Gaji, Gaji Standar, Banding Gaji, Uang Mingguan, Laporan & Bayar Bongkaran, Piutang Lain, Tiadakan potongan, Tautan Kasir & Pasangan Groomer, Jenis Potongan, serta Kasbon (ajukan, khusus, serahkan, kelola, saldo awal).
- Mengubah atau membatalkan pengaturan kini **tanpa kotak Alasan**: Pengaturan umum, Tanggungan Kehilangan (persen kantor & Selisih SO), Potongan & Lembur, Jenis Bonus, dan radius Lokasi Absen. Sebelumnya tombol Simpan tidak bisa ditekan atau muncul peringatan "alasan wajib diisi (paling sedikit 15 huruf)".
- Di langkah Pengumuman, pilihan **Tidak perlu diumumkan** tidak lagi meminta alasan.
- Usulan Pengaturan Jabatan dari HR tetap memakai alasan, karena dibaca Pemilik atau GM sebelum disetujui.

## [1.14.0] - 2026-12-07

### Added
- **Pelamar Kerja** (Karyawan › Pelamar Kerja, Owner/GM): semua lamaran kerja masuk ke satu daftar. Saring per status (Baru, Dipanggil interview, Diterima, Ditolak) dan posisi; lihat foto, data diri, pengalaman kerja (lama bekerja dan alasan keluar), dan penjelasan lowongan yang dibaca pelamar. Ubah status, isi jadwal interview (tanggal, jam, tempat), catatan untuk pelamar, dan catatan internal. Tombol **Chat WA** langsung membuka WhatsApp pelamar. Nomor WA yang pernah melamar sebelumnya diberi tanda.
- **Pengaturan Lowongan** (Karyawan › Pengaturan Lowongan, Owner/GM): atur rentang tanggal lowongan, posisi yang dibutuhkan, jam operasional toko, lama training beserta gaji tiap bulannya, bonus lulus training, dan keterangan lain. Ada link dan QR lamaran untuk disalin atau dicetak.
- **Halaman lamaran umum** (dari QR, tanpa masuk): pelamar memilih **Baru melamar** (baca penjelasan lowongan, lalu isi formulir: data diri, nomor WhatsApp, posisi, pengalaman kerja maks. 5, dan foto diri wajib) atau **Cek status lamaran** (cukup nomor WhatsApp dan tanggal lahir). Di luar rentang tanggal, lamaran baru ditutup; cek status tetap bisa.
- **Tes kecepatan matematika pelamar**: langsung sesudah melamar, pelamar mengerjakan tes 3 menit (Penambahan 70 detik, Pengurangan 70 detik, Perkalian dasar 40 detik), soal makin sulit seiring waktu, dengan tombol angka besar. Owner/GM melihat jumlah soal dijawab, benar, salah, dan rincian tiap soal di kartu pelamar. Pelamar tidak melihat nilainya.
- **Jenis kelamin lowongan** di Pengaturan Lowongan (laki-laki & perempuan, perempuan saja, atau laki-laki saja). Pelamar yang tidak sesuai tetap bisa melamar; di akhir diberi tahu lamarannya diterima tetapi kemungkinan ditolak, dan kartunya ditandai di daftar pelamar.
- **Tes yang terputus bisa dilanjutkan**: jawaban tersimpan tiap 10 detik; pelamar melanjutkan dari bagian yang terputus lewat halaman yang sama atau Cek status lamaran. Bagian yang waktunya sudah habis dinilai dari jawaban tersimpan dan ditandai "terputus".

## [1.13.1] - 2026-12-07

### Changed
- Kotak wajib yang belum diisi kini ditunjukkan langsung: saat tombol simpan/lanjut ditekan, layar menggulir sendiri ke kotak yang kosong, kursor masuk ke kotak itu, bingkainya merah (baris tabelnya juga merah), dan pesannya muncul tepat di bawah kotak. Tanda merah hilang sendiri setelah kotak diisi. Kotak wajib diberi tanda * merah di labelnya.
- Sudah berlaku di: Tambah Karyawan, Kirim Pengumuman Darurat, Batalkan minus kas, Lepas pasangan groomer, dan semua isian lain yang sudah bertanda wajib. Layar lain menyusul bertahap; tombol yang dulu mati (abu-abu) karena kotak kosong diganti tombol yang menunjuk kotak kosongnya.

## [1.13.0] - 2026-12-07

### Changed
- Saya › Hitung SO lebih nyaman di HP: garis kemajuan "x dari y barang terkirim · sisa n barang · sisa n hari", pilihan tampilan Belum dihitung / Hitung ulang / Sudah terkirim / Semua, barang dikelompokkan per kategori, tombol lebih besar, serta tombol − dan + di isian jumlah.
- Cari barang kini juga bisa memakai barcode: ketik atau tembak dengan alat scan lalu tekan Enter, atau tekan tombol **Scan** untuk memakai kamera HP (bila HP mendukung). Barang yang ketemu langsung terbuka untuk dihitung. Angka stok sistem tetap tidak ditampilkan.

## [1.12.0] - 2026-12-06

### Added
- Menu baru **Gaji & Uang Mingguan** (Gaji Karyawan › Isi gaji & tarif mingguan): Pemilik atau GM mengisi gaji total sebulan dan tarif harian uang mingguan semua karyawan bergaji bulanan di satu layar, mulai periode yang dipilih. Tarif harian tidak boleh melebihi gaji harian (gaji total ÷ pembagi); tarif 0 = bulanan saja.
- Menu baru **Uang Mingguan** (Finance, Pemilik, GM): daftar uang mingguan per minggu Selasa–Senin = tarif harian × hari Hadir menurut absen, dibayar Selasa sesudahnya. Minggu pertama 26 Nov–7 Des dibayar 8 Des. Minggu yang melewati tanggal 25/26 dipecah per periode gaji. Centang orangnya, pilih tempat uang dan tanggal, lampirkan foto bukti, lalu tahan tombol Bayar; uangnya tercatat sebagai uang keluar di app Keuangan dan tiap orang diberi tahu. Salah bayar bisa dibatalkan dengan alasan. Slip uang mingguan per orang bisa dilihat dan dicetak. Orang yang berhenti tanpa pemberitahuan tidak dibayar lagi (hangus).

### Changed
- **Slip gaji bulanan** (mulai gaji Desember, 26 Nov–25 Des): uang mingguan yang sudah dibayar untuk hari-hari periode itu dikurangkan dari slip. Slip tetap menampilkan gaji bersih penuh, lalu kotak "Gaji bersih dibayar dalam 2 jenis": daftar uang mingguan yang sudah diterima + gaji bulanan yang dibayar dengan slip ini. Uang mingguan bukan potongan: potongan (telat, kehilangan, kasbon, dll.) diambil dari sisanya, dan yang tidak tertampung dibawa ke slip berikutnya seperti biasa. Hari kerja yang belum dibayar mingguan saat slip ditutup ikut gaji bulanan; sesudah slip ditutup, minggu itu tidak dibayar dan tidak bisa dibatalkan lagi di menu Uang Mingguan. Ringkasan Gaji menampilkan baris "Uang mingguan sudah diterima".
- **Kompensasi libur**: mulai 26 Nov 2026, masuk di hari libur yang sudah dipilih dibayar tambahan 1× gaji harian walau tidak diminta atasan (sebelumnya hanya bila diminta masuk). Hari itu juga ikut dihitung uang mingguan.
- **Tanggal bayar gaji bulanan** dibaca dari pengaturan yang berlaku pada hari terakhir periode (mulai periode 26 Nov 2026), sehingga gaji 26 Nov–25 Des jatuh bayar tanggal 1 Januari sesuai pengaturan baru.
- **Slip gaji lebih jelas**: paling atas slip bulanan ada kotak "Gaji bulanan yang diterima tanggal …" dengan nominalnya, lalu ringkasan jumlah pendapatan, jumlah potongan, gaji bersih, uang mingguan yang sudah diterima, dan gaji bulanan. Tiap uang mingguan ditulis minggu kerjanya, jumlah hari, dan tanggal diterimanya. Hari kerja yang tidak dibayar lewat uang mingguan ditulis tanggalnya, misalnya "Kerja 22–25 Des 2026 (4 hari) … sudah termasuk di gaji bulanan ini, tanggal 1 Januari 2027". Slip uang mingguan juga menampilkan kotak "Uang mingguan diterima" berikut tanggal dan nominalnya. Layar Uang Mingguan dan Potongan & Sisa memakai kalimat yang sama.

## [1.11.0] - 2026-12-05

### Added
- Pengeluaran Susulan kasir di Back Office kini dibatasi sampai slip gaji periode shift itu ditutup di HRIS. Sesudah slip ditutup, koreksi minus kas lewat Keberatan Potongan.

## [1.10.0] - 2026-12-04

### Added
- **Absen › Pulang sebelum shift selesai**: muncul jendela peringatan berisi jam selesai shift, lama pulang cepat, jam kerja yang terhitung, dan perkiraan potongan upah hari itu. Alasan wajib diisi; pilih "Batal, lanjut bekerja" atau "Tetap pulang".
- Alasan pulang cepat langsung dikirim ke HR di Perlu Dijelaskan (tidak menunggu besok pagi). HR memilih "Setujui & hapus potongan" (upah penuh) atau "Alasan diterima, potongan tetap".

## [1.9.0] - 2026-12-04

### Added
- **Potongan pulang cepat per jam.** Pulang sebelum jam selesai shift (lebih dari batas "Pulang cepat yang wajib dijelaskan") masuk **Perlu Dijelaskan** dan diputus HR berdasarkan alasannya. **"Setujui & hapus potongan"** = upah hari itu dihitung penuh. **"Alasan diterima, potongan tetap"** atau tidak dijelaskan = dipotong per jam: gaji harian ÷ jam kerja shift (tanpa istirahat) × jam yang kurang. Contoh: gaji harian Rp100.000, shift 8 jam → Rp12.500 per jam; pulang 2 jam lebih awal → dipotong Rp25.000. Jam kurang dihitung dari jam pulang sampai jam selesai shift dan dibulatkan ke atas per jam; telat tidak ikut terhitung lagi; istirahat yang belum diambil tidak dihitung. Berlaku juga untuk karyawan Training; jabatan Pemilik tidak. Mulai berlaku untuk pulang cepat sejak 5 Desember 2026 (masa uji coba Desember).

### Changed
- Di layar persetujuan pulang cepat, HR kini melihat **lama pulang cepat** dalam jam dan menit (mis. "2 jam 10 menit", shift selesai 17.00) serta berapa jam kerja yang akan dipotong bila memilih "potongan tetap". Hitungan Kehadiran dan slip gaji memuat baris baru **Potongan pulang cepat** beserta rumusnya; halaman Aturan Potongan memuat penjelasan dan contohnya.
- Persetujuan **Perlu Dijelaskan** kini memakai kalimat tombol yang jelas per jenis. **Telat:** "Setujui & hapus potongan" atau "Alasan diterima, potongan tetap". Pilihan kedua adalah keputusan akhir: potongan telat tetap masuk gaji dan karyawan tidak diminta menjelaskan lagi (begitu juga Pulang cepat, lihat Potongan pulang cepat per jam). **Alpha:** "Setujui" / "Tolak, tetap alpha"; **lupa absen pulang/Selesai Istirahat:** "Setujui" / "Tolak, tetap tercatat lupa" — untuk keduanya karyawan masih boleh menjelaskan ulang selama belum lewat batas 3 hari.

## [1.8.1] - 2026-12-04

### Fixed
- Kamera foto absen kini **seperti cermin**, baik saat membidik maupun di foto hasilnya (bahu kiri tampil di kiri, seperti kamera depan WhatsApp). Foto lama tidak berubah.

## [1.8.0] - 2026-12-04

### Changed
- Cabang yang punya dua shift (mis. Toko Raja Pagi & Siang): saat menekan **Masuk**, Anda ditanya **"Hari ini Anda masuk shift apa?"**. Bila masuk shift lain dari jadwal (mis. jadwal Siang tetapi datang pagi), Anda tetap bisa absen asal menulis **alasannya** (paling sedikit 15 huruf). Telat dihitung dari jam shift yang Anda pilih. Alasan dikirim ke kepala cabang & HR dan tercatat di riwayat.

## [1.7.0] - 2026-12-04

### Changed
- Lupa absen **Masuk** tidak lagi membuat Anda tidak bisa absen **Pulang**. Tombol Pulang tetap muncul; jam pulang dicatat apa adanya di cabang Anda, lalu hari itu muncul di **Perlu Dijelaskan**: pilih Lupa absen dan isi jam masuk yang sebenarnya (jam pulang sudah terisi). Tanpa penjelasan hari itu dihitung alpha; denda lupa absen masuk tetap berlaku.
- Foto Absen Hari Ini menandai foto pulang yang **Tanpa absen Masuk**.
- Kamera foto diri saat absen tidak lagi seperti cermin: yang terlihat saat membidik sama persis dengan foto yang tersimpan (kotak).

## [1.6.0] - 2026-12-04

### Added
- **Tugas Hitung Bantuan (gudang)**: kepala gudang (cabang bermode Satu penanggung) bisa menugaskan helper menghitung sebagian barangnya di Hitung SO › Tugas Bantuan. Satu tugas paling sedikit 20 barang (bisa diubah di pengaturan), dan satu helper boleh mendapat beberapa tugas. Helper menghitung tanpa melihat stok. Selisih barang tetap ditanggung kepala gudang.
- **Bonus Hitung SO**: saat semua barang tugas disetujui kantor, bonus per tugas (Pengaturan › Tanggungan Kehilangan › Selisih SO Bulanan, "Bonus Hitung SO"; Rp0 = mati) lahir Disahkan di Buku Bonus dan masuk slip. Bila tugas dipindah, bonus dibagi sebanding barang yang dihitung tiap helper. Bonus ini tidak hangus walau berhenti tanpa pemberitahuan; dibayar lewat tagihan luar slip.
- Kepala gudang bisa membatalkan atau mengganti helper selama helper belum mengirim hitungan. Sesudah itu hanya kantor yang bisa memindah, lewat Penjaga Produk › Tugas Hitung Bantuan dengan alasan.
- **Selisih SO masuk slip gaji**: barang SO Bulanan yang disetujui kantor dihitung dengan harga modal. Per orang per periode: lebih dikurangi kurang. Hasil lebih atau nol berarti Rp0, sedangkan hasil kurang dipotong di kelompok "Kehilangan barang dan minus kas". Persen kantor dari Tanggungan Kehilangan ikut mengurangi potongan. Barang penjaga training ditanggung kantor. Barang yang disetujui sesudah tanggal 25 masuk periode berikutnya.
- Di slip, rincian baris Selisih SO menampilkan daftar barang yang selisih (jumlah dan nilai modal), tanpa angka stok.
- **Potongan › Selisih SO** (kantor): siapa menanggung berapa per cabang per periode, barang yang ditanggung kantor, dan siapa yang terlambat menghitung.
- **Tanggungan Kehilangan › Selisih SO Bulanan**: pilih cara menanggung (Per penjaga atau Dibagi rata) dan denda terlambat SO (Rp0 = mati), berlaku mulai tanggal 26.
- **Hitung ulang SO** di Hitung SO: bila kantor meminta barang dihitung ulang (dari Back Office), barang itu bertanda "Hitung ulang diminta" dengan alasan dan batas waktunya. Penjaga menghitung sekali lagi tanpa melihat isian pertama; hitungan ke-2 adalah yang terakhir. Gagal kirim bisa dikirim ulang.
- **Hitung SO** (HP karyawan): penjaga produk menghitung barang jagaannya untuk SO bulanan tanpa melihat stok sistem (hitung buta). Isi per satuan (mis. Dus + Pcs), kirim satu per satu; hitungan yang terkirim tidak bisa diubah, gagal kirim bisa dikirim ulang.
- **Buka SO Bulanan** di Penjaga Produk (kantor): membuka SO periode berjalan untuk cabang dan melihat berapa barang yang sudah dikirim tiap penjaga. Selisih diperiksa di Back Office › Stock Opname.
- **Penjaga Produk** (Kantor): setiap barang cabang dibagi ke semua karyawan cabang dengan pola ular (barang paling laku dan bernilai tersebar merata). Kantor bisa membagi otomatis, memindah barang ke penjaga lain dengan alasan, dan melihat riwayatnya. Gudang bisa memakai mode satu penanggung.
- Barang baru otomatis diberikan ke penjaga dengan beban teringan; barang penjaga yang keluar atau pindah cabang dibagi ke yang teringan; karyawan baru mendapat bagian mulai tanggal 26 berikutnya.
- **Produk Saya**: karyawan melihat daftar barang yang dijaganya (tanpa angka stok), persiapan SO bulanan lewat HP.
- **Saya › Lapor Barang Rusak.** Karyawan aktif melapor barang rusak atau kedaluwarsa di cabang penempatannya lewat HP:
  cari barang, isi jumlah dan satuan, foto wajib per barang. Laporan dikirim ke kantor (Back Office) untuk disetujui
  atau ditolak; statusnya tampil di **Laporan Saya**, termasuk alasan bila ditolak. Alasan "Hilang" tidak ada lagi.
- **Hitung SO:** barang yang laporan rusaknya belum diputuskan diberi tanda "ikut hitung barang rusaknya".

### Changed
- Penjaga Produk: bagi otomatis sekarang dua putaran — putaran 1 barang yang laku 30 hari terakhir, putaran 2 barang
  yang jarang laku — sehingga tiap karyawan mendapat bagian yang sama dari barang laku **dan** dari barang jarang laku.
  Pratinjau dan kartu penjaga menampilkan jumlah barang laku dan jarang laku tiap orang.

## [1.5.1] - 2026-12-03

### Fixed
- Karyawan dengan jabatan berhak penuh (misalnya Finance atau Marketing yang disetarakan GM) yang wajib absen kini melihat menu **Absen** beserta menu Saya (Pilih Libur, Ajukan Izin/Sakit/Cuti, Perlu Dijelaskan, dan lainnya). Sebelumnya menu itu tersembunyi sehingga mereka bingung saat mau absen. Jabatan yang memang diatur tidak absen (Pemilik, GM) tetap tanpa menu Absen.

## [1.5.0] - 2026-12-03

### Added
- **Absen › alasan telat hari itu juga**: sesudah absen Masuk dalam keadaan telat yang wajib dijelaskan, layar Absen menampilkan kotak "Anda telat … menit hari ini. Ada kendala?". Tulis alasannya, foto bukti boleh dilampirkan dari galeri (tidak wajib), lalu Kirim: alasan langsung masuk Perlu Dijelaskan Tim untuk diputuskan atasan hari itu juga. Bila disetujui, potongan telat hari itu ditiadakan. Absen tidak tertahan; yang belum sempat mengisi tetap bisa menjelaskan lewat menu Perlu Dijelaskan sampai batasnya.
- **Foto Absen Hari Ini › foto bisa diperbesar**: klik foto untuk melihatnya besar beserta nama, jam, cabang, jarak, dan akurasi GPS. Tombol ‹ › pindah ke foto berikutnya; tutup dengan ×, klik di luar foto, atau Esc.

### Changed
- Keterangan lampiran pada penjelasan telat diperjelas: foto bukti (misalnya ban bocor atau jalan macet) boleh diambil dari galeri dan tidak wajib.

## [1.4.0] - 2026-12-03

### Added
- **Buku Panduan di setiap menu Pengaturan.** Tombol 📖 Buku Panduan di kanan atas 24 halaman Pengaturan: untuk apa menunya, perumpamaan sehari-hari, contoh, langkah pakai, dan hal yang perlu diwaspadai, dibaca per langkah seperti tutorial.
- Pertama kali membuka sebuah menu Pengaturan, muncul jendela yang menunjukkan letak Buku Panduan. Pilih "Baca panduan sekarang", "Nanti saja" (muncul lagi lain kali), atau "Sudah paham" (tidak muncul lagi di HP/komputer mana pun).
- **Gaji Standar per cabang.** Selain paket bawaan semua cabang, tiap cabang bisa punya paket Training dan Karyawan sendiri. Cabang tanpa paket sendiri tetap memakai bawaan. Isian awal Ubah Gaji dan promosi Training → Karyawan memakai paket cabang orang itu.

## [1.3.0] - 2026-12-02

### Changed
- **Absen tanpa pindai QR: cukup lokasi GPS dan foto diri.** Tekan Masuk, Selesai Istirahat, atau Pulang: HP membaca lokasi, cabang dikenali otomatis, lalu ambil foto diri dan kirim. Di cabang sendiri tidak ada pertanyaan. Bila lokasi Anda di cabang lain, muncul pertanyaan **"Anda di Toko X, sedang perbantuan?"**: pilih **Ya** (lalu pilih shift bila diminta) untuk tercatat perbantuan, atau **Bukan** untuk tercatat di cabang sendiri dengan tanda diperiksa HR. Di luar radius semua cabang absen tetap tercatat di cabang sendiri dan bertanda diperiksa, seperti sebelumnya. Selesai Istirahat dan Pulang tetap harus di cabang tempat masuk.
- **Layar Absen menampilkan empat langkah hari ini sekaligus: Masuk, Istirahat, Selesai Istirahat, Pulang.** Yang sudah tercatat diberi tanda ✅ dan jamnya; yang belum bisa ditekan diberi alasannya (misalnya "Masuk dulu" atau "Bisa mulai 08:15"), jadi kelupaan langsung terlihat. Jabatan yang tidak absen istirahat hanya melihat Masuk dan Pulang. "Masuk Kembali" sekarang bernama **Selesai Istirahat** di semua layar.
- **Peringatan "Anda berpotensi terkena teguran".** Muncul saat istirahat sudah lewat batas (absen tetap bisa), saat Selesai Istirahat tercatat lewat batas, saat kemarin belum absen pulang (pita merah dengan tautan ke Perlu Dijelaskan), dan saat menekan Pulang padahal belum Selesai Istirahat. Pulang tanpa Selesai Istirahat sekarang **boleh** (sebelumnya ditolak); hari itu muncul di Perlu Dijelaskan sebagai lupa Selesai Istirahat.
- **Sakelar "Wajib pindai QR" per cabang.** Bawaannya **Tidak**. Bila diubah menjadi **Ya** untuk satu cabang (di Pengaturan Umum), absen di cabang itu kembali memakai pindai QR. QR yang sudah tertempel tetap berlaku dan tetap bisa dipindai. Halaman Lokasi & QR Cabang menampilkan status sakelar tiap cabang.

## [1.2.1] - 2026-12-02

### Changed
- **Menu lebih ringkas: kotak Cari menu dan kelompok tertutup.** Di atas menu (komputer dan tombol Menu di HP) ada kotak **Cari menu**: ketik sebagian nama, misalnya "cuti" atau "gaji", lalu menu yang cocok langsung tampil. Kelompok menu sekarang tertutup bawaan; klik judul kelompok untuk membuka atau menutupnya, dan pilihan itu diingat di perangkat. Kelompok berisi halaman yang sedang dibuka otomatis terbuka, dan kelompok yang tertutup tetap menampilkan angka menunggu serta titik "Baru" dari menu di dalamnya.

## [1.2.0] - 2026-12-02

### Added
- **Link pendaftaran untuk karyawan tanpa akun kasir.** Di Karyawan › Formulir Data Karyawan, Pemilik/GM bisa menyalakan link pendaftaran, menyalin lalu membagikannya, mengganti link (link lama langsung tidak berlaku), atau mematikannya. Pendaftar mengisi formulir data karyawan yang sama dan memilih password sendiri. Akun baru dibuat hanya setelah Owner/GM menekan Setuju; sebelum itu pendaftar belum bisa masuk.
  - Di antrean formulir, pendaftar lewat link bertanda "Pendaftar baru (tanpa akun kasir)" dan bisa **Ditolak** (data dihapus, tercatat di riwayat) bila bukan karyawan atau daftar ganda.
  - Pendaftaran dibatasi per perangkat dan jumlah antrean, supaya link yang tersebar tidak membanjiri antrean.

### Changed
- **Tanggal mulai bekerja diisi karyawan di formulir.** Isian baru wajib di formulir data karyawan; saat menyetujui, tanggalnya sudah terisi dan Owner/GM tetap bisa membetulkan.

## [1.1.0] - 2026-12-02

### Added
- **Formulir data karyawan wajib.** Karyawan yang belum punya data di HRIS langsung diminta mengisi formulir begitu masuk ke HRIS: data diri, kontak darurat, rekening gaji (tanpa foto buku tabungan), cabang penempatan, dan foto wajah (boleh dari galeri HP). Semua isian wajib. HRIS baru terbuka setelah formulir disetujui; kasir tetap bisa dipakai seperti biasa selama menunggu.
  - Nama dirapikan otomatis (tidak huruf besar semua, Huruf Besar Di Awal Kata).
  - NIK atau nomor HP yang sudah terdaftar ditolak, supaya satu orang tidak terdaftar dua kali.
- **Email login baru @hammielion.com.** Dibuat otomatis dari dua kata pertama nama lengkap, tanpa titik (contoh: Budi Santoso Hilman → budisantoso@hammielion.com). Kalau sudah dipakai, ditambah angka (budisantoso2@…). Alamat ini hanya untuk masuk ke sistem, bukan kotak email. Pop-up email login muncul saat formulir dikirim dan sesudah disetujui; tombol tutup aktif setelah 10 detik.
- **Karyawan › Formulir Data Karyawan.** Owner/GM memeriksa data, foto, dan email usulan di satu halaman, lalu menekan **Setuju** (sambil mengisi jabatan, status kerja, dan tanggal masuk) atau **Tandai salah**. Formulir yang ditandai salah diperbaiki HR, lalu kembali ke antrean. Setelah disetujui, email baru berlaku dan karyawan bisa masuk HRIS tanpa login ulang.
- **Sistem › Login Email Lama.** Sakelar khusus Pemilik dan GM untuk mematikan login dengan username/email lama di semua aplikasi. Sebelum menyalakan, tampil daftar akun aktif yang belum punya email login baru (mereka tidak akan bisa masuk dengan password). Bisa dikembalikan kapan saja. Login PIN kasir tidak terpengaruh; akun yang dikecualikan owner tetap boleh login lama.

## [1.0.0] - 2026-12-02

### Added
- **Kantor › Catatan Rapat**: HR, Pemilik, dan GM menulis hasil rapat dalam 3 langkah (isi dan lampiran, sasaran, tugas tindak lanjut), simpan sebagai draf lalu terbitkan. Lampiran foto atau PDF paling banyak 5. Sasaran bisa semua karyawan, cabang dan/atau jabatan, orang tertentu, atau khusus HR & Pemilik/GM.
- **Saya › Catatan Rapat**: karyawan membaca catatan yang ditujukan kepadanya, dengan tanda Baru, Diubah, atau Ditarik, dan mendapat kabar saat catatan terbit, diubah, atau ditarik.
- **Tugas tindak lanjut** dari rapat langsung menjadi tugas sekali jalan di Tugas Saya bertulisan "Dari rapat"; kemajuannya terlihat di catatan.
- Mengubah catatan yang sudah terbit menjadi versi baru dengan ringkasan perubahan (versi lama tetap bisa dibuka); catatan salah terbit bisa ditarik dengan alasan tanpa menghentikan tugasnya.
- Tombol "Ini aturan baru?" membuka konsep di Papan Perubahan Aturan dengan judul terisi dan tertaut ke catatannya.
- **Tetapkan Rapor › Capaian Promo**: sebelum rapor ditetapkan, HR/Pemilik/GM memastikan capaian promo tiap cabang (target, pcs disetujui, tercapai/belum, tarif). Tombol Pastikan ditahan selama cabang itu masih punya laporan promo yang belum diperiksa; rapor orang di cabang berpromo menunggu capaian cabangnya dipastikan. Sesudah dipastikan angkanya tidak berubah.
- **Bonus Promo** masuk Buku Bonus langsung Disahkan: satu baris per laporan disetujui (pcs × tarif tercapai/belum, dipotong 50% bila Telat), dari Uang kantor. Laporan yang disetujui sesudah capaian dipastikan menjadi bonus susulan di slip periode berjalan. Pelapor diberi tahu nominalnya.
- **Kinerja Saya › Penjualan Promo**: kemajuan cabang (mis. "Cabang Raja 140 dari 200 pcs"), pcs disetujui milik sendiri, perkiraan bonus dua tarif sebelum dipastikan dan nominal resmi sesudahnya. Laporan Promo Saya juga menampilkan nominal bonus resmi.
- **Penjualan Promo** (Kantor): HR membuat produk promo dari daftar produk kasir dengan target per cabang dan jabatan yang boleh melapor; Pemilik/GM mengisi dua tarif bonus per pcs (target cabang tercapai / belum). Perubahan berlaku periode berikutnya, produk bisa dinonaktifkan, ada riwayat dan tab Capaian per Cabang. Tanda "Sedang dipromo di POS" bila produk itu juga sedang promo diskon kasir.
- **Laporan Promo** (Saya): karyawan melapor penjualan produk promo dari HP dengan memilih nota kasir (jumlah terisi dari nota), foto struk tidak wajib. Lewat 3 hari sesudah tanggal nota bertanda Telat (bonus dipotong 50%), paling lambat akhir periode berikutnya. Nota + produk yang sama tidak bisa dilapor dua kali; laporan yang belum diperiksa bisa dibatalkan.
- **Persetujuan Bonus › tab Promo**: HR/Pemilik/GM memeriksa laporan (Setujui, Koreksi jumlah, Tolak beralasan) dengan isi nota kasir dan tanda bila tidak cocok (nota tidak ada, produk tidak ada, jumlah melebihi, nota dibatalkan, pelapor tidak hadir). Pelapor diberi tahu keputusannya. Kartu Perlu perhatian untuk laporan yang lama menunggu dan produk yang belum bertarif.
- **Bonus Terukur resmi**: saat rapor **Ditetapkan**, mesin menilai semua aturan Bonus Terukur yang berlaku bagi orang itu dan menyimpan hasilnya (angka bukti dan rincian hari). Bonus yang terpenuhi langsung tercatat di **Buku Bonus** sebagai **Menunggu**, satu baris per aturan per orang per periode — menetapkan ulang tidak membuat baris dobel.
- **Gaji › Persetujuan Bonus › tab Bonus Terukur**: HR memeriksa bonus per aturan (angka bukti, rincian hari, sumber dana) lalu **Sahkan semua di aturan ini** atau sahkan / tolak satu per satu. Bonus bersumber **Dana Disiplin** ditolak seluruhnya bila saldo tersedia tidak cukup. Yang disahkan masuk slip periode itu (atau berikutnya bila slipnya sudah ditutup), dan orangnya diberi tahu.
- **Rapor › Hasil Penilaian Bonus Terukur**: per aturan — berapa orang dinilai, terpenuhi, bonus lahir, jumlah rupiah, dan status di Buku Bonus; buka untuk rincian orang dan hari.
- **Kinerja Saya** dan **Rapor Seseorang** sesudah rapor ditetapkan menampilkan **Bonus Terukur — ditetapkan** beserta statusnya (Menunggu pengesahan / Disahkan / Masuk slip). Hitungan **berturut-turut** kini memakai hasil resmi periode-periode sebelumnya.
- **Pengaturan › Kinerja › Bonus Terukur**: Pemilik/GM menulis aturan bonus yang dinilai mesin dari data, misalnya "selisih kasir hari itu ≤ Rp5.000 → Rp10.000 per hari" atau "sebulan tanpa telat → Rp100.000". Isinya: angka yang dinilai, syarat, rentang (per hari, per periode, atau berturut-turut), nominal, jabatan dan cabang penerima, dan sumber dana (wajib). Aturan baru atau nominal naik paling cepat berlaku besok; nominal turun, syarat diperketat, atau aturan dihentikan paling cepat 7 hari lagi. Tiap simpan menyiapkan draf Papan Perubahan Aturan. HR bisa melihat.
- **Kinerja Saya** dan **Rapor Seseorang** menampilkan kartu **Bonus Terukur — perkiraan**: aturan yang berlaku untuk Anda, hari atau periode yang sudah terpenuhi, dan perkiraan rupiahnya. Bonus resmi dinilai saat rapor ditetapkan (menyusul).
- **Tetapkan Rapor** (Kantor › Rapor › Tetapkan Rapor): mulai tanggal 29 sesudah periode berakhir, HR/Pemilik/GM menetapkan rapor. "Tetapkan semua yang siap" melewati rapor **bertanda** (laporan tugas/rak bertanda atau usulan Tidak sah belum diputuskan, absen/klarifikasi/lembur menunggu, hari belum ditentukan); rapor bertanda dibuka dan ditetapkan satu per satu dari Rapor Seseorang. Rapor sendiri tidak bisa ditetapkan sendiri; rapor HR ditetapkan Pemilik/GM.
- Rapor yang ditetapkan disimpan sebagai salinan: Kinerja Saya dan Rapor bertulisan **Ditetapkan**, angkanya tidak berubah walau absen atau laporan diubah sesudahnya. Orangnya diberi tahu.
- **Catatan Koreksi** (dari Rapor Seseorang yang sudah ditetapkan): pilih sebab + alasan, lihat angka sebelum → sesudah, lalu simpan sebagai versi baru (**Dikoreksi**). Versi lama tetap bisa dibuka lewat pilihan Versi. Dari layar ini Tidak sah laporan periode itu boleh diubah.
- Kartu Beranda "rapor periode … belum ditetapkan" untuk HR/Pemilik/GM mulai pukul 07.00 tanggal 29.
- Foto laporan tugas dan rak dibuang otomatis 60 hari sesudah rapor pelapornya ditetapkan (pengaturan "Masa simpan foto tugas sesudah rapor ditetapkan"); laporannya tetap, fotonya tampil "Foto sudah dibuang".
- **Kinerja Saya** (Saya › Kinerja Saya): rapor periode 26–25 berupa nilai keseluruhan dan persen tiap kriteria, beserta angka di baliknya, mis. "hadir 22 dari 24 hari kerja wajib; 1 cuti tidak dihitung" atau "rak 40 dari 44 jatah dirapikan". Bertulisan **Perkiraan** karena angkanya masih berubah sampai rapor ditetapkan (langkah berikutnya).
- **Rapor** (Kantor › Rapor): daftar nilai tiap orang per periode dan cabang, tanda "periode tidak penuh" dan "masih ada yang belum diputuskan", unduh CSV, serta **Rapor Seseorang** dengan tautan ke sumber angkanya. HR/Pemilik/GM melihat semua; kepala toko/gudang melihat timnya.
- **Kriteria Rapor** (Pengaturan › Kriteria Rapor): ukuran dan bobot per jabatan per cabang (atau semua cabang), jumlah bobot harus 100. Kriteria pertama boleh berlaku mulai periode berjalan; perubahan berikutnya mulai periode berikutnya, beralasan, dan menyiapkan draf pengumuman di Papan Perubahan Aturan. Kriteria tidak dihapus, hanya dinonaktifkan mulai periode.
- **Target Omzet Cabang** dan **Daftar Ukuran** (tab di Kriteria Rapor). Omzet dibaca langsung dari kasir dengan rumus yang sama dengan Laporan Laba Rugi Back Office.
- Ukuran yang tersedia: Kehadiran, Tepat waktu, Tugas rutin dikerjakan, Kerapian display, Ketelitian kasir (dari Minus Kas), dan Target omzet. Kriteria yang belum ada datanya tidak dihitung 0; bobotnya dibagi ulang ke kriteria lain.
- Menu baru **Tugas** (Tugas Saya) di bilah atas HP: tugas rutin yang ditujukan ke jabatan Anda hari ini. Lapor dengan foto langsung dari kamera (tidak bisa dari galeri), 1 sampai 4 foto. Tugas "sebelum dan sesudah": foto sesudah baru bisa dikirim 5 menit sesudah foto sebelum, dan harus di hari yang sama — kalau sampai pukul 23.59 belum dikirim, rangkaiannya gugur. Laporan bisa dibatalkan sampai 23.59 hari itu lalu dilapor ulang. Tab **Riwayat** menampilkan laporan periode ini.
- **Kantor › Tugas** (kepala cabang untuk timnya; HR, Pemilik, GM untuk semua): buat tugas rutin harian, mingguan, atau per periode untuk jabatan per cabang, mode individu atau tim (satu PIC per cabang; bila PIC tidak masuk, anggota yang sudah absen masuk boleh melapor). Tugas tidak dihapus — **Hentikan mulai tanggal**; judul/kebutuhan foto diubah lewat **Versi baru**. Tanda **Masuk rapor** hanya oleh HR, Pemilik, GM.
- Tab **Kemajuan Tim**: per orang per tugas dikerjakan dari jatah, gugur, dibatalkan, dan status hari ini; angka diklik membuka laporan beserta fotonya. Jatah membaca hari kerja dari Kehadiran (libur, cuti, izin, sakit, hari tutup tidak dihitung; alpha tetap dihitung).
- **Pengaturan › Judul Tugas**: Master Judul tugas beserta kebutuhan foto bawaan dan keterangan cara mengerjakan.
- Kartu Beranda "laporan tugas menunggu foto sesudah" sampai foto sesudah dikirim.
- **Tanda janggal laporan** tugas dan rak, dinilai otomatis saat laporan selesai: foto sama persis atau sangat mirip dengan laporan lain di cabang yang sama (30 hari ke belakang), lokasi di luar radius cabang, HP tidak mengirim lokasi, dan dikirim di luar jam shift (lebih dari 30 menit). Tanda tidak menggugurkan laporan; laporan tetap dihitung sampai diputuskan. Batas-batasnya bisa diubah di Pengaturan.
- **Laporan Bertanda** (Kantor › Tugas): daftar laporan bertanda dengan foto dan foto pembandingnya berdampingan, saring per cabang, tanda, dan status. Kepala cabang memilih **Biarkan sah** atau **Usulkan Tidak sah** (beralasan); HR/Pemilik/GM **menetapkan**, menolak usulan, atau **mencabut** Tidak sah. Tidak ada yang memutuskan laporannya sendiri; semua keputusan tercatat di riwayat.
- Tidak sah juga bisa diputuskan dari daftar laporan di Kemajuan Tim dan Kerapian Display, termasuk laporan tanpa tanda (mis. foto rak yang jelas tidak dirapikan).
- Laporan **Tidak sah tidak dihitung** di jatah tugas dan Kerapian Display; dicabut = dihitung lagi. Karyawan melihat "Tidak sah — alasan: …" di Riwayat Tugas Saya dan mendapat pemberitahuan.
- Kartu Beranda **laporan bertanda menunggu diputuskan** untuk kepala cabang dan **usulan Tidak sah** untuk HR/Pemilik/GM.
- **Daftar Rak** (Pengaturan › Daftar Rak): rak per cabang (Gudang juga), penanggung jawab, dan jadwal "tiap hari kerja" atau "N kali seminggu" (1–6). Ganti penanggung jawab atau jadwal berlaku mulai tanggal dan tercatat di Riwayat; rak dihentikan, tidak dihapus. HR/Admin HR/Pemilik/GM mengubah, kepala cabang melihat.
- **Rak saya** di Tugas Saya: penanggung jawab melapor kerapian rak dengan foto sebelum dan sesudah dari kamera (penjaga foto sama dengan Lapor Tugas: jarak 5 menit, gugur 23.59, bisa dibatalkan sampai 23.59). Hari libur/cuti/izin/sakit bukan jatah; dua laporan di satu hari dihitung satu.
- **Kerapian Display** (Kantor › Tugas): jatah rak yang dirapikan sesuai jadwal ÷ seluruh jatah per orang, per rak, dan total cabang, mis. "rak 40 dari 44 jatah (91%)"; angka bisa diklik untuk melihat fotonya.
- Kartu Beranda **rak tanpa penanggung jawab** untuk kepala cabang dan HR, serta pengingat rak yang belum dirapikan.
- **Tugas sekali jalan** di Kantor › Tugas › Tugas baru: jenis "Sekali jalan (bertenggat)" dengan tanggal tenggat, untuk jabatan per cabang atau orang tertentu, mode individu atau tim. Tenggat bisa diubah lewat **Ubah tenggat** dengan alasan wajib; perubahannya tercatat di Riwayat tugas.
- Tab **Sekali jalan** di Tugas Saya: lapor progres kapan saja, lalu kirim **laporan akhir** (foto dari kamera, aturan foto sama dengan tugas rutin). Tampil tenggat, jumlah progres, status pemeriksaan, dan catatan revisi. Lewat tenggat tetap bisa dilapor, bertanda **Terlambat** — dihitung dari laporan akhir pertama, revisi tidak menghapusnya.
- **Periksa Laporan Akhir** (tab di Kantor › Tugas): pembuat tugas, HR, Pemilik, GM — bukan pelapornya sendiri — menekan **Setuju** atau **Minta revisi** (catatan wajib). Laporan akhir yang menunggu lebih dari 3 hari kerja ditandai merah dan muncul di Perlu perhatian pemeriksa.
- Pengingat tugas sebagai jendela di Beranda: tugas harian belum dilapor (mulai 2 jam sebelum jam pulang shift), tugas mingguan/per periode di hari terakhir jatahnya, foto sesudah belum dikirim (mulai 21.00), dan tenggat tugas sekali jalan besok / hari ini (mulai 07.00).
- Bila mesin gugur tugas gagal jalan, Pemilik dan GM mendapat pemberitahuan.
- Menu baru **Panduan › Panduan Karyawan**: halaman cara memakai HRIS, bisa dicari (judul dan isi). Halaman untuk jabatan Anda tampil paling atas, sisanya di "Halaman lain". Gambar bisa diperbesar dengan mengetuknya.
- **Kantor › Pengumuman › Panduan Karyawan** (HR, Admin HR, Pemilik, GM): tambah halaman, ubah isinya (subjudul, paragraf, daftar butir, gambar), atur untuk jabatan mana, geser urutan, sembunyikan/tampilkan. Gambar dikecilkan otomatis sebelum diunggah. Tiap simpan menjadi versi baru; riwayat versi bisa dilihat dan **Kembalikan ke versi ini** membuat versi baru berisi isi lama (riwayat tidak hilang).
- **Panduan Karyawan** mendapat isi awal 17 halaman: cara absen, istirahat, Laporan Pulang, GPS meleset, libur dan tukar libur, izin/sakit/cuti, Perlu Dijelaskan, lembur, slip gaji, keberatan slip, kasbon; untuk driver dan kenek: absen lewat trip, slip mingguan, denda; untuk kepala cabang: Jadwal & Shift, Foto Absen Hari Ini, Libur Cabang. Halaman dimuat tersembunyi dan baru terlihat karyawan setelah HR atau pemilik menekan **Tampilkan**.
- Menu baru **Panduan › Pedoman Lapor**: daftar "ada kejadian ini → lapor ke siapa", bisa dicari. Semua karyawan bisa membukanya.
- Menu baru **Pengaturan › Pedoman Lapor** (khusus Pemilik dan GM): tambah baris (pilih jenis pengajuan atau tulis jenis kasus sendiri, mis. "Mobil mogok"), ubah, geser urutan, nonaktifkan/aktifkan. Tiap perubahan tercatat di Riwayat baris itu.
- **Kabar sekali baca**: kabar pribadi soal gaji dan potongan, jadwal, atau hak Anda (mis. gaji berubah, shift diubah, ditugaskan ke trip, pengajuan hangus) kini muncul **sekali** sebagai jendela, dikelompokkan ("Gaji dan potongan saya berubah: 2 kabar"). Sesudah "OK, sudah baca" tidak muncul lagi; kabarnya tetap ada di lonceng. Kabar yang lebih dari 7 hari tidak lagi dimunculkan.
- **Pengingat berantai** kini juga memunculkan urusan yang punya batas waktu atau ada orang menunggu, sekali sehari sampai beres: surat dokter yang tinggal 1 hari, Perlu Dijelaskan dan lembur di hari-hari terakhir batasnya, jatah libur belum lengkap (H-7, H-3, H-1 sebelum ditutup), ajakan tukar dan permintaan masuk, libur pengganti tinggal 3 hari, izin/sakit/cuti yang tanggalnya sudah tiba, absen luar titik, karyawan training menunggu dinilai, belum ada gaji, keberatan slip, kasbon menunggu dan belum diberikan, serta tindak lanjut Logistik (trip belum Sampai Garasi, kiriman Gagal dan laporan toko lebih dari 3 hari, titik toko lebih dari 2 hari, permintaan bensin sampai 12.00 esoknya, mobil perlu perhatian, barang kembali, tunai antar sendiri, catatan kasir lewat batas, upah ritase belum bertarif, bongkaran belum dibayar dan lebih bayar).
- Urusan sejenis digabung menjadi **satu** jendela, misalnya "Ada 3 trip belum Sampai Garasi. Yang paling lama sejak 26 Nov."
- Bila penerima suatu urusan tidak ada (tidak ada akun aktif, atau sedang cuti/izin lebih dari 2 hari), kartu dan jendelanya muncul ke Pemilik dan GM dengan tanda **(penerima tidak ada)**.
- **Perlu perhatian** dan pengingat berantai kini juga memuat pengingat yang dulu hanya masuk lonceng, sekali sehari sampai beres:
  - **Slip belum ditutup** (HR, Pemilik, GM): satu kartu per periode/minggu yang jendela tutupnya sudah terbuka, lengkap dengan jumlah yang siap dan yang tertahan. Beberapa periode digabung menjadi satu jendela.
  - **Slip belum ditandai Dibayar** (Pemilik, GM): slip yang sudah lewat jatuh bayar, dengan tanggal terlama dan jumlah uangnya.
  - **Laporan Pulang belum diisi** (driver): trip yang sudah Sampai Garasi tetapi Laporan Pulangnya belum dikirim.
- Lonceng untuk pengingat-pengingat itu tetap dikirim seperti biasa.
- **Wajib umumkan**: saat Pemilik/GM menyimpan pengaturan yang mengubah aturan karyawan (tarif lembur, denda, potongan, batas waktu, jam dan radius absen, aturan libur, kasbon, bonus, dan sejenisnya) atau tarif ritase untuk pasangan mobil-rute yang sudah pernah bertarif, muncul langkah **Pengumuman** yang sudah terisi: judul, *Sebelumnya*, *Sekarang*, dan sasaran usulan. Tanggal mulai berlakunya terkunci mengikuti perubahan. Perubahan dan pengumumannya tersimpan bersama, lalu pengumumannya masuk **Papan Perubahan Aturan**.
- Bila memang tidak perlu diumumkan, pilih **Tidak perlu diumumkan** dengan alasan; alasannya tercatat di riwayat perubahan.
- Usulan pengaturan jabatan dari HR membawa konsep pengumumannya. Saat Pemilik/GM menyetujui, pengaturan berlaku dan pengumumannya terbit bersama. Bila jarak ke tanggal berlakunya sudah tidak cukup, persetujuan ditolak dan usulan perlu diajukan ulang.
- **Papan Perubahan Aturan** di menu **Panduan**: perubahan aturan perusahaan (tarif, denda, potongan, jam kerja, batas waktu) yang mengenai Anda, lengkap dengan *Sebelumnya*, *Sekarang*, tanggal mulai berlaku, dan harus bertanya ke siapa. Tab **Berlaku** (yang belum dibaca di atas, termasuk pengumuman darurat yang masih tayang) dan **Riwayat** (yang diralat, digantikan, ditarik).
- Tombol **Sudah saya baca** di tiap perubahan aturan. Yang belum dibaca tampil sebagai kartu paling atas di Beranda dan sebagai jendela pengingat sekali sehari; absen dan pekerjaan lain tidak dikunci.
- **Kantor › Pengumuman › Tulis perubahan aturan** (HR, Pemilik, GM; Admin HR menyiapkan konsep) dalam 4 langkah: Isi → Sasaran → Dua tanggal → Periksa. Bisa disimpan sebagai konsep, diterbitkan sekarang, atau dijadwalkan. Perubahan yang merugikan paling cepat berlaku 7 hari sesudah terbit, yang menguntungkan paling cepat 1 hari; tidak pernah berlaku di hari terbit.
- Perubahan yang menyangkut uang dari HR dikirim untuk disetujui **Pemilik atau GM** di Persetujuan; bila disetujui sesudah jadwal terbit lewat, tanggal berlakunya bergeser otomatis.
- **Ralat** (pengumuman baru menggantikan, semua sasaran membaca lagi) dan **Tarik** (sebelum berlaku, dengan alasan). Halaman **Siapa sudah dan belum baca** juga untuk perubahan aturan.
- Pengaturan baru: **Jarak terbit ke berlaku** untuk perubahan merugikan (7 hari) dan menguntungkan (1 hari).
- Pengumuman darurat: HR, Pemilik, dan GM bisa mengirim kabar mendesak (misalnya toko tutup karena banjir) dari menu **Kantor › Pengumuman** ke semua orang atau ke cabang dan/atau jabatan tertentu, dalam 3 langkah: Isi → Sasaran & masa tayang → Periksa & Kirim. Layar menyebut jumlah penerima sebelum dikirim.
- Penerima melihat jendela **Darurat** paling depan di web HRIS paling lambat 1 menit, juga di atas isian yang sedang diketik (isiannya tidak hilang). Tombol **Sudah saya baca** baru aktif setelah 5 detik. Layar Absen tetap tidak terhalang; jendela muncul sesudah absen terkirim.
- Halaman **Siapa sudah dan belum baca** per pengumuman, dengan saringan "belum baca", dan tombol **Akhiri sekarang** (dengan alasan) bila pengumuman salah kirim. Pengumuman tidak bisa diubah atau dihapus.
- Pengaturan baru: **Jeda tombol pengumuman darurat** (5 detik), **Panjang pesan pengumuman darurat** (300 huruf), dan **Masa tayang paling lama pengumuman darurat** (7 hari).
- Pengingat berantai: penyetuju mendapat jendela "n pengajuan menunggu keputusan Anda" bila pengajuan terlama sudah menunggu lebih dari 1 hari, dan Pemilik/GM mendapat jendela "n pengajuan menunggu lebih dari 2 hari". Jendela muncul sekali sehari sampai pengajuannya diputuskan, satu per satu, dengan tombol **Buka** dan **OK, sudah baca** (aktif setelah 1 detik).
- Jendela pengingat tidak muncul di layar Absen sebelum absen terkirim, dan tidak memotong isian pengajuan yang sedang diisi.
- Pengaturan baru: **Jeda tombol pengingat** (1 detik) dan **Pengajuan mulai diingatkan ke penyetuju** (1 hari).
- Kotak pintas **Trip Saya hari ini** di Beranda HRIS untuk driver dan kenek, langsung membuka web Logistik.
- Tombol Pindah web juga ada di web Logistik.
- Tombol **Pindah web** di pojok atas HRIS untuk berpindah ke POS atau Finance tanpa masuk ulang. Tombol tampil bila akun juga punya akses web lain.
- Menu **Logistik › Sewa Mobil**: rekap ritase mobil sewa per bulan per mobil (1 trip Selesai = 1 ritase, ritase tangan driver ikut dihitung), rincian per tanggal trip, tarif, total, sudah dibayar, dan sisa. Tanggal tanpa tarif ditandai "belum bertarif".
- **Bayar** sewa mobil untuk bulan yang sudah lewat (Finance, Pemilik, GM): tanggal uang, Dibayar dari (Tempat Uang Tunai/Rekening), jumlah (beda dari tagihan wajib beralasan), dan foto bukti. Bila rekap berubah sesudah dibayar muncul "kurang" (bisa **Bayar susulan**) atau "lebih". Pembayaran bisa dibatalkan dengan alasan: pembayar sendiri di hari yang sama, sesudahnya Pemilik/GM. Kepala Gudang hanya melihat.
- Di **Mobil & Rute**: kepemilikan mobil (Milik sendiri / Sewa), pemilik sewa, dan tarif sewa per ritase bertanggal berlaku (tarif baru, betulkan salah ketik, batalkan yang belum berlaku).
- **Surat Jalan** dan rincian trip: nota dari cabang yang memakai Laporan Muat (mis. Toko Pusat) menampilkan tautan **📷 Foto muat (n)** ke laporan muatnya, atau tanda **⚠️ Belum ada foto muat**.
- **Laporan Logistik**: saringan **Cabang asal nota** dan **Mobil**. Unduhan CSV ikut saringan. Bensin dan keadaan mobil tidak disaring per cabang; saringan mobil tidak memuat antar sendiri.
- **Perlu dicatat di kasir › Sudah dicatat** untuk keputusan Retur BO kini meminta **nomor retur dari Back Office** dan memeriksanya ke kasir: nomor yang tidak ada, sudah dibatalkan, milik toko lain, atau sudah dipakai laporan lain ditolak. Sesudahnya kartu keputusan (Laporan Toko, Perlu dicatat di kasir) menampilkan ✅ nomor retur dan **nilai retur** dari kasir, atau ⚠️ bila retur itu kemudian dibatalkan di kasir.
- Retur BO yang belum dicatat lebih dari 3 hari bertanda merah **"Retur belum dibuat di BO"**.
- Potong nota (termasuk Harga beda) yang sudah dicatat diberi tanda **✅ Terlihat di kasir** bila nominal nota di kasir sudah turun sebesar potongannya, atau **⚠️ Belum terlihat di kasir** beserta nominal nota sekarang.
- **Titipan toko** saat Terkirim (Trip Saya): pilihan **Lunas + titip** (toko membayar tunai lebih dari tagihan; kelebihannya jadi titipan) dan, untuk kunjungan tanpa tagihan, **Titip saja**. Sebelum simpan, awak wajib mencentang "Benar, toko menitipkan kelebihannya".
- **Terima Uang** memuat bagian **Titipan toko menunggu diperiksa**: Finance menekan Cocok, atau mengetik uang sebenarnya dengan catatan. Hanya titipan yang sudah diperiksa masuk saldo.
- Menu **Logistik › Titipan Toko**: saldo titipan per toko beserta riwayatnya. Finance bisa **Pakai untuk nota** (nota berpiutang dibaca dari kasir; nominal tidak boleh melebihi saldo dan sisa piutang) atau **Kembalikan tunai** (alasan wajib). Pemakaian/pengembalian yang salah bisa dibatalkan dengan alasan; tidak ada yang dihapus.
- **Perlu dicatat di kasir › Pakai titipan toko**: pemakaian titipan dicatat Finance di kasir sebagai Pelunasan Piutang nota itu, lalu **Sudah dicatat** (nomor/keterangan). Kasir tidak diubah HRIS. Beranda Finance menampilkan titipan yang menunggu diperiksa dan pemakaian yang belum dicatat.
- **Logistik › Jemput Retur**: Kepala Gudang, Marketing, Finance, Pemilik, dan GM membuat tugas mengambil retur di toko (toko, alasan, perkiraan barang, cabang pemilik barang). Satu tugas terbuka per toko; Menunggu lebih dari 3 hari bertanda merah. Tugas bisa dibatalkan (alasan wajib) selama masih Menunggu.
- Tugas jemput dicentang di form **Buat/Ubah trip**, atau **Masukkan ke trip** dari halaman Jemput Retur (trip Draft atau yang sedang berjalan; awak diberi tahu). Toko tanpa surat jalan pun boleh: trip mampir khusus untuk jemput. Kantor bisa **Lepas dari trip** selama belum dikerjakan.
- **Trip Saya**: bagian Jemput retur dengan tombol **Diambil** (rincian barang + foto, otomatis masuk Barang Kembali dan Laporan Toko), **Tidak ada barang** (alasan + foto, pembuat tugas diberi tahu), dan **Kirim Besok** (alasan + foto, tugas kembali Menunggu bertanda "dicoba ×n"). Menuju Garasi menunggu tugas jemput selesai; Selesai lebih awal atau trip ditutup kantor mengembalikan tugas yang belum dikerjakan ke Menunggu.
- **Laporan Toko**: retur hasil jemputan diputuskan **Dicatat lewat Retur BO** (tanpa memilih nota; nota asal dipilih saat membuat Retur di Back Office) atau Tidak dipotong, lalu masuk Perlu dicatat di kasir seperti retur lain.
- **Terima Uang › Selisih › Kurang serah**: tiap kurang serah tunai (satu toko dalam satu kunjungan) tampil dengan tanda tindak lanjut: ⚠️ belum ditindaklanjuti (merah lebih dari 3 hari), 🕓 menunggu pengesahan, ✅ selesai, atau tidak dipotong. Yang belum ditindaklanjuti tetap tampil berapa pun umurnya.
- Tombol **Jadikan Potongan Lain**: form Potongan Lain terisi otomatis (pembawa uang, jenis "Kurang serah uang toko", sisa kurang serah, alasan berisi nota dan angkanya). Nominal boleh diturunkan, tidak bisa dinaikkan. Untuk trip truk bisa **Bagi dengan kenek** (rata atau diketik); tiap orang mendapat Potongan Lain sendiri dengan pengesahan dan keberatan masing-masing. Tetap lewat pengesahan Pemilik/GM; gaji tidak dipotong otomatis.
- Tombol **Sudah diganti tunai** (Finance): nominal, foto bukti boleh dilewati, catatan. Bila hanya sebagian, sisanya tetap bisa dijadikan Potongan Lain.
- Tombol **Tidak dipotong** (Pemilik/GM, alasan wajib): sisa kurang serah dimaafkan.
- HR bisa membuka Terima Uang (tab Selisih saja), diberi tahu saat ada kurang serah baru, dan Beranda menampilkan kurang serah yang belum ditindaklanjuti.
- Laporan Bongkaran: langkah pertama kini memilih **asal barang**. **Barang datang dulu** (PO belum dibuat) → saat laporan disimpan, **Draft PO otomatis dibuat di kasir** beserta foto surat jalannya; kantor tinggal memeriksa, mengisi harga, menyetujui, lalu menerima barang. **Dari PO yang ada** → barang dan jumlah terisi dari PO; jumlah yang berbeda ditandai **Selisih dengan PO**.
- Rincian laporan punya kotak **PO di kasir**: nomor PO, status kirim, tombol **Kirim ulang ke kasir** bila gagal, dan **Setujui buat Draft PO** (Pemilik/GM) untuk laporan tanpa surat jalan.
- **Logistik › Laporan Logistik**: rekap kiriman truk dan antar sendiri untuk **periode 26–25** atau **tanggal bebas paling panjang 3 bulan**, dalam 6 tab: **Ringkasan**, **Per trip & perjalanan**, **Per toko**, **Per cabang pemilik nota**, **Per mobil**, dan **Per awak**. Hanya untuk dilihat, tidak mengubah data.
- Dasar tanggal = tanggal kirim (retur dan laporan barang = tanggal dilaporkan, bensin = tanggal isi). Uang dari cara bayar awak dipisah **sudah diperiksa Finance** (dilaporkan vs diterima) dan **belum diperiksa**; tanpa piutang. Ritase dihitung banyaknya, tanpa rupiah. Per awak memuat Tidak wajar di luar titik, kurang serah, dan bensin "lupa minta".
- **Unduh CSV** per tab (dibuat server, tiap unduhan dicatat). Dilihat Pemilik, GM, Kepala Gudang, Finance, dan Marketing; **Marketing tanpa angka bensin dan kurang serah**. Hak baru **Lihat dan unduh Laporan Logistik**.
- **Logistik › Bensin & Mobil: nominal + foto struk.** Permintaan bensin dari Laporan Pulang driver kini diisi Finance dengan **nominal sesuai struk dan foto struknya** (tombol Isi nominal). Angka yang berlaku menjadi sumber uang keluar bensin yang nanti dibaca modul Keuangan; dibebankan ke cabang garasi Logistik.
- **Catat bensin (tanpa permintaan)** bila driver lupa minta: pilih mobil (driver terisi otomatis dari trip terakhir mobil itu, bisa diganti), nominal, foto struk, dan alasan ("Driver lupa minta" atau ketik sendiri). Driver diberi tahu. Tanpa potongan otomatis.
- **Riwayat bensin** 60 hari dengan jumlah periode 26–25 berjalan. Salah ketik: **Ubah** (alasan wajib, catatan lama tetap terlihat sebagai Diganti); catatan dobel / keliru: **Batal** (alasan wajib; permintaan driver kembali menunggu). Hanya pencatatnya, Pemilik, atau GM.
- **Logistik › Dashboard Logistik**: satu halaman "perlu perhatian hari ini" — Berjalan sekarang (trip truk, antar sendiri), Pengiriman, Uang, serta Mobil & bensin. Hanya untuk dilihat; tiap baris punya tombol Buka ke layar asalnya. Muat ulang otomatis tiap 1 menit. Pemilik, GM, dan Kepala Gudang melihat semua; Marketing tanpa Mobil & bensin dan tanpa kurang serah; Finance bagian Uang serta Mobil & bensin.
- **Logistik › Di Luar Titik**: kiriman Terkirim (truk dan antar sendiri) yang lokasinya jauh dari titik toko ditinjau Kepala Gudang, Pemilik, atau GM — **Wajar** atau **Tidak wajar** (alasan wajib; awak/PJ serta Pemilik dan GM diberi tahu). Belum ditinjau lebih dari 3 hari ditandai merah. Kiriman yang dibawa sendiri ditinjau orang lain. Pengaturan **Tinjau di luar titik mulai tanggal** (isi awal 5 November 2026).
- **Logistik › Terima Uang**: Finance memeriksa uang trip truk dan antar sendiri **per nota**, dikelompokkan per trip lalu per toko. Tiap nota dipilih **Cocok** atau **Tidak cocok** (ketik jumlah yang benar-benar diterima + catatan). Tab Belum diperiksa (lebih dari 3 hari ditandai merah), Sudah diperiksa, dan Selisih; saringan Semua / Truk / Antar sendiri. Kepala Gudang dan pemegang Uang dari Toko hanya melihat.
- Toko yang membayar sebagian untuk beberapa nota: Finance membagi uangnya per nota sesuai ikatan uang dari driver (saran awal nota paling lama dulu). Lunas cash / transfer dibagi otomatis sesuai tagihan tiap nota saat Terkirim.
- **Selisih**: tunai kurang = **kurang serah** atas nama driver (kenek tidak) atau PJ antar sendiri; ia, Pemilik, dan GM diberi tahu. Ini bahan Potongan Lain HR, gaji tidak dipotong otomatis. Transfer yang tidak masuk bukan tanggung jawab driver dan tetap jadi piutang toko. Uang lebih dari laporan dicatat sebagai lebih serah.
- **Tanda pelunasan POS** per nota yang sudah diperiksa: ✅ sudah masuk POS, ⚠️ baru sebagian, ⏳ belum (merah lebih dari 3 hari), dibaca langsung dari piutang kasir. Tombol Piutang di BO membuka halaman pelanggan. Lunasi uang trip di BO dengan **Bayar per nota**, bukan bayar gabungan.
- Kartu Beranda untuk Finance, Pemilik, dan GM: uang toko belum diperiksa, dan nota yang sudah diperiksa tetapi belum masuk POS.
- Pengaturan **Terima Uang mulai tanggal** (isi awal 5 November 2026).
- **Uang dari Toko memuat antar sendiri**: cara bayar yang dicatat pengantar antar sendiri ikut tampil per tanggal, dengan saringan **Semua / Truk / Antar sendiri** dan saringan cabang. Kartu ringkasan memisahkan cash yang dibawa driver truk dan tunai antar sendiri yang masuk laci cabang; daftar per perjalanan menandai tunai sudah / belum diterima laci.
- **Koreksi cara bayar antar sendiri** (salah tekan): selama perjalanan belum Foto 3 oleh PJ-nya sendiri dari halaman Antar Sendiri; sesudahnya oleh Kepala Toko cabang itu, Kepala Gudang, Pemilik, atau GM (bukan PJ-nya) dari Antar Sendiri · Kantor atau Uang dari Toko. Alasan wajib, Lunas transfer wajib bukti, Finance diberi tahu, dan koreksi tercatat di riwayat perjalanan.
- Bila koreksi sesudah Foto 3 mengubah jumlah tunai yang **sudah diterima laci**, penerimaan dibuka lagi: perjalanan kembali ke tab Tunai belum diterima dengan jumlah baru dan rekan cabang menekan Sudah diterima ulang.
- **Lapor masalah / retur dari tujuan antar sendiri**: sesudah Terkirim dan sebelum Foto 3, PJ memilih Barang salah / kurang / rusak / Harga beda / Retur (dibawa pulang) / Kendala lain + foto. Laporan masuk **Laporan Toko** bertanda "Antar sendiri · cabang", Finance memutuskan potong nota atas nota kasirnya, lalu masuk **Perlu dicatat di kasir** seperti laporan truk. Kepala Toko cabang itu ikut diberi tahu. Retur antar sendiri langsung dibawa PJ ke tokonya, tanpa langkah Barang Kembali.
- **Antar Sendiri · Kantor** (menu Logistik › Antar Sendiri · Kantor): perjalanan antar sendiri per cabang dalam tab **Berjalan**, **Belum kembali** (lewat 23.59 hari mulainya, merah), **Gagal perlu keputusan**, **Tunai belum diterima**, dan **Selesai (7 hari)**. Kepala Toko melihat cabangnya; Kepala Gudang, Marketing, dan Finance melihat semua cabang dan bisa menyaring per cabang.
- **Tutup perjalanan** dengan alasan (Kepala Toko cabang itu, Kepala Gudang, Pemilik, GM; bukan PJ-nya sendiri): tujuan yang belum ada hasil menjadi Kirim Besok dan kembali ke daftar tugas, PJ bisa absen Pulang lagi, tunai yang sudah dicatat tetap harus diterima laci. Bonus ongkir notanya tetap bertanda foto antar belum lengkap.
- **Alihkan PJ** dengan alasan ke karyawan cabang itu yang sudah absen masuk dan tidak sedang antar; PJ baru meneruskan Foto 2 dan Foto 3, dan tujuan yang pengantar kasirnya bukan PJ baru ditandai pengantar beda dengan kasir.
- **Keputusan kiriman Gagal**: **Kirim ulang** (nota kembali ke daftar tugas) atau **Batal kirim** dengan alasan, plus tautan ke nota di BO untuk mengubah cara kirim. Semua tindakan kantor tercatat di riwayat perjalanan.
- Peringatan **pengantar di kasir belum dipasangkan** ke karyawan, dengan tautan ke Pasangkan Groomer & Pengantar.
- Kartu **Beranda**: antar sendiri belum kembali, Gagal perlu keputusan, tunai belum diterima lewat hari, dan tunai yang menunggu diterima laci.
- **Antar Sendiri** (menu Logistik › Antar Sendiri): nota kasir yang dipilih **Diantar kurir cabang** otomatis menjadi tugas antar. Nota yang pengantarnya di kasir adalah Anda tampil di **Untuk Anda**; nota kurir lain di cabang (pengantar orang lain atau belum dipasangkan) tetap bisa dibawa dan ditandai **pengantar beda dengan kasir**. Bonus ongkir tetap mengikuti pengantar di kasir.
- Tiga foto dari kamera langsung: **Foto 1** barang yang dibawa (Mulai antar, beberapa nota sekaligus), **Foto 2** di tiap tujuan dengan pilihan **Terkirim / Kirim Besok / Gagal**, dan **Foto 3** saat kembali di cabang. Mulai antar hanya bisa sesudah absen masuk, dan **absen Pulang ditolak** selama perjalanan antar belum Foto 3.
- Tiap tahap paling sedikit **2 menit**. Bila lama berangkat dan lama kembali berselisih **20 menit atau lebih**, pengantar memilih alasan (macet, isi bensin, istirahat, menunggu di toko, tugas lain, lainnya). Kedua batas bisa diubah di Pengaturan.
- **Cara bayar saat Terkirim** sama dengan truk: tagihan diambil dari sisa piutang nota di kasir (nota Umum / lunas = tanpa tagihan), pilihan Lunas cash, Lunas transfer (foto bukti), Bayar sebagian, atau Tempo dengan janji bayar sisa.
- **Tunai ke laci cabang**: sesudah Foto 3, rekan cabang yang bertugas (Kepala Toko atau Kasir, bukan pengantarnya) menekan **Sudah diterima**. Tunai yang belum diterima sampai lewat hari ditandai merah.
- Kirim Besok mengembalikan nota ke daftar tugas; Gagal memberi tahu Kepala Toko. Pengantar juga bisa **Pasang titik toko / Laporkan titik salah** dari tujuan, dan jarak Terkirim dari titik toko ikut dicatat.
- Kepala Toko melihat perjalanan antar sendiri cabangnya 7 hari terakhir beserta fotonya; Kepala Gudang, Marketing, dan Finance melihat semua cabang.
- **Laporan Muat** (menu Logistik › Laporan Muat): bukti foto barang yang dimuat di cabang, untuk menjawab bila toko komplain. Orang yang menyiapkan barang memilih **nota kasir** cabangnya (nama toko otomatis mengikuti pelanggan di nota), memotret **nota** lalu **barang** langsung dari kamera, lalu menekan **Selesai**. Satu laporan boleh berisi beberapa nota dari toko yang sama; satu nota hanya bisa dipakai satu laporan.
- Foto langsung tersimpan, jadi laporan boleh ditinggal dan dilanjutkan (status **Proses**). Sesudah **Selesai** foto terkunci; yang bisa dilakukan hanya **menambah foto susulan** (bertanda susulan). Laporan Proses yang salah bisa **dibatalkan** dengan alasan, dan notanya bisa dipakai lagi.
- Daftar Laporan Muat bisa disaring per tanggal dan dicari dengan nomor nota, nama toko, atau nama pembuat. Laporan ini hanya bukti: tidak menahan pengiriman dan tidak mengubah kasir.
- Saklar **Laporan Muat di cabang** di Pengaturan. Untuk awal hanya Toko Pusat yang menyala. Pembuat: Kepala Toko, Kasir, dan Pramuniaga cabang itu. Yang melihat semua laporan: Kepala Gudang, Marketing, Pemilik, dan GM; Kepala Toko melihat laporan cabangnya.
- **Keputusan potong nota di Laporan Toko.** Finance (serta Pemilik dan GM) memutuskan setiap laporan toko dari driver dengan tombol **Putuskan**. Pilihannya: **Potong nota** (pilih nota, isi nominal dan alasan; nominal tidak bisa melebihi nota), **Dicatat lewat Retur BO** (khusus laporan Retur; nilainya diisi di Back Office), atau **Tidak dipotong** (catatan wajib). Pelapor tidak bisa memutuskan laporannya sendiri. Keputusan bisa diubah dengan alasan selama belum dicatat di kasir, dan riwayat lamanya tetap tersimpan.
- **Perlu dicatat di kasir.** Menu baru untuk Finance berisi keputusan Potong nota dan Retur BO yang belum diketik di kasir, paling lama di atas. Keputusan yang lebih dari 3 hari ditandai merah. Sesudah mencatat di kasir, Finance menekan **Sudah dicatat** dan mengisi nomor retur atau keterangan; setelah itu keputusan terkunci. Ada kartu di Beranda bila masih ada yang belum dicatat.
- **Janji bayar sisa.** Saat cara bayar **Bayar sebagian** atau **Tempo**, driver wajib mengisi tanggal janji bayar: bawaannya 7 hari, paling lama 60 hari. Tanggal ini tampil di Uang dari Toko dan kartu kunjungan. Yang sudah lewat janji dan piutangnya di kasir belum lunas ditandai **Lewat janji**.
- **Koreksi cara bayar salah tekan.** Selama trip masih berjalan dan belum Menuju Garasi, awak bisa menekan **Koreksi cara bayar** di kartu toko. Sesudahnya, Kepala Gudang, Pemilik, atau GM mengoreksinya dari Uang dari Toko. Alasan wajib diisi, tagihannya tetap, dan Finance diberi tahu. Catatan lama tidak dihapus, hanya ditandai diganti.
- **Lapor masalah › Harga beda.** Pilihan baru untuk driver bila toko meminta harga lain. Foto dan catatan harga yang diminta toko wajib diisi.
- **Pemberitahuan nota berubah di kasir.** Tiap 10 menit HRIS memeriksa nota yang sudah masuk trip (trip Draft atau Berjalan, tujuan belum dikunjungi). Bila nominal atau revisinya berubah, menunggu batal, atau dibatalkan di kasir, Kepala Gudang (serta Pemilik dan GM) dan driver/kenek trip itu diberi tahu, misalnya "TRX-… berubah di kasir Rp 2.000.000 → Rp 1.500.000". Satu keadaan cukup diberitahukan sekali; bila nota diubah lagi, pemberitahuan dikirim lagi. Setiap perubahan tercatat di riwayat surat jalan.
- **Tetap antar.** Di rincian trip, Kepala Gudang bisa menekan **Tetap antar** pada nota yang berubah di kasir. Tandanya menjadi abu-abu dan nota itu hilang dari Beranda. Pilihan lainnya tetap **Lepas**. Nota yang sudah dibatalkan di kasir hanya bisa dilepas.
- **Kartu Beranda "Nota berubah di kasir"** untuk Kepala Gudang, Pemilik, dan GM: jumlah nota yang belum diputuskan, langsung ke rincian tripnya.
- **Barang Kembali.** Menu baru di Logistik untuk barang yang ikut pulang di truk: surat jalan Kirim Besok atau Gagal, dan retur yang dibawa pulang driver. Sesudah trip Sampai Garasi, Kepala Gudang menurunkan dan mencocokkan barangnya, lalu menekan **Terima** dengan foto dan memilih **Sesuai** atau **Tidak sesuai** (wajib catatan). Barang milik cabang lain (mis. Toko Pusat) diantar ke cabangnya lalu diterima lagi di sana. Awak trip itu tidak bisa menerima barang yang ia bawa sendiri. Tidak sesuai diberitahukan ke Kepala Gudang, Pemilik, dan GM. Ada kartu di Beranda bila masih ada barang yang belum diterima.
- **Surat Jalan › Tertunda.** Tab baru berisi surat jalan yang pernah Kirim Besok (atau dikirim ulang sesudah Gagal) dan belum terkirim, paling lama di atas. Warnanya merah bila lebih dari 3 hari sejak pertama tertunda. Kepala Gudang, Pemilik, atau GM bisa menekan **Tutup** dengan keterangan sesudah menindaklanjuti; surat jalannya tetap di antrean. Ada kartu di Beranda bila ada yang merah.
- **Cara bayar toko saat Terkirim.** Di Trip Saya, Terkirim ke toko kini bertahap: foto barang diterima → cara bayar → ringkasan → Simpan. Tagihan diambil dari sisa piutang nota di kasir (nota yang sudah lunas di kasir tertulis "tidak ada tagihan"). Pilihan: **Lunas cash**, **Lunas transfer** (wajib foto bukti transfer), **Bayar sebagian / titip cash** (isi uang yang diterima, sisanya ditagih kantor), dan **Tempo**. Cara bayar tidak bisa diubah dari HP sesudah disimpan.
- **Lapor masalah di toko.** Sesudah Terkirim, kartu toko punya tombol **Lapor masalah**: Barang salah, Barang kurang, Barang rusak, Retur (dibawa pulang), atau Kendala lain, dengan foto dan catatan. Retur ikut tampil di daftar barang yang ikut pulang saat Foto bak kosong.
- **Laporan Toko.** Menu baru di Logistik: laporan masalah dari driver yang belum selesai. Kepala Gudang, Pemilik, atau GM memutuskan potong nota di Back Office lalu menandai **Selesai** dengan catatan. Kartu di Beranda bila ada laporan yang belum selesai.
- **Uang dari Toko.** Menu baru untuk Finance dan Kepala Gudang: cara bayar per toko pada tanggal trip, jumlah cash yang dibawa driver, transfer, dan sisa yang ditagih kantor, per trip dan seluruhnya, dengan foto bukti transfer. Pencatatan ke kasir tetap diketik Finance.
- Rincian trip dan Trip Saya menampilkan tagihan, cara bayar, dan laporan masalah per toko.
- **Titik toko dari kunjungan.** Di Trip Saya, kartu kunjungan toko punya tombol **Pasang titik toko**: baca lokasi HP (akurasi paling buruk 50 m, bisa diubah di Pengaturan), lalu foto depan toko dengan kamera langsung. Titik masuk **Menunggu** sampai disetujui Kepala Gudang, Pemilik, atau GM; titik yang mereka pasang sendiri langsung dipakai.
- **Laporkan titik salah.** Bila toko sudah punya titik, awak trip bisa melaporkan titik salah (alasan wajib) sekaligus membawa titik baru. Titik lama tetap dipakai sampai yang baru disetujui, lalu menjadi Diganti.
- **Titik menunggu.** Tab baru di Data Toko untuk Setujui atau Tolak (alasan wajib, pemasang diberi tahu), lengkap dengan foto depan toko, peta, dan jarak dari titik lama. Kartu di Beranda bila ada titik menunggu.
- **Kartu Titik toko** di rincian toko: titik yang dipakai, usulan yang menunggu, riwayat, dan **Tempel koordinat** dari Google Maps (angka atau tautan lengkap, langsung dipakai tanpa foto). Kolom Titik di daftar Data Toko.
- **Buka peta** di kartu kunjungan Trip Saya dan rincian trip bila toko punya titik.
- **Jarak saat Terkirim.** Jarak lokasi Terkirim dari titik toko dicatat; lebih dari 100 m (bisa diubah di Pengaturan) ditandai **Di luar titik** di rincian trip. Hanya dicatat, tidak menolak.
- **Logistik › Trip: Siap Kirim.** Kepala Gudang menekan **Siap Kirim** di rincian trip setelah trip lengkap (awak, isi, dan tarif diperiksa). Driver dan kenek baru melihat trip itu di Trip Saya, dan **Berangkat hanya bisa dari Siap Kirim**. Mau mengubah lagi? Tekan **Kembali ke Draft** selama belum berangkat.
- **Trip Saya: kunjungan toko di HP.** Tiap toko punya kartu berisi alamat, telepon (bisa ditekan), catatan pengiriman, dan daftar nota. Tombol **Terkirim** (foto barang diterima), **Kirim Besok**, dan **Gagal** (pilih alasan baku + foto; Lainnya wajib keterangan). Terkirim menunggu Ambil barang di cabang asal selesai. Kirim Besok bisa **Coba lagi** selama trip masih berjalan. Bila dua awak menekan bersamaan, yang kedua diberi tahu "Sudah diproses [nama] pukul [jam]". Ada hitungan "x dari y selesai".
- **Foto bak kosong → Menuju Garasi.** Sesudah semua kunjungan, ambil barang, dan belanja beres, awak memotret bak (kosong, atau barang yang ikut pulang) lalu trip menjadi **Menuju Garasi**. Belum beres tapi harus pulang? **Selesai lebih awal** (alasan + foto): sisa kunjungan menjadi Kirim Besok dan surat jalannya kembali ke antrean, ambil barang menjadi Belum siap, belanja tidak jadi. Kepala Gudang, Pemilik, dan GM diberi tahu.
- **Sampai Garasi + foto amper bensin.** Sampai Garasi sekarang sesudah Menuju Garasi, di titik garasi, dengan foto amper bensin. Ritase dan jam pulang tetap tercatat saat itu, sama seperti sebelumnya.
- **Laporan Pulang driver.** Sesudah Sampai Garasi, driver mengisi tiga layar: **keadaan mobil** (Baik / Perlu perhatian + masalahnya, foto boleh), **perlu isi bensin besok?** (perkiraan nominal, kelipatan Rp 1.000), dan **ada masalah?** (boleh dilewati). Kenek tidak mengisi. Bila ditunda, kartu "Laporan Pulang menunggu" tetap ada di Trip Saya sampai besok.
- **Logistik › Bensin & Mobil** (Kepala Gudang, Finance, Pemilik, GM): daftar **Perlu isi bensin** (satu per mobil; laporan baru menggantikan yang lama) dengan tombol **Sudah diisi**, dan **Mobil perlu perhatian** dengan tombol **Selesai** (catatan boleh), ditambah Laporan Pulang terakhir. Pencatatan uang bensin ke Buku Kas menyusul.
- **Surat Jalan: tab Perlu keputusan, Terkirim, dan Batal logistik.** Kiriman Gagal masuk **Perlu keputusan**: Kepala Gudang, Pemilik, atau GM memilih **Kirim ulang** (kembali ke antrean, bertanda tertunda) atau **Batal** (alasan wajib, dengan pengingat untuk membatalkan juga di kasir). Pemilik/GM bisa **Buka lagi** surat jalan Batal sampai 7 hari. Ada pemberitahuan saat kiriman Gagal.
- **Beranda:** kartu surat jalan perlu keputusan, mobil perlu isi bensin, dan mobil perlu perhatian.
- **Logistik › Trip: surat jalan masuk trip.** Di form Buat/Ubah trip ada langkah **Surat jalan**: centang nota dan PO Internal yang menunggu dikirim (bisa disaring ke rute trip, dicari, atau dicentang semua sekaligus). Satu toko = satu kunjungan. Nota dari cabang selain Gudang (mis. Toko Pusat) otomatis membuat langkah **Ambil barang di [cabang]**. Trip yang membawa surat jalan wajib punya rute kirim; trip tanpa surat jalan tetap boleh selama masa peralihan.
- **Rincian trip: bagian Surat jalan.** Menampilkan langkah ambil barang dan kunjungan per tujuan beserta nomor nota/PO, nominal, dan tanda **Berubah di kasir** / **Dibatalkan di kasir** bila nota dikoreksi atau dibatalkan sesudah masuk trip. Kantor bisa menekan **Lepas** (wajib alasan) untuk mengeluarkan satu tujuan; surat jalannya kembali ke Menunggu dikirim.
- **Trip Saya: Ambil barang.** Driver atau kenek menandai **Barang sudah diambil** di cabang asal dengan satu foto barang yang diterima. Daftar tujuan dan nota trip ikut tampil di HP.
- **Surat Jalan: tab Dalam perjalanan** berisi surat jalan yang sedang di trip beserta nomor trip-nya. Surat jalan yang pernah kembali dari trip bertanda **Pernah tertunda ×n**.
- **Rekap Kehadiran: tabel Lewat trip** untuk driver dan kenek: jumlah hari Jalan, jumlah trip, dan hari Tidak jalan dalam periode.
- **Logistik › Surat Jalan.** Nota yang di kasir dipilih **Dikirim truk Gudang** dan PO Internal yang dikirim **Truk Gudang** (dari Gudang, Toko Pusat, atau cabang lain) langsung muncul di sini, paling lama di atas. Tab **Menunggu dikirim**, **Diterima cabang** (PO Internal), dan **Batal di kasir**, masing-masing dengan jumlahnya. Tiap baris menampilkan nomor, tanggal dan umurnya, cabang asal, toko atau cabang tujuan, rute bawaan, dan nominal. Nominal, koreksi, dan batal selalu mengikuti kasir. Bisa disaring per cabang asal dan rute, atau dicari nomor/nama toko. Salah tandai diperbaiki lewat tombol **Ubah di Back Office** (membuka nota atau PO Internal-nya). Hanya nota sejak 4 November 2026 (Pengaturan › "Surat jalan mulai tanggal"). Untuk Kepala Gudang, Marketing, Pemilik, GM; Finance melihat.
- **Logistik › Data Toko.** Toko = pelanggan kasir. Daftar berisi toko yang pernah dikirimi truk Gudang atau sudah diisi data pengirimannya; pelanggan lain bisa dicari (nama, kode, HP). Di rincian toko: data dari kasir (hanya dibaca; nama, HP, alamat tetap diubah di kasir), **rute bawaan** dan **catatan pengiriman** yang bisa diubah Kepala Gudang, Marketing, Pemilik, GM, serta nota truk terakhirnya.
- Tombol **← Kembali** di bilah atas setiap halaman (kecuali Beranda) untuk kembali ke halaman sebelumnya.
- Data karyawan kini menyimpan **NIK** dan **hubungan kontak darurat** (mis. Ibu, Istri). NIK diisi HR lewat Ubah data; hubungan kontak darurat bisa diubah orangnya sendiri di Profil saya.
- **Kode lama** (kode EMP dari sistem lama) tampil di halaman karyawan sebagai rujukan dan bisa dicari di Daftar Karyawan. Kode resmi tetap HML; Kode lama tidak bisa diubah.
- **Uji Banding** (Gaji › Uji Banding, Pemilik/GM): lembar yang membandingkan slip sistem lama dengan hitungan HRIS untuk satu periode, per orang dan per slip (bulanan, mingguan). Tekan **Hitung** untuk menyimpan hitungan HRIS; sesudah yang perlu diperbaiki dibetulkan, HRIS boleh **hitung ulang satu kali**. Tiap selisih bisa diberi sebab: **beda disengaja** (wajib nomor aturan) atau **perlu diperbaiki**, beserta catatan. Saringan Berbeda / Belum dijelaskan / Perlu diperbaiki, rincian komponen lama vs HRIS, dan unduh CSV. Tidak ada slip yang ditutup atau dibayar.
- Kunci HRIS staging selama uji banding: bila dinyalakan, hanya Pemilik dan GM yang bisa masuk; yang lain melihat pesan "HRIS staging sedang dikunci".
- **Sisa Kasbon Bawaan** (Gaji › Kasbon › Bawaan sistem lama): Finance mengetik satu angka sisa kasbon per orang dari sistem lama beserta 1–3 kali potong; Pemilik atau GM mengesahkan di Persetujuan (bukan untuk diri sendiri). Sesudah disahkan, kasbon berjalan bertanda "Bawaan sistem lama", dipotong mulai slip hari pindah, dan bisa ditunda, dilunasi, atau dihapus seperti kasbon biasa. Sisa boleh di atas batas per orang; orangnya baru bisa mengajukan kasbon baru setelah sisanya di bawah batas. Tidak ada uang keluar, jadi tidak muncul di tab Uang Kasbon.
- **Siap Pindah** (Pengaturan › Siap Pindah, Pemilik/GM): daftar periksa sebelum hari pindah yang dibaca langsung dari data — hari pindah, akun HRIS, dasar gaji jabatan, gaji, titik lokasi dan QR cabang, saldo awal dua dana, dan sisa kasbon bawaan yang belum disahkan — masing-masing dengan tautan untuk membetulkan.
- Pengaturan baru **Hari pindah ke HRIS baru** (bagian Pindah sistem), awalnya 26-12-2026; harus tanggal 26.
- **Bayar Bongkaran** (Laporan Bongkaran › Belum dibayar → centang → Bayar terpilih, atau tombol Bayar di rincian): Finance, Pemilik, atau GM membayar satu atau beberapa laporan sekaligus dari satu sumber uang, dalam 3 langkah. Uang yang keluar dihitung sistem (tidak diketik); tanggal uang boleh mundur sampai 7 hari, lebih jauh wajib alasan; pilih "langsung ke tiap peserta" atau dititipkan ke satu nama. Pembuat atau peserta laporan tidak bisa membayar laporannya sendiri (Pemilik/GM boleh, bertanda dan para pemilik diberi tahu). Peserta yang punya akun diberi tahu bagiannya sudah dibayar.
- **Tanyakan dulu**: pembayar yang ragu menulis pertanyaan; laporan bertanda "Ditanyakan Finance" dan pembuat bisa **Jawab** atau langsung Koreksi. Bukan penahan.
- **Koreksi** laporan: Kepala Gudang sebelum dibayar, Pemilik/GM kapan pun. Versi lama tetap tersimpan; sistem menghitung ulang dengan tarif tanggal kerja dan menampilkan akibatnya per orang sebelum disimpan. Sesudah dibayar: kekurangan menjadi **susulan** yang dibayar Finance; kelebihan menjadi **lebih bayar** yang diperhitungkan otomatis di bongkaran orang itu berikutnya (tidak dari slip).
- **Batalkan laporan** (sebelum dibayar: keluar dari daftar bayar; sesudah dibayar: semua bagian menjadi lebih bayar) dan **Batal bayar** untuk pembayaran yang salah catat (Pemilik/GM; lebih bayar yang sempat diperhitungkan hidup kembali).
- Tab **Lebih bayar**: sisa per orang, umur, **Tagih tunai** / **Hapus** (Pemilik/GM) dan **Terima pengembalian** (Finance). Yang lewat 30 hari ditandai di Beranda Pemilik/GM.
- Tab **Per orang**: berapa kali ikut, kg bagian, jumlah bagian, diterima, belum dibayar, sisa lebih bayar, rentang bawaan periode 26–25, bisa diunduh CSV.
- **Pendapatan Saya** menampilkan kartu **Upah bongkaran** 90 hari terakhir (tanggal, kg, jumlah peserta, bagian Anda, status bayar, koreksi, susulan, lebih bayar) dan tombol **Uang belum saya terima** selama 3 hari sesudah diberi tahu dibayar; Pemilik/GM yang memutuskan.
- Pengingat harian 07.00 ke Finance, Pemilik, dan GM untuk laporan bongkaran yang lewat harinya belum dibayar.
- **Laporan Bongkaran** (Gaji › Laporan Bongkaran): Kepala Gudang mencatat bongkaran dalam 5 langkah dari HP — supplier dan tanggal kerja, barang (dicari dari daftar produk kasir), peserta, foto surat jalan, lalu periksa. Sistem yang menghitung: kg tiap barang = jumlah × berat per satuan, total upah = total kg × tarif per kg (awal Rp20), dibagi rata ke peserta; sisa rupiah diberikan Rp1 per orang menurut abjad. Laporan langsung berlaku dan Finance diberi tahu untuk membayar. Isian tersimpan di HP selama belum terkirim (foto perlu diambil ulang bila halaman dimuat ulang).
- **Berat per satuan** disimpan per produk dan satuan saat pertama diisi (berat dari kasir ditampilkan sebagai saran), lalu terisi otomatis di bongkaran berikutnya. Mengubah berat wajib alasan; perubahan lebih dari 10% masuk daftar **Berat berubah** untuk Pemilik/GM. Laporan lama tidak ikut berubah.
- **Barang lain**: hanya muncul bila pencarian tidak menemukan barang; wajib nama, kg, dan alasan. Pemilik/GM melihat semuanya di tab Barang lain dan bisa memasangkannya ke produk (kg dan upah laporan itu tidak berubah).
- **Laporan terlambat**: tanggal kerja lebih dari 3 hari lalu wajib alasan dan menunggu persetujuan Pemilik/GM yang bukan pembuat dan bukan peserta; selama menunggu belum ada upah.
- Tanda di laporan (bukan penahan): pembuat ikut jadi peserta, Barang lain, berat berubah, tanpa surat jalan, tanggal mundur, serupa dengan laporan lain. Laporan kedua dengan tanggal, supplier, dan total kg yang sama wajib dikonfirmasi "Ini bongkaran lain".
- Peserta yang hari itu tercatat izin, sakit, cuti, atau alpha tetap mendapat bagian, dan muncul di **Bongkaran Perlu Dilihat** untuk HR (tanpa nominal).
- **Pekerja Lepas** (Karyawan › Pekerja Lepas): nama dan nomor HP saja, tanpa akun, absen, atau slip. Bisa ditambah langsung dari Laporan Bongkaran; nomor HP yang sudah dipakai orang lain ditolak.
- Kartu Beranda: laporan bongkaran belum dibayar, peserta perlu dilihat, dan perubahan berat yang perlu dilihat.
- Pengaturan baru: tarif bongkaran per kg, batas mundur tanggal kerja, cabang penanggung biaya (awal Gudang), ambang beda berat, dan batas lebih bayar.
- **Denda Driver & Kenek** (Gaji › Denda Driver & Kenek): denda per kejadian untuk orang bergaji mingguan atau awak trip pada tanggal itu. Kepala Gudang mengajukan **usulan** yang disahkan atau ditolak Pemilik/GM; Pemilik/GM bisa langsung mencatat. Tanggal kejadian paling lama 7 hari ke belakang, nominal otomatis mengikuti jenis dendanya, uraian minimal 15 huruf, foto boleh dilampirkan.
- Denda yang berlaku dipotong di **slip utama** periode tanggal kejadian (atau slip berikutnya bila slipnya sudah ditutup). Yang benar-benar terpotong masuk **Dana Disiplin**. Orangnya diberi tahu dan bisa **Ajukan keberatan** dalam 3 hari.
- Pemilik/GM bisa **Batalkan** denda yang belum terpotong, atau **Tiadakan** denda yang sudah terpotong (uangnya dikembalikan di slip utama berikutnya dan keluar dari Dana Disiplin). Pengaju bisa menarik usulannya selama masih menunggu.
- **Jenis Denda** (Pengaturan › Jenis Denda): isi awal "Tidak taat administrasi" Rp10.000 per kejadian. Pemilik/GM bisa menambah jenis atau mengubah nominal; jenis baru atau kenaikan berlaku paling cepat 7 hari kemudian, penurunan atau penonaktifan paling cepat besok.
- **Kasbon untuk driver dan kenek**: karyawan bergaji mingguan kini bisa mengajukan kasbon (sendiri atau diisikan HR), dan Pemilik/GM bisa membuat Kasbon Khusus untuk mereka. Syaratnya sama dengan kasbon biasa (masa kerja, batas per orang), tanpa perlu paket gaji bulanan, dan memakai **Dana Kasbon mingguan**.
- Cicilan kasbon orang bergaji mingguan dipotong **satu kali per slip mingguan**, mulai minggu upah yang memuat tanggal uang diberikan (atau minggu berikutnya bila slipnya sudah ditutup). Cicilan yang tidak tertampung dibawa ke slip mingguan berikutnya sebagai sisa potongan.
- Tunda cicilan, Ubah jadwal, Terima pelunasan, dan Hapus utang berlaku juga untuk kasbon mingguan; pilihan "gajian mulai" berupa awal minggu upah.
- **Slip mingguan untuk driver dan kenek**: di **Gaji › Periode Slip** kini ada daftar minggu upah. Tiap minggu berisi slip mingguan orang bergaji mingguan (dibuat otomatis walau belum ada ritase) dan slip di luar slip utama untuk staf bulanan yang mendapat upah ritase. Isinya upah ritase dan upah belanja per hari, bonus, cicilan Potongan Lain, dan sisa potongan minggu lalu; bersih tidak pernah minus, sisanya dibawa ke minggu berikutnya.
- Slip mingguan memakai langkah yang sama dengan slip bulanan: tutup (mulai Jumat 10.00 untuk minggu yang berakhir Kamis), cetak, bayar, Jadwal Bayar (jatuh bayar Sabtu), Daftar Transfer, buka kembali, keberatan, dan **Pendapatan Saya** / **Slip Saya**. Nomornya `SM-[tanggal akhir minggu]-[urut]`.
- Slip tertahan bila masih ada upah ritase **belum bertarif**. Pengingat slip mingguan yang belum ditutup dikirim ke penutup slip pada hari Tombol Tutup aktif, lalu tiap pagi.
- Upah ritase yang sudah masuk slip lalu dibatalkan atau dinilai ulang dikoreksi di slip berikutnya; koreksi minus yang terpotong masuk Dana Disiplin. Ritase yang baru tercatat sesudah slip minggunya ditutup masuk slip berikutnya.
- **Pengaturan › Gaji**: hari awal minggu upah (bawaan Jumat), jam Tombol Tutup slip mingguan aktif, dan jam pengingatnya. Bila hari awal minggu diganti, minggu yang sedang berjalan dipotong sampai sehari sebelum hari awal baru, lalu minggu berikutnya mengikuti hari baru.
- Kartu Beranda **Upah minggu ini** untuk orang yang punya slip mingguan.
- **Pengaturan › Tarif Ritase**: tarif upah ritase dan upah belanja per pasangan mobil dan rute (driver bila ada kenek, kenek, driver bila tanpa kenek), sudah diisi 25 tarif berlaku mulai 30 Oktober 2026. Pemilik dan GM membuat tarif baru (tidak berlaku mundur; paling cepat besok bila naik atau sama, 7 hari lagi bila ada angka yang turun; pasangan yang belum pernah bertarif boleh hari ini), membatalkan tarif yang belum berlaku, dan membetulkan salah ketik dengan melihat akibatnya per orang lebih dulu. Driver dan kenek diberi tahu setiap ada tarif baru.
- **Gaji › Upah Ritase**: rupiah tiap ritase dan upah belanja per minggu Jumat–Kamis, per orang dan per baris, dengan tab Perlu dilihat, Dinilai ulang, dan Belum bertarif. Upah dihitung otomatis saat trip selesai, ritase tangan dicatat, atau ritase dibatalkan.
- Staf bergaji bulanan yang ikut trip hanya diupah di hari liburnya atau hari tutup cabangnya; di hari kerja Rp0. Bila hari itu tercatat izin, sakit, cuti, atau alpha, upahnya Rp0 dan ditandai **Perlu dilihat** untuk HR.
- **Pengaturan › Jenis Upah**: daftar jenis upah dan jalur bayarnya (baca saja).
- Kartu Beranda untuk upah ritase yang belum bertarif (Pemilik, GM) dan yang perlu dilihat (HR).
- Menu baru **Logistik › Trip**: Kepala Gudang, Pemilik, dan GM membuat trip (mobil, rute kirim, supplier belanja, driver, kenek), mengubah awak dan supplier, membatalkan trip Draft, dan menutup trip atas nama driver bila HP-nya bermasalah. Trip yang belum Sampai Garasi sampai jam 12.00 keesokan harinya ditandai menggantung.
- **Trip Saya** untuk driver dan kenek di HP: **Berangkat** dengan satu foto awak (sekaligus absen masuk seluruh awak), **Belanja selesai** dengan foto nota supplier, dan **Sampai Garasi** di titik gudang (sekaligus absen pulang).
- Ritase dicatat otomatis saat trip selesai: satu ritase kirim per awak ditambah satu upah belanja per supplier yang selesai. Layar **Logistik › Ritase** merangkum per orang per minggu Jumat–Kamis; Pemilik dan GM bisa membatalkan ritase atau mencatat ritase tangan dengan alasan. Nominal upahnya menyusul di Gaji Driver.
- **Logistik › Mobil & Rute**: daftar mobil, rute kirim, dan rute belanja supplier (sudah diisi 3 mobil, 6 rute kirim, 3 supplier), bisa ditambah dan dinonaktifkan. Pemilik dan GM mengatur cabang titik garasi dan bisa mematikan sementara pemeriksaan titik garasi untuk uji coba (paling lama 24 jam).
- **Kehadiran › Absen Trip**: trip per tanggal beserta foto awak, trip yang perlu perhatian, dan daftar driver/kenek yang tidak jalan.
- **Minta tunda cicilan kasbon** (Kasbon Saya): semua cicilan yang belum terpotong bergeser satu gajian bila disetujui Pemilik atau GM. Jatah 1 kali per kasbon. Bila slip cicilan itu ditutup lebih dulu, permintaan gugur sendiri, cicilan dipotong biasa, dan jatahnya tidak terpakai. HR dan Admin HR bisa memintakan atas nama.
- **Terima pelunasan** (Rincian Kasbon): Finance, Pemilik, atau GM mencatat uang pelunasan tunai/transfer sebagian atau "Lunasi semua", dengan sumber uang, tanggal uang, dan foto bukti. Pelunasan mengurangi sisa potongan kasbon yang dibawa lebih dulu, lalu cicilan terdekat.
- **Hapus utang** dan **Ubah jadwal** (Pemilik atau GM, bukan kasbon miliknya sendiri): hapus seluruh atau sebagian sisa kasbon (dicatat sebagai biaya "Utang kasbon dihapus"), atau atur ulang banyaknya cicilan dan gajian mulai dengan jumlah tetap. Pelunasan dan hapus utang yang salah bisa **dibatalkan**; jumlahnya kembali ke jadwal cicilan.
- **Kasbon Khusus** (Gaji › Kasbon, Pemilik atau GM): kasbon untuk kecelakaan, sakit, duka, atau kejadian lain, tanpa syarat 6 bulan, batas orang, dan Dana Kasbon, dicicil sampai 12 kali. Langsung Disetujui; tombol "Buat dan serahkan sekarang" membuka Serahkan Uang.
- **Kasbon Berjalan**: tab Berjalan menampilkan sisa per orang. Tab baru **Uang Kasbon** (Pemilik, GM, Finance) merangkum uang keluar, uang masuk, dan utang dihapus per bulan, per cabang dan sumber uang, dengan unduh CSV untuk disalin ke pembukuan.
- **Pindah ke dasar gaji mingguan**: bila jabatan orang yang punya kasbon berjalan berganti menjadi driver atau kenek, cicilan sesudah tanggal pindah berstatus "Menunggu slip mingguan" dan muncul di Beranda Pemilik/GM; sementara itu kasbonnya bisa dilunasi tunai atau dihapus. Dibatalkan pindahnya, cicilan kembali dipotong di slip bulanan.
- Pengaturan baru: jatah tunda per kasbon, ubah jadwal paling jauh, paling banyak kali potong Kasbon Khusus, dan jenis kejadian Kasbon Khusus.
- **Kasbon Saya** (Saya › Kasbon Saya, untuk HP): ajukan kasbon dalam 3 langkah (berapa dan berapa kali potong, alasan, kirim). Nominal kelipatan Rp10.000, paling sedikit Rp50.000, dicicil 1–3 kali lewat slip gaji. Server memeriksa masa kerja 6 bulan, sisa kasbon per orang, dan sisa Dana Kasbon; angka batasnya tidak ditampilkan. Kartu per kasbon menunjukkan status, angka yang diajukan dan yang disetujui, penyerahan uang, jadwal cicilan per gajian, dan sisa. Tombol menurut keadaan: Batalkan (selama menunggu), Ajukan ulang (ditolak), Minta dibatalkan (disetujui belum diberikan), dan **Uang belum saya terima** (3 hari sesudah diberikan).
- **Kasbon** (Gaji › Kasbon, untuk PC): tab Menunggu diperiksa, Menunggu diputuskan, Menunggu diberikan, Berjalan, Selesai, Ditolak dan dibatalkan, dengan tanda Lewat 2 hari, Diisi oleh, Tanpa pemeriksaan Finance, Diminta dibatalkan, Belum diterima, Akan berhenti. Pemilik dan GM melihat sisa Dana Kasbon. HR dan Admin HR bisa **Isikan atas nama** karyawan (bukan dirinya sendiri).
- **Periksa dan Putuskan Kasbon** di Persetujuan: Finance memeriksa dan boleh mengusulkan angka lebih kecil (tidak menolak, tidak menyetujui); Pemilik atau GM memutuskan angka akhir (paling banyak sebesar yang diajukan), boleh tanpa menunggu Finance. Keterangan pembantu: masa kerja, kasbon berjalan, pengajuan 6 bulan terakhir; untuk Pemilik/GM juga sisa batas orang, sisa dana, dan perkiraan bersih slip berikutnya.
- **Rincian Kasbon** dan **Serahkan Uang** (3 langkah): Finance, Pemilik, atau GM memilih sumber uang, tanggal uang (mundur lebih dari 7 hari atau sebelum disetujui wajib alasan), dan diserahkan langsung atau dititipkan. Pemilik/GM bisa **Batalkan kasbon** yang belum diberikan dan **Batal serah uang** untuk catatan penyerahan yang salah.
- **Cicilan kasbon di slip**: cicilan masuk kelompok Kasbon di slip periode tanggal uang (atau slip berikutnya bila sudah ditutup), terpotong saat slip ditutup, sisanya dibawa ke slip berikutnya bila gaji tidak cukup, dan kasbon menjadi **Lunas** sendiri saat sisanya nol. Slip terakhir orang yang berhenti menagih semua sisa cicilan; yang tidak tertampung menjadi Piutang Lain. Buka kembali slip membalik potongannya.
- Kartu Beranda kasbon menunggu diperiksa, diputuskan, atau diberikan; pengingat harian 07.00 untuk kasbon disetujui yang belum diberikan.
- **Akses terbatas mantan karyawan**: orang yang dinonaktifkan karena **Berhenti** atau **Diberhentikan** tetap bisa masuk HRIS dengan akun lamanya selama urusan gajinya belum selesai (slip terakhir belum Dibayar atau Dibayar belum lewat 7 hari, keberatan slip masih menunggu atau menunggu pembetulan, atau ada bayar di luar slip yang belum dibayar). Yang terbuka hanya Pendapatan Saya, Slip Saya, Pengajuan Saya (keberatan slip saja), Pemberitahuan, dan Profil (lihat saja); halaman lain ditolak dan bilah atas menulis "Akses terbatas sampai urusan gaji selesai." Sesudah urusannya selesai, akun dinonaktifkan otomatis keesokan harinya pukul 00.01. Nonaktif dengan alasan Lainnya tidak mendapat akses ini.
- **Total Diterima per Orang** (Gaji › Total Diterima per Orang, untuk PC): satu baris per orang termasuk mantan karyawan untuk rentang 1–12 periode, berisi slip bulanan, bayar di luar slip, Diterima, Belum dibayar, dan Jumlah (slip mingguan dan bongkaran "—" sampai bagian driver & kenek). Saring cabang, jabatan, aktif/mantan, dan cari nama; klik nama untuk rincian per periode. **Unduh CSV** tercatat di Riwayat periode. Untuk Pemilik dan GM; HR tanpa jabatan bertanda.
- **Keberatan slip** di Slip Saya, dua macam: **Ada yang salah di slip** (sejak periode berakhir selama slip masih Perkiraan, sampai pukul 23.59 hari ke-3 sesudah slip ditutup; centang baris yang salah atau "Lainnya") dan **Uang belum saya terima** (sampai pukul 23.59 hari ke-7 sesudah ditandai Dibayar). Isian 3 langkah: pilih baris, alasan paling sedikit 20 huruf dan foto bila ada, lalu periksa dan kirim. Slip tidak ditahan selama menunggu; status keberatan tampil di Slip Saya.
- **Putuskan keberatan slip** di Persetujuan: slip dengan baris yang ditandai dan keadaan slip sekarang. "Ada yang salah" diputus HR, Pemilik, atau GM (slip jabatan bertanda hanya Pemilik/GM); "Uang belum saya terima" hanya Pemilik atau GM. Disetujui berarti "benar, akan dibetulkan" dengan memilih jalan pembetulan yang tersedia (betulkan di sumber, buka kembali slip, Koreksi Periode Lalu, Pembetulan gaji periode lalu, atau batal bayar lalu bayar ulang). Ditolak wajib alasan paling sedikit 15 huruf.
- **Tautkan pembetulan**: sesudah dibetulkan, penyetuju memilih catatan pembetulnya (slip ditutup ulang, baris Koreksi Periode Lalu, koreksi absen, perubahan gaji, bonus, potongan, pembayaran baru). Hanya catatan milik orang itu yang lahir sesudah keputusan yang bisa dipilih. Pengaju diberi tahu "Sudah dibetulkan". Pembayaran ulang sesudah "uang belum diterima" disetujui tertaut otomatis.
- Pengingat harian pukul 07.10 untuk keberatan yang menunggu keputusan atau menunggu pembetulan; lebih dari 2 hari belum dibetulkan juga masuk Perlu perhatian Pemilik dan GM di Beranda.
- **Pembetulan gaji periode lalu** (Pemilik/GM, dari Gaji Karyawan): membetulkan gaji tetap periode yang slipnya sudah ditutup, dengan menunjuk keberatan slip yang disetujui atau alasan bila kesalahan ditemukan kantor sendiri. Slip lama tidak diubah; selisihnya masuk slip berikutnya sebagai "Koreksi gaji tetap periode …", bisa plus atau minus.
- **Pendapatan Saya** (menu Saya): satu halaman per periode 26–25 berisi tiga angka (Pendapatan periode ini, Sudah diterima, Belum diterima beserta jatuh bayarnya) dan lima tab: Ringkasan, Upah, Bonus, Potongan, dan Hitungan. Angkanya sama persis dengan layar kantor. Menu hanya tampil bagi yang punya slip gaji.
- Kotak **"Gaji Anda bisa mundur"** di Pendapatan Saya dan kartu **Urusan gaji Anda** di Beranda: menyebut urusan yang harus Anda selesaikan (mis. hari yang belum dijelaskan, dengan tombol Isi sekarang) dan yang sedang ditunggu kantor. Kotak hilang sendiri saat urusannya selesai.
- **Slip Saya**: slip dari sisi karyawan dengan keadaannya (Perkiraan, Tertahan, Ditutup, Belum dibayar, Dibayar, Tanpa uang, Sedang dibetulkan). Slip yang sudah dibayar menyebut tanggal uang dan tunai atau transfer ke rekening 4 angka terakhir. Versi lama slip yang dibetulkan tetap bisa dibuka.
- **Unduh slip**: slip yang sudah ditutup bisa diunduh sebagai PDF, satu-satu atau sampai 12 periode sekaligus. Perkiraan tidak bisa diunduh. Tiap unduhan tercatat.
- Tab Potongan di Pendapatan Saya membawa tombol **Ajukan keberatan** untuk minus kas catat tangan dan Potongan Lain selama masa keberatannya.
- **Bayar di luar slip** (Jadwal Bayar): bonus yang disahkan atau koreksi plus untuk orang yang slip terakhirnya sudah Dibayar kini muncul otomatis sebagai tagihan "Bayar di luar slip". Pemilik dan GM diberi tahu saat tagihan muncul.
- Saat dibayar (3 langkah, tombol ditahan), tagihan **dipotongkan ke Piutang Lain** orang itu lebih dulu tanpa uang bergerak; sisanya dibayar dengan uang dari Sumber Uang, tanggal uang, dan foto bukti. Bila habis dipotongkan ke piutang, langkah uang dilewati.
- **Batal bayar di luar slip** (Pemilik atau GM, alasan wajib): potongan piutang dikembalikan, mutasi dana dibalik, bonus kembali Disahkan, dan tagihan kembali Menunggu dibayar.
- **Ringkasan Gaji** (tab Ringkasan di halaman periode): jumlah slip per status, pendapatan per jenis, terpotong per kelompok, sisa dibawa, Piutang Lain dan tidak tertagih, Dana Disiplin dan Dana Tidak Hadir, bersih, sudah dibayar per sumber uang, dan belum dibayar; per cabang dengan baris terpisah "Gaji Pemilik dan GM". HR melihat tanpa jabatan bertanda.
- Finance membuka **Ringkasan** dari daftar Periode Slip: total seluruh perusahaan saja, tanpa per cabang, tanpa dana, dan tanpa gaji Pemilik dan GM.
- **Bayar slip** (layar Slip dan Jadwal Bayar, 3 langkah, tombol ditahan): Pemilik atau GM menandai slip yang sudah ditutup sebagai Dibayar. Nominal otomatis sebesar gaji bersih slip; dipilih sumber uang, tanggal uang (boleh mundur sampai 7 hari, lebih jauh dengan alasan), dan foto bukti (dianjurkan). Banyak slip bisa dibayar sekaligus; yang gagal tidak membatalkan yang lain. Orangnya diberi tahu tanggal dan cara bayarnya.
- **Batal bayar** (Pemilik atau GM, alasan wajib): pembayaran dibatalkan tanpa dihapus, slip kembali Ditutup dan muncul lagi di Jadwal Bayar. Orangnya dan pemilik lain diberi tahu.
- **Jadwal Bayar** (Kantor › Gaji): slip yang belum ditandai Dibayar per periode, berkelompok Lewat, Hari ini, dan 7 hari ke depan; centang lalu Bayar terpilih. Finance melihat jumlah slip per periode tanpa nama.
- **Pengingat belum Dibayar**: mulai pukul 07.00 sehari sesudah tanggal bayar, Pemilik dan GM diingatkan setiap hari sampai semua slip ditandai Dibayar. Tanggal bayar gaji ada di Pengaturan (awal: tanggal 1).
- **Daftar Transfer** untuk Finance, Pemilik, dan GM: nama, bank, nomor rekening, pemilik rekening, dan gaji bersih slip yang belum Dibayar, urut per bank, bisa diunduh sebagai CSV untuk Excel. Gaji jabatan Pemilik dan GM tidak ada di daftar ini. Tiap buka dan unduh dicatat.
- **Sumber Uang** (Pengaturan): daftar tempat uang gaji dibayar (awal: Brankas tunai, Rekening Kantor transfer); bisa ditambah, diubah, dan dinonaktifkan Pemilik atau GM.
- Slip bersih Rp0 langsung **Dibayar tanpa uang** saat ditutup, tidak masuk Jadwal Bayar.
- Halaman periode dan daftar Periode Slip menampilkan jumlah **Dibayar** dan status **Lunas** bila semua slip periode itu sudah Dibayar; saringan Ditutup belum Dibayar dan Dibayar.
- **Buka kembali slip** (layar Slip, 3 langkah, tombol ditahan): Pemilik atau GM membuka slip yang sudah ditutup dengan alasan. Slip kembali menjadi Perkiraan, mutasi Dana Disiplin dan Dana Tidak Hadir dibalik, bonus kembali Disahkan, dan sisa potongan kembali seperti sebelum ditutup. Nomor slip tetap; saat ditutup lagi menjadi versi berikutnya. Orangnya dan pemilik lain diberi tahu. Tidak bisa bila slip periode berikutnya orang itu sudah ditutup.
- **Minta buka kembali**: HR mengirim permintaan beralasan ke kotak Persetujuan; Pemilik atau GM memutuskan.
- **Riwayat versi** di layar Slip: kapan ditutup, dibuka kembali, dan diminta buka kembali, oleh siapa, dengan alasan.
- **Slip terakhir** untuk orang yang berhenti: dihitung sampai hari terakhir bekerja, seluruh sisa cicilan Potongan Lain ikut, sisa telat/tidak hadir/denda yang tidak tertampung menjadi Tidak tertagih, dan sisa kehilangan barang, minus kas, dan Potongan Lain menjadi **Piutang Lain**. Berhenti tanpa pemberitahuan: bonus yang belum masuk slip Hangus dan gaji bersih yang tersisa menjadi denda. Slip terakhir tertahan selama masih ada bonus Menunggu atau Ditahan.
- **Tutup lebih cepat** slip terakhir oleh Pemilik atau GM, mulai sehari sesudah hari terakhir bekerja, tanpa menunggu tanggal 29.
- **Piutang Lain** (Kantor › Gaji): daftar sisa slip terakhir yang belum tertagih; Pemilik atau GM bisa **Hapuskan** dengan alasan.
- Tab **Koreksi Periode Lalu** di halaman periode: perubahan data kehadiran sesudah slip ditutup (telat, tidak hadir, lembur, kompensasi, denda) masuk slip berikutnya sebagai koreksi plus atau minus.
- **Pengembalian potongan**: Potongan Lain, minus kas catat tangan, dan minus kas kasir yang ditiadakan lewat keberatan sesudah terpotong kembali sebagai pendapatan di slip berikutnya.
- **Hapuskan sisa** Potongan Lain (Pemilik atau GM) sesudah cicilan pertama terpotong.
- **Periode Slip** (Kantor › Gaji): daftar periode gaji 26–25 dengan jumlah slip Perkiraan dan Ditutup. Halaman satu periode berisi tab Slip (saring per status dan cabang), Tertahan (urusan yang menahan slip beserta tombol Buka urusannya), Tiadakan Potongan, dan Riwayat.
- **Slip gaji**: pendapatan (gaji tetap, lembur, kompensasi libur, bonus), potongan per kelompok dengan nominal, terpotong, dan sisa dibawa, serta gaji bersih yang tidak pernah minus. Tiap baris bisa dibuka rinciannya. Selama Perkiraan angkanya dihitung dari data terbaru.
- **Tutup slip** per orang atau **Tutup semua yang siap** (3 langkah, tombol ditahan): angka dikunci, sisa potongan dibawa ke slip berikutnya, bonus menjadi Masuk slip, dan Dana Disiplin serta Dana Tidak Hadir bertambah atau berkurang sesuai isi slip. Slip tertahan bila masih ada absen luar titik, penjelasan, atau klaim lembur yang belum diputus, atau belum ada gaji berlaku. Tombol aktif mulai tanggal 29 sesudah periode berakhir; orangnya diberi tahu.
- **Cetak slip** (A4, satu slip satu lembar; pilih "Simpan sebagai PDF" untuk mengunduh), satu slip atau semua slip tertutup satu periode. Tiap cetak dicatat.
- Tab **Slip** di Gaji Seseorang dan pengingat harian slip yang belum ditutup mulai batas tutup.
- **Bonus Bebas** (Persetujuan Bonus › Catat Bonus Bebas, 4 langkah): bonus beralasan untuk seseorang, dari uang kantor atau Dana Disiplin. HR mencatat sebagai usulan yang menunggu di menu Persetujuan; hanya Pemilik atau GM yang mengesahkan, dan Pemilik/GM yang mencatat langsung disahkan. Tidak untuk Pemilik, GM, atau diri sendiri; alasan paling sedikit 15 huruf. Tab **Bonus Bebas** di Persetujuan Bonus.
- **Jenis Bonus**: Pemilik/GM bisa menambah jenis bonus ketik selain Bonus Bebas, dengan sumber dana bawaannya.
- **Dana Disiplin & Tidak Hadir** (Kantor › Gaji): Dana Disiplin dengan Saldo, Terpesan (bonus bersumber dana yang sudah disahkan), dan Tersedia; bonus bersumber Dana Disiplin hanya bisa disahkan sebesar yang tersedia. Dana Tidak Hadir sebagai laporan per cabang. Keduanya menampilkan perkiraan periode berjalan dari hitungan kehadiran (belum masuk saldo sampai slip ditutup).
- **Ubah Dana** (Pemilik/GM, 3 langkah): isi saldo awal, sesuaikan, dan pindah Dana Tidak Hadir ke Dana Disiplin. Mutasi tidak bisa dihapus; pemilik lain diberi tahu.
- Kartu **Dana Disiplin** di Aturan Potongan dan Bonus.
- **Buku Bonus grooming dan ongkir.** Tiap jasa grooming yang sudah diambil di kasir menjadi bonus groomernya (10% harga jasa sesudah diskon), dan tiap ongkir yang bukan gratis ongkir menjadi bonus pengantarnya (50% ongkir sesudah diskon). Data ditarik dari kasir tiap pagi, atau lewat tombol **Tarik sekarang**.
- **Persetujuan Bonus** (Kantor › Gaji): bonus grooming disahkan sekaligus per groomer per periode (tombol ditahan 3 detik); baris bertanda ⚠ ganti groomer diputuskan satu per satu dulu. Bonus ongkir tercatat otomatis dan bisa dibatalkan dengan alasan. Tab **Perubahan dari kasir** untuk bonus yang sudah disahkan lalu berubah di kasir (Terima perubahan = koreksi di slip berikutnya, atau Biarkan), tab **Ditahan**, dan tab **Belum dipasangkan**.
- **Buku Bonus**: semua baris bonus satu periode dengan saringan jenis, status, dan orang. Finance melihat jumlah per jenis saja.
- **Pasangkan Groomer & Pengantar**: nama groomer/pengantar di kasir dipasangkan ke karyawan (Pemilik/GM), atau ditandai bukan karyawan HRIS. Bonus nama yang belum dipasangkan menunggu dan tidak hilang.
- **Jenis Bonus** (Pengaturan): persen bonus grooming dan ongkir, berubah mulai tanggal 26; jabatan penerima diatur di Pengaturan Jabatan.
- Tab **Bonus** di Gaji Seseorang, dan kartu bonus grooming serta ongkir di **Aturan Potongan dan Bonus**. Koreksi bonus minus ikut tab Potongan bersama Potongan Lain.
- **Potongan Lain** (menu Kantor): ganti rugi perorangan (barang rusak, peralatan, lainnya) yang dicicil 1 sampai 3 kali lewat slip. HR mengajukan sebagai usulan di Persetujuan; Pemilik atau GM mengesahkan atau menjalankan langsung. Jadwal dibuat sistem (dibagi rata, sisa di cicilan terakhir), mulai slip periode saat disahkan. Pemilik atau GM bisa mengubah jadwal atau membatalkan dengan alasan. Tidak untuk diri sendiri, Pemilik, atau GM.
- **Jenis Potongan Lain** (menu Pengaturan): daftar jenis yang bisa ditambah dan diganti namanya oleh Pemilik atau GM; jenis yang masih dipakai tidak bisa dinonaktifkan.
- **Keberatan Potongan**: orang yang dikenai minus kas POS, minus kas catat tangan bernama, atau Potongan Lain bisa mengajukan keberatan dari pemberitahuannya, paling lambat pukul 23.59 hari ke-3. Pemilik atau GM memutuskan: disetujui berarti potongan ditiadakan, ditolak berarti tetap. Selama menunggu, potongan tetap berjalan.
- **Tab Potongan** di Gaji Seseorang: urutan pengambilan potongan satu periode — telat, tidak hadir, dan denda; lalu kehilangan barang dan minus kas; lalu Potongan Lain — sampai pendapatan habis, dengan kolom terpotong dan sisa yang dibawa ke slip berikutnya. Gaji bersih tidak pernah di bawah Rp0.
- **Aturan Potongan**: kartu Potongan Lain dan urutan potongan.
- **Kehilangan Barang** (menu Kantor): catat kehilangan hasil opname per cabang (tanggal ditemukan, nilai, keterangan, foto hasil opname wajib), lalu lihat pembagiannya. Sebagian ditanggung kantor (persen kantor cabang), sisanya dibagi ke orang yang ditempatkan di cabang itu dengan jabatan yang ikut menanggung, sebanding bobot jabatan dan hari ditempatkan dalam periode. Bagian kantor tampil terpisah: persen kantor, sisa sebanding hari, dan pembulatan. Catatan HR menjadi usulan di Persetujuan; catatan Pemilik atau GM langsung berlaku dan bisa dibatalkan dengan alasan. Tiap orang diberi tahu bagiannya.
- **Minus Kas** (menu Kantor): minus kas per orang dari laporan POS Laporan Shift › Minus Kasir (shift yang sudah diverifikasi Finance, dibagi menurut porsi kas tunai), ditarik tiap malam. Sesudah periode berakhir sistem membuat usulan per orang; HR menandai ditinjau, Pemilik atau GM mengesahkan dan boleh meniadakan shift tertentu dengan alasan. Yang dipotong = minus dikurangi lebih di periode yang sama, paling kecil Rp0. Shift tak wajar (salah input) tidak pernah menjadi potongan. Ada tombol "Usulkan sekarang" untuk periode berjalan, misalnya bila orangnya berhenti.
- **Minus kas catat tangan** (tab di Minus Kas): untuk kejadian di luar shift POS, bernama (ditanggung satu orang) atau tanpa nama (dibagi rata ke yang hadir di cabang itu hari itu). HR dan Finance mencatat sebagai usulan; Pemilik atau GM langsung.
- **Tautan Akun Kasir**: akun kasir POS ditautkan ke karyawan (satu orang boleh beberapa akun). Sistem mengusulkan dari tautan login dan nama yang sama; minus akun yang belum ditautkan menunggu dan tidak hilang.
- **Tanggungan Kehilangan** (menu Pengaturan): persen kantor per cabang (berlaku mulai tanggal 26; isi pertama boleh mulai periode berjalan) dengan contoh pembagian, dan daftar jabatan yang ikut menanggung beserta bobotnya.
- **Pengaturan Jabatan baru**: Ikut menanggung kehilangan barang (Ya untuk Kepala Toko, Kasir, Pramuniaga, Groomer, Kepala Gudang) dan Bobot tanggungan kehilangan (Kepala Toko dan Kepala Gudang 2, lainnya 1).
- **Aturan Potongan**: kartu kehilangan barang, minus kas, dan minus kas tanpa nama.
- **Potongan & Lembur** (menu Pengaturan): satu layar untuk tarif lembur, tarif telat, pengali izin dan sakit tanpa surat, izin mendadak, alpha (diisi seperti HRIS lama: hari ke-1, naik tiap hari, mentok di), sakit dengan surat dokter, Training, kompensasi libur, dan denda lupa absen serta tidak memilih libur. Angka awalnya sama dengan yang berlaku di HRIS lama. Perubahan selalu berlaku mulai tanggal 26, disimpan sekaligus dengan satu alasan, bisa dibatalkan sebelum berlaku, dan ada riwayatnya. Hanya Pemilik dan GM yang bisa mengubah; pemilik lain diberi tahu.
- **Hitungan Kehadiran** (tab baru di Gaji Seseorang): dari mana tiap rupiah kehadiran seseorang dalam satu periode — gaji tetap, potongan telat, izin dan sakit, izin mendadak, alpha, sakit dengan surat, lembur, kompensasi libur, dan denda — sampai rincian per hari dan pengalinya. Hari yang belum ditentukan atau masih menunggu keputusan tidak dipotong dan diberi tanda. Di bawahnya ada perkiraan gaji dari kehadiran (belum termasuk potongan lain dan bonus).
- **Tiadakan Potongan** (menu Kantor): semua potongan telat dan denda kehadiran satu periode, bisa disaring per cabang, orang, dan status. Pemilik atau GM bisa meniadakan satu kejadian dengan alasan (tidak untuk dirinya sendiri) dan membatalkan peniadaan; orangnya diberi tahu tanpa nominal. Telat yang penjelasannya disetujui tampil sebagai "Ditiadakan lewat penjelasan". HR melihat tanpa tombol.
- **Aturan Potongan** (menu Panduan, untuk semua karyawan): cara tiap potongan dan tambahan dihitung, dengan angka yang berlaku hari ini, angka berikutnya bila sudah terjadwal, dan contoh yang dihitung sistem dengan gaji contoh Rp2.600.000.
- **Pengaturan Jabatan baru**: Dapat kompensasi libur (Ya untuk semua jabatan kecuali Pemilik dan GM).
- **Gaji Karyawan** (menu Kantor): gaji tetap sebulan semua orang bergaji bulanan, gaji harian (keterangan), berlaku sejak kapan, dan perubahan yang sudah terjadwal. Bisa disaring per cabang, jabatan, status kerja, "Belum ada gaji", dan "Ada usulan menunggu". Orang yang belum punya gaji diberi tanda kuning dan muncul di Beranda.
- **Gaji Seseorang**: gaji yang berlaku sekarang per komponen, perubahan terjadwal (bisa dibatalkan selama belum berlaku, dengan alasan), dan riwayat lengkap: siapa mengusulkan, siapa menyetujui, kapan, dan alasannya. Bisa dibuka juga dari halaman orang.
- **Ubah Gaji** dalam 4 langkah: pilih mulai berlaku (selalu tanggal 26, periode berjalan sampai 3 periode depan), isi komponen, alasan, lalu periksa sebelum → sesudah. Kenaikan boleh mulai periode berjalan; penurunan hanya periode depan. Pemilik dan GM menyimpan langsung (pemilik lain diberi tahu); HR mengirim usulan yang diputuskan Pemilik atau GM di Persetujuan. Usulan hangus bila belum diputuskan sampai tanggal 29 sesudah periodenya. Orangnya diberi tahu "Gaji Anda berubah" tanpa nominal.
- **Jenis Komponen Gaji** (Pengaturan): Gaji Pokok, Tunjangan Jabatan, Tunjangan Tetap. Pemilik dan GM bisa menambah, mengganti nama, mengubah urutan, dan menonaktifkan jenis yang tidak lagi dipakai.
- **Gaji Standar** (Pengaturan): paket acuan Training dan Karyawan untuk isian awal gaji. Saat promosi Training disetujui, Gaji Standar Karyawan dijadwalkan otomatis mulai tanggal promosinya; komponen lain tetap dibawa.
- **Pengaturan baru**: Dasar gaji (Bulanan / Mingguan per ritase) dan Gaji hanya terlihat Pemilik dan GM di Pengaturan Jabatan; Pembagi gaji harian (26) di Pengaturan. Gaji Pemilik dan GM tidak terlihat oleh HR.
- **Ini lembur?**: sesudah Laporan Pulang terkirim, bila Anda pulang lewat jam jadwal, sistem menyebut jam yang terdeteksi lalu bertanya: Ya klaim sekarang, Nanti, atau Bukan lembur. Lembur dihitung per jam penuh, paling sedikit 1 jam dan paling banyak 3 jam sehari, dan berhenti di jam tutup cabang. Jawabannya bisa diubah sampai batas klaim.
- **Lembur Saya** (menu Saya, dengan angka): semua lembur Anda dengan sisa waktu (kuning sisa 1 hari, merah hari terakhir). Klaim dalam 3 langkah: foto kertas lembur, pilih yang menyuruh, lalu periksa dan kirim. Batasnya 3 hari sesudah tanggalnya, pukul 23.59; lewat itu hangus. Klaim yang ditolak bisa diajukan ulang selama masih dalam batas. Hanya jam yang tampil; nominal ada di slip.
- **Lembur Tim** (menu Kehadiran): lembur yang belum diklaim, yang hampir hangus, klaim yang menunggu keputusan, dan yang hangus. Kepala Toko dan Kepala Gudang hanya melihat lingkupnya, tanpa foto dan tanpa nama penyuruh.
- **Pengesahan klaim lembur di Persetujuan**: jadwal pulang, jam foto pulang, jam tutup cabang, dan jam terdeteksi berdampingan dengan jam diklaim, serta foto kertas (pembukaannya dicatat) dan nama penyuruh. HR, Pemilik, atau GM boleh menurunkan jam dengan alasan, tidak bisa menaikkan. Klaim milik HR diputuskan Pemilik atau GM. Pengesahan bisa dicabut dengan alasan.
- **Tiga angka lembur** (terdeteksi / diklaim / disahkan) di Rekap Kehadiran, Catatan Hari Kerja, dan Kehadiran Saya.
- **Pemberitahuan**: sisa 1 hari, hari terakhir, dan saat lembur hangus. Beranda menampilkan jumlah lembur yang belum diklaim.
- **Pengaturan baru**: Dapat lembur dan Boleh menyuruh lembur di Pengaturan Jabatan; jam tutup kantor, batas klaim, serta lembur paling sedikit dan paling banyak di Pengaturan.
- **Perlu Dijelaskan** (menu Saya, dengan angka): tiap pagi pukul 04.20 sistem memeriksa hari kemarin dan mencatat yang perlu Anda jelaskan: **Alpha** (hari kerja tanpa absen dan tanpa izin), **Lupa absen pulang** (termasuk Laporan Pulang yang tidak terkirim), **Lupa Masuk Kembali**, **Telat** lebih dari 30 menit, dan **Pulang cepat** lebih dari 30 menit. Tiap kartu menyebut sisa waktu (kuning sisa 1 hari, merah hari terakhir) dan akibatnya bila dibiarkan. Batasnya 3 hari sesudah tanggalnya, pukul 23.59. Tab Menunggu keputusan dan Selesai menyimpan riwayatnya.
- **Isi Penjelasan**: alpha dijelaskan sebagai sakit tanpa surat, sakit dengan surat dokter (boleh menyusul), lupa absen (isi jam masuk dan pulang), atau izin mendadak; tidak ada pilihan "pakai jatah libur". Alpha beberapa hari berturut-turut bisa dijelaskan sekaligus. Lupa absen pulang dan Masuk Kembali mengisi jam yang benar; telat dan pulang cepat mengisi alasan. Untuk lupa absen, tombol Kirim ditahan dan menyebut bahwa ini dikenai denda lupa absen, termasuk "kejadian ke-5, ada tambahan" (nominal tampil di slip nanti).
- **Ajukan terlambat**: lupa absen yang lewat batas 3 hari masih bisa diajukan dengan alasan keterlambatan; tercatat terlambat dan denda tetap berlaku. Alpha dan telat yang lewat batas tetap berlaku.
- **Perlu Dijelaskan Tim** (menu Kehadiran): siapa yang belum menjelaskan, yang hampir lewat batas, penjelasan yang menunggu keputusan, dan **tidak masuk 7 hari kerja berturut-turut** (sakit tanpa surat, izin, atau alpha) dengan tombol Sudah dilihat. Kepala Toko dan Kepala Gudang hanya melihat lingkupnya.
- **Keterangan pembantu di Persetujuan** untuk penjelasan: catatan asli server berdampingan dengan jam yang diisi (selisih janggal ditandai), hitungan kejadian lupa absen periode ini, jumlah penjelasan sebelumnya, bentrokan, dan label Terlambat / Ajukan ulang ke-n. Penyetuju tidak mengubah jam; bila salah, tolak dengan alasan. Persetujuan bisa dicabut dengan alasan.
- **Laporan Kebiasaan Lupa Absen** (menu Kehadiran, hanya Pemilik dan GM): orang yang lupa absen lebih dari 4 kali dalam satu periode, dengan jumlah lupa masuk, lupa pulang, dan lupa Masuk Kembali, tanpa nominal.
- **Status hari Alpha** di Catatan Hari Kerja, Rekap Kehadiran, dan Kehadiran Saya. Penjelasan sakit atau izin yang disetujui mengubahnya menjadi Sakit/Izin; lupa absen yang disetujui menjadi Hadir bertanda "Diisi lewat klarifikasi".
- **Pemberitahuan**: saat ada yang perlu dijelaskan, sisa 1 hari, dan hari terakhir; tanda tidak masuk berturut-turut ke HR, Pemilik, dan GM; Pemilik dan GM diberi tahu bila seseorang melewati ambang lupa absen. Beranda menampilkan jumlah yang perlu dijelaskan.
- **Pengaturan baru**: batas menjelaskan, ambang telat dan pulang cepat yang wajib dijelaskan, tanda tidak masuk berturut-turut, dan ambang kebiasaan lupa absen.
- **Ajukan Izin, Sakit, atau Cuti** (menu Saya, juga dari Pengajuan Saya › Ajukan): 4 langkah (jenis, tanggal, isian, periksa). Sistem menghitung hari kerja Anda saja (libur dan hari tutup di tengahnya tidak dihitung), memeriksa batas waktu (izin H-2, cuti H-7, sakit dan izin duka paling lambat 3 hari sesudah hari pertama), dan menolak tanggal yang sudah berisi izin, sakit, atau cuti. Izin keperluan yang kurang dari H-2 otomatis dicatat **izin mendadak** dengan peringatan bahwa potongannya lebih besar. Sakit tanpa surat paling lama 2 hari kerja berturut-turut. Izin duka (ayah, ibu, suami, istri, anak) 2 hari kerja. Selama menunggu keputusan, hari itu tidak ditandai alpha.
- **Sisa Cuti Saya** (menu Saya): cuti tahunan 10 hari per tahun cuti, dihitung dari tanggal bergabung dan baru ada sesudah masa kerja 1 tahun penuh. Tampil sisa, dipesan, dipakai, tanggal hangus, dan riwayatnya. Hari cuti yang diajukan langsung terpesan; ditolak, dibatalkan, atau dicabut mengembalikannya. Sisa yang tidak dipakai hangus di akhir tahun cuti dan tidak diganti uang.
- **Susulkan Surat Dokter** (menu Saya): sakit dengan surat boleh memilih "Surat menyusul", paling lambat 3 hari sesudah masuk kerja kembali. Selama surat belum masuk, hari itu dihitung sakit tanpa surat; begitu surat masuk, dihitung sakit dengan surat. Foto surat hanya dibuka HR, Pemilik, dan GM, dan setiap pembukaannya tercatat.
- **Isikan Pengajuan atas Nama** (menu Kehadiran): HR, Pemilik, atau GM mengisikan izin, sakit, atau cuti untuk orang yang tidak punya HP, dengan alasan wajib. Kartunya bertanda diisi orang lain, orangnya diberi tahu, dan keputusannya oleh penyetuju lain.
- **Keterangan pembantu di Persetujuan**: sisa cuti sebelum dan sesudah, orang lain di cabang yang tidak masuk pada tanggal itu, absen yang bentrok, dan jumlah izin dan sakit periode ini dan sebelumnya.
- **Cabut persetujuan** di Persetujuan: HR, Pemilik, atau GM bisa mencabut izin, sakit, atau cuti yang sudah disetujui dengan alasan; hari dilepas dan cuti dikembalikan. Pengaju juga bisa membatalkan sendiri pengajuan yang sudah disetujui selama tanggal mulainya belum tiba.
- **Tab Tidak masuk** di Libur Cabang: siapa tidak masuk kapan beserta statusnya. Kepala Toko dan Kepala Gudang hanya melihat nama dan tanggal; jenisnya hanya untuk HR, Pemilik, dan GM.
- **Status hari Izin, Sakit, dan Cuti** di Catatan Hari Kerja, Rekap Kehadiran, dan Kehadiran Saya. Absen yang nyata tetap menang (Hadir) dengan catatan bentrok untuk HR. Teman satu cabang yang izin tampil "Tidak masuk" di Jadwal Saya, tanpa jenisnya. Libur dan tukar tidak bisa dipasang di tanggal izin, sakit, atau cuti.
- **Sesuaikan sisa cuti** di halaman orang (HR, Pemilik, GM) untuk memasukkan cuti yang sudah dipakai di sistem lama; tercatat dan orangnya diberi tahu.
- **Pengingat**: surat dokter tinggal 1 hari, pengajuan yang masih menunggu saat tanggalnya tiba (ke penyetuju), dan sisa cuti yang akan hangus 30 hari lagi. Beranda menampilkan surat dokter yang belum disusulkan.
- **Pengaturan baru**: jatah cuti tahunan, batas mengajukan cuti, batas izin biasa, batas mengajukan sakit/duka/izin mendadak, lama sakit tanpa surat, lama izin duka, dan batas menyusulkan surat dokter.
- **Pilih Libur** (menu Saya): pilih sendiri jatah libur tiap periode 26–25 (awal 4 hari) di kalender, langsung berlaku tanpa persetujuan. Kalender menyebut tanggal yang Penuh, Terlalu dekat dengan libur lain (jarak 5 hari, termasuk libur di ujung periode tetangga), Jatah akhir pekan terpakai (1 Sabtu/Minggu per periode), Hari tutup, atau Sudah lewat, dan menampilkan teman satu cabang yang libur. Jendela memilih dibuka tanggal 10 dan ditutup tanggal 25 pukul 23.59; selama terbuka tanggal bebas digeser. Sesudah tutup, jatah yang belum lengkap dipilih lewat jalur terlambat (paling cepat 2 hari dari hari ini) dan tercatat satu tanda tidak memilih libur per periode. Orang yang masuk di tengah periode mendapat jatah sebanding. Periode yang berjalan saat ini (26 Okt – 25 Nov) tanpa tanda.
- **Tukar Libur & Shift** (menu Saya): ajak teman satu cabang menukar libur atau shift satu tanggal. Teman menjawab Terima atau Tolak sebelum H-2; bila diterima, jadwal kedua orang langsung berubah tanpa persetujuan atasan. Ajakan yang tidak dijawab sampai batas batal otomatis.
- **Libur Cabang** (menu Kehadiran): kalender libur cabang per periode, daftar yang belum memilih beserta tanda tidak memilih, dan laporan tukar per orang. Kepala cabang dan HR bisa mengubah libur seseorang langsung (alasan wajib); HR, Pemilik, dan GM bisa mencabut libur. Orangnya selalu diberi tahu.
- **Minta Masuk di Hari Libur** (menu Kehadiran): kepala cabang, HR, Pemilik, atau GM meminta orang masuk di hari liburnya dengan alasan. Orangnya menekan Siap masuk (tanpa Tolak), tombol Masuk di Absen aktif pada tanggal itu, dan sesudah benar-benar masuk ia memilih libur pengganti dalam 14 hari (lewat itu hangus).
- **Status hari Libur terjadwal.** Di hari libur tombol Masuk tidak aktif dengan pesan "Hari ini jadwal libur Anda". Libur tampil di Jadwal & Shift, Jadwal Saya, Lihat teman, Catatan Hari Kerja, Rekap Kehadiran, dan Kehadiran Saya.
- **Beranda** menampilkan jatah libur yang belum lengkap, ajakan tukar yang menunggu, permintaan masuk, dan libur pengganti yang belum dipilih. Pengingat memilih libur dikirim H-7, H-3, dan H-1 sebelum jendela tutup.
- **Pengaturan baru:** jatah libur per jabatan (Pengaturan Jabatan; 0 = libur tidak tetap), libur bersamaan per cabang, libur akhir pekan per periode, jarak antar libur, tanggal buka/tutup jendela, batas pilih terlambat, masa awal orang baru, batas tukar, dan batas pilih libur pengganti.
- **Laporan Pulang.** Sesudah foto Pulang, layar langsung membuka Laporan Pulang tiga langkah: Serah terima (paling sedikit 20 huruf, penerima "Tim saya" atau pilih orang, foto boleh dari galeri) → Ada masalah? (Lewati atau isi laporan masalah) → Kirim. Bila ditutup atau sinyal putus, layar Absen menampilkan "Laporan Pulang menunggu" dengan tombol Lanjutkan laporan sampai pukul 04.00; isian teks tersimpan di HP, foto dipilih ulang.
- **Pulang dihitung sesudah laporan terkirim.** Jam pulang tetap jam foto Pulang. Bila sampai pukul 04.00 laporan belum terkirim, jam pulang hari itu kosong dan bertanda "Laporan pulang tidak terkirim"; HR bisa membetulkan lewat Koreksi Absen.
- **Jendela serah terima sesudah Masuk.** Serah terima 7 hari terakhir yang belum dibaca muncul satu per satu sesudah absen Masuk; tombol "Sudah saya baca" aktif sesudah 1 detik.
- **Serah Terima Saya** (menu Saya): tab Diterima dan Dikirim, siapa yang sudah membaca, dan Tambah keterangan untuk yang dikirim sendiri. Isi yang sudah terkirim tidak bisa diubah.
- **Serah Terima Tim** (menu Kehadiran): serah terima per tanggal, bisa dicari dan disaring per cabang, tanggal, belum dibaca, dan ada foto. Laporan tanpa penerima bertanda "Tidak ada penerima".
- **Lapor Masalah** (menu Saya) dan **Laporan Masalah** (menu Kehadiran, hanya Pemilik dan GM): laporan rahasia termasuk nama pelapor; yang dicentang "Menyangkut GM" hanya bisa dibaca Pemilik. Pemilik/GM mengubah status (Diterima, Sedang ditangani, Selesai) dan menulis tanggapan satu kalimat untuk pelapor; layar memperingatkan bila tanggapan memuat nama orang.
- **Sudah pindah cabang?** Sesudah Laporan Pulang terkirim, orang yang 7 hari kerja terakhirnya berturut-turut absen di cabang lain ditanya apakah sudah pindah. Ya = pengajuan "Usulan pindah cabang" ke Persetujuan HR, Pemilik, atau GM; bila disetujui, cabang penempatan pindah mulai tanggal disetujui. Belum = ditanya lagi di pulang berikutnya.
- **Pengaturan baru:** panjang serah terima paling sedikit, lama jendela serah terima, dan jumlah hari kerja sebelum ditanya pindah cabang.
- **Tinjau Absen.** Absen di luar radius diputuskan HR, Pemilik, atau GM: Wajar atau Perlu dikoreksi, dengan alasan wajib. Putusan bisa diganti dan riwayatnya tetap. Kepala cabang ikut melihat daftarnya tanpa tombol putusan.
- **Tanda pola lokasi.** Tab Pola di Tinjau Absen menandai orang yang sering absen di luar radius dan dua orang yang absen dari titik nyaris sama. Tandai Sudah dilihat dengan catatan.
- **Koreksi Absen.** Betulkan jam masuk, jam pulang, atau cabang hari itu untuk satu orang atau banyak orang sekaligus. Tambah absen bila HP atau kamera rusak. Catatan asli tidak ditimpa, telat dihitung ulang sistem, dan orangnya diberi tahu. Koreksi bisa dibalik dari Riwayat koreksi.
- **Tidak ada yang mengoreksi atau memutuskan absennya sendiri.** Absen HR dikoreksi Pemilik atau GM.
- **Catatan Hari Kerja.** Kartu satu orang satu hari: cabang, shift, jam, telat, pulang cepat, status hari, dan asalnya.
- **Rekap Kehadiran.** Rekap per periode 26 sampai 25 per orang dan per cabang. Klik nama untuk melihat hari-harinya.
- **Kehadiran Saya.** Karyawan melihat kehadirannya sendiri di HP, dengan angka yang sama dengan rekap kantor.
- **Beranda: Absen menunggu tinjauan.** HR melihat jumlah absen luar radius yang belum diputuskan.
- **Pengaturan baru.** Toleransi telat, serta angka tanda pola lokasi (jumlah, rentang hari kerja, dan jarak titik).
- **Absen.** Karyawan absen dari HP dengan tombol Masuk, Istirahat, Masuk Kembali, dan Pulang. Yang tampil hanya tombol yang berlaku saat itu, dan jamnya selalu jam server.
- **Langkah absen: pindai QR, lokasi, foto, kirim.** Tanpa GPS absen ditolak. Di luar radius absen tetap dicatat dan ditandai perlu ditinjau. Foto hanya dari kamera langsung.
- **Perbantuan.** Memindai QR cabang lain memunculkan pilihan "Sedang perbantuan" atau "Salah scan" sebelum lokasi dan foto.
- **Daftar Perbantuan.** Lihat siapa membantu di cabang lain, dan siapa yang memilih shift sendiri.
- **Foto Absen Hari Ini.** Lihat deretan foto absen beserta jam, cabang, titik, dan jaraknya. Setiap foto yang dibuka tercatat.
- **Penjaga cabang.** Kasir tidak bisa istirahat bila cabang jadi tanpa penjaga. Pesannya menyebut teman yang sedang istirahat dan sampai jam berapa.
- **Pengaturan absen.** Absen masuk paling awal, jeda absen pulang, batas absen pulang, masa simpan foto, dan jumlah penjaga. Di Pengaturan Jabatan: Kena telat, Wajib absen istirahat, dan Penjaga cabang.
- **Jam Kerja Cabang.** Atur shift tiap cabang: jam masuk, jam pulang, dan istirahat, dengan tanggal berlaku. Absen yang sudah lewat tidak ikut berubah.
- **Jadwal & Shift.** Lihat siapa bekerja di shift apa per minggu. Giliran dua shift berganti otomatis tiap Senin, dan shift bisa diubah mendadak untuk satu hari.
- **Hari Tutup.** Tandai tanggal satu cabang atau semua cabang tutup; orang di cabang itu diberi tahu.
- **Lokasi & QR Cabang.** Lihat titik lokasi, atur radius absen, cetak QR, dan buat ulang QR. Absennya sendiri dibuka pada update berikutnya.
- **Jadwal Saya.** Tiap orang melihat shift minggu ini dan minggu depan dari HP, juga jadwal teman satu cabang.
- **Cara absen per jabatan** di Pengaturan Jabatan: QR + GPS, lewat trip, atau tidak diabsen.
- **Jabatan "Belum ditentukan".** Dipakai sementara untuk orang yang jabatannya belum ada di HRIS; gantinya lewat Catat Penempatan.
- Usulan Pengaturan Jabatan: HR dan Admin HR mengusulkan perubahan, lalu Pemilik atau GM memutuskan di kotak Persetujuan. Nilai lama tetap berlaku sampai disetujui.
- Pemilik dan GM lain mendapat kabar saat Hak Akses Jabatan, Pengaturan Jabatan, atau Pengaturan diubah langsung.
- Lupa password: karyawan mencocokkan email, nomor HP, dan tanggal lahir, lalu membuat password baru dan langsung masuk. Akun Pemilik dan GM tidak memakai jalur ini.
- Kode lupa password: Pemilik dan GM membuat kode 6 angka di kartu Akun. Kode berlaku 1 jam, sekali pakai, dan hangus sesudah salah 5 kali.
- Pengaturan baru "Penerima laporan lupa password" (awal jabatan GM).
- Pengajuan Saya: karyawan mengajukan, melihat status dan riwayat, membatalkan selama menunggu, dan mengajukan ulang bila ditolak.
- Ubah data diri: nama, tanggal lahir, jenis kelamin, dan rekening diajukan dari Profil saya. Data lama tetap dipakai sampai disetujui; ganti rekening wajib melampirkan foto buku tabungan atau kartu ATM.
- Persetujuan: satu kotak untuk memutuskan pengajuan satu per satu. Orang tidak bisa memutuskan pengajuannya sendiri.
- Pemberitahuan: daftar kabar dengan tanda belum dibaca dan lonceng; disimpan 90 hari.
- Beranda: kartu "Perlu perhatian saya", "Perlu perhatian sistem" untuk Pemilik dan GM, serta kabar terbaru.
- Jenis Pengajuan: daftar jenis pengajuan beserta penyetuju dan aturannya (hanya lihat).
- Pengaturan baru "Pengajuan dianggap lama menunggu" (awal 2 hari).
- **Apa yang baru.** Halaman riwayat perubahan HRIS di menu Sistem, seperti Changelog di aplikasi kasir. Perubahan yang sudah tayang di staging tetapi belum dirilis tampil sebagai "Sedang diuji".
- **Tanda Baru.** Menu dan bagian halaman yang baru diberi tanda **Baru** selama 7 hari (lama tampilnya bisa diubah di Pengaturan › "Tanda Baru tampil"). Di HP, tombol Menu diberi titik bila ada menu baru di dalamnya.
- **Pengaturan.** Angka aturan HRIS bertanggal berlaku: panjang alasan paling sedikit, jeda tombol konfirmasi, masa training sebelum dinilai, dan lama tanda Baru. Tiap angka menampilkan nilai sekarang, berlaku sejak, dan nilai berikutnya; bisa diubah (nilai baru → tanggal berlaku + alasan → periksa), dilihat riwayatnya, dan dibatalkan bila belum berlaku. Yang menyangkut hitungan paling cepat berlaku besok, tidak ada yang berlaku mundur. Hanya Pemilik dan GM yang mengubah.
- **Pengaturan Jabatan.** Tabel jabatan dengan tanda "Saran role kasir" dan "Tugas lapangan otomatis", bertanggal berlaku dengan riwayat per jabatan. HR bisa melihat; usulan HR menyusul bersama kotak Persetujuan.
- **Akun & Tautan.** Pemilik dan GM membuat akun untuk karyawan (wajib ganti password saat masuk pertama), menautkan akun lama, melepas tautan, reset password, mengeluarkan dari semua perangkat, serta memberi, mengubah, dan mencabut akses kasir (role, cabang utama, cabang tugas). Role akses kasir terisi dari saran jabatan dan tetap bisa diganti.
- **Riwayat Masuk.** Semua masuk dan gagal masuk ke HRIS dan kasir, bisa disaring per orang, hasil, dan tanggal. Di Profil saya: perangkat yang sedang masuk dan riwayat masuk 30 hari.
- **Karyawan.** Daftar karyawan (cari dan saring), Tambah karyawan dengan kode otomatis `HML-0001`, Halaman orang (ubah data, pindah cabang / ganti jabatan / ganti status kerja bertanggal, nonaktifkan dan aktifkan lagi, izin menyetir dan kenek), Promosi Training, dan Profil saya (ubah kontak sendiri, ganti password). Tidak ada data yang dihapus; riwayat tetap tersimpan. Menonaktifkan karyawan ikut menonaktifkan akunnya di semua aplikasi.
- **Izin tugas lapangan otomatis.** Orang yang jabatannya bertanda tugas lapangan otomatis ditandai "Otomatis (jabatan …)".
- **Cabang & Jabatan dan Hak Akses Jabatan.** Cabang, departemen, dan 13 jabatan awal beserta hak awalnya. Menu hanya tampil bagi yang berhak dan setiap perubahan tercatat. Pemilik dan GM memegang semua hak.
- **Tampilan HRIS.** Tampilan baru untuk HP dan komputer: menu samping berkelompok yang bisa dilipat, bilah bawah di HP, tema Terang / Gelap / Ikuti perangkat.

### Changed
- Ukuran rapor **Penjualan promo** sudah bisa dipilih di Kriteria Rapor: rata-rata capaian per produk (paling tinggi 100%) di cabang tempat paling lama.
- **Catatan Koreksi** rapor ikut menilai ulang Bonus Terukur periode itu: bonus yang belum disahkan diganti (Ditolak + baris baru), yang sudah disahkan dibatalkan, dan yang sudah masuk slip tertutup disusul (bonus susulan) atau dikoreksi minus di slip berikutnya. Periode sesudahnya tidak dinilai ulang otomatis.
- Usul/tetapkan/cabut **Tidak sah** untuk laporan di periode yang rapornya sudah ditetapkan ditolak: "Rapor periode ini sudah ditetapkan — perbaiki lewat Catatan Koreksi."
- Di staging (mode uji), periode berjalan juga bisa ditetapkan untuk dicoba.
- Tanda **masuk rapor** pada tugas kini berlaku mulai periode (periode berikutnya, atau periode mulai tugas bila tugasnya baru), supaya tugas tidak masuk/keluar rapor di tengah periode.
- **Aturan Potongan dan Bonus** sekarang ada di dalam daftar Panduan Karyawan (tetap otomatis dari Pengaturan). Menu terpisah "Aturan Potongan" dihapus; alamat lamanya tetap bisa dibuka.
- Kalimat pedoman di kepala isian pengajuan dan di layar Jenis Pengajuan sekarang diambil dari Pedoman Lapor, jadi bisa diubah tanpa menunggu pembaruan aplikasi. Bila barisnya dinonaktifkan, kalimat itu tidak tampil di isian.
- Pengingat tidak memotong saat Laporan Pulang atau langkah trip driver sedang diisi, dan saat Tutup slip atau Bayar slip sedang berjalan.
- Kartu yang cukup dilihat di Beranda (mis. surat jalan tertunda, uang toko belum diperiksa, upah minggu ini) tetap hanya di **Perlu perhatian**.
- **Tarik** pengumuman yang lahir dari pengaturan atau tarif ritase ikut membatalkan nilai/tarifnya (sebelum berlaku). Sebaliknya, membatalkan nilai pengaturan atau tarif terjadwal ikut menarik pengumumannya. **Ralat** hanya mengubah tulisan; tanggal berlakunya tetap.
- Pengumuman baru untuk pengaturan yang sama otomatis menggantikan pengumuman sebelumnya.
- Daftar pengaturan wajib umumkan diperbarui: aturan absen (toleransi telat, jam absen, radius), batas pengajuan cuti/sakit/izin, aturan pilih libur, dasar gaji, dan kompensasi libur kini wajib diumumkan. Pengaturan kerja admin gaji (jam tombol Tutup slip dan pengingatnya) tidak lagi wajib.
- Alamat halaman HRIS, Logistik, dan Finance kini memakai bahasa Inggris (mis. `/gaji/kasbon` → `/payroll/advances`, `/absen` → `/clock-in`). Isi dan tulisan layar tidak berubah. Alamat lama — tautan pemberitahuan, QR absen yang sudah dicetak, dan bookmark — otomatis dibuka di alamat barunya.
- Menu **Laporan Muat** diganti nama menjadi **Laporan Muat Toko** (juga judul halaman, tombol, hak akses, dan pengaturan cabang) supaya jelas laporan ini dibuat tim toko, bukan gudang.
- Logistik sekarang punya web sendiri di alamat terpisah. Semua menu Logistik dan Trip Saya pindah ke web Logistik, dan HRIS berisi absen, gaji, dan kasbon saja. Alamat lama `/logistik/...` di HRIS otomatis membuka web Logistik.
- Pemberitahuan tentang trip, surat jalan, uang toko, dan bensin tampil di Beranda Logistik, tidak lagi di Beranda HRIS.
- Sumber Uang di HRIS kini diambil dari **Back Office › Pengaturan › Tempat Uang**: satu daftar untuk semua web. Halaman Pengaturan › Sumber Uang menjadi daftar baca dengan tombol **Atur di Back Office**.
- Bayar slip, bayar di luar slip, bayar bongkaran, terima pengembalian lebih bayar, serah kasbon, dan pelunasan kasbon memilih dari Tempat Uang yang aktif. Laci kasir tidak ditawarkan karena isinya dihitung shift kasir.
- Sumber Uang lama dipindahkan sekali ke Tempat Uang yang bernama sama; yang belum ada dibuatkan di cabang Gudang, dipegang Finance (rekening perlu dilengkapi di Back Office).
- Form **Ajukan Potongan Lain** kini juga memuat karyawan bergaji mingguan (driver, kenek); cicilannya dipotong di slip mingguan.
- Pemeriksaan Terima Uang tidak bisa dibatalkan selama kurang serahnya sudah jadi Potongan Lain (menunggu / berjalan) atau sudah dicatat diganti tunai / tidak dipotong. Batalkan tindak lanjutnya dulu.
- Berat per satuan kini **satu sumber di Master Produk kasir**: Laporan Bongkaran dan layar Berat per Satuan membaca dari kasir, dan berat yang diisi/diubah di HRIS disimpan ke kasir (riwayat perubahan tetap di HRIS).
- Jumlah barang dari daftar produk kasir wajib bilangan bulat (PO kasir memakai jumlah bulat). Barang lain tetap diisi kg.
- Koreksi atau pembatalan laporan ikut memperbarui/membatalkan Draft PO selama masih Draft; bila PO sudah disetujui kantor, PO diberi tanda "Bongkaran berubah, periksa".
- Tombol "Sudah diisi" bensin tanpa nominal dihapus; diganti Isi nominal oleh Finance.
- Cara bayar yang sudah diperiksa di Terima Uang tidak bisa dikoreksi lagi (truk maupun antar sendiri). Batalkan pemeriksaannya dulu: alasan wajib; pemeriksanya sendiri dalam 7 hari, Pemilik / GM kapan saja. Pemeriksaan yang dibatalkan tetap tersimpan.
- Halaman Antar Sendiri tidak lagi memuat daftar perjalanan cabang; gantinya tombol **Buka layar kantor**. Pemberitahuan kiriman Gagal kini membuka tab Gagal perlu keputusan.
- **Bonus ongkir** di Persetujuan Bonus › Ongkir diberi tanda **⚠ foto antar belum lengkap** bila nota kurir cabangnya belum sampai Foto 3 sampai pukul 23.59 hari berikutnya. Hanya tanda: nominal bonus tidak berubah, dan bonus tetap bisa dibatalkan dengan alasan seperti biasa.
- Nota yang masih **menunggu batal** di kasir tidak lagi menghalangi driver menekan **Terkirim**; tandanya tetap tampil sebagai peringatan. Nota yang sudah **dibatalkan** tetap ditolak sampai kunjungannya dilepas.
- **Lapor masalah › Retur** sekarang wajib mengisi barang yang dibawa pulang: nama barang, jumlah, dan satuan (bisa beberapa baris). Bila surat jalan toko itu berasal dari lebih dari satu cabang, driver memilih barang retur milik cabang mana. Rincian ini tampil di Laporan Toko, rincian trip, dan Barang Kembali.
- Trip tidak lagi menutup otomatis kunjungan yang belum diproses saat Sampai Garasi. Sekarang trip harus Menuju Garasi dulu, atau lewat Selesai lebih awal. Tutup atas nama driver oleh kantor tetap menjadikan sisanya Kirim Besok.
- Trip yang ditutup (Sampai Garasi atau ditutup kantor) sebelum kunjungannya diproses mengembalikan surat jalannya ke **Menunggu dikirim** bertanda tertunda. Batal trip Draft juga mengembalikan semua surat jalannya. (Tombol Terkirim / Kirim Besok / Gagal di HP driver menyusul di LT1b-2.)
- Uji Banding mencocokkan orang lewat Kode lama, sehingga beda ejaan nama di berkas slip lama tidak lagi membuat muatan gagal.
- Saldo awal Dana Disiplin dan Dana Tidak Hadir kini tercatat sebagai bawaan sistem lama bertanggal hari pindah.
- **Ganti slip utama**: bila jabatan seseorang berganti dari bulanan ke mingguan (atau sebaliknya), cicilan kasbon yang belum dipotong dipasang ulang otomatis ke slip barunya, banyak dan nominalnya tetap, mulai slip pertama sesudah tanggal pindah. Sisa potongan yang dibawa ikut ke slip baru.
- Cicilan yang sebelumnya berstatus **Menunggu slip mingguan** kini otomatis dipasang ke slip mingguan.
- **Betulkan salah ketik** tarif kini hanya ditolak bila ritasenya sudah masuk slip yang **Dibayar**; bila slipnya baru ditutup, selisihnya masuk slip berikutnya.
- Upah Ritase, Ritase, dan Trip Saya mengikuti hari awal minggu dari pengaturan.
- Trip tidak bisa **Berangkat**, supplier tidak bisa ditambahkan, dan ritase tangan tidak bisa dicatat bila pasangan mobil dan rutenya belum punya tarif pada tanggal itu.
- Mantan karyawan dalam akses terbatas tidak bisa masuk kasir/backoffice: tautan backoffice-nya dicabut otomatis saat dinonaktifkan. Bila diaktifkan lagi, tautan backoffice dibuat ulang lewat Akun & Tautan.
- Koreksi minus sesudah slip terakhir orang yang berhenti (yang sudah Dibayar) kini menjadi **Piutang Lain** asal koreksi, bukan diabaikan. Koreksi plus tetap dibayar di luar slip.
- Langkah Periksa di Tutup Slip menyebut jumlah keberatan slip yang masih menunggu.
- Pemberitahuan slip ditutup, gaji dibayar, pembayaran dibatalkan, dan slip dibetulkan kini langsung membuka Slip Saya.
- Pembayaran transfer menyimpan 4 angka terakhir rekening saat dibayar, supaya tidak berubah bila rekening diganti kemudian.
- Piutang Lain menampilkan jumlah yang sudah dipotong bayar di luar slip dan sisanya; piutang yang habis dipotong berstatus **Lunas**.
- Bonus yang dibayar di luar slip berstatus **Dibayar di luar slip**. Slip terakhir tidak bisa dibuka kembali selama ada pembayaran di luar slip untuk orang itu.
- Slip yang sudah Dibayar tidak bisa dibuka kembali sebelum pembayarannya dibatalkan.
- Tab Potongan kini menghitung pendapatan termasuk bonus dan mengambil sisa potongan dari slip sebelumnya lebih dulu. Peniadaan, pembatalan, dan perubahan yang sudah masuk slip tertutup ditolak; yang disahkan sesudahnya masuk slip berikutnya.
- Izin duka ikut dihitung bersama izin dan sakit tanpa surat, seperti di HRIS lama.
- Pembagi gaji harian kini diatur di layar Potongan & Lembur, tidak lagi di Pengaturan umum.
- Koreksi absen dan pencabutan penjelasan yang membuat jam lembur di bawah jam yang sudah disahkan kini ditolak sampai pengesahannya dicabut.
- Izin, sakit, atau cuti yang ditolak atau dicabut sesudah tanggalnya lewat kini menjadi alpha dengan batas menjelaskan 3 hari dari saat itu. Koreksi HR yang mengisi hari itu melepas kartunya dari Perlu Dijelaskan.
- **Foto Absen Hari Ini** kini bisa memilih tanggal sampai sepanjang masa simpan foto.
- **Apa yang baru: terbaru di atas.** Bagian "Sedang diuji" kini dipecah per update, masing-masing bertanggal dan berjam tayang, dengan update terbaru paling atas.
- Bilah bawah HP kini berisi Beranda, Pemberitahuan, dan Pengajuan Saya; Profil saya pindah ke dalam Menu.
- **Alasan lebih jelas.** Semua isian alasan (lepas tautan, nonaktifkan, cabut izin, batalkan catatan, ubah pengaturan) paling sedikit 15 huruf.
- **Masa training dari Pengaturan.** Antrean Promosi Training memakai masa training dari Pengaturan; mengubahnya tidak menggeser orang yang sudah genap sebelum tanggal berlakunya.

### Fixed
- Tab **Dalam perjalanan** di Surat Jalan sekarang benar-benar menampilkan surat jalan yang sedang di trip. Sebelumnya tab itu menampilkan isi Menunggu dikirim.
- Karyawan bawaan sistem lama berjabatan **Helper** di Team Gudang kini masuk sebagai **Kenek**, bukan "Belum ditentukan".
- Kotak isian dan konfirmasi tidak lagi tertutup saat tidak sengaja mengeklik di luar kotak, sehingga isian tidak hilang. Kotak ditutup lewat tombol **×** di pojok kanan atas, tombol Batal, atau tombol Esc.
- Tombol **Ajukan keberatan** di tab Potongan Pendapatan Saya tidak pernah muncul; kini tampil untuk minus kas catat tangan dan Potongan Lain selama masa keberatannya.
- Orang yang sudah melewati tanggal berhentinya kini tetap muncul di periode slip terakhirnya, sehingga slip itu bisa ditutup.
- **Pemeriksaan otomatis absen** kini berjalan benar di jam berapa pun. Hanya pemeriksaan internal; tampilan dan cara absen tidak berubah.
- **Menu Jam Kerja Cabang** tidak lagi muncul dua kali di menu Pengaturan.
- **Menu samping tidak ikut tergulir.** Di layar lebar, menu samping dan header diam; hanya isi halaman yang digulir.
