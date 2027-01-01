<!-- markdownlint-disable MD013 MD024 -->

# Changelog

## [1.107.183] - 2027-01-01

### Changed
- **Letak tonase di nota**: berat barang (TONASE) pindah ke kiri, total uang tetap di kanan, supaya berat tidak terbaca sebagai uang. Berlaku untuk Nota dan Surat Jalan di semua printer dan gambar nota.

## [1.107.182] - 2026-12-30

### Added
- **Batalkan pembayaran Hutang Supplier yang salah catat** (Owner/GM). Buka Hutang Supplier › Riwayat, tekan **Batalkan** di pembayaran yang salah, lalu isi alasannya. Sisa tagihan kembali, uang tidak lagi tercatat keluar dari Tempat Uang itu, dan pembayaran dari Saldo Supplier kembali menjadi saldo. Catatannya tidak dihapus, hanya dicoret bertanda **Dibatalkan**. Pembayaran di bulan yang sudah dikunci di web Finance dan potongan retur tidak bisa dibatalkan dari sini.

### Changed
- Panduan layar kerja Hutang Supplier diperbarui dengan langkah membatalkan pembayaran.

## [1.107.181] - 2026-12-30

### Fixed
- **Batas persetujuan Owner Rp5 juta sekarang juga berlaku untuk PO dengan harga menyusul.** Dulu barang yang harganya kosong dihitung Rp0, jadi PO bernilai besar bisa disetujui GM. Sekarang nilainya diperkirakan dari modal terakhir di cabang itu; bila totalnya Rp5 juta ke atas, hanya Owner yang bisa menyetujui.
  - Barang yang belum punya harga maupun modal terakhir: isi harganya dulu, atau Owner yang menyetujui.
  - Harga beli tetap boleh dikosongkan saat membuat PO.

## [1.107.180] - 2026-12-29

### Changed
- **PO dari Laporan Bongkaran wajib diisi Harga Beli sebelum disetujui.** Dulu PO tanpa harga terbaca Rp0, sehingga bisa disetujui tanpa Owner walau nilainya Rp5 juta ke atas. Sekarang sistem menyebut barang yang harganya masih kosong. PO biasa tidak berubah.
- Angka di menu **Purchase Orders** ikut menghitung Draft dari bongkaran yang menunggu diperiksa. Panduan Laporan Bongkaran di HRIS ikut diperbarui.

## [1.107.178] - 2026-12-23

### Changed
- Nilai & Stok Produk › Ringkasan Stok per Produk › Stok per Cabang: rincian barang masuk kini menampilkan **modal per satuan besar** (misalnya per sak) dengan modal per pcs di bawahnya, dan **nama supplier** untuk barang dari pembelian.
- Koreksi modal (tombol pensil) kini bertuliskan **Modal baru per pcs**, dan harga per satuan besarnya langsung terlihat saat angka diketik supaya salah ketik cepat ketahuan.

## [1.107.177] - 2026-12-23

### Changed
- Nilai & Stok Produk › Ringkasan Stok per Produk › Ringkasan Mutasi dibuat lebih mudah dibaca: cukup **Stok awal, Masuk, Keluar, dan Sisa** per cabang, ditulis dalam satuan besar (misalnya "2 sak 15 pcs") dengan pcs di bawahnya. Cabang yang stoknya minus diberi peringatan merah dan tombol **Lihat penyebabnya**.
- Klik nama cabang membuka **Riwayat stok**: kotak "Kenapa sisanya …?" menjelaskan stok awal sampai sisa, kejadian terbaru ada di atas, dan jumlah serta sisa selalu terlihat. Tanggalnya bisa diubah langsung di jendela itu.
- Setiap kejadian ditulis sebagai kalimat, misalnya "Retur dari Toko Markas", lengkap dengan alasan, siapa yang mengajukan, dan siapa yang menyetujui. Stok opname menampilkan catatan sistem, hasil hitung, dan alasannya.
- Inventori › Mutasi Stok: kolom Pelanggan / Tujuan ikut terisi untuk retur antar cabang dan retur ke supplier.
- Ringkasan Stok per Produk › Stok per Cabang ikut dibuat mudah dibaca: **Sisa sekarang** dan **Nilai modal** per cabang dalam satuan besar, dengan total semua cabang. Sisa kini sama dengan stok sistem dan Ringkasan Mutasi. Tulisan "Defisit … write-off" diganti catatan singkat, dan klik cabang menampilkan asal, jumlah, serta modal tiap barang masuk.

## [1.107.176] - 2026-12-22

### Added
- **Hotel Kucing di kasir.** Tab Hotel di POS › Grooming sekarang bisa dipakai untuk menerima, mencatat, dan membayar kucing yang menginap.
  - Terima Kucing mencatat pemilik, kucing, rencana keluar, kondisi, makanan, dan permintaan grooming, lalu mencetak bukti titip dan kartu kandang. Tidak perlu shift terbuka.
  - Sedang Menginap menampilkan jumlah hari dan perkiraan biaya. Kucing yang belum dijemput sesudah rencana keluar bertanda merah.
  - Keluar & Bayar menghitung hari sendiri: per malam, paling sedikit 1 hari. Beberapa kucing milik satu orang bisa satu nota, bersama grooming dan belanjaan.
  - Bila notanya dibatalkan, kucing bertanda "Perlu nota ulang" dan jumlah harinya tidak bertambah.
  - Tombol Panduan di tab Hotel menjelaskan langkahnya.
- **Jenis produk "Jasa Penitipan (tanpa stok)".** Owner/GM bisa memilihnya di Back Office › Data Produk untuk layanan menginap lain.
- **Riwayat Hotel Kucing di Back Office.** Menu baru di Laporan untuk Owner, GM, dan Manager.
  - Pendapatan Hotel menampilkan jumlah kucing, hari, dan uang per cabang dan jasa menurut tanggal nota, sesudah diskon dan retur. Nomor nota bisa diklik.
  - Sedang Menginap menampilkan kucing yang ada di toko sekarang, termasuk yang lewat jadwal dan yang perlu nota ulang.
  - Dibatalkan menampilkan catatan yang batal beserta alasannya.
  - Panduan halaman ini dan Panduan tab Hotel di kasir ikut diperbarui.

### Changed
- **Hotel Cat sekarang jasa dan hanya dijual dari tab Hotel.** Hotel Cat tidak tampil lagi di tab Kasir, dan menjualnya tidak lagi membuat stok minus atau utang stok.
  - Karena jasa, Hotel Cat tidak bisa dijual lewat Bulk Sale dan tidak tampil di portal pesanan.
  - Stok minus dan utang stok lama Hotel Cat tidak diubah.

## [1.107.175] - 2026-12-18

### Added
- Setoran: tab baru **Ringkasan Uang Driver**, terpisah dari tab Uang Driver (tab Uang Driver tetap hanya untuk menerima uang). Ditulis dengan bahasa sederhana: satu angka besar uang yang sudah diserahkan driver, garis berwarna yang membaginya ke 3 tempat (masuk Tempat Uang Finance dengan namanya, misalnya Brankas Tunai Kantor; diserahkan ke laci kasir toko; transfer), dan berapa yang **otomatis dipakai melunasi utang barang toko** serta yang tetap di kas. Dijelaskan bahwa uang itu uang pelanggan untuk nota penjualan toko kita (dibawa driver), bukan uang yang diserahkan toko ke driver. Ada tombol Minggu Ini / Bulan Ini / Bulan Lalu, tanggal sendiri, dan pilihan driver.
- Di tab itu: tabel **Per driver** yang bisa dibuka untuk melihat uangnya dari toko pelanggan mana saja, dikirim kapan, **nota dari Gudang atau cabang mana**, nota apa saja, ke mana uangnya, dan kolom **Dipakai untuk**: bila nota cabang dan uangnya masuk brankas, tertulis utang barang cabang itu ke Gudang yang dilunasi (nomor IBT, tanggal kiriman, jumlah); bila nota Gudang, uangnya tetap di brankas. Ada juga daftar **Tiap penerimaan uang (nomor UD)** dengan kalimat "Rp … uang penjualan Toko Raja dipakai melunasi 2 utang barang Toko Raja ke Gudang".

### Changed
- Hutang Piutang Internal: pembayaran utang otomatis yang berasal dari uang driver tertulis **Dari uang driver** (pembatalannya "Batal: dari uang driver") di riwayat pembayaran, supaya bisa dibedakan dari setoran kasir.
- Panduan baru untuk tab Ringkasan Uang Driver; Panduan tab Uang Driver menunjuk ke tab baru itu.

## [1.107.174] - 2026-12-17

### Changed
- PO Internal di POS Kasir: pesan gagal sekarang tampil di jendela yang baru tertutup setelah ditekan "Saya mengerti". Dulu pesannya hilang sendiri dalam beberapa detik.
- PO Internal dan Transfer Masuk: bila ditolak karena akun terdaftar di cabang lain, pesannya menyebut cabang tujuan, cabang akun, alasannya, dan siapa yang bisa membantu. Panduan PO Internal ikut diperbarui.

## [1.107.173] - 2026-12-16

### Added
- Uang Driver (Back Office › Shift › Setoran › tab Uang Driver): baris Filter untuk mencari nama toko, nomor nota, nomor trip, atau nomor penerimaan, ditambah pilihan driver, tanggal, cara bayar, pengantar (truk / antar sendiri), dan Hanya yang merah. Isi tanggal untuk melihat penerimaan yang lebih lama dari 30 hari. Panduan tab Uang Driver ikut diperbarui.
- Riwayat Transaksi (Back Office › Transaksi): filter Tier Retail, Reseller, dan Grosir yang bisa dipilih beberapa sekaligus, dengan pilihan Tanpa campuran untuk nota yang semua barangnya memakai tier itu.
- Riwayat Transaksi: tombol Panduan.

### Fixed
- Riwayat Transaksi: kolom Tier tidak lagi menghitung barang yang sudah dihapus lewat koreksi nota.

## [1.107.172] - 2026-12-16

### Added
- Pelunasan piutang (POS Kasir › Piutang, Bayar & Ambil grooming, Laporan Piutang, halaman Pelanggan): bila driver sudah mencatat menerima uang nota itu, muncul pertanyaan "Uang ini dari siapa?" dengan jawaban Dari konsumen langsung atau Dari driver. Pelunasan tetap tersimpan; jawaban Dari driver menutup catatan driver supaya uangnya tidak ditagih dua kali.
- Uang Driver (Back Office › Shift › Setoran › tab Uang Driver): pembayaran di kasir/BO untuk nota yang dicatat driver tampil di bawah notanya. Finance memilih Uang yang sama atau Uang lain sebelum menerima nota itu.
- Uang Driver: tombol Catatan driver salah (ternyata transfer, katanya transfer tetapi uangnya belum ada, atau ternyata tunai), dengan alasan wajib.
- Uang Driver: tombol Untuk nota lama, memakai uang tunai yang dicatat di nota baru untuk membayar nota lama toko itu; sisanya menjadi Deposit Pelanggan.
- Uang Driver: daftar Catatan driver yang ditutup / dikoreksi 30 hari terakhir, bisa dibatalkan dengan alasan. Panduan tab Uang Driver ikut diperbarui.
- Tombol Panduan di layar pelunasan piutang: POS Kasir › Piutang, Laporan Piutang, dan halaman Pelanggan.
- Uang Driver (Back Office › Shift › Setoran › tab Uang Driver): tunai driver bisa diserahkan ke toko/cabang pemilik nota. Piutang nota langsung dibayar, dan uangnya baru masuk hitungan laci saat kasir menekan Terima di POS Kasir › Shift.
- POS Kasir › Shift dan Settlement: kotak "Uang driver dari Finance". Shift tidak bisa ditutup sebelum tiap uang diterima atau dilaporkan (Belum terima / Jumlah tidak cocok, laporan wajib diisi). Laporan kasir tampil di tab Uang Driver. Ada Panduan di kotaknya.
- Uang Driver (Back Office › Shift › Setoran › tab Uang Driver): bagian "Titipan toko untuk nota lama". Finance menerima uang yang dititip toko ke driver; uangnya membayar nota tertua dulu, sisanya menjadi Deposit Pelanggan. Uang yang kurang tercatat sebagai kurang serah driver.
- Uang Driver: tombol Titipan salah catat, dengan alasan wajib, bila toko ternyata tidak menitip uang.
- Layar pelunasan piutang (POS Kasir › Piutang, Laporan Piutang, halaman Pelanggan): peringatan bila toko itu menitip uang lewat driver dan Finance belum menerimanya. Panduan layar pelunasan dan tab Uang Driver ikut diperbarui.

### Changed
- Pelunasan di kasir yang dibatalkan otomatis membuka lagi catatan driver yang ditutupnya.
- Uang Driver: tunai diterima per nota, bukan satu trip sekaligus. Tiap nota boleh beda tujuan uang; beberapa nota dengan tujuan sama bisa dicentang bersama. Bila toko menitip satu uang untuk beberapa nota, pembagiannya bisa diubah dan sisa nota tetap menjadi piutang (dicicil). Panduan tab Uang Driver ikut diperbarui.
- Titipan toko tidak lagi diperiksa di HRIS lalu dicatat ulang sebagai Isi Deposit di kasir; cukup diterima satu kali di Uang Driver.

### Fixed
- Shift yang ditutup sistem jam 23.59: Kas Harus Ada kini ikut menghitung pelunasan piutang tunai serta isi dan pengembalian Deposit Pelanggan tunai, sama seperti tutup shift biasa. Dulu uang itu tidak dihitung, sehingga angka di Setoran terlalu kecil. Shift lama tidak berubah. Panduan Belum Disetor dan Terima Setoran ikut diperbarui.

### Removed
- Pintu lama tutup paksa shift secara manual. Tutup paksa hanya dilakukan sistem jam 23.59.

## [1.107.171] - 2026-12-14

### Changed
- **Setoran › Uang Driver: batalkan satu nota saja.** Di daftar Sudah diterima, tiap toko dalam penerimaan tunai punya tombol **Batalkan nota ini** (Owner/GM, alasan wajib). Nota toko lain tetap lunas dan pindah ke nomor UD pengganti dengan tanggal, Tempat Uang, dan kurang serah yang sama; nota yang dibatalkan kembali ke Belum diterima untuk dibetulkan dan diterima lagi sendiri. Nota yang dibayar sekaligus oleh satu toko batal bersama. Tombol **Batalkan semua** tetap ada. Panduan Uang Driver ikut diperbarui.

### Fixed
- Uang Driver: trip yang uangnya sudah diterima lebih dari 30 hari lalu tidak lagi muncul kembali di Belum diterima.

## [1.107.170] - 2026-12-14

### Added
- **Manajemen Harga: salin harga jual satu produk ke cabang lain.** Tombol **ke cabang lain** di bawah nama produk menampilkan harga lama → harga baru per cabang dan satuan. Centang cabang yang ingin disamakan, lalu klik Salin. Hanya produk itu yang berubah; modal tidak ikut disalin. Baris yang harga barunya di bawah modal cabang tujuan diberi tanda.

### Fixed
- **Salin dari Cabang Lain kini tercatat di Riwayat perubahan harga.** Sebelumnya harga semua produk bisa berubah lewat tombol ini tanpa jejak harga lamanya. Jumlah yang ditampilkan setelah menyalin sekarang adalah jumlah harga yang benar-benar berubah.

## [1.107.169] - 2026-12-14

### Changed
- **Bensin mobil dicatat satu pintu di Logistik › Mobil › Bensin & Mobil.** Kategori **Bensin** di Keuangan › Pendapatan & Pengeluaran ditutup untuk catatan baru supaya biayanya tidak tercatat dua kali. Catatan lama tidak berubah, dan **Bensin motor** dari Pengeluaran Kasir tetap seperti biasa.
- **Finance › Dana Perusahaan dan Uang Masuk & Keluar**: bensin mobil yang dicatat di Logistik kini mengurangi saldo tempat uang yang dipilih di "Dibayar dari" dan tampil sebagai baris **Bensin mobil**. Bensin lama tanpa "Dibayar dari" tetap di "Belum jelas masuk ke uang mana". Panduan Dana Perusahaan, Uang Masuk & Keluar, dan Untung / Rugi ikut diperbarui.

## [1.107.168] - 2026-12-14

### Added
- **Barang sudah dibawa, driver lupa**: di POS Kasir › PO Internal, Kepala Toko, GM, atau Owner bisa menandai barang sudah dibawa dengan menulis alasan. Di Back Office › PO Internal, tombol kirim untuk pesanan truk juga meminta alasan. Keduanya tercatat di Audit Log.
- Panduan Siapkan Kiriman dan Trip Saya di HRIS ikut diperbarui.

### Changed
- **PO Internal yang dikirim truk Gudang mengikuti driver**: kasir cukup memilih Dikirim truk Gudang. Status berubah sendiri menjadi Dalam Pengiriman saat driver mengambil barang. Ambil sendiri tetap memakai tombol Konfirmasi Pengiriman.

## [1.107.167] - 2026-12-13

### Added
- Akun kasir ikut dikunci saat absen HRIS dikunci karena tidak masuk 7 hari kerja berturut-turut: login POS Kasir dan Back Office (password maupun PIN) ditolak dengan tulisan "Akun kasir Anda dikunci sementara …", dan kasir yang sedang login dikeluarkan ke halaman login dengan penjelasan yang sama. Kunci terbuka sendiri begitu Pemilik/GM membuka kunci absen di HRIS › Data Karyawan. Akun Pemilik tidak pernah dikunci.

## [1.107.166] - 2026-12-12

### Changed
- POS Settlement: shift tidak bisa ditutup selama di toko masih ada grooming yang belum selesai (kucing dikerjakan, grooming ditahan, atau antar-jemput diproses), kecuali tiap grooming dijelaskan: "Diteruskan ke shift berikutnya" (hanya sampai 1 jam sebelum toko tutup menurut jadwal shift HRIS) atau alasan lain yang ditulis. Penjelasan tersimpan di catatan settlement. Halaman Shift menampilkan pengingat grooming yang belum selesai. POS belum punya tombol Panduan, jadi tidak ada Panduan yang diperbarui.
- Kasir: ongkos kirim "Diantar kurir cabang" tidak lagi meminta memilih pengantar (langkah Pengiriman, layar Bayar, dan Delivery antar-jemput di tab Grooming). Tertulis "pengantar klaim bonus di HRIS": siapa pun karyawan cabang boleh mengantar, dan yang benar-benar mengantar dicatat di HRIS › Logistik › Antar Sendiri.
- Laporan Ongkir (Back Office dan POS › Ongkir): kolom Pengantar diambil dari HRIS (karyawan yang memotret Terkirim); nota lama tetap memakai pilihan kasir; yang belum diantar tertulis "Belum diantar".
- Karcis grooming: baris Delivery menulis "antar-jemput" tanpa nama pengantar.

- Kasir › Grooming: pilihan groomer diambil dari HRIS (karyawan ber-Izin Groomer, dari cabang mana pun), tidak lagi dari daftar di Back Office. Nama lama tanpa data karyawan tidak tampil lagi sebagai pilihan; riwayat grooming lama tetap utuh.
- Pengaturan › Groomer: hanya menampilkan daftar groomer dari HRIS (nama + cabang) dan pengaturan gratis ongkir; menambah/mengubah groomer dilakukan di HRIS › Data Karyawan.

### Removed
- Daftar pengantar di Pengaturan › Groomer & Pengantar (menu sekarang bernama "Groomer", hanya untuk groomer).

## [1.107.165] - 2026-12-12

### Changed
- **Riwayat Pelunasan: nomor Nota Asal dibuka sebagai jendela, bukan tab baru.** Klik nomor nota sekarang memunculkan jendela isi nota di atas halaman Riwayat Pelunasan; tutup jendelanya untuk kembali ke daftar (filter tidak hilang). Jendela ini hanya untuk melihat: tombol Ubah/Pilih cara kirim tidak ditampilkan, tombol cetak/unduh tetap ada. Halaman ini belum punya Panduan, jadi tidak ada Panduan yang diperbarui.

## [1.107.164] - 2026-12-12

### Changed
- **Nama pengguna kasir ikut nama karyawan di HRIS.** Bila nama karyawan diganti di HRIS (pengajuan Ubah data diri disetujui HR, atau HR mengganti langsung), nama yang tampil di kasir ikut berganti otomatis. Username login, role, dan cabang tidak berubah.

## [1.107.163] - 2026-12-11

### Added
- Setoran: tab baru **Uang Driver** — uang tunai dan transfer dari toko yang dibawa driver truk dan pengantar antar sendiri, per trip dan per nota, lengkap dengan pembawa uang, foto bukti transfer, dan umur hari. Trip yang belum Selesai tampil terkunci.
- Uang Driver: tombol **Terima tunai** untuk trip truk yang sudah Selesai. Finance memilih Tempat Uang yang dipegang Finance dan mengetik uang yang benar-benar diterima; piutang nota toko langsung lunas, uang masuk saldo Tempat Uang, dan seperti setoran cabang pemilik nota uangnya otomatis membayar utang antar cabang. Uang yang kurang tercatat sebagai kurang serah atas nama driver (gaji tidak dipotong otomatis). Nota yang ternyata sudah dilunasi di kasir membuat tunai trip ditahan sampai dicocokkan, supaya tidak tercatat dua kali.
- Uang Driver: bagian **Sudah diterima** (30 hari) dan tombol **Batalkan** beralasan untuk Owner/GM — piutang terbuka lagi, uang dan pelunasan otomatis dibalik.
- Uang Driver: tombol **Terima transfer** per toko (truk dan antar sendiri) sesudah dicocokkan dengan mutasi bank. Finance memilih rekening penerima (metode bayar yang ditautkan di cabang nota) dan mengetik uang yang masuk; piutang nota lunas sebesar itu, sisanya tetap piutang toko (bukan tanggungan driver). Transfernya lalu dicek rekeningnya di tab Non-tunai seperti pelunasan transfer lain.
- Tunai antar sendiri tetap lewat laci kasir cabang dan Setoran shift; di tab Uang Driver hanya ditampilkan.
- Uang Driver: **tanggal mulai** yang diisi Owner/GM (beralasan, tercatat di Log Aktivitas). Uang yang dicatat driver sebelum tanggal itu tidak tampil dan tidak bisa diterima di tab ini — tetap diurus di kasir — supaya trip lama yang sudah dilunasi di kasir tidak menumpuk sebagai Ditahan.
- Panduan tab Uang Driver ikut ditambahkan.

### Changed
- Finance: Saldo Tempat Uang & Arus Uang membaca baris baru **Uang driver**; Utang Antar Cabang dan Setoran vs Untung membaca pelunasan otomatis dari Uang Driver, dan kurang serah driver masuk baris selisih.
- Pelunasan piutang yang berasal dari Uang Driver tidak bisa dibatalkan satu per satu dari halaman pelanggan; batalkan lewat Setoran › Uang Driver.
- Uang Driver: kurang serah tunai otomatis muncul di HRIS › Logistik › Kurang Serah Uang Driver untuk ditindaklanjuti. Penerimaan yang kurang serahnya sudah ditindaklanjuti di HRIS tidak bisa dibatalkan sebelum tindak lanjut itu dibatalkan. Panduan Uang Driver ikut diperbarui.

## [1.107.162] - 2026-12-11

### Changed
- Bulk Sale: nota PO Internal sekarang ditanya cara kirim di jendela Tinjau, sama persis dengan nota konsumen luar (Ambil sendiri / Dikirim truk Gudang). Pilihannya disimpan di PO Internal, jadi saat Kirim PO Internal (POS maupun Back Office) cara kirim tinggal ditampilkan, tidak ditanya lagi.
- Pilihan cara kirim PO Internal di layar Kirim dan "Ubah cara kirim" disamakan menjadi Ambil sendiri / Dikirim truk Gudang. "Kirim sendiri" tidak bisa dipilih lagi; PO Internal lama yang sudah bertanda Kirim sendiri tetap tampil apa adanya.
- Halaman Bulk Sale dan PO Internal belum punya tombol Panduan, jadi tidak ada Panduan yang diperbarui.

## [1.107.161] - 2026-12-09

### Added
- **Cocokkan Hutang Supplier dengan rekap dari supplier.** Di layar kerja Hutang Supplier (satu supplier × satu cabang), Owner/GM bisa mengisi tanggal rekap dan sisa hutang menurut supplier; sistem menghitung sisa hutang pada tanggal itu dan menampilkan selisihnya. Hasil disimpan sebagai **Cocok** atau **Selisih Rp …** (catatan wajib bila selisih), lengkap dengan riwayat dan tombol **Batalkan** beralasan.
  - Tidak wajib: centang nota yang ada di rekap supplier, dan isi No. Faktur supplier yang masih kosong (tersimpan ke PO; yang sudah ada tidak ditimpa).
  - Daftar Hutang Supplier menampilkan tanda Cocok / Selisih / Belum dicocokkan per cabang.
  - Fitur ini tidak mengubah hutang maupun pembayaran. Saklar **Matikan/Nyalakan** (Owner/GM) menyembunyikan fitur tanpa menghapus catatan.
  - Panduan Hutang Supplier (daftar & layar kerja) ikut diperbarui.
  - Hak baru `payable.reconcile` (Owner, GM) — perlu keluar lalu masuk lagi sesudah rilis agar tombol muncul.

## [1.107.160] - 2026-12-09

### Added
- Menu baru **Laporan › Posisi Akhir Bulan** (Owner/GM). Tiap tanggal 1 pukul 00.05 WIB sistem otomatis menyalin stok semua cabang (jumlah dan nilai modal per produk) serta piutang konsumen, hutang supplier, titipan pelanggan, saldo lebih di supplier, aset, dan barang di jalan antar cabang, sebagai posisi per tanggal terakhir bulan lalu. Catatan pertama: posisi 31 Desember 2026. Ada tombol **Catat Posisi Sekarang** (alasan wajib) untuk patokan tambahan. Jumlah stok ditulis dalam satuan besar (mis. 66 BAL 50 PCS). Tombol **Lihat Posisi Saat Ini** menampilkan keadaan detik ini tanpa menyimpan. Catatan tidak bisa diubah atau dihapus; catatan manual yang salah bisa **Dibatalkan** dengan alasan (tetap terlihat, dicoret). Di Rincian terlihat juga **asal stok**: ringkasan **Nilai stok per supplier** (plus kiriman cabang dan tanpa asal) dan kolom Asal per produk: asal bernilai terbesar dengan garis warna (biru supplier, oranye kiriman cabang, abu-abu tanpa asal) dan keterangan "+N lainnya" bila sisa stok berasal dari beberapa asal; klik baris produk untuk melihat rincian per asal beserta persennya. Menu ini sudah dilengkapi Panduan.

## [1.107.159] - 2026-12-08

### Added
- Hutang Supplier › layar kerja supplier + cabang: kotak **Bayar Sekaligus**. Centang beberapa tagihan, isi uang yang dibayarkan, lalu simpan sekali. Uang dibagi mulai dari tagihan paling lama; bila uang kurang muncul jendela wajib pilih yang menyebut tagihan yang tetap menjadi hutang. Uang lebih dari sisa tagihan yang dicentang ditolak.
- Pilihan **Potong Saldo Supplier dulu**: saldo kelebihan retur dipakai lebih dulu ke tagihan paling lama, sisanya dibayar dengan uang. Satu tagihan bisa tercatat dua baris pembayaran (Saldo Supplier + uang).
- Panduan layar kerja Hutang Supplier diperbarui dengan langkah Bayar Sekaligus.

## [1.107.158] - 2026-12-08

### Added
- Hutang Supplier punya tampilan baru **Per supplier**: satu baris per supplier yang bisa dibuka/ditutup, di bawahnya satu baris per cabang (jumlah tagihan, tagihan tertua, lewat jatuh tempo, sisa hutang) dengan tombol **Buka**. Tampilan lama tetap ada sebagai **Per tagihan**.
- Layar kerja Hutang Supplier untuk satu supplier di satu cabang: semua tagihannya per tab (Belum Lunas, Terlambat, Menunggu Faktur, Lunas, Dihapus), saldo di supplier, dan tombol Catat Pembayaran / Riwayat / Bebaskan Hutang yang sama seperti sebelumnya.
- Tombol **Panduan** di halaman Hutang Supplier dan di layar kerjanya (Panduan baru).

## [1.107.157] - 2026-12-08

### Added
- **SO Bulanan: tombol Hitung kantor (disaksikan).** Di halaman SO Bulanan, kantor bisa mengisi angka fisik hasil hitungnya sendiri di toko, dengan minimal 1 saksi dan catatan. Begitu disimpan, barang langsung disetujui: stok dibetulkan ke angka kantor dan selisih kantor itulah yang menjadi dasar Selisih SO di HRIS (per penjaga atau dibagi rata, mengikuti pengaturan cabang). Hitungan penjaga (ke-1 dan ke-2) tetap tersimpan.
  - Boleh dipakai kapan saja selama barang belum disetujui, termasuk saat masih menunggu hitung ulang penjaga.
  - Daftar baru **Belum dihitung penjaga**: barang toko yang belum dihitung sama sekali bisa langsung dihitung kantor dari sini (menggantikan SO biasa).
  - Pilihan saksi diambil dari akun kasir cabang itu; penghitung barangnya otomatis tercentang; saksi lain boleh diketik.

## [1.107.156] - 2026-12-07

### Changed
- Satu aturan kotak wajib untuk semua aplikasi (Back Office, POS Kasir, Finance, Portal Pesan): bila tombol simpan ditekan padahal ada kotak wajib yang kosong, layar menggulir sendiri ke kotak itu, kursor masuk ke kotak, bingkainya merah (bila di dalam tabel, baris tabelnya juga merah), dan pesan muncul di dekat kotak. Tanda merah hilang sendiri setelah kotak diisi. Berlaku langsung untuk isian yang sudah bertanda wajib; layar lain menyusul bertahap.

## [1.107.155] - 2026-12-06

### Changed
- **Tinjauan Modal & Margin › Harga jual usulan:** usulan harga jual **Retail** sekarang dibulatkan ke atas ke **Rp 500** supaya kembalian di kasir mudah (contoh: 10.100 → 10.500, 10.600 → 11.000; 10.500 tetap). Jenis harga lain (Grosir, Reseller, Member) tetap dibulatkan ke Rp 100. Harga yang sudah tersimpan di Manajemen Harga tidak berubah.

## [1.107.154] - 2026-12-06

### Fixed
- Kasir yang punya **cabang tambahan** (bukan hanya cabang utama) sekarang muncul di daftar nama kasir saat **Mulai Shift** di POS cabang tambahan itu. Sebelumnya namanya hanya muncul di cabang utama, walaupun ia bisa login di cabang tambahan.
- Manager dengan cabang tambahan juga bisa menyetujui **ubah transaksi** dengan PIN di cabang tambahan tersebut.
- Akses kasir yang diberikan dari HRIS sekarang memakai **nama depan karyawan** sebagai username (contoh: "Naswa Fauziah" → `naswa`, diberi angka bila sudah dipakai), bukan kode karyawan, dan ikut mengisi email login `@hammielion.com`.

## [1.107.153] - 2026-12-06

### Fixed
- **Halaman Utang Stok kini bisa dibaca tanpa istilah teknis.** Judul, penjelasan, dan nama kolom memakai bahasa sehari-hari (tanpa "Oversell", "FIFO", "write-off"), dan menjelaskan bahwa utang lunas sendiri saat barang yang sama masuk.
  - Kolom jumlah sebelumnya terbalik (yang tampil "sisa / kurang" padahal judulnya "kurang / sisa"); sekarang ditulis "Belum tertutup", ditambah "dari N yang terjual lebih" bila sudah lunas sebagian.
  - Nomor nota atau nomor kiriman cabang bisa diklik untuk membuka dokumennya.
  - Label umur "N HARI — TINJAU" diganti "Sudah N hari. Cek apakah barangnya ada di rak."
  - Tombol tutup manual diganti tombol kecil "Barang hilang/rusak" dan jendelanya wajib dijawab (tidak tertutup bila klik di luar), dengan penjelasan sederhana.
  - Nama menu "Utang Stok (Oversell)" menjadi "Utang Stok".

## [1.107.152] - 2026-12-05

### Added
- **Buku Panduan: bab baru "Uang Shift Harian".** Kartu "Buka & Tutup Shift" yang dulu bertulisan "Segera hadir" sekarang bisa dibuka (menu Panduan di Back Office, tombol Panduan di POS). Isinya satu alur lengkap dari POS Buka Shift → Catat Expense → Settlement / Tutup Shift → Setor Tunai → Back Office Setoran (verifikasi) → Minus Kasir → HRIS Minus Kas → Finance Dana Perusahaan. Setiap langkah menyebut aplikasi dan menu, siapa yang mengerjakan, akibatnya, dan contoh tampilan bernomor. Ada juga bagian "Kalau ada masalah", termasuk Pengeluaran Susulan.
  - Tampilan saja. Tidak ada perubahan data, uang, atau stok.

## [1.107.151] - 2026-12-05

### Changed
- Kasir (Jual, Grooming, Pelunasan Piutang) hanya menampilkan metode bayar yang ditautkan ke rekening di toko itu (BO › Pengaturan › Tempat Uang). Tunai dan Piutang selalu tampil. Toko yang belum punya tautan sama sekali tetap melihat semua metode seperti dulu.
- POS › Setor Tunai: toko yang tujuan setorannya rekening tetap (Toko Raja & Toko Markas → BRI saepulloh) terkunci ke rekening itu. Toko lain bisa memilih semua rekening aktif kecuali rekening tetap toko lain. Server menolak rekening yang tidak boleh.

## [1.107.150] - 2026-12-05

### Added
- **Kembalikan Deposit (Owner/GM).** Di layar Pelunasan Piutang, kotak Saldo Deposit kini punya tombol **Kembalikan Deposit**: isi nominal (boleh sebagian, paling banyak sebesar saldo cabang itu), pilih dikembalikan **tunai** (mengurangi uang laci shift yang berjalan) atau **transfer/non-tunai** (dengan foto bukti opsional), dan alasan wajib. Riwayat deposit menampilkan baris "Dikembalikan ke pelanggan".
- **Batalkan pengembalian deposit** (Owner/GM, beralasan) bila uangnya ternyata tidak jadi dikembalikan atau salah catat. Saldo bertambah lagi dan langsung melunasi nota piutang terbuka pelanggan di cabang itu bila ada.
- **Deposit dipakai otomatis untuk nota Hutang.** Bila pelanggan punya saldo deposit di cabang itu, nota yang dibayar dengan metode **Hutang** langsung dibayar dari deposit lebih dulu; hanya kekurangannya yang jadi piutang. Berlaku juga untuk koreksi nota dan hutang manual di Master Data. Bila pelanggan bayar penuh tunai/non-tunai, deposit tidak tersentuh.
- **Tanda deposit di layar bayar kasir.** Saat pelanggan dipilih dan punya deposit, layar bayar menampilkan "Deposit pelanggan Rp …" beserta perkiraan yang akan terpakai dan sisanya.
- **Struk kasir** mencetak "Dibayar dari deposit" dan "Sisa deposit" (bila masih ada) di bawah Kembalian.
- **Isi Deposit dari kasir.** Menu Piutang kasir kini bernama "Piutang & Deposit Pelanggan": menampilkan saldo deposit, pencarian menemukan semua pelanggan (bukan hanya yang berpiutang), dan uang yang melebihi piutang otomatis masuk deposit. Hanya kasir yang bergabung di shift aktif.
- **Deposit Pelanggan (uang titipan per cabang).** Di layar Pelunasan Piutang pelanggan (Laporan Piutang › Buka) ada kotak **Saldo Deposit** dan tombol **"Isi Deposit"**. Uang yang diterima melunasi nota piutang pelanggan di cabang itu lebih dulu (nota tertua), sisanya masuk deposit. Keterangan tidak wajib.
- **Uang lebih jadi deposit.** Bila uang diterima lebih besar dari nota yang dicentang, muncul jendela konfirmasi: nota dicentang lunas, kelebihannya melunasi nota lain yang belum dicentang (tertua dulu), lalu sisanya masuk deposit.
- **Riwayat Deposit + Batalkan.** Layar pelunasan menampilkan riwayat isi deposit; Owner/GM bisa membatalkan isi deposit dengan alasan selama saldonya belum terpakai.
- **Kolom "Deposit"** di Laporan Piutang per pelanggan. Pelanggan yang punya deposit tetap muncul di daftar walau tidak punya piutang.
- **Laporan Piutang per pelanggan.** Daftar Laporan Piutang kini bawaannya satu baris per pelanggan per cabang: jumlah nota belum lunas, nota tertua, nilai yang lewat jatuh tempo, dan total sisa piutang. Tampilan lama per nota (beserta filter tanggal) tetap ada lewat tombol "Per nota".
- **Layar kerja pelunasan per pelanggan.** Tombol "Buka" membuka daftar nota belum lunas pelanggan itu di cabang itu. Karyawan mencentang nota yang dibayar, mengisi uang diterima, dan melihat hasilnya sebelum disimpan (uang dibagi mulai dari nota paling lama).
  - Bila uang kurang dari total nota yang dicentang, muncul jendela wajib pilih yang menyebut sisa yang tetap menjadi piutang (menggantung).
  - Bila uang lebih, kelebihannya masuk Deposit Pelanggan (lihat di bawah).
  - Karyawan cabang hanya bisa membuka dan melunasi nota cabangnya sendiri.
- **Putihkan sisa piutang (khusus Owner/GM).** Di layar Pelunasan Piutang pelanggan (Laporan Piutang › Buka), sisa nota yang tidak akan ditagih lagi bisa diputihkan jadi beban, dengan alasan wajib:
  - pilihan **"Simpan & putihkan sisanya"** di jendela "uang kurang" — uang dicatat sebagai pembayaran, sisa nota yang dicentang diputihkan;
  - tombol **"Putihkan nota dicentang"** tanpa uang masuk (mis. pelanggan pindah).
  - Nota yang diputihkan tertutup (tidak muncul lagi sebagai piutang, tidak ditagih kasir/driver).
- **Riwayat Pemutihan + Batalkan.** Layar pelunasan menampilkan riwayat pemutihan pelanggan di cabang itu; Owner/GM bisa membatalkan pemutihan dengan alasan, dan sisanya kembali menjadi piutang.
- **Kolom "Akumulasi Diputihkan"** di Laporan Piutang per pelanggan. Pelanggan yang semua notanya sudah diputihkan tetap bisa ditemukan lewat kotak Cari.
- **Web Finance › Laba Rugi: baris beban "Piutang diputihkan"** per cabang, menurut tanggal pemutihan. Pembatalan pemutihan mengurangi beban di bulan pembatalannya.

### Changed
- Uang pengembalian deposit ikut dihitung di laci kasir (baris "Kembali deposit" bernilai minus di rincian pelunasan shift, struk settlement, dan Riwayat Shift), perkiraan kas dashboard, verifikasi non-tunai, dan Finance (Setoran bebas vs laba: "Pengembalian deposit pelanggan").
- **Retur, pembatalan (void), dan koreksi nota** yang dibayar dari deposit mengembalikan bagian itu ke saldo deposit (bukan uang tunai). Saldo yang kembali langsung melunasi nota terbuka lain pelanggan di cabang itu, sehingga deposit dan piutang tidak pernah ada bersamaan. Membatalkan retur menarik lagi saldo itu sebatas saldo yang masih ada; kekurangannya kembali jadi tagihan.
- Riwayat deposit di layar Pelunasan Piutang menampilkan pemakaian (merah) dan pengembalian deposit; tabel nota menampilkan bagian "+ deposit".
- Uang Isi Deposit dihitung seperti pelunasan piutang: tunai masuk hitungan laci shift (tutup shift, struk settlement "Isi deposit", Riwayat Shift, selisih kasir, perkiraan kas di Dashboard), non-tunai masuk angka sistem Verifikasi Non-Tunai, dan web Finance (Setoran bebas vs laba, Dana belum cair).
- Retur barang atas nota yang sisanya sudah diputihkan memotong bagian yang diputihkan lebih dulu (beban berkurang); uang tunai hanya dikembalikan sebesar yang benar-benar pernah dibayar pelanggan. Membatalkan retur itu mengembalikan pemutihannya.
- Nota yang sisanya sudah diputihkan tidak bisa dibatalkan (void) atau dikoreksi sebelum pemutihannya dibatalkan Owner/GM.

## [1.107.149] - 2026-12-05

### Added
- Menu Shift › Setoran: tombol **Panduan** seperti di web Finance — langkah demi langkah dengan tampilan contoh bernomor, menjelaskan cara mengisi dan kaitannya ke menu lain (Dana Perusahaan, QRIS & Transfer Belum Masuk, Minus Kasir, Utang Antar Toko, Riwayat Shift). Ada di keempat tab (Menunggu Verifikasi, Non-tunai, Tunai belum disetor, Riwayat) serta di jendela Terima Setoran, Verifikasi setoran tunai, dan Verifikasi non-tunai. Selama Panduan terbuka, tombol Esc tidak menutup formulir di belakangnya.
- Riwayat Shift: kotak petunjuk bahwa verifikasi uang shift dilakukan di menu Shift › Setoran; kolom Setoran hanya menunjukkan status.

## [1.107.148] - 2026-12-05

### Fixed
- Layar bayar kasir: galat acak "Nilai gratis ongkir belum termuat" saat memilih kurir + Gratis ongkir (tombol bayar terkunci) tidak muncul lagi. Nilai gratis ongkir kini dimuat terpisah dari daftar kurir sehingga tidak terbuang bila daftar kurir selesai lebih dulu.

## [1.107.147] - 2026-12-05

### Added
- Web Finance: tombol **Panduan** di halaman Dana Perusahaan dan Riwayat masuk-keluar. Panduan dibuka langkah demi langkah (1 dari n) memakai tabel contoh yang mirip tampilan asli: bagian yang dijelaskan diberi bingkai dan nomor, lalu diterangkan artinya dengan bahasa sederhana dan dari menu Back Office/HRIS mana angkanya berasal.
- Web Finance: tombol **Panduan** (langkah bernomor dengan tampilan contoh, seperti di Dana Perusahaan) di halaman Untung / Rugi (15 langkah), QRIS & Transfer Belum Masuk (7 langkah), Uang Masuk & Keluar (8 langkah), Cek Uang Fisik (8 langkah), dan Kunci Bulan (6 langkah). Setiap langkah menyebut menu Back Office/HRIS asal angkanya.
- Web Finance › Utang Antar Toko: bagian baru **Ringkasan per bulan** — per toko yang berutang: sisa awal bulan + utang baru − dipotong otomatis dari setoran − dibayar manual − dipotong retur/saldo (− dihapuskan bila ada) = sisa akhir, ditambah satu kalimat ringkas ("Awal Desember semua toko berutang … jadi sisanya …"). Pilihan bulan dipindah ke atas halaman.
- Web Finance: tombol **Panduan** di halaman Utang Antar Toko (13 langkah) dan Kenapa Setoran Beda dengan Untung (12 langkah), memakai tampilan contoh bernomor seperti di Dana Perusahaan.
- Web Finance: halaman baru **Ringkasan** sebagai halaman pertama. Menjawab empat pertanyaan dalam satu layar: uang perusahaan ada berapa (tunai & rekening), untung berapa bulan ini (dan bulan lalu), uang yang belum di tangan (QRIS/transfer belum masuk, utang antar toko), dan daftar yang belum beres — tiap butir bisa diklik ke halaman tempat membereskannya.
- Kasir toko 2 laci: layar **Pilih Laci** saat masuk kasir — laci yang sudah terbuka bisa digabung (nama kasir di dalamnya ditampilkan), laci yang masih tertutup bisa dibuka dengan modal awal (saran modal dari serah terima laci yang sama). Nama laci tampil besar di kepala layar kasir dan tercetak di struk penjualan serta struk settlement.
- Peringatan (tidak memblokir) saat nota di Laci Retail memakai harga Reseller/Grosir.
- Pengaturan › Cabang › **Laci Kasir**: tiap cabang bisa diatur memakai 1 atau 2 laci kasir (bawaan Laci Retail & Laci Reseller), nama laci bisa diganti, dan dipilih laci tujuan uang dari Backoffice (pelunasan piutang & penjualan grosir). Jumlah laci hanya bisa diubah saat semua shift cabang itu sudah tutup.
- **Pengeluaran Susulan** di Riwayat Shift › detail shift yang sudah tutup: pengeluaran kasir yang lupa dicatat bisa diajukan (Owner, GM, Admin/Manager, Finance) lengkap dengan keterangan dan foto bukti. Setelah disetujui Owner/GM, kas sistem shift berkurang sehingga minus dihitung ulang — Laporan Minus Kasir dan HRIS Kurang Kas ikut menyesuaikan. Penolakan dan pembatalan wajib beralasan; pembatalan sesudah disetujui mengembalikan angka persis seperti semula. Hanya bisa selama slip gaji periode shift itu belum ditutup di HRIS.
- Pita kuning di atas Riwayat Shift menampilkan Pengeluaran Susulan yang menunggu keputusan Owner/GM.
- Menu Riwayat Shift kini juga tampil untuk Admin/Manager (cabang sendiri) supaya bisa mengajukan Pengeluaran Susulan.

### Changed
- Dana Perusahaan: tabel kini memuat kolom **Uang awal 5 Des** dan **Pindah dana**, sehingga satu baris bisa dibaca dari kiri ke kanan: uang awal + masuk − keluar ± pindah dana = uang yang ada. Kolom Hitung terakhir menjadi **Cek fisik terakhir** dan dipindah ke paling kanan.
- Dana Perusahaan dan Riwayat masuk-keluar: tombol kecil "Cara membaca" diganti tombol Panduan; Riwayat masuk-keluar menampilkan hitungan uang akhir langsung di bawah tabel.
- Web Finance › Untung / Rugi: setiap angka di tabel bisa diklik — baris penjualan/modal membuka Laporan Laba Rugi Back Office, baris biaya/pendapatan membuka daftar catatan asalnya.
- Web Finance › Uang Masuk & Keluar: nama tiap jenis uang masuk/keluar bisa diklik untuk membuka layar asalnya; rujukan "Arus Kas" ditulis sesuai nama menu Back Office "Pendapatan & Pengeluaran".
- Kenapa Setoran Beda dengan Untung disederhanakan: kotak **Ringkasnya** di atas (untung bersih, setoran bersih, bedanya, 3 sebab terbesar, selisih yang belum ketemu sebabnya); tabel awalnya hanya menampilkan jumlah per kelompok A–D, rincian per baris dibuka lewat tombol **Tampilkan rincian per baris** dan memuat arti + asal angka setiap baris. Hitungannya tidak berubah.
- Utang Antar Toko dan Kenapa Setoran Beda dengan Untung: tombol kecil "Cara membaca" diganti tombol Panduan.
- Finance mulai Desember (keputusan owner 4 Des 2026: data uang November tidak dipakai). Saldo awal Tempat Uang kini per **5 Desember 2026** (hasil hitung uang 4 Des jam 17.00) di Pengaturan › Tempat Uang; Hitung Kas paling awal 5 Des 2026. Web Finance: Saldo, Mutasi, dan Arus Uang dihitung sejak 5 Des 2026; Laba Rugi, Setoran vs Laba, dan Tutup Bulan mulai Desember 2026; Dana non-tunai belum cair mulai 1 Des 2026. Utang Antar Cabang tetap bisa dilihat sejak November.
- Web Finance memakai nama menu dan istilah sehari-hari sesuai Kamus Istilah yang disetujui owner (istilah resmi kecil dalam kurung): Saldo → **Dana Perusahaan** (pindah ke alamat `/balances`; tautan lama tetap diarahkan), Arus Uang → **Uang Masuk & Keluar**, Laba Rugi → **Untung / Rugi**, Setoran vs Laba → **Kenapa Setoran Beda dengan Untung**, Utang Antar Cabang → **Utang Antar Toko**, Dana Belum Cair → **QRIS & Transfer Belum Masuk**, Hitung Kas → **Cek Uang Fisik**, Tutup Bulan → **Kunci Bulan**. Baris Untung / Rugi: Penjualan bersih → Uang penjualan, Harga pokok → Modal barang yang terjual, Laba kotor → Untung dari jualan, Laba bersih → Untung bersih, kolom Gabungan → Semua toko. Nama menu Back Office/HRIS tidak berubah.
- Toko 2 laci: pelunasan piutang dan penjualan grosir (Bulk Sale) dari Backoffice masuk ke laci sesuai pengaturan **Uang dari Backoffice masuk laci** (Pengaturan › Cabang › Laci Kasir). Bila laci itu belum dibuka kasir, Backoffice membuka shift sendiri di laci itu. Dua laci terbuka bersamaan tidak lagi membuat pelunasan/Bulk Sale gagal dengan pesan "lebih dari satu shift aktif".
- Setoran tunai (Setor Tunai di kasir dan Terima Setoran di Backoffice): satu setoran hanya untuk satu laci. Toko 2 laci memilih laci dulu; uang tercatat keluar dari laci itu.
- Riwayat Shift menampilkan nama laci di kolom Cabang, di detail shift, dan di struk settlement yang dicetak ulang; shift estafet dikelompokkan per laci.
- Dashboard menampilkan status shift per laci untuk toko 2 laci, dan "Kas di tangan" menjumlah semua laci yang masih terbuka. Ringkasan Kepala Toko menampilkan shift Buka bila salah satu laci masih terbuka.
- Toko dengan 1 laci tidak mengalami perubahan.
- Halaman kasir, Shift, Settlement, Riwayat, Grooming, dan pelunasan piutang di kasir kini memakai shift laci tempat kasir bergabung. Di toko 2 laci, Keluar (juga keluar otomatis) = keluar dari laci; login lagi memilih laci lagi. Serah terima dan rekap hari di struk dihitung per laci. Toko dengan 1 laci tidak mengalami perubahan.
- Setiap shift kini tercatat di laci kasirnya, nomor shift dihitung per laci, dan satu laci hanya boleh punya satu shift berjalan (dijaga database). Toko dengan 1 laci tidak mengalami perubahan.

### Fixed
- Halaman Piutang di kasir memeriksa shift laci kasir yang login (sebelumnya bisa menganggap tidak ada shift saat dua laci terbuka).

### Removed
- Web Finance: tombol kecil "Cara membaca" dihapus dari semua halaman, digantikan tombol Panduan.

## [1.107.146] - 2026-12-03

### Fixed
- **Utang Stok (Oversell) kini dilunasi dengan satu aturan untuk semua barang masuk.** Sebelumnya hanya terima PO, terima kiriman IBT, void, dan Stock Opname yang melunasi utang stok; barang dari retur pelanggan, koreksi nota (jumlah dikurangi), batal Retur Internal, batal Retur Supplier, dan selisih kirim IBT yang kembali ke pengirim masuk utuh ke stok sementara utang lamanya tetap terbuka, sehingga Nilai Stok bisa membengkak saat PO berikutnya datang. Angka stok di layar tidak berubah oleh perbaikan ini.
- **Void, retur pelanggan, dan koreksi nota melunasi utang nota itu sendiri dulu**, baru utang lain yang tertua. Sebelumnya void melunasi utang nota lain yang lebih tua, sehingga nota yang sudah dibatalkan masih tercatat berutang.
- Pembatalan retur yang ditolak karena stok sistem tidak cukup kini menampilkan pesan yang mudah dipahami ("Hitung barangnya di rak, lalu hubungi kantor"), bukan galat teknis.

## [1.107.145] - 2026-12-04

### Added
- **Laporan Barang Rusak dari HRIS (Penjaga Produk tahap 6).** Karyawan bisa melapor barang rusak/kedaluwarsa lewat HP
  (menu HRIS Saya › Lapor Barang Rusak, foto wajib per barang). Laporan masuk ke antrean **Approval Barang Rusak** yang
  sama dengan laporan dari kasir, ditandai "(lewat HRIS)". Kiriman ulang dari HP tidak membuat laporan dobel.
- **Tombol "Tutup menu SO di kasir"** di halaman Stock Opname (hanya Owner/GM). Saat ditutup, kasir tidak bisa membuat
  SO dari POS; Owner/GM tetap bisa. Setiap perubahan tercatat di log audit.
- **SO Bulanan dari HRIS**: penjaga produk menghitung barangnya lewat HP (HRIS) tanpa melihat stok sistem. Hitungan masuk ke SO Besar khusus per cabang per periode gaji (nomor `SOB-…`), stok dibaca saat barang dihitung, dan stok baru berubah setelah kantor menyetujui per barang seperti SO Besar biasa.
- **SO Bulanan — halaman periksa kantor** (Stock Opname › tanda "SO Bulanan"): hitungan penjaga produk per barang dengan peringatan (kiriman antar cabang belum diterima, penjualan dekat waktu hitung, laporan barang rusak menunggu). Per barang pilih **Setujui** (stok dikoreksi) atau **Hitung Ulang** (sekali saja, batas 3 hari dan tidak lewat tanggal 25; hitungan ke-2 adalah yang terakhir).

### Changed
- Alasan **"Hilang"** dihapus untuk laporan barang rusak baru (tinggal Rusak dan Kedaluwarsa). Barang hilang menjadi
  minus SO penjaganya. Laporan lama beralasan Hilang tetap tampil apa adanya.
- **SO Bulanan:** barang yang masih punya Laporan Barang Rusak menunggu keputusan **tidak bisa disetujui** dulu
  (tombol Setujui nonaktif, pesan jelas). Putuskan laporannya dulu, baru setujui SO-nya.
- SO Bulanan tidak menghalangi pembuatan SO Besar/Hitung Ulang lain di cabang yang sama dan tidak muncul di layar SO Besar kasir.
- SO Bulanan tidak memakai Tolak dan angka fisiknya tidak bisa diubah kantor — hanya dari hitungan penjaga.

### Fixed
- **Pintu HRIS → kasir tidak lagi tertolak "Pintu kasir tidak tersedia".** Next.js selalu mengisi header
  `x-forwarded-for`/`x-forwarded-host` sendiri, sehingga pagar pintu internal menganggap semua panggilan HRIS datang dari
  luar. Sekarang pagar memeriksa Host internal, `x-forwarded-host` yang harus sama dengan Host itu, dan kunci layanan;
  jalur dari internet tetap ditutup gerbang Caddy. Berdampak pada Buka/Hitung SO Bulanan dan pintu HRIS lain.

## [1.107.144] - 2026-12-03

### Added
- **Bentuk promo baru "Paket Harga Spesial (bundling)".** Contoh: 1 Markotop Dry rasa apa saja + 1 Pouch rasa apa saja → tiap slot diberi Harga jadi atau Potong Rp sendiri. Semua slot wajib ada di keranjang; kelipatan bisa dinyalakan/dimatikan.
- **Pratinjau wajib sebelum promo disimpan.** Tabel harga akhir per rasa tiap slot, tanda "tidak dipotong" untuk rasa yang harga normalnya sudah di bawah harga jadi, dan contoh harga satu paket (termurah–termahal). Peringatan jual rugi tetap muncul sesudahnya.
- Mesin promo mengenal kelompok barang yang dipotong (slot): beberapa rasa berbagi satu jatah per paket, mis. "1 Pouch rasa apa saja". Bila barangnya lebih, rasa dengan potongan terbesar masuk paket. Dasar untuk Paket Harga Spesial; belum ada perubahan di layar.
- Server menerima nomor kelompok barang yang dipotong saat promo disimpan (sebelumnya nomor itu terbuang diam-diam sehingga tiap rasa akan terpotong sendiri-sendiri). Batas barang yang dipotong per promo naik dari 20 menjadi 100 supaya satu slot bisa berisi banyak rasa. Server hakim nota memeriksa paket berkelompok: kelipatan, klaim potongan berlebih ditolak, dan retur paket harus utuh.

### Changed
- **Form Promo memakai kartu slot untuk semua bentuk.** Satu slot = satu atau banyak barang (rasa dicampur, dihitung bersama) + jumlah + peran/cara potong. Potongan harga & harga khusus mulai N pcs kini bisa untuk banyak rasa sekaligus; "Beli A, B lebih murah" bisa memotong "1 pcs dari beberapa rasa". Slot Gratis tetap satu barang per slot (manajemen memilih rasanya).
- **"Salin jadi promo baru" untuk bundling lama** menyalin ke bentuk Paket; barang yang dipotong menjadi slot wajib dan layar memberi tahu. Promo lama yang sedang berjalan tidak berubah.
- **Keranjang kasir menyebut berapa pcs yang masuk promo bila hanya sebagian.** Contoh paket "1 Pouch rasa apa saja" dengan 2 Pouch Tuna di satu baris: label promo tampil "🎁 Paket … −Rp 2.000 · 1 dari 2 PCS", jadi kasir bisa menjelaskan ke pelanggan kenapa hanya satu yang lebih murah. Hitungan dan struk tidak berubah — struk tetap mencetak nama promo dan potongannya per baris (struk pertama = cetak ulang).

## [1.107.143] - 2026-12-02

### Added
- **Masuk kasir/backoffice dengan email login baru @hammielion.com.** Email login yang sudah disetujui di HRIS (formulir data karyawan) bisa dipakai masuk dengan password yang sama; peran kasir dikenali seperti saat memakai username lama. Selama sakelar "Login Email Lama" di HRIS belum dinyalakan, username/email lama tetap berlaku. Login PIN tidak berubah.

## [1.107.142] - 2026-12-02

### Added
- Tombol **Pindah web** di pojok atas Back Office untuk berpindah ke HRIS atau Finance tanpa masuk ulang. Daftarnya hanya berisi web yang boleh dibuka (Finance khusus Owner/GM). Tombol hanya tampil bila login memakai akun pusat.
- Pintu masuk untuk web gateway (`app.hammielion.com`): masuk sekali dengan password, lalu memilih web sesuai hak, termasuk karyawan yang hanya memakai HRIS. Login kasir dengan PIN tidak berubah.
- Halaman Awal dan tombol Pindah web menampilkan web **Logistik** bagi yang berhak (hak Logistik di jabatan HRIS, atau driver/kenek). Hanya aktif bila alamat web Logistik sudah diatur.
- Pintu internal akses kasir untuk HRIS (`/api/internal/hris/backoffice-access`): Owner/GM di HRIS bisa memberi, mengubah, dan mencabut akses kasir (role, cabang utama, cabang tugas) untuk karyawan yang punya akun. Pengguna kasir baru memakai kode karyawan sebagai nomor staf dan wajib mengganti PIN saat pertama masuk.

### Changed
- Pintu internal HRIS kini menerima pelaku yang sedang masuk HRIS (tidak harus membuka backoffice), selama akunnya tertaut ke pengguna backoffice aktif ber-role Owner/GM.

## [1.107.141] - 2026-11-25

### Changed
- Detail PO: setelah barang diterima, angka besar di kanan atas kini **Total Diterima** (nilai barang yang benar-benar masuk, sama dengan dasar tagihan supplier) dengan total pesanan sebagai keterangan kecil; kolom Subtotal ikut dihitung dari qty diterima. Barang yang kurang datang tidak lagi tampak seperti ikut ditagih penuh.
- Detail PO: kotak **Cara membaca angka di PO ini** menjelaskan Total Diterima vs Total pesanan dengan bahasa sederhana, dan barang yang datang kurang ditandai "kurang N" di kolom Qty Terima.

## [1.107.140] - 2026-11-25

### Added
- **Diskon PO (Rp):** form Buat PO dan Ubah Isi PO kini punya kolom Diskon dalam rupiah di bawah total — misalnya total Rp 1.000.000 diskon Rp 200.000, Total PO menjadi Rp 800.000. Diskon juga bisa disesuaikan di Cocokkan Harga Faktur bila diskon di faktur supplier berbeda.
- Diskon dibagi rata persentasenya ke semua barang: modal barang ikut turun, hutang supplier dihitung dari barang bagus yang datang sesudah diskon (barang datang separuh → diskon ikut separuh), dan harga klaim Retur ke Supplier memakai harga sesudah diskon.
- Detail PO menampilkan besar diskon, dan dokumen PO yang dicetak dengan harga menampilkan Subtotal, Diskon, dan Total.

## [1.107.139] - 2026-11-24

### Changed
- **PO Internal: selisih terima kini jelas terlihat.** Saat cabang penerima mengoreksi qty (dikirim 10, diterima 0), staf toko sebelumnya mengira koreksinya tidak tersimpan, padahal sistem sudah mengembalikan selisihnya ke stok cabang pengirim. Sekarang di detail PO Internal (kasir dan Back Office):
  - status **"Diterima Sebagian"** diganti **"Diterima – Ada Selisih"** (juga di daftar PO Internal dan Penerimaan), supaya tidak terkesan masih menunggu sisa barang;
  - qty terima **0 ditulis "0"** (bukan "-"), ada kolom baru **Selisih** (-10 / ✓), dan baris yang selisih diwarnai;
  - kasir melihat **Nilai Dikirim, Nilai Diterima (yang ditagih), dan Tidak Diterima (tidak ditagih)** menggantikan "Est. Nilai Transfer" setelah barang diterima;
  - kotak keterangan: *"Barangnya sudah dikembalikan otomatis ke stok [cabang pengirim] (Retur RTN-…) dan tidak ditagih. Tidak perlu tindakan apa-apa."* — di Back Office nomor retur bisa diklik ke nota Bulk Sale-nya.

## [1.107.138] - 2026-11-19

### Added
- Detail Produk: tab **Riwayat Satuan** — jejak tambah satuan, ubah isi/berat, hapus satuan (beserta jumlah harga & modal yang ikut terhapus), ganti satuan dasar, dan ganti nama/kode di master Satuan Ukur, lengkap dengan waktu dan siapa yang mengubah. Perubahan sebelum fitur ini rilis tidak tercatat, kecuali ganti satuan dasar.
- Audit Log: grup filter **Satuan Produk** untuk semua perubahan satuan di atas (termasuk satuan yang ikut tersalin lewat Salin Harga Produk).
- Master Data › **Pemeriksaan Satuan** (Owner, GM, Manager): daftar baris transaksi dan PO Internal yang satuannya tidak ada di master produk — misalnya baris berharga Rp0 karena satuannya tidak dikenal — dengan tautan ke dokumen dan produknya.

### Fixed
- PO Internal dengan satuan yang tidak ada di master produk (misalnya VITACIK tercatat "Box") kini ditolak saat dibuat. Sebelumnya PO seperti ini lolos dan, saat diimpor ke Bulk Sale, barisnya berharga Rp0.
- Kasir POS › PO Internal: bila ada baris bersatuan tidak valid, muncul peringatan merah yang menyebut produk dan satuannya, dan barisnya ditandai merah dengan petunjuk "hapus lalu tambahkan ulang". Peringatan tidak hilang sendiri sampai baris itu diperbaiki.

## [1.107.137] - 2026-11-17

### Added
- Preview Bulk Sale dan preview keranjang Kasir: tombol **Simpan PDF**. Rincian pesanan disimpan sebagai PDF A4 berhalaman (tabel No, nama barang, qty, harga satuan, subtotal; kepala tabel diulang tiap halaman, total di halaman terakhir), sehingga nota dengan banyak barang tidak lagi menjadi satu gambar yang sangat panjang. "Sembunyikan Harga" ikut berlaku di PDF.
- Tinjau Modal & Margin: kolom **Cari produk** (nama atau SKU, per kata) di tab Harga Jual Perlu Diperiksa dan Modal Perlu Ditinjau. Di tab Harga Jual, "Setujui harga usulan" hanya memproses barang terpilih yang tampil di hasil saringan.
- Tinjau Modal & Margin: filter **Cabang** dan **Sumber perubahan** (Terima PO, Faktur PO, transfer internal, penambahan stok) di tab Harga Jual dan Modal; filter **Jenis harga** dan **Kondisi** (Rugi saja / Menipis saja) di tab Margin.
- Tinjau Modal & Margin: tombol **Cetak / PDF** di ketiga tab. Hasilnya lembar A4 yang mengikuti filter aktif, dengan kotak keputusan, kolom harga ACC, dan paraf owner untuk dibawa ke owner.
- Tab Margin Menipis / Rugi: harga jual baru bisa diisi **langsung di baris** (Enter atau "Simpan barang ini" untuk satu barang, atau "Simpan semua yang diisi"), tanpa pindah ke Manajemen Harga. Harga di bawah modal ditolak — untuk jual rugi pakai fitur diskon. Riwayat harga tetap tercatat; "Atur Harga" kini membuka Manajemen Harga di tab baru.

### Changed
- Tab Harga Jual: kolom diurutkan Modal lama → Modal baru → Harga jual lama → Harga jual usulan, ditambah kolom Modal lama per satuan; "Margin lama thd modal baru" diganti "Untung bila harga jual tidak naik".
- Tab Margin Menipis / Rugi kini disusun **per barang per cabang**: setiap barang menampilkan semua harga jualnya (Retail, Member, Reseller, Grosir, dst. untuk semua satuan) — yang rugi/menipis ditandai — sehingga semuanya bisa diatur sekaligus lewat "Simpan barang ini". Lembar cetaknya ikut per barang. Jumlah di tab menghitung barang, bukan harga.

## [1.107.136] - 2026-11-14

### Added
- **Kategori Pengeluaran Kasir** bisa dikelola di Keuangan › Kategori Kas: tambah kategori baru, ganti nama, nonaktifkan, dan aktifkan lagi (tanpa hapus). Kategori nonaktif tidak bisa dipilih kasir lagi; catatan lamanya tetap.
- Biaya Rutin: centang **Nominal berubah tiap bulan** untuk tagihan seperti listrik dan air. Jumlah per bulan menjadi perkiraan, dan saat Sudah dibayar jumlah sebenarnya bisa diisi tanpa alasan.
- Pendapatan & Pengeluaran: pilihan **Koreksi bulan lalu** untuk biaya/pendapatan bulan yang sudah ditutup di Finance yang lupa atau salah dicatat. Uangnya tercatat pada tanggal uang, biayanya masuk ke bulan asal sebagai koreksi beralasan; baris koreksi bertanda di daftar. Pilihan ini baru muncul sesudah ada bulan yang ditutup.
- **Tutup Bulan — kunci catatan uang bulan tertutup** (Fase 2 F2-6f-1). Sesudah sebuah bulan ditutup Owner/GM di web Finance, Back Office menolak mencatat atau membatalkan Arus Kas, Pindah Dana, Hitung Kas, Aset, dan Saldo awal yang bertanggal di bulan itu, dengan pesan "Bulan … sudah ditutup. Catat di bulan berjalan dan sebut bulan asalnya di catatan." Bayar Biaya Rutin untuk tagihan bulan tertutup tetap boleh selama dibayar di bulan berjalan. Selama web Finance belum ada di produksi, belum ada bulan yang bisa ditutup.

### Changed
- Pesan bulan sudah ditutup kini mengarahkan ke Koreksi bulan lalu.

## [1.107.135] - 2026-11-13

### Added
- Menu baru **Keuangan › Hitung Kas** (Owner, GM, Finance) untuk mencatat uang yang benar-benar ada di Tunai (brankas, kas Finance) dan saldo Rekening menurut mutasi bank pada akhir hari tanggal hitung. Saldo menurut catatan sengaja tidak ditampilkan, sehingga penghitung mengetik hasil hitungnya sendiri. Tempat yang belum dihitung lebih dari 7 hari bertanda kuning.
- Hitungan tidak bisa diubah; yang salah dibatalkan Owner/GM dengan alasan lalu dicatat ulang.
- Owner/GM dapat **Catat penyesuaian** pada hitungan yang selisihnya tidak ketemu sebabnya: tercatat otomatis di Pendapatan & Pengeluaran sebagai "Selisih kas kurang" (biaya) atau "Selisih kas lebih" (pendapatan lain), dan bisa dibatalkan dari Hitung Kas.

## [1.107.134] - 2026-11-12

### Added
- Menu baru **Keuangan › Aset** (Owner, GM, Finance) untuk barang tahan lama Rp1.000.000 ke atas, seperti freezer, AC, rak, komputer, dan renovasi toko sewaan. **Catat Pembelian Aset** mencatat nama, jenis, umur pakai, cabang penanggung atau Kantor, harga, dan Tempat Uang pembayarnya. Uang keluarnya otomatis masuk Pendapatan & Pengeluaran sebagai "Beli aset" (bukan biaya).
- Harga aset dibagi rata per bulan selama umur pakainya (penyusutan). Rincian tiap aset menampilkan jadwal penyusutan dan sisa nilainya.
- Owner/GM dapat mengubah keadaan aset menjadi Rusak, Hilang, atau Dijual (uang hasil jual masuk sebagai "Jual aset"), serta membatalkan aset yang salah catat dengan alasan.
- Saat mencatat biaya Rp1 juta ke atas di Pendapatan & Pengeluaran, muncul pengingat untuk mencatat barang tahan lama di menu Aset.

## [1.107.133] - 2026-11-12

### Changed
- Kasir: **Catat Pengeluaran** saat shift kini wajib memilih **Kategori** dari daftar Kategori Pengeluaran Kasir yang diatur di Back Office (Kategori Arus Kas › Pengeluaran Kasir), selain keterangan dan jumlah. Saat **Ubah** pengeluaran lama yang belum berkategori, kategorinya ikut dipilih. Dengan kategori, pengeluaran toko terbaca di laporan keuangan per jenis biaya.

## [1.107.132] - 2026-11-12

### Added
- **Saldo awal Tempat Uang** (Pengaturan › Tempat Uang): kolom baru *Saldo awal 1 Nov 2026* untuk setiap kas Tunai dan Rekening — titik mulai saldo yang nanti dibaca modul Finance. Diisi Owner/GM (jumlah, catatan, foto bukti dianjurkan); tidak bisa diubah, bila salah dibatalkan dengan alasan lalu diisi ulang, dan riwayat yang dibatalkan tetap terlihat. Tempat yang belum diisi bertanda kuning "belum diisi". Laci kasir tidak memakai saldo awal karena uangnya dihitung per shift.

## [1.107.131] - 2026-11-11

### Added
- Menu **Keuangan › Biaya Rutin** (Owner, GM, Finance) untuk biaya yang angkanya tetap tiap bulan: sewa toko, sewa kendaraan, sewa lain. Owner/GM mengatur nama, kategori, cabang yang menanggung (atau Bersama), jumlah per bulan, tanggal jatuh tempo, dan masa berlaku. Setiap bulan muncul tagihan; yang lewat jatuh tempo berwarna merah, yang tinggal 3 hari kuning.
- Tombol **Sudah dibayar** (Owner, GM, Finance): pilih Dibayar dari, tanggal uang, dan foto bukti; bisa sekaligus beberapa bulan (bayar di muka sampai 12 bulan). Setiap bulan otomatis tercatat di Pendapatan & Pengeluaran untuk bulan tagihannya. Jumlah yang berbeda dari tagihan wajib diberi alasan.
- **Ubah jumlah** mulai bulan tertentu tanpa mengubah tagihan bulan sebelumnya. Pembayaran yang salah dibatalkan dengan alasan dari layar Biaya Rutin (catatan Pendapatan & Pengeluarannya ikut Batal).

### Changed
- Kategori Pendapatan & Pengeluaran baru **Sewa toko**, **Sewa kendaraan**, **Sewa lain** hanya dipakai lewat Biaya Rutin. Kategori **Sewa (sementara)** dinonaktifkan untuk catatan baru; catatan lamanya tetap terlihat.
- Catatan Pendapatan & Pengeluaran yang berasal dari Biaya Rutin bertanda "dari Biaya Rutin" dan dibatalkan dari layar Biaya Rutin.

## [1.107.130] - 2026-11-11

### Changed
- **Kembalikan Modal** di detail PO Selesai kini sekaligus membetulkan HPP sisa stok dari PO itu ke modal yang dikembalikan, jadi nilai stok dan untung saat barang dijual memakai modal, bukan harga beli PO. Barang yang sudah terjual tidak diubah; nilai sisa stok sebelum dan sesudah ditampilkan di hasilnya.

## [1.107.129] - 2026-11-11

### Added
- Detail PO Selesai: tombol **Kembalikan Modal** (Owner/GM). Modal semua barang di PO itu kembali ke angka sebelum PO masuk dalam sekali klik, tanpa mengubah harga beli, total PO, maupun hutang. Cocok untuk PO yang harga belinya bukan modal wajar, misalnya barang kembali dari rekan. Alasan wajib dan tercatat di Audit Log; barang yang modalnya sudah diperbarui barang masuk lain atau belum punya modal sebelumnya ditampilkan untuk dicek manual.

## [1.107.128] - 2026-11-11

### Added
- Purchase Order: centang **Barang kembali (tidak mengubah modal)** di form Buat PO (Owner/GM). Harga di PO tetap nilai sebenarnya untuk hutang dan PDF, tetapi modal di Manajemen Harga tidak berubah dan HPP stok memakai modal cabang. Cocok untuk barang yang dikembalikan rekan/pihak lain.
- Detail PO Batal/Ditolak: tombol **Duplikat PO** untuk membuat PO baru dengan supplier, cabang, barang, qty, dan harga yang sama tanpa input ulang.
- Hutang Supplier: tombol **Bebaskan Hutang** (Owner/GM) untuk merelakan tagihan PO yang belum dibayar tanpa uang keluar, misalnya barang modal owner yang dikembalikan rekan. Alasan wajib diisi; status hutang menjadi **Dihapus** (ada tab sendiri, alasan dan pelakunya tampil), tidak tercatat di Arus Kas, sedangkan barang, stok, modal, dan nilai PO tetap tercatat.
- Daftar Purchase Order: kolom **Cari Supplier** di filter.

### Fixed
- Total PO dan subtotal per barang kini ikut bertambah bila barang yang datang melebihi pesanan. Total PO lama yang berlebih ikut dibetulkan.

## [1.107.127] - 2026-11-11

### Added
- PDF dan foto Purchase Order kini bisa menampilkan harga: centang **Tampilkan harga** di detail PO sebelum menyimpan untuk mencetak harga satuan, subtotal, dan total. Tanpa centang, dokumen tetap tanpa harga seperti sebelumnya.

## [1.107.126] - 2026-11-11

### Added
- Utang Internal › Riwayat: Owner dan GM dapat **membatalkan pembayaran manual** yang salah input, dengan alasan wajib. Sisa hutang kembali, Riwayat mencatat baris BATAL BAYAR (pembayaran asal tetap terlihat, dicoret), dan catatan Arus Kas pembayaran itu di kedua cabang ditandai Batal. Saldo Internal yang masih ada langsung memotong tagihan yang terbuka lagi. Pembayaran otomatis (Setoran, Retur, Saldo, Susulan) tetap dibatalkan dari dokumen asalnya.

## [1.107.125] - 2026-11-10

### Added
- Larangan jual di bawah modal. Kasir: nota ditolak bila harga bersih barang (sesudah ubah harga atau diskon manual) lebih rendah dari modal cabang, dengan pesan "Harga di bawah modal — hubungi kantor untuk memeriksa harga" beserta nama barang, harga, dan modalnya. Promo resmi tetap boleh. Bulk Sale: muncul dua jendela konfirmasi berturut-turut (daftar barang di bawah modal, lalu "Penjualan ini RUGI Rp X"); penjualan rugi yang disimpan tercatat di Audit Log sebagai "Jual di bawah modal". PO Internal dan jasa tidak diperiksa.
- Tinjauan Modal & Margin › tab baru **Harga Jual Perlu Diperiksa** (Owner/GM): setiap barang yang modalnya naik dari barang masuk (PO, faktur PO, terima transfer internal, penambahan stok) otomatis masuk daftar ini per cabang. Tiap satuan dan jenis harga menampilkan harga lama, modal baru, margin, dan usulan harga yang mempertahankan persentase untung lama, dibulatkan ke atas ke Rp 100. **Setujui harga** langsung mengubah harga di Manajemen Harga (tercatat di riwayat harga), dan modal yang masih ditahan (naik 30% atau lebih) ikut disetujui. Tersedia juga Setujui banyak sekaligus, **Tetap harga lama** (alasan wajib; ditolak bila harga di bawah modal baru), dan **Tolak kenaikan modal**.
- Detail PO dan detail transfer internal menampilkan "X barang modalnya naik — harga jualnya menunggu diperiksa manajemen".

### Changed
- Peringatan "Harga beda jauh" di Terima Barang PO menjelaskan bahwa modal yang berubah 30% atau lebih ditahan sampai disetujui Owner/GM dan harga jualnya menunggu diperiksa.

## [1.107.124] - 2026-11-10

### Changed
- Terima Barang PO Supplier: barang yang datang melebihi qty pesanan sekarang bisa dicatat (mis. hasil negosiasi owner atau supplier lebih kirim). Muncul peringatan "datang melebihi pesanan" dan alasan wajib diisi di Catatan; kelebihan ikut masuk stok dan hutang supplier. Baris yang pesanannya sudah terpenuhi tetap bisa diisi, jumlah dari Laporan Bongkaran tidak lagi dipotong ke sisa pesanan, dan detail PO menandai "(lebih X)".

## [1.107.123] - 2026-11-10

### Added
- Promo: tombol **Ubah tanggal** untuk mengubah masa berlaku promo. Waktu berakhir bisa diperpanjang (promo yang sudah berakhir bisa berjalan lagi, dengan sisa kuota yang sama); waktu mulai bisa diubah selama promo belum mulai. Barang, potongan, cabang, dan kuota tetap tidak bisa diubah.
- Promo: tombol **Salin jadi promo baru** — membuka form yang sudah terisi dari promo lama, cukup ubah yang perlu lalu simpan. Bisa sekaligus menonaktifkan promo lama. Promo baru punya kuota dan laporan sendiri.

## [1.107.122] - 2026-11-09

### Added
- **Pendapatan & Pengeluaran (Arus Kas) dirapikan**: setiap catatan kini punya **Tanggal uang** (paling jauh 7 hari ke belakang; lebih dari itu hanya Owner), **Untuk bulan** (mis. sewa Oktober dibayar 1 November), **Cabang yang menanggung** (termasuk "Bersama"), **Dibayar dari / Masuk ke** (Tempat Uang, wajib; laci kasir tidak ditawarkan), dan **Foto bukti** (dianjurkan). Catatan lama bertanda Tempat Uang "belum diketahui".
- Daftar Arus Kas untuk Owner/GM/Finance memuat semua cabang dengan saringan tanggal, cabang, Tempat Uang, dan "tampilkan yang batal".
- **Batalkan catatan** dengan alasan wajib: catatan tetap terlihat bertanda Batal dan tidak dihitung. Pencatat bisa membatalkan catatannya sendiri pada hari yang sama; sesudahnya hanya Owner/GM. Catatan tidak bisa diubah atau dihapus (dijaga database).
- **Jenis laporan kategori**: Biaya / Bukan biaya (pengeluaran), Pendapatan lain / Bukan pendapatan (pemasukan); kategori lama bertanda "Belum dipilih" untuk diisi Owner. Kategori bisa ditambah, diganti nama, dan dinonaktifkan; tipe & jenis hanya bisa diganti selama belum dipakai. Pilihan "Hanya Owner" dan "Catatan wajib" per kategori.
- **Daftar kategori bawaan** (Listrik, Air/PDAM, Internet & pulsa, Perbaikan & perawatan, …, Sewa (sementara), Diambil Owner / pribadi, Modal masuk dari Owner, Pinjaman masuk, dll.).
- **Sambungan kategori Pengeluaran Kasir** ke kategori Arus Kas di layar Kategori (tampilan kasir tidak berubah).
- Menu **Keuangan › Pindah Dana** (Owner/GM/Finance): catat uang yang pindah antar Tempat Uang — Brankas → rekening (setor bank), rekening → Brankas (tarik tunai), Brankas → kas pegangan — dengan jumlah, tanggal uang (paling jauh 7 hari ke belakang; lebih dari itu hanya Owner), catatan, dan foto bukti. Bukan biaya dan bukan pendapatan; laci kasir tidak ditawarkan (setoran toko tetap lewat Setoran).
- Pindah Dana tidak bisa diubah atau dihapus; yang salah **dibatalkan dengan alasan** (pencatat sendiri pada hari yang sama, sesudahnya Owner/GM) dan tetap terlihat bertanda Batal. Setiap pindah juga tercatat sebagai perpindahan uang agar saldo Tempat Uang nanti terbaca di Finance.
- **Dibayar dari** di Catat Pembayaran ke Supplier (Hutang Supplier dan detail PO): setiap pembayaran memakai uang wajib memilih Tempat Uang asalnya. Tunai hanya dari tempat uang Tunai (mis. Brankas), transfer/cek hanya dari Rekening; laci kasir tidak ditawarkan. Pilihan terakhir diingat sebagai bawaan. Bayar dari Saldo Supplier tidak memakai Tempat Uang.
- Riwayat pembayaran supplier menampilkan kolom **Dibayar dari**; pembayaran lama bertanda "belum diketahui" (tidak diisi tebakan).

### Changed
- Mencatat Arus Kas kini hanya untuk Owner, GM, dan Finance (hak baru `cashflow.record`); yang lain tetap bisa melihat catatan cabangnya. Staf perlu keluar-masuk lagi agar hak baru terbaca.

## [1.107.121] - 2026-11-08

### Added
- Utang Internal › **Utang Lama** (Owner/GM): pratinjau utang antar cabang yang lahir sebelum pelunasan otomatis (sebelum 1 November 2026). Per cabang tampil utang lama terbuka, kas shift yang sudah diverifikasi Finance, kas yang belum diverifikasi (keterangan), non-tunai, pelunasan manual yang sudah dicatat, uang tersedia, dan hasilnya bila dipakai melunasi (nota mana jadi lunas, sisa utang, setoran bebas) — berantai sama seperti pelunasan otomatis. Tanggal mulai bisa dipilih (4 Okt / 24 Okt / tanggal lain), ada "Cara membaca" dan unduh Excel. Hanya pratinjau: tidak ada data yang berubah.
- Utang Internal › Utang Lama: tombol **Jalankan pelunasan susulan** (Owner saja). Memakai tanggal mulai dan centang yang sedang dipilih di pratinjau; Owner mengetik ulang total yang dilunasi dan menulis catatan. Nota utang lama yang terlunasi tercatat di Riwayat pembayaran dengan tanda **SUSULAN** (bukan uang kas baru, tidak masuk Pendapatan & Pengeluaran), berantai sama seperti pelunasan otomatis. Bila data berubah sejak halaman dibuka, pelaksanaan ditolak dan diminta muat ulang. Hanya satu pelaksanaan boleh berlaku.
- **Batalkan pelunasan susulan** (Owner, alasan wajib): semua pelunasannya dibalik dengan tanda **BATAL SUSULAN** (tidak ada yang dihapus), nota kembali terbuka, lalu bisa dijalankan ulang dengan pilihan lain. Riwayat pelaksanaan yang dibatalkan tetap terlihat.
- Utang Internal: penyaring **Utang lama** (utang yang lahir sebelum pelunasan otomatis) untuk menyelesaikan sisanya lewat Bayar manual atau Hapus Hutang.

## [1.107.120] - 2026-11-08

### Added
- Pelunasan otomatis utang internal dari Setoran: saat Finance memverifikasi setoran tunai atau non-tunai sebuah cabang, uangnya langsung melunasi utang internal cabang itu mulai dari tagihan paling lama, lalu diteruskan ke utang pemasoknya (mis. Toko Pusat ke Gudang). Sisanya dicatat sebagai setoran bebas. Hanya utang sejak 1 November 2026 dan hanya uang yang sampai di Tempat Uang yang dipegang Finance.
- Rincian pelunasan di Setoran › Riwayat dan pesan ringkas sesudah Verifikasi; koreksi setoran membalik pelunasannya (tercatat BATAL SETORAN) lalu melunasi ulang.
- Utang Internal: kolom Umur (merah lewat 30 hari), ringkasan sisa utang per cabang, label SETORAN di riwayat bayar, dan pengingat bahwa bayar manual hanya untuk uang di luar Setoran.

### Changed
- Setoran › Tunai belum disetor hanya memuat shift sejak 1 November 2026; shift lama sebelum itu dibiarkan.

### Fixed
- Baris berwarna di Setoran (Tunai belum disetor, Non-tunai) kini terbaca di mode gelap.

## [1.107.119] - 2026-11-08

### Added
- Menu baru **Shift › Setoran** untuk Owner, GM, dan Finance dengan 4 tab: **Menunggu Verifikasi**, **Non-tunai**, **Tunai belum disetor**, dan **Riwayat**. Finance mengetik uang yang benar-benar diterima, merinci sebab selisih (biaya setor bank, kurang/lebih dari kasir, lainnya), lalu menekan Verifikasi — perpindahan uang dari Laci ke tujuan tercatat otomatis.
- Tombol **Terima Setoran** untuk uang tunai yang diantar ke kantor (termasuk tunai Bulk Sale Gudang): pilih cabang dan shift, tujuan Brankas/Tunai, ketik uang diterima — langsung terverifikasi.
- Menu baru **POS › Setor Tunai** untuk tim cabang yang menyetor tunai ke bank: centang shift yang disetor, pilih rekening, nominal, tanggal, dan foto slip (opsional), lalu kirim ke Finance. Bisa dibatalkan selama belum diverifikasi.
- Verifikasi **non-tunai per shift per metode** (QRIS, transfer, e-wallet) dari mutasi rekening, termasuk pelunasan non-tunai dari Back Office tanpa shift. Bisa disimpan sebagai **Dana belum cair** lalu diselesaikan kemudian; tanda merah bila lewat batas hari.
- Peringatan tunai belum disetor (bawaan 5 hari atau Rp25 juta) dan badge jumlah setoran menunggu verifikasi di menu Setoran.
- Kolom **Tunai (setoran)** di Pengaturan › Tempat Uang › Metode Bayar per Cabang untuk tujuan bawaan setoran tunai tiap cabang.
- Detail Shift menampilkan status tunai (belum disetor / menunggu verifikasi / terverifikasi + nomor setoran) dan status non-tunai per metode, termasuk tanda bila angka sistem berubah sesudah diverifikasi.

### Changed
- Verifikasi setoran di Riwayat Shift diganti tautan ke menu Setoran; shift yang sudah diverifikasi cara lama tetap tampil seperti sebelumnya. Shift lama yang belum diverifikasi ikut masuk Tunai belum disetor dengan tanda *lama*.
- Laporan Minus Kasir untuk shift yang disetor lewat menu Setoran membaca rincian sebab dari Finance: hanya kurang/lebih dari kasir dan salah input kasir yang dibebankan ke kasir; biaya bank tidak masuk.
- Setoran yang sudah terverifikasi hanya bisa dikoreksi Owner/GM dengan setoran koreksi baru; catatan lama tidak ditimpa.

## [1.107.118] - 2026-11-08

### Added
- Menu baru **Pengaturan › Tempat Uang** (Owner, GM, Finance): satu daftar laci kasir, kas tunai, dan rekening untuk semua web. Laci kasir tiap cabang dibuat otomatis; rekening menyimpan bank, nomor, atas nama, dan "dipegang oleh". Tempat Uang tidak dihapus, cukup dinonaktifkan — dan tidak bisa dinonaktifkan selama masih dipakai metode bayar.
- Tab **Metode Bayar per Cabang**: menautkan metode non-tunai (QRIS, transfer, e-wallet) di tiap cabang ke rekening tujuannya, sebagai dasar verifikasi setoran non-tunai berikutnya. Semua perubahan tercatat di Audit Log.

## [1.107.117] - 2026-11-08

### Changed
- Bulk Sale → **Daftar Tunggu kini terlihat oleh semua admin di cabang yang sama** (seperti Daftar Tunggu POS), tidak lagi hanya oleh ID yang menahan. Tiap draf menampilkan **"Ditahan oleh …"**, dan admin lain secabang bisa melanjutkan atau menghapusnya supaya stok yang ditahan lepas. Sebelumnya draf satu ID menahan stok (stok tampak kosong) tanpa bisa dilihat admin lain. OWNER/GM melihat draf semua cabang.
- Daftar Tunggu Bulk Sale dimuat ulang setiap kali dibuka, supaya draf yang baru ditahan atau dilanjutkan admin lain langsung terlihat.

### Fixed
- Bulk Sale → **Lanjutkan** draf tidak lagi memunculkan "Stok kurang … ditahan Daftar Tunggu" untuk barang draf itu sendiri: draf dihapus dari daftar tunggu dulu, baru stok dimuat.
- Dua admin yang menekan **Lanjutkan** pada draf yang sama tidak bisa membuat nota ganda — yang kedua mendapat pesan "sudah dilanjutkan atau dihapus admin lain".

## [1.107.116] - 2026-11-08

### Added
- Cara kirim kini tercetak di struk dan surat jalan: **DIKIRIM TRUK GUDANG** (tebal), "Diantar kurir cabang", atau "Kirim sendiri" untuk PO Internal; Ambil sendiri tidak dicetak. Berlaku di printer kasir, printer Bluetooth, cetak browser, gambar struk/surat jalan, Bulk Sale, dan Surat Jalan PO Internal. Cetak ulang selalu memakai cara kirim terbaru, termasuk sesudah Ubah cara kirim.

## [1.107.115] - 2026-11-06

### Added
- PO Supplier: tombol **Ubah Isi PO / Tambah Barang** di detail PO untuk Owner/GM — barang yang lupa dimasukkan bisa ditambahkan, jumlah dan harga bisa diubah selama penerimaan belum disetujui. PO yang sudah Disetujui atau Dalam Pengiriman otomatis kembali ke **Menunggu Persetujuan** setelah diubah. Saat penerimaan sedang berjalan, barang yang sudah diterima tidak bisa dihapus dan jumlahnya tidak boleh kurang dari yang diterima. Setiap perubahan tercatat di Audit Log ("Isi PO diubah").
- PO Supplier yang sudah Selesai: tombol **Buat PO Tambahan** — membuka form PO baru dengan supplier dan cabang yang sama serta catatan "PO Tambahan dari PO-…", karena PO Selesai (stok dan hutang sudah tercatat) tidak bisa diubah isinya.

## [1.107.114] - 2026-11-06

### Added
- PO Supplier: **Draft PO dari Laporan Bongkaran HRIS** — barang yang datang sebelum PO dibuat langsung jadi Draft (tab Rencana, "dari bongkaran LB-…"). Kantor bisa mengubah isi Draft (tambah/hapus barang, jumlah, harga), lalu menyetujui atau membatalkannya.
- Rincian PO menampilkan **foto surat jalan** dari bongkaran sebagai lampiran, serta jumlah bongkaran dibanding jumlah PO beserta selisihnya.
- Tanda **"Bongkaran berubah, periksa"** bila laporan bongkaran dikoreksi atau dibatalkan sesudah PO disetujui, dengan tombol **Sudah diperiksa**.
- Form Terima Barang terisi jumlah hitungan Kepala Gudang dari Laporan Bongkaran (tetap bisa diubah).

### Fixed
- Setujui PO kini hanya bisa dari Draft atau Menunggu Persetujuan (sebelumnya PO berstatus apa pun bisa "disetujui" ulang).

## [1.107.113] - 2026-11-05

### Added
- **Grooming bisa ditahan: karcis dulu, nota menyusul.** Di tab Grooming › Terima Kucing ada tombol baru **Tahan**. Kucing langsung tercatat dan karcis 2 lembar (konsumen + groomer) tercetak dengan nomor `TAHAN-<nomor>/<urutan>`, tanpa membuat nota dan tanpa perlu shift terbuka.
  - Tahanan tampil di **Sedang Dikerjakan** bertanda **BELUM ADA NOTA**, bisa dicari dengan nomor karcis TAHAN. Tombolnya: **Buat Nota** (Lunas / Tambah belanja / Bayar saat ambil), **Buat Nota & Ambil**, **Cetak karcis** (cetakan kedua bertanda CETAK ULANG), dan **Batalkan** (alasan wajib; tampil di Sudah Selesai sebagai "DIBATALKAN — TANPA NOTA").
  - Kucing yang belum bernota tidak bisa ditandai diambil — notanya harus dibuat dulu.
  - Harga dihitung saat nota dibuat (harga & golongan pelanggan hari itu). Isi nota harus sama dengan karcis; satu tahanan tidak bisa menjadi dua nota.
  - Karcis tidak perlu dicetak ulang sesudah nota dibuat: grooming itu tetap memakai nomor karcis TAHAN-nya. Uang, shift, piutang, laporan, dan bonus groomer baru berjalan setelah nota dibuat.

### Fixed
- **Tombol 1 / 2 / 3 di langkah "Barang ini bagaimana sampainya?" kini langsung jalan.** Sebelumnya, bila kursor masih tertinggal di kotak cari produk (mis. sesudah scan barcode lalu F10), menekan 1/2/3 tidak memilih apa-apa dan angkanya malah masuk ke kotak cari di belakang. Kini kursor dipindah ke langkah Pengiriman saat dibuka: 1 = Ambil sendiri, 2 = Dikirim kurir cabang, 3 = Dikirim truk Gudang. Mengetik nilai ongkir atau memilih pengantar di dalam langkah itu tidak terganggu.

## [1.107.112] - 2026-11-05

### Added
- **Kelompok campur di syarat promo** (Promo › Buat promo, bentuk Beli A–B lebih murah, Beli X gratis Y, dan Bundling): beberapa barang — mis. pasir 10 L semua aroma, atau makanan semua rasa — masuk satu kelompok dengan satu jumlah minimal. Qty semua anggota dijumlah, jadi pelanggan bebas mencampur aroma/rasa; begitu totalnya mencapai jumlah minimal, promo berjalan (kelipatan tetap mengikuti total kelompok). Hadiahnya tetap jenis yang sudah ada (gratis barang, potongan, harga jadi). Ada tombol **Tambah semua hasil** untuk memasukkan semua aroma sekaligus dari pencarian nama; semua anggota satu kelompok memakai satuan yang sama. Kelompok campur bisa digabung dengan syarat barang biasa. Barang syarat per promo kini sampai 100.

### Changed
- **Kiriman antar cabang (PO Internal) yang diterima kini melunasi utang stok cabang penerima**, sama seperti penerimaan PO supplier — Gudang adalah pemasok toko. Barang yang terjual saat stok sistem kosong (oversale) tidak lagi menumpuk di menu Utang Stok setiap kali kiriman Gudang diterima; HPP nota oversale dikoreksi memakai harga kiriman.

### Fixed
- **Pembersihan utang stok lama (sampai 31 Oktober 2026)** yang menumpuk karena kiriman Gudang dulu tidak melunasinya. Tidak ada data yang dihapus dan angka stok kasir tidak berubah: utang yang tertutup oleh stok yang sudah masuk dilunasi (tercatat sebagai pelunasan "Pembersihan"), sisanya — barang yang stok sistemnya memang minus — ditandai write-off dengan alasan pembersihan dan tetap tampil sebagai defisit sampai Stock Opname berikutnya. HPP nota bulan lalu tidak diubah. Utang sejak 1 November tetap terbuka dan lunas lewat kiriman/PO berikutnya.

## [1.107.111] - 2026-11-05

### Added
- **Batalkan PO** di detail PO Supplier untuk PO berstatus Disetujui, Dalam Pengiriman, Diterima, dan Selesai — untuk PO yang salah input admin. Jendelanya berisi panduan: kapan dipakai, apa yang terjadi, langkah-langkah, dan alasan wajib diisi. PO yang dibatalkan tidak bisa dipakai lagi; alasan, nama pembatal, dan waktunya tampil di detail PO.
- PO **Selesai** yang dibatalkan (wajib PIN Owner cabang PO): stok yang masuk dari PO itu ditarik dari batch milik PO itu sendiri dan tercatat di Mutasi Stok sebagai "Batal PO", hutang supplier ditandai Dihapus, dan pengembalian modal diusulkan di Tinjauan Modal. Pembatalan ditolak — dengan langkah yang harus dilakukan — bila hutangnya sudah dibayar, ada retur supplier untuk PO itu, atau barangnya sudah terpakai (terjual, dipindah, dipotong opname).

## [1.107.110] - 2026-11-04

### Added
- **Menu Laporan › Riwayat Ongkir** di Back Office (Pemilik, GM, Manager): semua ongkos kirim beserta pengantar dan **bonus pengantar** dalam satu menu sendiri — sebelumnya hanya ada di tab "Delivery & Antar Barang" di Riwayat Grooming & Bonus (tab itu tetap ada). Saringan tanggal (bawaan bulan berjalan), cabang, pengantar, dan ditagih/gratis; ringkasan jumlah antar, ongkir ditagih, gratis ongkir, total bonus, dan yang dibatalkan; tabel **bonus per pengantar** (termasuk yang notanya belum lunas); rincian per nota bisa diklik ke detail transaksi. Angkanya sama dengan laporan grooming karena memakai perhitungan yang sama.

## [1.107.109] - 2026-11-04

### Added
- **Menu "Ongkir" di kasir POS**: semua ongkos kirim beserta **siapa pengantarnya** di cabang ini dalam satu tempat — waktu, nomor nota (diklik membuka Riwayat), jenis (antar barang / antar-jemput grooming), pelanggan, pengantar, ongkir (atau GRATIS), dan status. Saringan tanggal (bawaan hari ini), pengantar, dan ditagih/gratis; ringkasan jumlah antar, total ongkir ditagih, gratis ongkir yang ditanggung toko, dan yang dibatalkan. Semua kasir bisa melihat cabangnya sendiri; **bonus pengantar tidak ditampilkan di kasir** — tetap ada di Back Office › Laporan › Riwayat Grooming & Bonus.

### Changed
- **Ongkos kirim di kasir kini lewat langkah "Pengiriman" sebelum layar bayar**, supaya tidak ada lagi ongkir yang lupa diinput. Saat menekan Proses Bayar (F10), kasir wajib menjawab untuk **setiap nota** (termasuk nota Umum): **1 Ambil sendiri**, **2 Dikirim kurir cabang**, atau **3 Dikirim truk Gudang**. Tekan angka 1/2/3 untuk memilih cepat.
  - **Kurir cabang:** wajib pilih **siapa yang mengantar** dan **ongkirnya** (tombol cepat Rp 8.000 / 10.000 / 15.000 atau ketik sendiri, kelipatan Rp 1.000), atau centang **Gratis ongkir** bila tidak ditagih. Baris ongkos kirim ditambahkan otomatis ke nota; bonus pengantar, struk, dan laporan Delivery & Antar Barang tetap seperti biasa.
  - **Truk Gudang:** selalu gratis ongkir (penanda kiriman truk untuk HRIS); hanya untuk nota berpelanggan.
  - Layar bayar menampilkan ringkasan pengiriman dengan tombol **← Ubah pengiriman**.
- Produk **Ongkos Kirim tidak lagi muncul di pencarian barang kasir** (ongkir hanya diisi di langkah Pengiriman, supaya tidak dobel). Tab **Grooming** (antar-jemput kucing) tidak berubah dan langsung ke layar bayar; begitu juga keranjang PO Internal.
- "Diantar kurir cabang" selalu bersama ongkos kirim: tidak muncul di Bulk Sale, tidak bisa dipilih lewat **Ubah cara kirim**, dan server menolak kurir tanpa ongkir.

## [1.107.108] - 2026-11-04

### Added
- **Cara kirim wajib dipilih saat bayar nota berpelanggan** (kasir POS dan Bulk Sale): Ambil sendiri, Diantar kurir cabang, atau Dikirim truk Gudang. Tidak ada pilihan bawaan — tombol Bayar / Konfirmasi baru aktif sesudah memilih. Nota Umum tidak ditanya; nota berongkir otomatis "Diantar kurir cabang"; nota PO Internal memakai pilihan di PO Internal-nya. Di cabang Gudang tombol "Dikirim truk Gudang" paling depan.
- **Kirim PO Internal wajib pilih Truk Gudang atau Kirim sendiri** — di kasir ("Kirim Sekarang" dan Konfirmasi Pengiriman) dan di backoffice (Tandai Sudah Dikirim).
- **Ubah cara kirim** (jalan keluar salah tandai) di Detail Transaksi dan detail PO Internal: alasan wajib, tercatat siapa & kapan (riwayat tidak bisa dihapus). Cabang asal boleh mengubah sampai 7 hari; sesudahnya Pemilik/GM. Nota yang masih punya antar + ongkir harus dibatalkan antarnya dulu.
- **Kolom & saringan "Cara Kirim" di Riwayat Transaksi**, termasuk "Belum dipilih" untuk nota berpelanggan yang belum punya cara kirim.
- **Saklar di Pengaturan Cabang** (Pemilik/GM): wajib pilih cara kirim nyala/mati dan cabang yang tombol truknya paling depan. Dimatikan = pilihan, kolom, dan saringan disembunyikan; data yang sudah tercatat tetap tersimpan.

## [1.107.107] - 2026-11-02

### Added
- **Ganti satuan dasar barang dalam 1 klik di Inventori › Migrasi Satuan Stok.** Untuk barang yang satuan dasarnya keliru terpasang satuan besar (mis. SAK), padahal seharusnya satuan terkecil (mis. PCS). Admin cukup memilih barang, satuan dasar baru, dan isi "1 SAK = berapa PCS", melihat pratinjau, mengetik nama barang sebagai konfirmasi, lalu klik Jalankan. Semuanya dikerjakan dalam satu transaksi (semua berhasil atau tidak ada yang berubah):
  - stok semua cabang dikali isi; batch stok: sisa dikali, modal dibagi. Tanggal kedaluwarsa, urutan FIFO, dan tautan PO/transfer tetap utuh;
  - modal di Manajemen Harga untuk satuan baru diisi otomatis; harga jual satuan lama tetap;
  - konversi satuan ditata ulang (satuan lama jadi satuan besar, satuan besar lain ikut dikali);
  - riwayat yang tidak mencatat satuannya sendiri (penyesuaian stok, utang stok, jejak sinkron modal, revisi harga beli) ikut dikonversi supaya laporan lama tetap benar. Nota, PO, transfer, dan opname lama tidak diubah;
  - tercatat di audit log (`BASE_UOM_CHANGE`) lengkap dengan nilai sebelumnya.
  - Pratinjau menampilkan stok per cabang, batch, konversi, modal, nilai stok sebelum/sesudah (selisih pembulatan, bila ada), dan harga jual satuan baru yang perlu diisi. Harga jual satuan baru sengaja dikosongkan (keputusan owner). Setelah selesai, layar menampilkan daftar cabang dan kelas harga yang harus diisi, beserta tombol ke Manajemen Harga.
  - Ditolak dengan pesan jelas bila barang masih ada di Stock Opname yang belum selesai, ada modal yang menunggu ditinjau, data konversi/stok lama rusak, atau stok berubah sejak pratinjau.
  - Panduan langkah demi langkah tampil di halaman, dan versi lengkapnya ada di `docs/panduan/ganti-satuan-dasar.md`.

### Changed
- Pesan "Satuan dasar tidak bisa diubah" di Master Produk kini mengarahkan ke menu Inventori › Migrasi Satuan Stok.

### Removed
- Tombol "Pindahkan" (sudah lama dinonaktifkan karena hitungannya dobel) dan "Hapus baris kosong" di halaman Migrasi Satuan Stok, beserta endpoint lamanya. Keduanya diganti alur ganti satuan dasar di atas.

## [1.107.106] - 2026-11-02

### Changed
- Minus Kasir: **Rekap per Kasir digabung berdasarkan nama**, lintas akun dan cabang. Kasir yang punya akun berbeda per cabang (mis. Rizal: `rizal` di Toko Depan dan `rizalpusat` di Toko Pusat) kini tampil satu baris dengan total minus & plus gabungan, disertai keterangan akun-akun yang tergabung. Rinciannya menampilkan shift dari semua akun tersebut.
- Minus Kasir: kasir yang bertugas di lebih dari satu cabang mendapat **rincian per cabang** tepat di bawah barisnya — minus dan plus di tiap cabang ditulis terpisah (mis. Toko Pusat −Rp 142.386, Toko Depan +Rp 77.869), jumlahnya sama dengan total di baris kasir.

## [1.107.105] - 2026-11-02

### Added
- Menu baru **Shift › Minus Kasir**: laporan selisih kas resmi per bulan. Selisih resmi = uang yang diterima & diverifikasi finance − kas menurut sistem, lalu dibagi ke kasir menurut porsi kas tunai yang diterima masing-masing (penjualan tunai + pelunasan piutang tunai). Minus dan plus ditampilkan berdampingan tanpa saling mengurangi.
- Tab **Rekap per Kasir** (total minus & plus tiap kasir, bisa dibuka per shift) dan **Per Shift** (kas sistem, diterima finance, selisih, pembagian ke kasir, catatan finance), filter bulan & cabang, serta ekspor ke Excel (CSV).
- Daftar shift yang **belum diverifikasi finance** lengkap dengan tanggal dan nomor shift-nya, karena shift itu belum punya angka resmi.
- Pengaturan **batas toleransi** (selisih kecil tidak dibebankan, bawaan Rp 5.000) dan **batas tak wajar** (selisih sangat besar — kemungkinan salah ketik verifikasi — ditampilkan terpisah dan tidak dibagi, bawaan Rp 1.000.000). Hanya Owner/GM yang bisa mengubah; perubahan tercatat di jejak audit.

## [1.107.104] - 2026-11-02

### Added
- Mutasi Stok: kolom **Pelanggan / Tujuan** — penjualan, void, koreksi, dan retur menampilkan nama pelanggan nota ("Umum" bila tanpa pelanggan); transfer keluar menampilkan cabang tujuan, transfer masuk cabang asal, dan penerimaan PO nama supplier/cabang asal. Barang yang keluar kini bisa ditelusuri ke mana perginya.
- Mutasi Stok: nomor referensi bisa diklik — nota penjualan langsung membuka detail transaksinya, sedangkan PO, Transfer Internal, dan Stock Opname membuka halaman dokumennya (tab baru).

## [1.107.103] - 2026-11-01

### Added
- **Cari PO Supplier berdasarkan nama produk.** Daftar Purchase Order punya kotak "Cari Nama Produk": ketik nama barang (per kata, urutan bebas, mis. "amigo tuna") dan hanya PO yang berisi barang itu yang tampil. Di bawah nomor PO tertulis barang yang cocok ("cocok: …"). Bisa digabung dengan filter cabang, periode, dan tab status; ikut dikosongkan oleh Reset Filter. PO Internal belum tercakup.
- **Cari produk di Detail Hasil Stock Opname.** Halaman detail SO (Laporan Stock Opname → buka satu SO) punya kotak "Cari nama produk / SKU" di samping centang "Hanya tampilkan yang tidak match"; keduanya bisa digabung. Ringkasan di atas (Item Dihitung, Tidak Match, Total Nilai Selisih) tetap menghitung seluruh SO. Print mengikuti isi tabel yang tampil dan mencantumkan kata pencariannya; Export Selisih CSV tetap lengkap.

## [1.107.102] - 2026-11-01

### Added
- Fondasi akun pusat dan tautan pengguna untuk HRIS, beserta pemeriksaan benturan serta alat pemindahan akun lama yang aman dijalankan ulang. Login kasir tetap memakai alur lama selama tahap persiapan ini.
- Fondasi layanan sesi dan kredensial pusat HRIS: token acak tersimpan sebagai hash, pembatasan percobaan password, penggantian password awal, akses terpisah per aplikasi, serta pencabutan sesi dan audit. PIN tetap khusus backoffice/POS dan sesi HRIS mengikuti aktivitas selama 30 hari. Tahap ini belum mengubah alur login aplikasi.
- Adapter autentikasi pusat di backoffice (mode `central`) yang memakai layanan sesi HRIS L1b: login password dan PIN, onboarding dengan ganti password, bootstrap sesi tanpa login ulang, serta logout yang mencabut sesi di server. Mode ini nonaktif secara bawaan; `BO_AUTH_MODE=legacy` tetap memakai sesi lama tanpa perubahan perilaku.
- Halaman login, ganti password awal, dan keluar untuk HRIS dengan akun pusat yang sama. Akun yang belum bertaut ke HRIS ditolak dengan pesan jelas. Belum aktif di produksi; HRIS produksi tetap nonaktif.
- Pintu provisioning internal backoffice untuk membuat akun pusat dan tautan, aman diulang (kunci idempotensi), hanya dapat dipanggil antarlayanan oleh Owner atau GM, dan diblokir dari domain publik.
- Jembatan token lama untuk peralihan ke akun pusat: selama tenggat yang ditetapkan admin (maksimal 7 hari), pengguna yang sedang bekerja tidak dipaksa login ulang. Token lama hanya diterima bila sesinya belum dicabut dan akunnya masih aktif. Nonaktif atau reset kredensial pengguna serta keluar (logout) ikut mencabut sesi lama itu. Nonaktif secara bawaan.

### Changed
- Menonaktifkan atau mereset kredensial pengguna di Pengaturan > Pengguna pada mode `central` ikut mencabut seluruh sesi akun pusatnya.
- Halaman login dan onboarding menyertakan token CSRF bila mode `central` aktif; pada mode `legacy` tidak ada perubahan.
- Pada mode `central`, menambah pengguna di Pengaturan > Pengguna ikut membuat akun pusatnya. Bila gagal di tengah, pengguna tersimpan dan menyimpan ulang pengguna itu melengkapi akunnya tanpa duplikasi. Mode `legacy` tidak berubah.

### Fixed
- Backoffice mode akun pusat tidak lagi menampilkan 500 (Internal Server Error) saat browser punya sesi pusat (mis. setelah login HRIS) tetapi belum punya token backoffice; sekarang diarahkan memulihkan sesi.

## [1.107.101] - 2026-10-31

### Added
- Filter cabang pemesan dan periode harian, mingguan (Senin–Minggu), bulanan dengan tahun, serta rentang tanggal pada Purchase Orders. Jumlah tiap tab mengikuti filter.
- Filter tanggal yang sama pada Laporan Piutang, termasuk pilihan Hari Ini, Kemarin, Minggu Ini, dan Bulan Ini. Ringkasan mengikuti hasil filter; piutang manual memakai tanggal pembuatannya.
- Filter Kasir pada Riwayat Transaksi dari seluruh akun pengguna, termasuk akun nonaktif, yang dapat digabung dengan filter lain.

### Fixed
- Halaman tabel Back Office tetap pada posisi yang sedang dibuka setelah pembayaran, pembatalan, persetujuan, penyimpanan, atau pembaruan data. Jika halaman terakhir menjadi kosong, tabel berpindah ke halaman terakhir yang masih tersedia.
- Pencarian dan filter yang diterapkan mengembalikan tabel ke halaman pertama; membuka popup atau mengubah draft filter tidak lagi memindahkan halaman.

## [1.107.100] - 2026-10-29

### Added
- Fondasi HRIS: pintu pekerjaan terjadwal dengan kunci akses, catatan setiap eksekusi beserta hasil atau kegagalannya, dan heartbeat untuk membuktikan jalur cron. Service cron produksi berada di profil `hris` dan diaktifkan secara khusus.
- Lingkungan staging terpisah untuk Back Office, HRIS, dan portal pesanan di domain `staginghml.my.id`, dengan gerbang kata sandi, database/role staging, serta volume unggahan tersendiri.
- Pipeline staging dan alat penyegaran salinan database yang dibatasi ke `petshop_staging`. Image HRIS ikut dibangun, sementara layanan HRIS produksi tetap harus diaktifkan secara khusus.

### Changed
- Jatah koneksi database portal pesanan menjadi enam; staging memakai jatah kecil tersendiri agar berbagi server tanpa menghabiskan koneksi produksi.

### Fixed
- Riwayat Shift mempertahankan halaman pagination saat membuka atau menutup Detail, Detail Hari, serta kelompok Estafet, sehingga tidak kembali ke halaman pertama.

## [1.107.99] - 2026-10-29

### Changed
- **WAHA (gateway WhatsApp) tidak lagi dinyalakan otomatis saat deploy.** Layanan `waha` di `infra/apps/docker-compose.yml` dipindah ke profil `whatsapp`, karena belum dipakai dan memakan ±950 MB RAM VPS. Menyalakannya kembali: `docker compose --profile whatsapp up -d waha`.
  - Selama WAHA mati, OTP portal pelanggan tidak terkirim dan halaman Pengaturan › WhatsApp menampilkan error.

### Fixed
- Promo **"beli X gratis Y"** tidak lagi gagal dibayar dengan pesan *"Promo ... sudah tidak
  berlaku untuk keranjang ini. Keranjang dihitung ulang"*. Penyebabnya: validasi baris nota di
  `POST /api/pos/transactions` membuang penanda `gift` pada baris hadiah gratis (field itu belum
  terdaftar di skema), sehingga server mengira baris hadiah adalah barang beli berpromo lalu
  menolak seluruh nota. Semua promo jenis hadiah gratis terdampak, berapa pun stok dan harga
  barang hadiahnya. Penanda `gift` kini diteruskan apa adanya ke mesin penghakiman promo.

## [1.107.98] - 2026-10-27

### Added
- **Rincian "Pelunasan Piutang Tunai" di Detail Shift (Riwayat Shift).** Kas Expected kini bisa dicocokkan dengan angka yang terlihat.
  - Di bawah tabel Breakdown Kasir ada ringkasan rekonsiliasi: `Total Kas Penjualan + Pelunasan Piutang Tunai = Kas Expected (di luar modal)`.
  - Tab baru **"Pelunasan Piutang"** (muncul bila ada datanya) menampilkan waktu, pelanggan, no. nota, metode, penerima, dan nominal — ditandai mana yang Tunai (menambah Kas Expected) dan mana yang non-tunai (hanya informasi).
  - Tooltip penjelas rumus pada label "Kas Expected" dan kolom "Kas Penjualan".

### Fixed
- **Angka "Kas Expected" yang terlihat tidak cocok dengan jumlah kolom "Kas Penjualan".** Dulu pelunasan piutang tunai menambah Kas Expected tapi tidak punya baris/kolom di layar Detail Shift, sehingga selisihnya seolah hilang (terasa terutama di Toko Pusat yang menerima pelunasan piutang tunai).

## [1.107.97] - 2026-10-26

### Fixed
- Popup daftar nota di balik angka "Trx" Breakdown Kasir (Riwayat Shift) kini mengurangi retur aktif, sama seperti Riwayat Transaksi. Sebelumnya nominal tampil kotor (mis. Rp 3.023.000) padahal nota sudah diretur, sehingga beda dengan angka bersih (Rp 2.607.000) di halaman Transaksi. Baris retur dan nilai kotor yang dicoret ditampilkan persis seperti di Riwayat Transaksi.

## [1.107.96] - 2026-10-25

### Added
- **Kolom "Tier" (kelas harga per nota) di Riwayat Transaksi & popup Transaksi per kasir.** Tiap nota kini menampilkan inisial kelas harga yang dipakai (ret/res/gro/mem) sebagai tag kecil; nota campuran menampilkan beberapa tag berurutan (mis. `ret gro`). Tampilan internal untuk pengecekan — tidak ikut struk/surat jalan. Popup "Transaksi per kasir" (dari angka Trx di Breakdown Kasir) juga diperlebar supaya kolomnya tidak berdesakan.

## [1.107.95] - 2026-10-25

### Added
- **Angka "Trx" di Breakdown Kasir (Detail Shift) kini bisa diklik.** Di Riwayat Shift → Detail Shift → tab Breakdown Kasir, angka jumlah transaksi tiap kasir sekarang jadi tautan. Klik → muncul popup daftar semua nota kasir itu pada shift tersebut, lengkap dengan waktu, nomor nota, pelanggan, jenis bayar (Tunai/Non-Tunai/Hutang/Campuran), metode bayar, dan nominal — memudahkan mencari transaksi hari itu. Tiap baris bisa diklik untuk membuka notanya langsung di tab baru. Jumlah baris di popup persis sama dengan angka Trx yang diklik.
- **Angka "Jml Transaksi" per kelas harga di Laporan Laba Rugi kini bisa diklik.** Di tabel "Penjualan & Laba Kotor per Kelas Harga", angka jumlah transaksi tiap kelas (Retail/Reseller/Grosir/Member) jadi tautan. Klik → popup daftar nota pada kelas harga itu (tanggal, nomor nota, cabang, pelanggan, nominal), tiap baris membuka notanya di tab baru. Mengikuti cakupan cabang & periode yang sedang dipilih. Satu nota bisa muncul di lebih dari satu kelas bila notanya memuat baris dari beberapa kelas harga.
- **Inisial kelas harga di Detail Transaksi.** Di popup Detail Transaksi, di samping Subtotal tiap item kini tampil inisial kelas harga (3 huruf depan: ret/res/gro/mem) — supaya mudah mengecek produk itu dijual pakai kelas harga apa. Hanya tampilan internal di layar; tidak ikut tercetak di struk maupun surat jalan.

### Changed
- **OWNER & GM bisa pindah cabang tanpa terganjal shift terbuka.** Sebelumnya siapa pun yang punya shift terbuka atas namanya terkunci di cabang itu sampai settlement selesai — termasuk OWNER/GM yang sering keliling cabang. Kini pemegang akses semua cabang (`branchScope: ALL`) tetap bisa pindah; aman karena transaksi selalu menempel ke shift per cabang, bukan ke shift kasirnya, jadi kas dua cabang tak pernah tercampur dalam satu shift. Role kasir/manager cabang tetap wajib tutup shift dulu seperti semula.
  - Saat masih ada shift terbuka atas nama owner di cabang asal, muncul popup peringatan "Shift #… masih terbuka… tetap pindah?" (wajib pilih Lanjut / Batal) sebelum berpindah — supaya owner sadar shift itu ditinggal terbuka. Berlaku di layar Pilih Cabang (POS) maupun penukar cabang di Back Office.

## [1.107.94] - 2026-10-25

### Fixed
- **Koreksi data: Riwayat Shift Gudang 24 Okt 2026 (shift #1 backoffice) kini menampilkan semua kasir & nominalnya.** Migrasi idempoten `0049` menghitung ulang breakdown kasir shift 344 dari transaksi yang sudah ada — memunculkan kembali 2 PO Internal kasir "irma" (Rp 18.061.300) yang sempat hilang akibat bug penutupan paksa (sudah diperbaiki di 1.107.93), dan melengkapi kolom Hutang milik "Nisa". Hanya menyentuh tabel turunan `shift_cashier_breakdown`; transaksi, stok, dan nilai uang tidak diubah (Laba Rugi & Omzet memang sudah benar). Dijalankan otomatis oleh migrator saat deploy.

## [1.107.93] - 2026-10-25

### Fixed
- **Transaksi kasir yang tidak terdaftar saat buka shift tidak lagi hilang dari Riwayat Shift ketika shift ditutup paksa.** Penutupan paksa (termasuk auto-close 23.59 WIB) dulu menyusun breakdown kasir hanya dari `assignedCashiers` (snapshot saat shift dibuka), sehingga penjualan dari kasir lain yang bertransaksi di shift itu — kasus khas **bulk sale / PO Internal** pada shift backoffice yang dibuka satu orang tetapi menampung penjualan kasir lain — lenyap dari rekap shift begitu shift tertutup. Transaksinya tetap ada di tabel transaksi (Laba Rugi & Omzet tetap benar), tetapi tidak muncul di breakdown shift mana pun.
  - `forceCloseShift` kini memakai gabungan kasir yang sama seperti jalur settle normal & live breakdown: ditugaskan saat buka shift ∪ sesi kasir ∪ **kasir yang punya transaksi** ∪ kasir yang mencatat pengeluaran.
  - Breakdown force-close kini menyimpan kolom non-tunai (QRIS, Debit, Kredit, **Hutang**) selengkap jalur settle normal, bukan hanya kolom tunai — penjualan Hutang (mis. PO Internal) kini tampil di breakdown shift yang ditutup paksa.
  - Kasir yang terdaftar tetapi tanpa transaksi/pengeluaran tidak lagi menghasilkan baris breakdown kosong (disamakan dengan jalur settle normal).

## [1.107.92] - 2026-10-25

### Added
- **Tab "Ditolak" terpisah di Laporan Stock Opname.** SO yang ditolak (sering banyak dari percobaan hitung yang dibatalkan) dulu menumpuk di tab **Rekap SO** dan menutupi SO yang berarti. Kini ada tab **Ditolak** sendiri: **Rekap SO** hanya menampilkan SO yang tidak ditolak, dan semua SO ditolak pindah ke tab Ditolak. Tab **Produk Bermasalah** tidak berubah. Export CSV tetap mencakup seluruh rekap seperti sebelumnya.

## [1.107.91] - 2026-10-25

### Added
- **Input qty fisik per satuan di SO Besar (Back Office).** Di kolom **Fisik** tabel review SO Besar, produk yang punya lebih dari satu satuan kini menampilkan tombol **"⊞ Satuan"**. Petugas bisa mengetik jumlah per satuan yang biasa dilihat di rak (mis. `1 SAK` + `2 PCS`, atau `1 DUS` + `1 BOX` + `4 PCS`) dan total satuan dasarnya dihitung otomatis — tak perlu lagi memecah sendiri ke PCS. Tiap baris satuan menampilkan konversinya (`× 40 = 40`) dan total (`TOTAL = 52 PCS`), lalu jejak ringkas "1 SAK + 2 BOX" tetap terlihat di bawah kotak.
  - Hanya muncul untuk baris bersatuan dasar dengan lebih dari satu satuan; produk satu satuan tetap tampil satu kotak angka seperti biasa. Angka yang tersimpan & dibandingkan ke stok sistem tetap dalam satuan dasar, jadi Selisih, Nilai Selisih, Kunci, dan persetujuan tidak berubah. Mengetik langsung di kotak angka membatalkan rincian satuan.

### Changed
- **SO Besar tidak lagi selesai otomatis — ada tombol "Selesaikan SO Besar".** Dulu menyetujui item terakhir langsung menutup seluruh SO, sehingga tidak bisa menambah produk lagi dan terasa membingungkan. Sekarang menyetujui/menolak item **hanya mengunci angka & memperbarui stok item itu**; dokumen baru benar-benar selesai saat admin menekan tombol **Selesaikan SO Besar** di layar review. Jadi SO Besar bisa dikerjakan bertahap (berhari-hari) tanpa keburu tertutup.
  - Tombol aktif hanya setelah semua item sudah diputuskan dan tidak ada koreksi yang belum disimpan. Saat ditekan, dokumen dikunci dan stok item yang cocok otomatis ikut disamakan — sama seperti penutupan lama, hanya kini manual.
  - Hitung ulang dari POS yang hasilnya pas juga tidak lagi menutup SO otomatis.

## [1.107.90] - 2026-10-24

### Added
- **Verifikasi nominal setoran saat tutup shift — ketik dua kali di layar terpisah.** Setelah kasir mengisi total uang tunai, muncul langkah "Verifikasi" yang meminta mengetik ulang angkanya di layar baru (angka pertama tidak ditampilkan). Kalau tidak sama, kasir diminta menghitung & mengetik ulang dari awal. Mencegah salah nol seperti 10.000.000 jadi 1.000.000. Pemisah ribuan tetap tampil di kedua isian.

### Changed
- **Settlement wajib dicetak sebelum shift diselesaikan.** Di layar "Shift Ditutup!", tombol "Selesai" dan "Serah Terima ke Kasir Berikutnya" terkunci sampai kasir menekan "Cetak Settlement" dan struk benar-benar tercetak — supaya kasir tidak kelewat tidak mencetak. Tombol cetak berubah jadi "Cetak Lagi" setelah tercetak, dan tetap bisa ditekan ulang.

## [1.107.89] - 2026-10-24

### Added
- **Nomor karcis di Riwayat Grooming bisa diklik.** Di Laporan Grooming (tab Riwayat Grooming & tab Delivery), nomor karcis/nota kini jadi tautan yang membuka detail notanya di tab baru — memudahkan menelusuri kalau ada masalah (mis. nota grooming yang dibayar dengan hutang).
- **Angka "Nota" di Laporan Promo bisa diklik.** Pada tabel "Per promo" maupun "Peringkat toko", angka di kolom Nota kini membuka pop-up berisi daftar nota berpromo (tanggal, nomor nota, cabang, pelanggan, omzet, potongan). Tiap nomor nota di pop-up bisa diklik untuk membuka detail transaksinya di tab baru.
- **Pengaman: penjualan manual ke pelanggan cabang internal diblokir.** Nota ke pelanggan bertanda cabang internal (`is_internal_branch`) kini ditolak bila tidak diproses lewat "Impor PO Internal" (tanpa `source_ibt_id`). Mencegah barang keluar sebagai penjualan retail biasa yang tidak menambah stok cabang tujuan dan tidak mencatat transfer internal. Kasir diberi pesan agar memproses lewat PO Internal.

### Changed
- Memperbarui Next.js dan konfigurasi ESLint Next.js pada backoffice dan order-web ke versi 15.5.28.

### Fixed
- **Keranjang hasil "Proses" PO Internal tidak bisa lagi ditahan (Tahan/F8).** Daftar Tunggu (open bill) tidak membawa tautan ke PO Internal, jadi menahan lalu membuka kembali keranjang itu memutus tautannya: nota terbit sebagai RETAIL tanpa `source_ibt_id`, PO Internal-nya tak pernah ditandai terproses dan terus muncul di daftar walau barangnya sudah terjual (mis. IBT-20261024-0007 vs TRX-20261024-2308). Kini menahan keranjang PO Internal ditolak dengan pesan, sejalan dengan keranjang grooming.

## [1.107.88] - 2026-10-22

### Changed
- **Laporan Penjualan per Produk — Qty Terjual kini ditulis dalam satuan besar (mis. "28 SAK 23 PCS"), bukan hanya pcs.** Memakai satuan master produk (satuan dasar + konversi) untuk memecah qty dasar menjadi satuan terbesar→terkecil; berlaku di baris produk, baris per kelas harga, dan catatan retur. Produk tanpa konversi tetap tampil angka biasa + kode satuan dasar.
- **Laporan Laba Rugi — rincian per kelas harga sekarang per cabang, bukan global.** Bagian "Penjualan & Laba Kotor per Kelas Harga" diberi **dropdown pilih cabang** (Semua Cabang + tiap cabang yang punya penjualan). Catatan rekonsiliasi ikut menyesuaikan Pendapatan Laba Rugi cabang terpilih. Export CSV memuat rincian per cabang × kelas harga.

## [1.107.87] - 2026-10-22

### Added
- **Laporan Penjualan per Produk kini bisa dipecah per kelas harga (Retail / Reseller / Grosir / Member).** Klik nama produk untuk membuka rincian tiap kelas harga: qty terjual, harga realisasi, pendapatan, HPP, laba kotor, dan **margin %** per kelas — supaya kelihatan kelas mana yang omzetnya paling besar dan mana yang marginnya paling tebal.
  - Datanya diambil dari kelas harga yang tercatat di tiap baris nota, jadi transaksi lama pun ikut terpecah. Retur dikurangkan per kelas harga agar angkanya setara dengan baris induk produk.
  - Koreksi Revisi Harga Beli kiriman internal tetap ditampilkan di tingkat produk (bukan per kelas harga) karena tidak melekat ke satu kelas.
  - Margin kotor (%) juga muncul pada baris induk produk dan baris TOTAL.
  - Export CSV ikut memuat baris "Per kelas harga" dan kolom baru "Margin Kotor (%)".
- **Laporan Laba Rugi punya bagian baru "Penjualan & Laba Kotor per Kelas Harga".** Memecah omzet, HPP, laba kotor, dan margin % seluruh cabang per kelas harga (Retail / Reseller / Grosir / Member) dalam periode terpilih, sudah dikurangi retur per kelas.
  - Omzet dihitung dari nilai baris nota (sama dengan Laporan Penjualan per Produk), sehingga bila ada diskon/pajak tingkat nota, totalnya bisa beda tipis dari Pendapatan Laba Rugi — selisihnya ditampilkan sebagai catatan rekonsiliasi karena tidak melekat ke satu kelas harga.
  - Export CSV Laba Rugi ikut memuat blok rincian per kelas harga.

## [1.107.86] - 2026-10-21

### Added
- Diskon per barang kini punya pilihan **"Diskon %"** di popup Diskon kasir — selain potongan rupiah per pcs / per barang. Kasir mengetik persen bulat (1–100), potongannya dihitung dari nilai baris dan **dibulatkan ke bawah**. Persennya ikut tercetak di struk ("Diskon 10%") dan tampil di Laporan Riwayat Diskon ("Kemasan rusak (10%)").

## [1.107.85] - 2026-10-21

### Added
- **Hitung Ulang SO Besar yang sudah disetujui.** Di detail laporan SO Besar (status Disetujui) kini ada tombol **Hitung Ulang** untuk membuat dokumen verifikasi tertaut ke SO induk ("Hitung Ulang dari SO-…", catatan wajib). Dokumen ini hanya memuat item yang berselisih di SO induk (opsional menampilkan item yang cocok), diisi qty fisik ke-2 langsung di Back Office lewat tabel input SO Besar yang sudah ada, lalu disetujui per item untuk mengoreksi stok.
  - Pembanding = **stok sistem terkini**, sehingga semua transaksi (jual, PO masuk, retur, transfer) sejak SO induk disetujui sudah otomatis diperhitungkan. Kolom **Mutasi sejak SO Induk** menampilkan pergerakan itu agar jelas kenapa stok sistem kini berbeda dari hitungan SO induk.
  - Nilai selisih dokumen hitung ulang **diperlakukan sebagai koreksi** dan **tidak dijumlahkan** sebagai kehilangan baru pada ringkasan & daftar laporan stock opname. Detail SO induk menautkan dokumen hitung ulangnya, dan sebaliknya.

## [1.107.84] - 2026-10-21

### Added
- **Tombol Aktifkan / Nonaktifkan customer di Manajemen Customer.** Status customer (Aktif/Nonaktif) sekarang bisa diubah langsung dari kolom Status di daftar customer, tanpa perlu menghapus datanya.
  - Berguna untuk customer yang sudah tidak aktif tetapi punya riwayat transaksi sehingga tidak bisa dihapus.
  - Mengikuti pola tombol Order Online: sekali klik langsung tersimpan, bisa dikembalikan lagi kapan saja.
  - Hanya Owner dan GM yang dapat mengubah status customer (dibatasi di UI maupun API).
- **Kotak "Perkiraan Nilai Selisih" di Review SO Besar.** Menjumlahkan nilai barang plus (lebih) dan barang minus (kurang) dari item yang sudah disimpan/dikunci, lalu menampilkan Kehilangan Barang = nilai plus − nilai minus.
  - Hasil positif (kelebihan/surplus) berwarna hijau; hasil negatif (kekurangan, karyawan mengganti rugi) berwarna merah.
  - Nilai dihitung dari item yang sudah tersimpan — item yang masih draft (belum dikunci) belum punya nilai rupiah, jadi belum ikut dihitung.
- **Filter "Barang plus" dan "Barang minus" di Review SO Besar.** Memudahkan mengecek ulang produk mana saja yang fisiknya lebih maupun kurang dari sistem, lengkap dengan jumlah itemnya di pilihan filter.

### Fixed
- **Halaman Mutasi Stok tidak lagi berpotensi crash saat `useSearchParams()` bernilai null.** Pembacaan parameter URL (`q`, `branchId`, `from`, `to`) diberi guard `?.` supaya aman pada jalur render tanpa router context — sekaligus memperbaiki test `stock-logs-client` yang sebelumnya gagal.

## [1.107.83] - 2026-10-20

### Fixed
- Stock Opname Besar (Back Office): daftar produk tidak lagi lompat balik ke halaman pertama saat admin menyimpan/mengunci qty fisik atau menyetujui/menolak satu baris. Halaman kini hanya kembali ke awal saat pencarian atau filter status diganti — admin yang sedang menghitung di tengah daftar tidak kehilangan posisinya.

## [1.107.82] - 2026-10-18

### Added
- **Riwayat Pelunasan Piutang: filter metode bayar.** Daftar pelunasan kini bisa disaring menurut metode pembayaran (tunai / transfer / dll). Pilihan metodenya mengikuti data yang sedang tampil.
- **Riwayat Pelunasan Piutang: nomor Nota Asal bisa diklik.** Klik nomor nota membuka detail nota tersebut di tab baru, tanpa meninggalkan halaman pelunasan.

### Changed
- Halaman Riwayat Transaksi bisa langsung membuka detail satu nota lewat parameter `?trx=<nomor nota>` (dipakai oleh tautan Nota Asal di Riwayat Pelunasan).

## [1.107.81] - 2026-10-18

### Added
- Transfer Internal: baris penegasan di detail bahwa item yang tidak dikirim tidak memotong stok dan tidak ditagih, lengkap dengan tautan "Lihat Mutasi Stok" sebagai bukti.
- Halaman Mutasi Stok kini bisa dibuka terfilter lewat parameter URL (produk, cabang, rentang tanggal).

### Changed
- Transfer Internal: status "Diterima Penuh" kini disertai keterangan jumlah item yang diminta tapi tidak jadi dikirim, di daftar maupun detail.

## [1.107.80] - 2026-10-18

### Added
- **Promo "Beli X gratis Y" & "Bundling" kini bisa dibuat di layar Promo.** Form buat promo (Master
  Data → Promo, Owner & GM) punya dua bentuk baru: **Beli X gratis Y** (barang syarat + barang hadiah
  yang ditambahkan otomatis sebagai baris GRATIS Rp 0 sebanyak sekian pcs tiap kali promo terpakai —
  termasuk "beli 2 gratis 1" barang yang sama) dan **Bundling** (beberapa barang syarat harus ada
  bersama → potongan pada barang yang ditentukan). Keduanya mendukung kelipatan, maksimal per nota,
  batas kuota per cabang, dan syarat stok seperti promo lain. Hadiah gratis selalu di bawah modal,
  jadi peringatan "jual rugi" tetap muncul saat menyimpan. Bentuk baru ditandai "Baru" di form.
  (Promo baru ini belum berlaku di kasir sampai tahap berikutnya.)
- **Hadiah gratis muncul otomatis di keranjang kasir (promo "Beli X gratis Y").** Begitu barang syaratnya cukup di keranjang, baris hadiah "🎁 … GRATIS" muncul sendiri (qty sesuai kelipatan) dan terkunci — kasir tidak bisa menghapus atau mengubahnya; hadiah hilang/berkurang sendiri bila barang syaratnya dihapus atau qty-nya turun. Hadiah gratis tidak menambah total nota (tercatat Rp 0), stok hadiah tetap dipotong. Promo "Bundling" (beberapa barang syarat) memotong barang yang dipilih seperti promo potongan biasa.
- **Mesin promo mendukung hadiah barang gratis (beli X gratis Y) & bundling.** Dasar untuk promo
  "beli X gratis Y" (P4): mesin promo kini menghitung hadiah `GRATIS` sebagai barang gratis yang
  harus ditambahkan ke keranjang (keluaran baru `gifts`), menghitung nilainya sebagai potongan agar
  ikut pemilihan "paling murah untuk pelanggan" serta kuota pcs & syarat stok; bundling (beberapa
  barang syarat → potongan pada barang yang ditentukan) memakai mesin potongan yang sudah ada. Kolom
  `promo_package_no` (migrasi `0046`) disiapkan untuk menandai baris segrup satu paket, supaya retur
  nanti hanya boleh satu paket utuh. Belum ada perubahan di layar/kasir — bentuk promo ini belum bisa
  dibuat sampai tahap berikutnya.
- **Server menjadi hakim promo "Beli X gratis Y" & "Bundling" saat nota disimpan.** Dasar untuk
  promo hadiah gratis (P4): saat kasir menyimpan nota, server menghitung ulang hadiah dari barang
  yang dibeli, mencocokkannya dengan baris hadiah yang dikirim layar, dan menolak nota bila berbeda
  (layar lalu menghitung ulang). Baris hadiah tersimpan sebagai barang biasa seharga Rp 0 (potongan
  penuh tercatat sebagai promo), **stoknya tetap dipotong dan modalnya tetap dihitung** supaya laba
  tidak palsu. Baris syarat + hadiah dari satu kali pakai promo paket diberi nomor grup yang sama
  (untuk aturan "retur paket utuh" di tahap berikutnya). Membatalkan nota mengembalikan stok hadiah
  dan jatah kuotanya. Belum ada perubahan di layar kasir — baris hadiah otomatis menyusul di tahap
  berikutnya.
- Struk kini menampilkan baris **hadiah gratis** (promo beli X gratis Y / bundling) dengan tulisan **"GRATIS"** dan nama promonya di bawah barangnya, serta ikut dihitung di "Anda hemat" — baik struk pertama dari kasir maupun cetak ulang dari riwayat.

### Changed
- **Laporan Promo** kini menghitung barang **hadiah gratis** (promo beli X gratis Y / bundling): nilai hadiah masuk sebagai **potongan promo**, dan **modal (HPP) hadiah ikut mengurangi laba** promo itu — jadi laba promo hadiah tampil sebagai jual rugi sebesar modal barang yang digratiskan, bukan nol.
- Nota dari layar kasir kini ikut mengirim baris hadiah gratis ke server; server tetap menghitung ulang hadiah dari barang yang dibeli dan menolak bila tidak cocok (kasir diminta periksa & bayar lagi). Daftar tunggu tidak menyimpan hadiah — dihitung ulang dari isi keranjang + promo terbaru saat dibuka/dibayar.
- **Paket promo wajib diretur utuh:** kalau sebuah nota mengembalikan salah satu barang paket promo (barang syarat atau hadiah gratisnya), semua barang paket itu harus ikut diretur penuh sekaligus — tidak bisa meretur barang yang dibeli sambil menahan hadiah gratisnya, atau sebaliknya.
- **Koreksi nota mengunci barang paket promo:** baris hadiah gratis dan barang syarat paket promo tidak bisa diubah qty/harga atau dihapus lewat Koreksi; perbaikannya lewat batal nota atau retur.

## [1.107.79] - 2026-10-18

### Added
- Laporan Promo kini menampilkan jatah kuota per cabang untuk promo berkuota: jatah per cabang (pcs barang atau jumlah nota), serta berapa yang sudah terpakai dan sisanya tiap cabang. Bila laporan disaring satu cabang, hanya cabang itu yang ditampilkan.
- Layar **Promo** kini bisa mengatur **kuota per cabang** dan **syarat stok** saat membuat promo
  (lanjutan fondasi P3a). Di kotak baru "Batas kuota & stok": pilih **tanpa kuota**, **jatah pcs
  hadiah**, atau **jatah jumlah nota**, lalu isi jatahnya — tiap cabang memakai jatah yang sama
  dan dihitung sendiri-sendiri (tidak dicampur). Centang **"hanya tawarkan bila stok barang hadiah
  masih ada"** agar promo berhenti ditawarkan saat stok habis di cabang itu.
- **Daftar promo** menampilkan **sisa jatah per cabang** untuk promo berkuota, serta mencantumkan
  kuota & syarat stok pada rincian tiap promo. Perhitungan di kasir menyusul di tahap berikutnya.
- Promo otomatis sekarang bisa dibatasi **kuota per cabang** dan **syarat stok** (fondasi di mesin
  promo & database, migrasi `0045`). Tiap cabang punya jatah sendiri yang tidak dicampur. Kuota
  dipilih salah satu: **jatah pcs** (berapa pcs barang hadiah yang boleh kena promo) atau **jatah
  nota** (berapa nota yang boleh pakai promo). Bila jatah pcs mepet, sisanya dipotong sebagian (mis.
  sisa 2 dari pembelian 5 → 2 pcs kena promo). **Syarat stok:** bila dinyalakan, promo hanya
  ditawarkan selama stok barang hadiah di cabang itu masih ada. Layar pembuatan promo, perhitungan
  di kasir, dan laporan menyusul di tahap berikutnya.
- Saat nota disimpan, **server** kini menegakkan **kuota per cabang** dan **syarat stok** promo:
  sisa jatah dibaca sambil mengunci datanya (anti-rebutan antar kasir), promo dihitung ulang, dan
  pemakaian jatah ditambah di transaksi yang sama. Kiriman kasir yang tidak lagi cocok (jatah/stok
  keburu habis) ditolak supaya kasir menghitung ulang — jatah tidak pernah jebol minus.
- **Batalkan nota** mengembalikan jatah kuota yang terpakai nota itu; **retur tidak** (barang sempat
  terjual dengan promo) — sesuai keputusan owner 2026-10-18.
- Promo untuk layar kasir (`GET /api/pos/promos`) ikut mengirim **sisa jatah & stok barang hadiah**
  supaya perkiraan di layar mendekati keputusan server (promo diam-diam berhenti saat jatah/stok habis).

### Changed
- Layar kasir kini menghitung promo berkuota memakai sisa jatah per cabang & stok barang hadiah dari server: promo berhenti sendiri di keranjang saat jatah pcs/nota atau stok habis (jatah pcs mepet memotong sebagian). Sisa jatah dimuat ulang tiap selesai bayar agar nota berikutnya tidak ditolak karena jatah berubah. Keputusan akhir tetap di server (nota ditolak `PROMO_CHANGED` → layar muat ulang & hitung ulang).

## [1.107.78] - 2026-10-15

### Added
- **Laporan Promo** (menu Laporan, khusus Owner & GM): melihat seberapa laku tiap promo —
  jumlah nota, barang terjual, omzet, total potongan, dan laba — dibandingkan dengan masa sebelum
  promo (penjualan barang hadiah pada periode yang sama panjang tepat sebelumnya), lengkap dengan
  peringkat toko. Hanya membaca nota; nota yang dibatalkan tidak dihitung.
- **Menu Promo di Back Office** (Master Data → Promo, hanya Owner dan GM): daftar promo dengan keadaannya (Berjalan, Belum mulai, Berakhir, Dinonaktifkan), tombol **+ Buat promo**, dan tombol **Nonaktifkan**. Promo tidak bisa diubah atau dihapus — bila keliru, nonaktifkan lalu buat promo baru.
  - Bentuk promo yang bisa dibuat: potongan harga satu barang, harga khusus mulai sekian pcs, beli barang A → barang B lebih murah (bisa kelipatan dan dibatasi per nota), dan flash sale. Masa berlaku dalam WIB, bisa dibatasi jam tertentu tiap hari (boleh melewati tengah malam). Potongan berupa rupiah per pcs atau harga jadi per pcs, dengan pratinjau harga sebelum → sesudah promo.
  - Bila harga sesudah promo di bawah modal, muncul peringatan wajib pilih ("Batal, perbaiki dulu" / "Tetap buat (jual rugi)"); pilihan tetap buat tercatat atas nama pembuatnya.
  - **Saklar darurat** di atas halaman Promo: matikan / nyalakan semua promo sekaligus di semua cabang (bawaan menyala, tercatat).
- Layar kasir mengenali **promo otomatis**: promo yang sedang berlaku dihitung langsung di keranjang (memakai jam server), baris yang kena promo diberi tanda nama promo beserta potongannya, dan total sudah termasuk promo. (P2d)
- **Dasar promo otomatis (belum terlihat di layar).** Tabel promo (kepala promo, cabang, barang syarat, barang yang dipotong — migrasi `0044`) dan mesin promo yang menghitung potongan dari isi keranjang: jumlah minimal, kelipatan, maksimal per nota, potong per pcs atau harga jadi, hanya golongan Retail, masa berlaku dan jam (WIB), serta satu barang hanya ikut satu promo — yang paling murah untuk pelanggan.
  - Belum ada layar atau kasir yang memakainya; penjualan, struk, dan laporan tidak berubah. Layar Promo dan kasir menyusul di tahap berikutnya.
- **Server menjadi hakim promo saat nota kasir disimpan.** Server menghitung ulang promo dengan mesin promo memakai **jam server (WIB)**, promo di database, saklar darurat, dan golongan pelanggan. Bila promo yang dikirim layar kasir berbeda (promo baru mulai, sudah berakhir, dimatikan, atau jumlah potongannya lain), nota **ditolak sebelum apa pun tersimpan** dengan pesan untuk kasir, supaya layar menghitung ulang. Yang cocok mencatat potongan **PROMO** di catatan potongan per baris beserta salinan aturan promonya saat itu.
  - Barang promo tidak bisa sekaligus diberi diskon manual; nota berpromo tidak bisa memakai diskon total nota.
  - Penjualan Grosir, PO Internal, pesanan portal, nota sinkron offline, dan pelanggan Reseller/Grosir **di luar promo**; ongkos kirim tidak pernah kena promo.
  - Rute baru untuk layar kasir: promo aktif cabang itu + jam server + keadaan saklar darurat.
- Struk kasir kini menampilkan **nama promo** di bawah barang yang kena promo otomatis (menggantikan tulisan "Diskon" biasa) dan ikut menghitungnya di kalimat "Anda hemat". Berlaku untuk struk pertama (printer kasir, cetak browser, gambar) maupun cetak ulang dari Riwayat kasir dan detail nota di Back Office.

### Changed
- Baris keranjang yang sedang kena promo tidak lagi menampilkan tombol "+ Diskon" — promo dan diskon manual tidak bisa digabung dalam satu barang (promo yang dipakai).
- Layar bayar mengirim potongan promo tiap barang ke server; bila promo berubah saat nota disimpan (mulai/berakhir/dimatikan), nota ditolak dan layar memuat ulang promo lalu menghitung ulang supaya kasir memeriksa dan membayar lagi.

### Fixed
- Struk pertama sesudah nota berpromo kini menurunkan nilai barangnya sesuai potongan promo, sehingga jumlah seluruh barang sama dengan total yang dibayar (sebelumnya baris masih menampilkan harga sebelum promo).

## [1.107.77] - 2026-10-15

### Fixed
- Manajemen Harga: baris satuan non-dasar yang hanya punya modal (mis. satuan Dus hasil terima PO di gudang yang belum berharga jual) kini ikut tampil, sehingga modalnya kelihatan. Sebelumnya baris satuan selain satuan dasar hanya muncul kalau sudah punya harga jual di cabang itu, sehingga modal dari penerimaan PO seakan "tidak muncul".

## [1.107.76] - 2026-10-13

### Fixed
- **Riwayat Grooming & Bonus tidak lagi menampilkan "Terjadi kesalahan" bila tanggal di alamat halaman bukan tanggal kalender.** Tanggal yang tidak ada (mis. bulan 13) kini diabaikan dan laporan kembali ke bulan berjalan, sama seperti Riwayat Diskon. Hanya terjadi bila alamat halaman diketik tangan; pemilih tanggal di layar tidak terpengaruh.

## [1.107.75] - 2026-10-13

### Added
- **Laporan Riwayat Diskon** (Laporan → Riwayat Diskon; hanya Owner dan GM). Menampilkan barang apa saja yang dipotong harganya — berapa kali, total potongan, jenis, dan alasannya. Klik satu barang untuk melihat nota-notanya: kapan, nomor nota, cabang, oleh siapa, jumlah × harga, potongan, dan alasan.
- Empat jenis potongan dipisah: **diskon kasir** (beralasan), **promo**, **potongan tanpa alasan** (potongan per barang di Penjualan Grosir dan nota lama), dan **diskon nota (tidak per barang)** untuk nota lama yang memakai diskon total nota.
- Nota yang dibatalkan dan gratis ongkir tidak dihitung. Laporan ini hanya membaca nota — tidak mengubah apa pun.
- **Diskon per barang di kasir.** Tiap barang di keranjang punya tombol **+ Diskon**: kasir mengisi potongan (per pcs atau untuk barang itu) dan **wajib memilih alasan**. Potongan per pcs ikut berubah bila jumlah barangnya diubah. Di tab Grooming, tombol yang sama ada di tiap kucing pada daftar Terima Kucing. Diskon ikut tersimpan di daftar tunggu.
- **Persiapan diskon per barang (belum ada perubahan di layar).** Tabel catatan potongan per baris nota (migrasi 0043) serta dua "mesin" aturan: mesin diskon manual (potongan per pcs / per baris, alasan wajib, batas diskon — bawaan tanpa batas) dan mesin nilai bersih baris (satu rumus "berapa yang benar-benar dibayar untuk satu barang", termasuk hitungan uang kembali retur).
- **Server kasir siap menerima diskon per barang (belum ada perubahan di layar).** Saat nota disimpan, diskon yang diisi per barang diperiksa ulang oleh mesin diskon manual (alasan wajib, tidak melebihi harga barangnya, tidak di barang gratis ongkir, tidak digabung diskon total nota, hitungan harus cocok) lalu dicatat per barang: berapa potongannya, alasannya, dan kasir yang memberi. Nota yang hitungannya tidak cocok ditolak utuh dengan pesan untuk kasir. Diskon total nota cara lama masih diterima sampai layar kasir diganti.
- **Struk menampilkan diskon per barang.** Di struk (printer kasir, cetak lewat browser, dan gambar struk), potongan dicetak tepat di bawah barangnya — baris barang memuat harga penuh, lalu "Diskon -…" — dan di bawah TOTAL ada kalimat **"Anda hemat Rp …"** yang menjumlahkan diskon barang dan gratis ongkir. Cetak ulang dari Riwayat kasir dan dari detail nota Back Office menampilkan hal yang sama.

### Changed
- **Koreksi nota mengunci barang yang sudah didiskon.** Barang berdiskon per barang tidak bisa diubah jumlah/harganya atau dihapus lewat Koreksi (gunakan batal nota atau retur); barang lain di nota yang sama tetap bisa dikoreksi. Koreksi juga tidak bisa dipakai untuk menambah diskon — diskon hanya lewat tombol Diskon di kasir.
- **"Total Diskon" di tutup shift ikut menghitung diskon per barang** — di struk tutup shift, pratinjau tutup shift, rekap estafet, dan Riwayat Shift Back Office. Gratis ongkir tetap tidak dihitung sebagai diskon.
- Melanjutkan nota dari daftar tunggu: diskon per barang ikut kembali dan potongannya dihitung ulang.
- **Tombol "+ Diskon" di layar bayar dihapus.** Diskon total nota diganti diskon per barang, sehingga satu nota tidak bisa didiskon dua kali. Layar bayar hanya menampilkan jumlah diskon barang yang sudah dipotong.
- Ongkos kirim tidak punya tombol diskon (pakai centang Gratis ongkir), dan keranjang PO Internal tidak bisa didiskon.
- **Bonus groomer & pengantar memakai mesin nilai bersih baris.** Rumusnya dipindah ke satu tempat; angka bonus tidak berubah.
- **Uang kembali retur pelanggan = yang benar-benar dibayar.** Barang yang dulu dijual dengan diskon (diskon total nota, potongan per barang di Penjualan Grosir, gratis ongkir) sekarang diretur sebesar nilai sesudah diskon, bukan harga penuh. Retur sebagian mendapat bagian yang sebanding, dan jumlah semua retur satu barang tidak pernah melebihi yang dibayar pelanggan. Barang tanpa diskon tidak berubah. Layar retur menampilkan keterangan "dibayar Rp … (sesudah diskon)" dan perkiraan uang kembalinya memakai hitungan yang sama.

### Fixed
- Koreksi nota pada nota yang punya gratis ongkir **dan** diskon total nota menghilangkan diskon notanya (tagihan naik tanpa terlihat). Sekarang diskon nota dipertahankan.
- Laporan Riwayat Diskon tidak lagi menampilkan "Terjadi kesalahan" bila tanggal di alamat halaman bukan tanggal yang ada di kalender (mis. bulan 13) — laporan kembali menampilkan bulan berjalan.
- **Barang yang returnya dibatalkan bisa diretur lagi.** Dulu layar menampilkan barang itu masih bisa diretur, tetapi saat disimpan ditolak "melebihi sisa".
- Struk yang dicetak lewat browser dan gambar struk dulu tidak menampilkan potongan per barang sama sekali.
- Struk Penjualan Grosir di printer kasir mencetak potongan per barang dua kali (di bawah barangnya dan lagi sebagai "Diskon" di bawah daftar barang). Sekarang sekali saja; "Subtotal / Diskon" di bawah daftar barang hanya untuk diskon nota.

## [1.107.74] - 2026-10-12

### Changed
- **Pencarian produk sekarang per kata di semua layar.** Mengetik "bolt ikan" menemukan "BOLT DRY IKAN ..." — setiap kata harus ada, tetapi urutan dan kata di antaranya bebas. Sebelumnya hanya Kasir, Penjualan Grosir, pilih produk di PO, dan Master Data Produk yang begitu; layar lain menuntut nama diketik berurutan persis.
  - Berlaku di: Master Harga (termasuk ekspor harga), Cetak Barcode, Stock Opname (tabel input, saran produk, kandidat hitung), kotak pilih produk di form-form, Log Penyesuaian Stok, Peringatan Margin, dan laporan Utang Stok.
  - Hanya cara menyaring daftar — tidak ada data yang berubah.

## [1.107.73] - 2026-10-12

### Fixed
- **Daftar Master Data Produk tidak lagi melompat ke halaman 1 saat mencentang produk, mengedit, mengaktifkan/menonaktifkan, atau menghapus.** Halaman yang sedang dibuka tetap; daftar hanya kembali ke halaman pertama saat pencarian atau filter (kategori, brand, status) diganti.
- **Pencarian di Master Data Produk sekarang per kata.** Mengetik "bolt ikan" menemukan "BOLT DRY IKAN ..." — setiap kata harus ada di nama, SKU, atau barcode, tetapi urutan dan kata di antaranya bebas. Sebelumnya nama harus diketik berurutan persis.

## [1.107.72] - 2026-10-12

### Added
- **Tanda "Belum ada berat" di daftar Master Data Produk.** Produk barang yang berat satuan terkecilnya masih kosong (atau 0) diberi tanda kuning di samping namanya, supaya mudah dicari dan dilengkapi. Tanda yang sama tampil di halaman detail produk.
  - Produk jasa (grooming, ongkir) tidak diberi tanda karena memang tidak punya berat.
  - Produk yang satuan terkecilnya GRAM atau KG tidak diberi tanda — beratnya sudah pasti.

### Changed
- **Mesin berat: berat satuan besar (dus, sak, dst.) sekarang selalu dihitung otomatis = isi × berat 1 satuan terkecil.** Tonase di surat jalan Penjualan Grosir (cetak baru maupun cetak ulang) memakai hitungan ini. Sebelumnya berat dus/sak bisa diketik sendiri di tab Satuan dan sering tidak cocok dengan isinya, sehingga tonase salah.
  - Isian "Berat (gram)" di tab Satuan diganti tampilan berat hasil hitungan (tidak bisa diketik). Angka lama yang pernah diketik tidak dihapus dari data, hanya tidak dipakai lagi.
  - Produk dengan satuan terkecil GRAM selalu dihitung 1 gram dan KG selalu 1.000 gram, apa pun yang tertulis di data produk.
  - Label di form produk diperjelas menjadi "Berat 1 satuan terkecil (gram)".

### Fixed
- **Berat produk berangka pecahan tidak lagi berisiko gagal disimpan.** Berat dibulatkan ke gram terdekat saat disimpan.

## [1.107.71] - 2026-10-12

### Added
- **Nilai gratis ongkir di Pengaturan** (Back Office → Pengaturan → Groomer & Pengantar). Bawaan **Rp 10.000** (ongkir standar toko), hanya Owner/GM yang bisa mengubah, setiap perubahan tercatat. Nota lama tidak ikut berubah.
- **Struk lebih jelas untuk pelanggan.** Ongkir dicetak **"Ongkos kirim 15.000"** (tanpa "15 METER x 1.000"). Gratis ongkir dicetak "Ongkos kirim 10.000" lalu **"GRATIS ONGKIR -10.000"**, dan di bawah total **"Anda hemat Rp 10.000 (gratis ongkir)"**. Berlaku di semua cara cetak (printer kasir, Bluetooth, cetak browser, gambar struk) dan saat cetak ulang dari riwayat.
- **Ringkasan antaran** di Laporan → Riwayat Grooming & Bonus: jumlah antaran (berbayar · gratis), ongkir diterima, dan gratis ongkir yang ditanggung toko — untuk dibandingkan dengan catatan bensin.

### Changed
- **Gratis ongkir selalu bernilai ongkir standar.** Saat kasir mencentang "Gratis ongkir" (tab Kasir) atau "Gratis antar-jemput" (tab Grooming), ongkir otomatis menjadi nilai standar dari Pengaturan dan tidak ditagih; kasir tidak perlu menghitung jarak. Server menolak gratis ongkir dengan nilai lain.
- Aturan & tampilan ongkir kini dipusatkan di satu "mesin ongkir", dijaga pemeriksaan otomatis supaya tidak ada bagian yang tertinggal saat aturan ongkir berubah.

### Fixed
- **Laporan Penjualan per Produk** mengurangi potongan per baris dua kali. Tidak pernah terlihat karena potongan per baris belum pernah dipakai, tetapi gratis ongkir akan membuat baris ongkir tampil minus. Angka lama tidak berubah (potongan per baris lama semuanya 0).

## [1.107.70] - 2026-10-12

### Added
- **Pengantaran barang mencatat pengantar.** Bila nota di tab Kasir berisi ongkos kirim, layar bayar menampilkan pilihan **"siapa yang mengantar?"** (orang internal yang terdaftar sebagai pengantar) dan tombol Bayar baru bisa ditekan sesudah dipilih. Tidak perlu alamat, pelanggan, atau tanda "sudah diantar" — cukup pengantarnya.
- **Bonus pengantar untuk antar barang**: 50% dari ongkos kirim sesudah diskon, sama seperti delivery grooming. Tampil di Laporan → Riwayat Grooming & Bonus (bagian "Delivery & Antar Barang", bertanda **Antar barang** atau **Grooming**). Nota yang dibatalkan atau ongkir yang diretur tidak dihitung.
- **Gratis ongkir tercatat.** Di kotak pengantar ada centang **"Gratis ongkir"** (tab Grooming: **"Gratis antar-jemput"**). Kasir tetap mengisi qty ongkir sebenarnya; bila dicentang, ongkir tidak ditagih ke pelanggan, pengantar tetap tercatat **tanpa bonus**, dan nilainya tampil di laporan sebagai "ditanggung toko". Tidak dicentang = ongkir tertagih seperti biasa.

### Changed
- **Ongkos kirim hanya boleh satu baris per nota** (gabungkan qty-nya). Nota grooming tetap mengatur ongkirnya dari tab Grooming (pilihan Delivery).
- Daftar tunggu lama yang berisi ongkir: hapus baris ongkirnya lalu tambahkan lagi dari daftar produk, supaya pilihan pengantar muncul.

## [1.107.69] - 2026-10-12

### Added
- **Mesin delivery (antar-jemput) untuk grooming — belum ada layarnya di kasir.** Nota grooming boleh membawa satu baris ongkos kirim dengan nama pengantar dan alamat. Alamat wajib, tersalin ke data pelanggan, dan boleh dilengkapi di kunjungan berikutnya.
  - Satu nota paling banyak satu delivery. Delivery selesai saat kucing terakhir di nota itu diserahkan.
  - Nota dibatalkan atau baris ongkir diretur → delivery ikut batal; bila returnya dibatalkan, delivery pulih.
- **Groomer & Pengantar dalam satu daftar.** Di Pengaturan, tiap nama bisa ditandai Groomer (memandikan), Pengantar (antar-jemput), atau keduanya. Nama yang sudah ada tetap sebagai groomer.
- **Pengaturan → Groomer.** Owner/GM mendaftarkan nama groomer yang nanti dipilih kasir untuk tiap kucing dan menjadi dasar bonus. Groomer bisa dinonaktifkan (tidak dihapus) dan namanya bisa dibetulkan; setiap perubahan tercatat. Groomer berlaku di semua cabang.
- **Master Data → Data Kucing.** Daftar kucing pelanggan: nama, jenis, warna, umur, pemilik, dan nomor HP — bisa dicari dari nama kucing, nama pemilik, atau nomor HP.
  - Pemilik baru yang didaftarkan di sini otomatis menjadi pelanggan (golongan Retail).
  - Nomor HP yang sudah dipakai pelanggan lain ditolak supaya satu orang tidak terdaftar dua kali; layar menawarkan untuk memakai pelanggan yang sudah ada.
  - Umur diisi dalam tahun dan bulan, dan bertambah sendiri seiring waktu.
  - Kucing bisa dinonaktifkan (tidak dihapus).
- **Daftar kucing di halaman detail pelanggan.**
- **Izin baru** "Kelola Groomer" (Owner, GM) dan "Kelola Data Kucing" (Owner, GM, Manager, Kasir). Pengguna yang sedang login perlu keluar lalu masuk lagi agar izin barunya terbaca.
- **Mesin pencatatan grooming (belum ada layarnya).** Nota yang dibuat dari tab Grooming nanti membawa data per ekor: kucing, groomer, dan kondisi kucing saat diterima. Tiap ekor tercatat sendiri dengan nomor karcis (nomor nota / urutan) dan status Dikerjakan → Diambil.
  - Data yang tidak sah (kucing bukan milik pelanggan di nota, groomer atau kucing nonaktif, lebih dari satu ekor per baris, tanpa pelanggan) membatalkan seluruh nota — tidak ada nota grooming setengah jadi.
  - Nota dibatalkan → semua grooming di nota itu ikut batal. Baris jasa diretur → grooming itu batal; bila returnya dibatalkan, grooming pulih.
  - Daftar grooming per cabang menampilkan LUNAS / BELUM LUNAS dari piutang nota; kucing boleh ditandai diambil walau belum lunas.
  - Cetak karcis dihitung, supaya cetak ulang bisa diberi tanda.
- **Izin baru** "Terima & Serahkan Kucing Grooming" (Owner, GM, Manager, Kasir).
- **Riwayat Grooming & Bonus (Back Office → Laporan).** Satu halaman berisi tiga bagian, bisa disaring per tanggal, cabang, groomer, status bayar, dan dicari lewat nama kucing / pemilik / nomor HP / nomor nota. Bawaan menampilkan bulan berjalan.
  - **Laporan Jasa & Bonus:** jumlah grooming, pendapatan jasa, dan bonus per groomer, per jasa, per cabang, serta bonus pengantar. **Bonus groomer 10%** dari harga jasa sesudah diskon; **bonus pengantar 50%** dari ongkos kirim sesudah diskon; dibulatkan ke bawah. Diskon nota dibagi sebanding ke tiap baris (contoh: jasa Rp 100.000 didiskon jadi Rp 80.000 → bonus Rp 8.000). Grooming yang notanya dibatalkan atau barisnya diretur tidak dihitung. Grooming yang belum lunas tetap dihitung, dengan kolom tersendiri "di antaranya belum lunas".
  - **Riwayat Grooming:** semua kucing yang diterima beserta kondisi, groomer, harga, bonus, status, dan tanda LUNAS / BELUM LUNAS.
  - **Delivery:** daftar antar-jemput beserta pengantar, alamat, ongkir, dan bonusnya.
- **Ganti Groomer.** Bila kasir salah pilih groomer, Owner/GM bisa menggantinya dari Riwayat Grooming. Alasan wajib diisi; siapa, kapan, dari siapa ke siapa, dan alasannya tercatat dan tampil di riwayat ("lihat jejak"). Bonus mengikuti groomer yang baru. Grooming yang sudah dibatalkan tidak bisa diganti. Nota dan uangnya tidak disentuh.
- **Tanda "Grooming" di Laporan Piutang** pada tagihan yang berasal dari tab Grooming ("Bayar saat ambil"), supaya terbedakan dari piutang belanja biasa.
- **Tab Grooming di kasir.** Tab baru di sebelah Kasir, berisi empat bagian: Terima Kucing, Sedang Dikerjakan, Hotel (segera hadir), dan Sudah Selesai.
  - **Terima Kucing:** ketik nama atau nomor HP pemilik — bila sudah terdaftar, kucingnya langsung muncul; bila belum, daftarkan pemilik dan kucingnya di tempat. Untuk tiap ekor pilih jasa, satu groomer, dan tulis kondisi kucing hari itu.
  - **Delivery (antar-jemput):** pilih Ya/Tidak. Bila Ya, isi alamat (terisi otomatis dari data pelanggan dan boleh dilengkapi), pilih pengantar, dan isi qty ongkos kirim. Ongkir dihitung sekali per nota.
  - **Bayar:** "Lunas sekarang" atau "Bayar saat ambil (piutang)". Keduanya memakai layar bayar kasir yang biasa, jadi diskon, bayar pecah, dan struk bekerja seperti di tab Kasir.
  - **Karcis dua lembar per ekor** tercetak setelah nota tersimpan: satu untuk konsumen (bukti ambil), satu untuk groomer. Cetak ulang diberi tanda "CETAK ULANG".
  - **Sedang Dikerjakan:** daftar kucing yang masih di toko dengan tanda LUNAS / BELUM LUNAS dan DIANTAR. Tombol "Diambil" / "Sudah diantar", dan "Bayar & Ambil" untuk nota yang belum dibayar.
  - **Sudah Selesai:** riwayat per tanggal, bisa dicari, hanya untuk dilihat (termasuk kondisi kucing saat diterima).
  - Menerima kucing membutuhkan shift yang terbuka, sama seperti transaksi kasir.
- **Tombol "Tambah belanja" di tab Grooming.** Untuk pelanggan yang menitipkan kucing sekaligus belanja barang: daftar grooming (dan ongkos kirim delivery-nya) pindah ke keranjang tab Kasir, kasir menambahkan barangnya, lalu dibayar **satu nota**. Begitu nota tersimpan, layar kembali ke tab Grooming dan karcis tiap kucing tercetak.
  - Di keranjang tab Kasir, baris grooming tampil terkunci: tidak bisa diubah jumlahnya, tidak digabung dengan baris lain, dan pelanggan nota terkunci ke pemilik kucing. Bila batal, tekan "Lepas grooming" — barang belanjaan tetap di keranjang.
- **Produk bisa ditandai sebagai Jasa (tanpa stok).** Di form produk Back Office ada pilihan **Jenis**: Barang atau Jasa Grooming. Hanya Owner/GM yang boleh mengubahnya, dan setiap perubahan jenis tercatat di jejak audit.
  - Empat produk grooming (Kumplit, Kutu/Jamur, Premium, Sehat) langsung ditandai jasa oleh rilis ini. Hotel Cat belum diubah.
  - Barang yang masih punya sisa stok tidak bisa dijadikan jasa sampai stoknya dibereskan.

### Changed
- **Ongkos kirim sekarang jasa (tanpa stok).** Menjual ongkir tidak lagi membuat stok minus atau catatan utang stok. Ongkir tetap bisa dijual dari tab Kasir untuk antar barang.
- **Harga ongkir menjadi Rp 1.000 per satuan; besar ongkir diisi lewat qty** (contoh: qty 15 = Rp 15.000). Tiga tarif lama (25.000 / 15.000 / 10.000) tidak dipakai lagi. Perubahan harga ini tercatat di jejak audit; nota lama tidak berubah.
- **Pencarian pemilik/kucing lewat nomor HP** hanya mencocokkan nomor bila yang diketik memang nomor — angka di dalam nama tidak lagi ikut dicocokkan ke nomor HP orang lain.
- **Pelunasan piutang di kasir bisa diarahkan ke satu nota.** Dipakai tombol "Bayar & Ambil": uangnya melunasi nota grooming itu, bukan piutang lama pelanggan yang lain. Pelunasan dari tab Piutang tidak berubah (tetap piutang tertua dulu).
- **Jasa grooming hanya dijual lewat tab Grooming.** Produk grooming tidak lagi muncul di daftar produk tab Kasir, dan server menolak nota grooming yang tidak membawa data kucing dan groomer — supaya karcis, riwayat, dan bonus groomer selalu lengkap. **Ongkos kirim tetap ada di tab Kasir** (dipakai juga untuk antar barang).
- **Nota berisi grooming tidak bisa ditahan (Tunggu).** Tombol Tahan menolak dengan pesan yang jelas; nota barang biasa tetap bisa ditahan seperti sebelumnya.
- **Menjual jasa tidak lagi memotong stok.** Nota tetap tercatat sebagai penjualan seperti biasa (uang, shift, dan laporan penjualan tidak berubah), tetapi stok tidak menjadi minus dan tidak muncul catatan utang stok baru. Modal jasa dicatat nol.
  - Membatalkan nota atau meretur baris jasa hanya mengembalikan uangnya — stok tidak bergerak.
  - Nota grooming lama (sebelum rilis ini) tidak diubah; bila dibatalkan, stoknya tetap dikembalikan seperti dulu. Stok minus dan utang stok lama dibiarkan apa adanya.
  - Di layar kasir, produk jasa menampilkan "Jasa — tanpa stok" sebagai ganti peringatan stok kosong.
- **Baris jasa tidak bisa diubah lewat Koreksi nota.** Baris barang pada nota yang sama tetap bisa dikoreksi. Untuk jasa gunakan batal nota atau retur.
- **Produk jasa tidak bisa masuk dokumen stok.** Jasa tidak muncul di pilihan PO, PO Internal/transfer, Bulk Sale, stock opname, penyesuaian stok, barang rusak, retur supplier, dan katalog portal pesanan; bila tetap dikirim, server menolaknya dengan pesan yang jelas.

## [1.107.68] - 2026-10-11

### Fixed
- **"Gagal menyimpan transaksi" karena nomor transaksi kembar.** Nomor transaksi memakai 4 angka acak per hari, sehingga beberapa kali sehari dua transaksi mendapat nomor yang sama dan kasir harus menekan simpan lagi. Sekarang bila nomornya kembar, sistem otomatis mencoba lagi dengan nomor baru (sampai 5 kali) tanpa kasir perlu mengulang. Bentuk nomor transaksi tidak berubah. Berlaku untuk kasir, Bulk Sale, dan kirim PO Internal. Pengaman transaksi dobel (Bayar tertekan dua kali / internet lambat) tidak diubah.

## [1.107.67] - 2026-10-11

### Added
- **Tanda "Baru" juga di dalam halaman**, tepat di tambahan barunya — supaya jelas apa yang baru, bukan hanya menunya: kotak **Foto Bukti Transfer** di form pembayaran; kolom **Metode / Bukti** di Riwayat Pelunasan serta kolom bukti di riwayat pembayaran Hutang Supplier dan detail pelanggan (tempat tautan "Lihat bukti" muncul); **daftar pilih kiriman** di form Retur Internal; kotak **Saldo Internal** di Hutang Piutang Internal; baris **Estafet** di Riwayat Shift; tab **Belum Ada Harga** di daftar PO. Tetap hilang sendiri 7 hari setelah rilis.

## [1.107.66] - 2026-10-11

### Added
- **Tanda "Baru" di menu dan kotak fitur yang baru rilis.** Tanda hijau kecil "Baru" muncul di samping nama menu (menu samping Back Office, menu atas kasir, menu Produk di kasir) dan di kotak pilihan jenis retur, supaya staf tahu ada fitur baru. Tanda tampil selama 7 hari sejak tanggal rilis lalu hilang sendiri. Saat ini menandai: Purchase Orders, Hutang Supplier, Retur Barang, Hutang Piutang Internal, Riwayat Shift, Piutang, Riwayat Pelunasan, dan Retur Barang di kasir.
- **Pilih kiriman dari daftar di form Retur Internal.** Di form Barang Dikembalikan dan Revisi Harga Beli (kasir & Back Office) ada pilihan "pilih dari daftar kiriman": menampilkan kiriman yang sudah diterima dan bisa diretur, **yang terbaru di atas**, lengkap dengan cabang pengirim/penerima, waktu terima, nomor nota, dan nilainya; bisa disaring dengan mengetik. Memilih satu baris sama dengan mengetik nomornya lalu menekan Cari, jadi nomor IBT tidak perlu diketik manual. Kasir hanya melihat kiriman dari/ke cabangnya sendiri. Mengetik nomor seperti biasa tetap bisa.

## [1.107.65] - 2026-10-11

### Changed
- **Proses rilis kini membuang paket aplikasi lama di server secara otomatis** (menyisakan 6 versi terakhir), supaya disk server tidak penuh lagi. Tidak ada perubahan pada layar, data, atau hitungan aplikasi.

## [1.107.64] - 2026-10-11

### Added
- **Foto bukti transfer (opsional) saat mencatat pembayaran di Back Office.** Kotak "Foto Bukti Transfer" muncul bila metode bayarnya non-tunai, di: **Catat Pembayaran ke Supplier** (halaman Hutang Supplier dan detail PO), **Bayar hutang** dan **Lunasi Sekaligus** di detail pelanggan, serta **Bayar** di Laporan Piutang. Foto boleh dikosongkan — tidak ada isian baru yang wajib. Foto diperkecil otomatis sebelum diunggah.
- Tautan **"Lihat bukti"** di riwayat pembayaran Hutang Supplier, riwayat pembayaran di detail pelanggan, dan Laporan Pelunasan Piutang untuk membuka fotonya.

### Changed
- Unggah foto (dipakai juga oleh Barang Rusak dan form retur) kini hanya menerima berkas gambar (JPG, PNG, WEBP, maksimal 15 MB) dan memeriksa login di rutenya sendiri; nama berkas dibuat oleh server.
- Hutang internal antar cabang, pelunasan piutang lewat layar kasir, dan pembayaran penjualan di kasir **tidak berubah**.

## [1.107.63] - 2026-10-11

### Fixed
- **Mutasi Stok kini mencatat pembatalan retur pelanggan.** Sebelumnya retur yang dibatalkan hanya tampil sebagai barang masuk ("Retur"), padahal stoknya sudah dipotong lagi — sehingga angka Mutasi Stok tidak cocok dengan stok. Sekarang ada baris baru **"Batal Retur"** (barang keluar) pada jam pembatalan, lengkap dengan alasan dan nama yang membatalkan; di Laporan Stok kolom "Retur" menampilkan angka bersih (retur dikurangi yang dibatalkan). Retur lama yang pernah dibatalkan ikut tampil benar. Hanya laporan yang berubah — stok, uang, dan piutang tidak disentuh.

## [1.107.62] - 2026-10-11

### Added
- **Batalkan retur** pada Retur Supplier Luar yang sudah disetujui (Back Office → Retur Supplier Luar, khusus Owner/GM, alasan wajib, popup wajib pilih). Dokumen tidak dihapus — statusnya menjadi **Dibatalkan** dan semua akibatnya dibalik berjejak: stok masuk lagi dengan modal yang sama, potongan tagihan PO dibatalkan (baris pembayaran negatif **BATAL RETUR** di riwayat Hutang Supplier), saldo supplier dari retur itu dikurangi. Ditolak bila saldo itu sudah terpakai membayar tagihan lain (RI3b).
- **Tarik pengajuan**: pengaju boleh menarik pengajuan retur supplier miliknya yang masih menunggu persetujuan (POS & Back Office); status **Ditarik**, tanpa efek stok/uang (RI3b).
- Mutasi Stok: jenis baru **Batal Retur Supplier** (stok masuk lagi); baris retur keluarnya tetap tampil. Cetakan retur menampilkan keterangan pembatalan.
- Fondasi database **Retur Internal** (migrasi 0034, belum ada layar): tabel dokumen retur internal (jenis **Barang Dikembalikan** / **Revisi Harga Beli**, kode IBT + nota Bulk Sale asal, cabang pengaju/penerima/pengirim, kolom persetujuan, penarikan & pembatalan), tabel baris barangnya (qty, harga lama, harga usulan, harga final), dan buku **Saldo Internal** per pasangan cabang penerima → pengirim. Riwayat pembayaran hutang internal mendapat penanda untuk baris otomatis (bukan uang kas); pembayaran lama tidak berubah (RI4).
- Layar **Retur Internal → Barang Dikembalikan** di POS (Produk → Retur Barang → Retur Internal) dan Back Office (Retur Barang → Retur Internal): ketik **kode transaksi** (nomor transfer IBT atau nota Bulk Sale) → pilih barang & qty dari kiriman itu → alasan + penjelasan (+ foto bila ada) → ajukan. Form menampilkan cabang pengirim/penerima, sisa hutang internal, dan perkiraan berapa yang memotong hutang / jadi Saldo Internal (RI6).
- **Permintaan Persetujuan** punya antrean baru **Retur Internal**: popup wajib pilih yang menjelaskan apa yang terjadi saat disetujui (stok keluar dari penerima & masuk ke pengirim, nota Bulk Sale diretur, hutang dipotong / jadi Saldo Internal); tolak wajib beralasan. Angka penanda menu ikut menghitung pengajuan Retur Internal (RI6).
- Riwayat Retur Internal per cabang (pengaju, penerima, dan pengirim sama-sama melihat), tombol **Tarik pengajuan** (pengaju), **Batalkan retur** (Owner/GM, Back Office, alasan wajib), dan **cetak** Surat Retur Internal (RI6).
- **Revisi Harga Beli** (mesin di belakang layar, layarnya menyusul di RI9): dokumen untuk kiriman internal yang harga notanya salah. Pemohon mengisi harga yang benar, Owner/GM menyetujui dan boleh mengubah harga final. Saat disetujui **stok tidak bergerak**; modal sisa stok kiriman itu di toko dibetulkan, hutang internal kiriman itu dipotong sebesar selisih (kelebihannya jadi Saldo Internal yang langsung memotong tagihan lain; bila harga direvisi **naik**, tagihannya bertambah), dan modal terbaru toko ikut dibetulkan (RI8).
- Laporan Laba Rugi: kolom **Penyesuaian Modal (Revisi Harga Beli)** — modal barang kiriman yang sudah terjual/terpakai sebelum harganya dibetulkan (nota penjualan lama tidak diubah) — dan koreksi pendapatan cabang pengirim sebesar selisih harga. Hanya tampil bila ada revisi di periode itu; ikut di Export CSV (RI8).
- **Batalkan** Revisi Harga Beli yang sudah disetujui (Owner/GM, alasan wajib) dan **tarik** pengajuan yang masih menunggu. Pembatalan ditolak bila tidak bisa dibalik bersih (stok kiriman sudah terjual sejak revisi, saldonya sudah terpakai, atau sudah ada dokumen lain sesudahnya) — jalan keluarnya Revisi Harga Beli baru (RI8).
- **Retur Internal → Revisi Harga Beli (layar):** kotak "Revisi Harga Beli" di menu Retur Internal (POS & Back Office) sekarang bisa dipakai. Cari kode transaksi asal (nomor IBT / nota Bulk Sale), isi **harga yang benar** hanya pada barang yang harganya salah, tulis penjelasan, lalu ajukan. Stok tidak bergeser.
- **Popup penyetuju Revisi Harga Beli** di Permintaan Persetujuan: tampil harga lama, harga usulan pemohon, dan kolom **harga final** yang boleh diubah Owner/GM. Sebelum menyetujui, popup memperlihatkan perubahan tagihan internal, berapa barang yang **sudah terjual / terpakai** dan berapa modalnya dikoreksi, serta sisa stok yang modalnya diganti ke harga final.
- Riwayat, antrean persetujuan, dan cetak dokumen Retur Internal kini membedakan jenisnya: Revisi Harga Beli menampilkan harga lama → harga baru dan "tagihan turun / naik", termasuk Penyesuaian Modal setelah disetujui.
- **Batalkan revisi** (Owner/GM, alasan wajib) dan **Tarik pengajuan** (pengaju) untuk Revisi Harga Beli dari daftar Retur Internal.
- **Saldo Internal otomatis**: saldo toko di cabang pengirim (kelebihan dari Retur Internal) langsung memotong tagihan internal terbuka yang **paling lama** untuk pasangan cabang yang sama; bila belum ada tagihan terbuka, saldo menunggu dan otomatis memotong tagihan berikutnya saat kiriman baru diterima. Setiap pemotongan tercatat sebagai baris **SALDO INTERNAL** di Riwayat pembayaran (keterangannya menyebut nomor Retur Internal, nomor IBT, dan nomor nota Bulk Sale asal saldo) dan di jejak audit. **Bukan uang kas** — tidak membuat catatan Pendapatan & Pengeluaran (RI7).
- Hutang Piutang Internal: kotak **Saldo Internal yang belum terpakai** per pasangan cabang (hanya tampil bila ada sisa) (RI7).
- Mesin **Retur Internal — Barang Dikembalikan** (belum ada layar, menyusul RI6): pengajuan wajib memakai kode transaksi (nomor IBT atau nota Bulk Sale) dan qty tidak boleh melebihi sisa kiriman yang diterima. Saat disetujui Owner/GM, dalam satu langkah: stok cabang penerima keluar, stok **cabang pengirim** (Gudang atau toko) masuk lagi dengan modal nota, nota Bulk Sale pengirim diretur, hutang internal kiriman itu dipotong dan kelebihannya menjadi **Saldo Internal**. Ditolak bila stok di cabang penerima sudah tidak ada. Tolak, tarik pengajuan (hanya pengaju), dan **Batalkan** (semua efek dibalik berjejak; ditolak bila stok pengirim sudah tidak cukup atau saldonya sudah terpakai) (RI5).
- Mutasi Stok & Ringkasan Mutasi: jenis baru **Retur Internal** (keluar dari penerima, masuk ke pengirim, dan pembaliknya saat dibatalkan) (RI5).

### Changed
- Qty barang PO dari retur yang ditarik atau dibatalkan bisa diretur lagi lewat pengajuan baru.
- Kotak **Retur Internal** di layar pilihan retur sekarang bisa dibuka (sebelumnya "Segera hadir"). Pilihan **Revisi Harga Beli** di dalamnya masih "Segera hadir" (RI6).
- Barang Dikembalikan atas kiriman yang harganya sudah direvisi memakai **harga hasil revisi**; pembatalannya ditolak bila harga kiriman direvisi sesudah retur itu disetujui (RI8).
- Batch stok dari terima transfer internal kini mencatat baris kiriman asalnya (dipakai Revisi Harga Beli; data lama tidak diubah) (RI8).
- Laporan **Penjualan per Produk**: pendapatan produk di cabang pengirim ikut dikoreksi oleh Revisi Harga Beli kiriman internal (tulisan kecil "revisi harga −…" di bawah angkanya, kolom baru di Export CSV). Qty tidak berubah karena barangnya tidak bergerak; totalnya sama dengan Laba Rugi (RI8b).
- **Dashboard**: omzet hari ini cabang pengirim dan perkiraan laba kotor cabang penerima ikut memperhitungkan Revisi Harga Beli yang disetujui hari itu, sama dengan Laba Rugi (RI8b).
- Batalkan Retur Internal ditolak bila saldo dari retur itu sudah terpakai memotong tagihan lain; hutang yang terbuka lagi karena pembatalan ikut dipotong saldo lain yang masih ada (RI7).
- Riwayat pembayaran Hutang Piutang Internal menampilkan baris otomatis sebagai **RETUR INTERNAL** / **SALDO INTERNAL** / **BATAL RETUR INTERNAL** (bukan uang kas) (RI5).
- Pintu masuk retur kini dua kotak besar **"Retur Supplier Luar"** dan **"Retur Internal"** (POS: Kelola Produk → Retur Barang; Back Office: Pembelian → Retur Barang). Kotak Retur Internal masih bertanda "Segera hadir". Form Retur ke Supplier tidak berubah, judulnya menjadi "Retur Supplier Luar" dengan tautan kembali ke pilihan retur (RI3).

## [1.107.61] - 2026-10-11

### Added
- Retur ke Supplier: alasan baru **"Barang tidak datang / kurang kirim"** — untuk barang yang sudah dikonfirmasi diterima (stok sudah masuk) tetapi belakangan ketahuan tidak ikut terkirim. Bisa dipilih di POS dan Back Office, tampil di daftar retur, layar persetujuan, dan cetak dokumen retur. Cara potong stok & tagihan sama seperti alasan lain.

## [1.107.60] - 2026-10-11

### Removed
- Tombol **Hapus** di Master Data → Supplier dihilangkan, dan permintaan hapus supplier dari luar layar ikut ditolak. Supplier yang tidak dipakai cukup **dinonaktifkan** supaya riwayatnya tetap ada dan perubahannya tercatat di audit (prinsip "tanpa hapus").

## [1.107.59] - 2026-10-11

### Added
- **Supplier aktif/nonaktif** (Master Data → Supplier): kolom Status dan tombol **Nonaktifkan / Aktifkan** dengan jendela konfirmasi wajib pilih; setiap perubahan tercatat di audit (`SUPPLIER_DEACTIVATE` / `SUPPLIER_ACTIVATE`). Supplier nonaktif tidak muncul di pilihan **PO baru** dan **Retur ke Supplier**, dan server menolak dokumen baru dengan supplier nonaktif. PO, hutang, dan riwayat lama tetap utuh dan tetap menampilkan nama supplier tersebut.

### Changed
- Supplier bawaan sistem lama **Gudang**, **Repack**, dan **Return** dinonaktifkan (keputusan owner): pasokan dari Gudang lewat PO Internal, Repack dulu dipakai untuk memecah SAK → PCS, Return dulu dipakai untuk mengumpulkan barang retur.

## [1.107.58] - 2026-10-11

### Added
- **Retur ke Supplier** — dokumen baru (nomor `RS-YYYYMMDD-XXXX`) untuk barang yang sudah diterima lalu dikembalikan ke supplier (kadaluarsa, rusak, salah kirim). Bisa diajukan dari POS (Produk → Retur ke Supplier) dan Back Office (Pembelian → Retur ke Supplier). PO asal dipilih dari daftar PO supplier itu (boleh tanpa PO); qty dibatasi sisa yang diterima di PO tersebut. Penjelasan alasan wajib, foto per barang opsional.
- Persetujuan retur oleh Owner/GM di **Permintaan Persetujuan** (antrean "Retur ke Supplier", ikut dihitung di angka menu). Saat disetujui: stok keluar FIFO, tagihan PO asal dipotong (tercatat di riwayat bayar dengan metode RETUR), kelebihannya — atau seluruh nilai retur tanpa PO — masuk **Saldo Supplier**. Retur tanpa PO memakai modal terakhir dan harganya bisa diubah penyetuju. Penolakan wajib beralasan.
- **Saldo Supplier** tampil di Hutang Supplier, dan bisa dipakai lewat pilihan "Bayar dari Saldo Supplier" di jendela Catat Pembayaran (juga dari detail PO).
- Cetak dokumen retur (A4) untuk diserahkan ke supplier/sopir, dari POS maupun Back Office.
- Mutasi Stok & Laporan Stok: jenis mutasi baru "Retur ke Supplier".

### Changed
- Barang Rusak: pilihan tindak lanjut "Retur ke Supplier" dihapus — retur ke supplier sekarang lewat dokumennya sendiri supaya tagihan ikut dipotong dan tidak tercatat dobel.
- Back Office: Owner/GM lintas cabang memilih **Cabang retur** di atas form (PO asal & stok yang dipotong ikut cabang itu). Akun cabang tetap terkunci ke cabangnya sendiri.
- Jendela Setujui Retur memakai harga faktur PO terbaru dan menampilkan perubahan harga bila faktur PO dicocokkan ulang setelah retur diajukan.

### Fixed
- Mutasi Stok menampilkan laporan Barang Rusak yang masih menunggu atau sudah ditolak sebagai stok keluar, padahal stoknya tidak pernah dipotong. Sekarang hanya yang disetujui, pada jam disetujui.
- Laba Rugi ikut mengurangi laba dengan laporan Barang Rusak yang ditolak/menunggu. Sekarang hanya yang disetujui, dihitung pada **tanggal disetujui** (sama dengan Mutasi Stok dan laporan rincian barang rusak).

## [1.107.57] - 2026-10-11

### Added
- Struk settlement shift ke-2 (estafet) kini memuat **Rekap Hari Ini**: angka ringkas tiap shift hari itu (tunai, non-tunai, hutang, pengeluaran, pelunasan piutang tunai, omzet, kas disetor) beserta totalnya, dan daftar transaksi non-tunai seluruh shift hari itu dikelompokkan per shift. Rekonsiliasi kas (kas harus ada, disetor, selisih) tetap hanya untuk shift yang ditutup. Cetak ulang dari Riwayat Shift di backoffice ikut menampilkan rekap yang sama.
- Riwayat Shift: shift kasir satu cabang di hari yang sama (estafet) tampil sebagai satu baris **"Estafet N shift"** berisi total hari itu (kas expected, kas real, selisih, status setoran "x/y diverifikasi"). Klik ▶ untuk melihat rincian tiap shift beserta tombol Detail & verifikasi setorannya (tetap per shift). Tombol **Detail Hari** menampilkan angka tiap shift berdampingan + total dan bisa mencetak struk gabungan. Pengelompokan tidak dipakai saat filter Status/Setoran aktif; shift buatan backoffice (penjualan grosir) tidak ikut digabung.

### Changed
- Kotak "Shift Ditutup!" di kasir sekarang menutupi seluruh layar dan hanya bisa ditinggalkan lewat tombolnya: tombol Esc dan tombol Kembali browser tidak berlaku, muat ulang/tutup tab meminta konfirmasi.
- Tombol "Serah Terima ke Kasir Berikutnya" hanya muncul saat menutup shift 1; shift ke-2 dst. langsung selesai.

## [1.107.56] - 2026-10-10

### Added
- **Tahap PO baru di daftar Purchase Orders: Rencana · Disetujui · Diterima · Belum Ada Harga · Selesai · Semua.** Tab Transit (tidak pernah dipakai) digabung ke Disetujui. "Belum Ada Harga" = stok sudah masuk tapi harga faktur belum diisi; PO lama otomatis Selesai.
- **Kolom Status Bayar di daftar PO**: Belum Bayar / Sebagian / Lunas / Terlambat N hari / Menunggu Faktur.
- **Form Terima Barang: Qty Datang dan Harga Beli diisi saat barang datang**, keduanya mulai kosong (dulu qty otomatis = qty pesan dan tidak pernah dihitung ulang).
  - Pengingat "rencana Rp X · terakhir Rp Y" di samping kolom harga, plus tombol "Samakan harga kosong dengan harga rencana".
  - Harga yang diketik langsung menjadi harga faktur (modal stok & hutang). Harga dikosongkan → PO masuk "Belum Ada Harga"; stok tetap masuk dengan harga perkiraan.
  - Peringatan berupa jendela wajib klik sebelum disimpan: barang diisi 0 (tidak datang), barang tanpa harga, dan harga beda ≥ 30% dari harga terakhir.
- **Tombol "Batalkan Input Penerimaan"** sebelum Setujui Penerimaan (alasan wajib, tercatat di audit `PO_RECEIVING_CANCELLED`): qty input dihapus, PO kembali ke Disetujui. Stok belum berubah sehingga tidak ada yang dibalik.
- **Jendela wajib pilih setelah Setujui Penerimaan dan setelah harga faktur diisi**: "Apakah PO ini dibayar sekarang?" [Nanti (Tempo)] / [Catat Bayar] — Catat Bayar membuka form pembayaran yang sama dengan halaman Hutang Supplier. Bila masih ada harga menyusul: tagihan sementara (perkiraan) + [Mengerti].
- **Hutang Supplier: tab "Menunggu Faktur"** untuk PO yang harga fakturnya belum lengkap — tagihan ditampilkan sebagai perkiraan (harga rencana, atau modal terakhir bila rencana kosong), dipisah dari hutang pasti, tanpa tombol bayar.
- **Pengingat "terakhir Rp X" di samping kolom harga** pada form Buat PO dan Isi Harga Beli / Cocokkan Faktur.

### Changed
- Setujui Penerimaan kini memakai jendela konfirmasi wajib pilih (bukan konfirmasi bawaan browser).
- Isi Harga Beli: barang yang menunggu faktur dimulai kosong, tidak lagi otomatis memakai harga rencana.
- Detail PO "Belum Ada Harga": tombol **Isi Harga Beli** pindah ke pita kuning tepat di bawah kotak judul (sebelum tabel Item PO), bukan di bagian Aksi paling bawah. Form Isi Harga Beli / Cocokkan Faktur kini berupa jendela popup. Sisa tagihan saat menunggu faktur ditampilkan sebagai perkiraan (≈).
- Barang menunggu faktur tidak lagi menimpa modal di Manajemen Harga dengan harga rencana saat penerimaan disetujui; modal baru diperbarui setelah harga faktur diisi.

## [1.107.55] - 2026-10-10

### Added
- **Halaman Hutang Supplier (menu Pembelian → Hutang Supplier).** Tampilan mengikuti Laporan Piutang. Menampilkan tagihan setiap PO supplier yang sudah diterima: tagihan, sudah bayar, sisa, dan status, dengan filter supplier, cabang, serta pencarian no. PO / faktur.
  - Tombol **Catat Pembayaran** membuka popup (izin `payable.pay`: OWNER, GM, MANAGER, FINANCE) untuk mencatat pembayaran penuh atau sebagian, lengkap dengan tanggal bayar, metode, no. bukti transfer, dan catatan.
  - Tanggal bayar bisa diisi mundur (tidak boleh melewati hari ini) supaya pembayaran lama yang terjadi di luar sistem bisa dicatat belakangan.
  - Popup **Riwayat** pembayaran per PO (tanggal, nominal, metode, bukti, pencatat).
  - Pembayaran supplier belum dicatat ke Pendapatan & Pengeluaran (sesuai keputusan owner).
- **Status pembayaran supplier di detail PO.** Detail PO yang sudah diterima menampilkan status bayar, tagihan, sudah bayar, sisa, dan tautan ke halaman Hutang Supplier.
- **Jatuh tempo hutang supplier.** Dihitung dari tanggal penerimaan PO disetujui + termin supplier (Master Data → Supplier, 0 = tunai). Halaman Hutang Supplier mendapat kolom Jatuh Tempo (tanda terlambat / ≤ 7 hari), tab **Terlambat**, dan kartu **Lewat Jatuh Tempo** & **Jatuh Tempo ≤ 7 Hari**; detail PO ikut menampilkan jatuh tempo.
  - Tidak disimpan ke database: mengubah termin supplier langsung menggeser jatuh tempo semua tagihan supplier itu yang belum lunas.
- **Hutang Piutang Internal: Catat Pembayaran pakai popup** seperti Laporan Piutang, ditambah **tanggal bayar** (boleh mundur, tidak boleh ke depan). Catatan otomatis di Pendapatan & Pengeluaran kedua cabang ikut memakai tanggal bayar tersebut.
- **Hutang Piutang Internal: popup Riwayat** pembayaran per IBT (tanggal, nominal, metode, bukti, pencatat). Pembayaran lama tanpa metode ditandai "tidak tercatat".

### Changed
- **Hapus Hutang internal wajib mengisi alasan** (minimal 5 huruf) lewat popup yang menjelaskan akibatnya: sisa tagihan direlakan, stok **tidak** kembali ke pengirim, nota & pembayaran lama tidak berubah, dan tidak bisa dibatalkan.
  - Alasan disimpan di catatan hutang; siapa & kapan direkam di audit (`IBP_WAIVED`) dan tampil di popup Detail/Riwayat.
  - User non-global hanya bisa menghapus hutang yang piutangnya milik cabangnya (cabang pengirim).
  - Tombol Catat Pembayaran / Hapus Hutang kini mengikuti izin `payable.pay` / `payable.waive`, bukan daftar jabatan tetap.

### Fixed
- **Status hutang supplier ikut dihitung ulang saat faktur PO dikoreksi.** Sebelumnya hutang yang sudah lunas tetap berstatus Lunas walau faktur dikoreksi naik, sehingga sisanya tidak bisa dibayar.
- **Metode bayar hutang supplier dibatasi 20 karakter** sesuai kolom database, agar tidak gagal tersimpan dengan pesan kesalahan server.

## [1.107.54] - 2026-10-10

### Added
- **Kolom "Pelanggan / Pihak" di Timeline Mutasi Stok (Ringkasan Stok per Produk).** Setiap baris kini menunjukkan ke mana atau dari mana barang bergerak, supaya penelusuran barang yang selisih lebih mudah.
  - Penjualan, void, koreksi nota, dan retur: nama pelanggan di nota. Nota tanpa pelanggan ditandai "Umum".
  - Bulk Sale PO Internal: nama customer internal cabang tujuan (mis. "Toko Pusat (Internal Cabang)").
  - Pembelian (PO): nama supplier. Transfer internal masuk/keluar: nama cabang asal/tujuan.
  - Opname, penyesuaian, barang rusak, dan pecah satuan: "-" (tidak ada pihak luar).
  - Halaman Mutasi Stok belum ikut berubah.

## [1.107.53] - 2026-10-10

### Fixed
- **Filter cabang dan pencarian produk di halaman Utang Stok (Oversell) kini benar-benar menyaring tabel.** Sebelumnya tombol **Tampilkan** hanya mengubah alamat halaman, sementara tabel tetap menampilkan daftar awal (semua cabang, tanpa pencarian).

## [1.107.52] - 2026-10-10

### Fixed
- **Barang yang kembali karena nota dibatalkan (void) kini melunasi utang stok produk itu lebih dulu.** Sebelumnya barang yang kembali selalu masuk utuh sebagai batch baru, sehingga utang stok yang terbuka tetap menggantung dan Ringkasan Stok menampilkan stok lebih besar dari kenyataan.
  - Kasus nyata: nota 3 SAK diajukan void, lalu nota pengganti 2 SAK dibuat sebelum void disetujui (stok saat itu 0, jadi tercatat utang 2 SAK). Setelah void disetujui, Ringkasan Stok menampilkan 3 SAK padahal stok sebenarnya 1 SAK. Sekarang 3 SAK yang kembali melunasi utang 2 SAK, sisanya 1 SAK masuk batch.
  - Void nota yang dulu terjual melebihi stok kini juga melunasi utang stok milik nota itu sendiri, alih-alih menambah batch yang barangnya tidak pernah ada.
  - Modal penjualan yang utangnya dilunasi disesuaikan ke modal asli nota yang di-void. Pelunasan tercatat dengan sumber `VOID_REVERSAL` dan nomor nota yang di-void.
  - Penerimaan PO dari supplier tidak berubah. Retur, transfer internal, dan koreksi nota belum ikut melunasi utang stok.
  - Data lama yang sudah terlanjur tidak cocok tidak ikut diperbaiki; dibereskan lewat Stock Opname.

## [1.107.51] - 2026-10-08

### Removed
- **Fitur Resolusi Selisih SO dihapus.** Urusan keuangan dari selisih SO (kerugian toko, tagihan ke karyawan) sudah ditangani sistem lain. Mulai sekarang, hasil SO cukup menampilkan nilai selisihnya saja.
  - Menu **Resolusi Selisih SO** dan halaman `/inventory/stock-opname/resolusi` dihapus, beserta endpoint API untuk membuat, membatalkan, dan melihat antrean resolusi.
  - Tab **Resolusi Selisih** di Laporan Hasil Stock Opname dihapus. Tab Rekap SO dan Produk Bermasalah tetap ada, begitu juga ringkasan Nilai Selisih (minus/plus).
  - Kolom **Resolusi** di halaman detail SO dihapus.
  - Permission `stock_opname.resolve` tidak lagi di-seed.
  - Data resolusi yang sudah tercatat tidak dihapus. Tabel `so_variance_resolutions` dan `so_resolution_employee_charges` tetap ada sebagai arsip. Koreksi stok dari resolusi "ditemukan" yang sudah terjadi juga tetap berlaku.

## [1.107.50] - 2026-10-08

### Added
- Bulk Sale: di bawah kotak harga tiap produk kini tampil harga terakhir yang dibayar customer yang sama untuk produk & satuan itu (beserta tanggal; arahkan kursor untuk nomor nota, qty, dan diskon). Riwayat diambil dari nota Bulk Sale cabang yang sama saja; nota yang di-void atau menunggu void tidak dihitung (kanban #57)
- Bulk Sale: kotak harga berubah kuning dengan tanda "⚠ beda dgn terakhir" bila harga yang diketik berbeda dari harga terakhir customer — hanya peringatan, tidak menghalangi simpan

## [1.107.49] - 2026-10-08

### Added
- Daftar Tunggu kini menahan stok (reservasi, kanban #56): barang yang sedang ditahan di Daftar Tunggu POS maupun Bulk Sale cabang yang sama dihitung sebagai "ditahan".
  - Pencarian produk POS menampilkan "Stok · ditahan · tersedia", dan memperingatkan bila seluruh stok sudah ditahan.
  - Pencarian produk Bulk Sale menampilkan qty ditahan & tersedia; peringatan "Stok kurang" di baris Bulk Sale ikut memperhitungkan yang ditahan.
  - Stok fisik, FIFO, dan HPP tidak berubah — reservasi otomatis lepas begitu daftar tunggu dilanjutkan atau dihapus.

### Changed
- Input nominal/harga kini menampilkan pemisah ribuan saat diketik (mis. `1.250.000`), nilai yang dikirim tetap angka bulat. Berlaku di: pembayaran hutang PO Internal, pembayaran piutang (Laporan Piutang), entri Arus Kas, harga beli di Penyesuaian Stok & resolusi Stock Opname (termasuk tanggungan karyawan), harga beli PO & pencocokan faktur, harga modal default produk, matriks modal & tier harga per produk, koreksi modal batch di Ikhtisar Stok, filter "Nilai Minimum" laporan stok, harga/diskon/bayar di Bulk Sale, modal estimasi di form PO Internal kasir, serta harga & nominal bayar di Edit Transaksi POS (kanban #55).

### Fixed
- PO Internal: saat cabang tujuan menerima lebih sedikit dari yang dikirim, selisihnya kini dikembalikan ke stok cabang pengirim — sebelumnya dianggap kerugian pengiriman sehingga stok pengirim minus (kasus IBT-20261006-0004, kanban #56).
  - PO Internal yang sudah jadi nota Bulk Sale: selisih diretur otomatis dari nota itu (nomor RTN, alasan "Selisih terima IBT-…"), jadi stok kembali dengan modal aslinya dan penjualan cabang pengirim sama dengan hutang cabang penerima.
  - PO Internal biasa (tanpa nota): selisih langsung ditambahkan balik ke stok pengirim memakai modal cabang pengirim.
  - Kalau selisih tidak bisa dinyatakan dalam satuan nota (mis. kurang 1 PCS padahal nota per DUS), penerimaan ditolak dengan pesan agar diselesaikan Owner/GM.

## [1.107.48] - 2026-10-07

### Added
- Hutang Piutang Transfer Internal: **Catat Pembayaran** kini wajib memilih **metode bayar** (Tunai, Transfer, QRIS, dll.) supaya jelas uangnya lewat mana.
- Setiap pembayaran hutang internal otomatis tercatat di **Pendapatan & Pengeluaran**: pengeluaran "Bayar Hutang Internal" di cabang pembayar dan pendapatan "Terima Piutang Internal" di cabang penerima, lengkap dengan nomor PO Internal, metode bayar, dan nomor bukti. Laba Rugi tidak terpengaruh.
- PO Internal: nama **penerima** (user yang menekan Terima) beserta waktu terimanya tampil di detail PO Internal backoffice ("Diterima Oleh") dan di detail PO Internal kasir.
- Kasir: setelah memproses PO Internal jadi transaksi, layar sukses pembayaran kini punya tombol **Kirim Sekarang** untuk langsung mengubah status ke Dalam Pengiriman, tanpa membuka tab Menunggu Pengiriman. Pengiriman tetap manual supaya masih ada jeda untuk membatalkan.
- Kasir: **Serah Terima Shift**. Saat kasir pulang dan kasir lain melanjutkan, kasir pertama menutup shift-nya seperti biasa (settlement & laporan sendiri), lalu menekan **Serah Terima ke Kasir Berikutnya** di layar sukses. Kasir berikutnya login dan membuka shift baru; modal awalnya otomatis terisi modal shift sebelumnya yang ditinggal di laci (masih bisa diubah). Uang tiap kasir tidak lagi bercampur dalam satu settlement.
- **Tutup shift otomatis pukul 23.59 WIB.** Shift yang masih terbuka di semua cabang ditutup paksa otomatis oleh sistem. Kas nyata dicatat Rp 0, sehingga selisihnya terlihat di Riwayat Shift sampai setoran diverifikasi finance. Penutup tercatat "Sistem (otomatis 23.59)". Kalau server sempat mati tepat jam itu, shift yang kelewatan ditutup begitu kasir dibuka lagi.

### Changed
- Tanggal di semua tampilan transaksi internal kini disertai **jam**: daftar & detail PO Internal (backoffice dan kasir), Transfer Masuk, daftar PO Internal di kasir, dan Piutang Internal.

## [1.107.47] - 2026-10-07

### Added
- Bulk Sale → Daftar Tunggu: tombol **Surat Jalan** di tiap draf yang ditahan, untuk mencetak surat jalan tanpa harga (bernomor "DRAF …") agar bisa dicocokkan dengan sistem lama sebelum transaksinya dibuat.
- Purchase Order: nama pembuat PO tampil di halaman detail ("Dibuat oleh …") dan di kolom tanggal daftar PO.
- Tombol periode **Bulan Lalu** (tanggal 1 s/d akhir bulan sebelumnya) di Laporan Laba Rugi dan Penjualan per Produk. Tombol ini juga muncul di Laporan Barang Rusak dan Riwayat Transaksi karena memakai pilihan periode yang sama.

### Changed
- Clone ke Bulk Sale kini hanya bisa dilakukan untuk nota yang sedang menunggu persetujuan void atau sudah di-void. Untuk nota yang masih berlaku, tombolnya diganti keterangan "tersedia setelah void nota ini diajukan", supaya tidak ada dua nota aktif berisi barang yang sama.
- Jendela pilih produk **Bulk Sale**: Enter (atau klik) pada produk kini membuka isian ringkas **Qty · Satuan · Tier** di bawah baris itu; Enter lagi memasukkannya ke daftar dengan nilai tersebut, lalu kursor kembali ke kotak cari. Qty tidak perlu lagi diisi satu per satu di tabel belakang. Produk yang sudah ada di daftar (satuan & tier sama) ditambah sebanyak qty yang diisi. PO Internal tetap memakai tier termurah sebagai bawaan.
- Jendela pilih produk **Purchase Order**: pola yang sama, isiannya **Qty · Satuan · Harga Beli** (terisi modal terakhir; dikosongkan = harga menyusul).
- **Retur kini wajib disetujui OWNER/GM, seperti void.** Tombol di halaman Retur berubah jadi "Ajukan Retur Barang": isian langsung diperiksa (sisa qty, cabang, status nota), lalu masuk ke **Permintaan Persetujuan** dengan label RETUR beserta daftar barang dan nilainya. Stok, potongan piutang, dan laporan baru berubah setelah disetujui. Kalau ditolak, tidak ada yang berubah.
- Retur tidak bisa diajukan untuk nota yang sedang menunggu void, sudah di-void, atau masih punya pengajuan lain yang belum diputuskan.
- Pengajuan retur yang belum diputuskan tidak menahan settle shift, karena retur tidak mengubah angka setoran shift.

### Fixed
- Permintaan Persetujuan: koreksi transaksi yang gagal diterapkan karena konflik stok tidak lagi tercatat "Disetujui". Pengajuannya kembali ke "Menunggu" supaya bisa dicoba ulang atau ditolak.

## [1.107.46] - 2026-10-07

### Fixed
- Purchase Order: mengubah harga faktur kini ikut memperbarui **Total PO** di header detail PO (sebelumnya tetap angka lama). Total hutang supplier dihitung dari barang bagus saja (qty terima − rusak), sama seperti saat penerimaan disetujui.
- Purchase Order: koreksi harga faktur pada PO yang penerimaannya sudah disetujui kini benar-benar memperbarui modal di **Manajemen Harga**. Sebelumnya hampir selalu terlewat diam-diam karena catatan penerimaan PO itu sendiri dianggap "barang masuk yang lebih baru". Perubahan modal ≥30% tetap masuk antrean tinjauan modal.
- Purchase Order: harga faktur yang dibiarkan kosong tidak lagi tampil sebagai Rp 0 di daftar item dan form Cocokkan Harga Faktur; yang dipakai harga PO.

## [1.107.45] - 2026-10-06

### Added
- **PO bisa dibuat dengan harga beli menyusul (kanban #49).** Untuk supplier yang mengirim barang lebih dulu dan invoice belakangan, kolom Harga Satuan di form Buat PO boleh dikosongkan (ada tombol "Kosongkan semua harga"). Barang tetap bisa diterima dan disetujui seperti biasa.
  - Selama harga belum diisi, batch stok dari PO itu memakai modal terakhir produk sebagai perkiraan (bukan Rp 0), supaya HPP penjualan sementara tidak nol. Hutang supplier untuk item tersebut tercatat Rp 0 sampai harganya diisi.
  - Tab baru **Harga Belum Diisi** di daftar Purchase Order, plus badge "Harga belum diisi (N item)" di kolom status dan banner di halaman detail PO.
  - Tombol **Isi Harga Beli** di detail PO (form Cocokkan Harga Faktur yang sudah ada) mengisi harga sebenarnya.

### Changed
- **Jendela pilih produk di Bulk Sale dan Purchase Order tidak menutup sendiri.** Setelah produk dipilih, jendela tetap terbuka untuk produk berikutnya dan baru tertutup lewat tombol **Selesai** atau Esc; klik di luar jendela tidak lagi menutupnya. Produk yang barusan dimasukkan ditampilkan di jendela, dan di Bulk Sale baris yang sudah ada di daftar ditandai.
- **Harga faktur kini ikut mengganti modal batch stok dari PO itu.** Sebelumnya mengisi/mengubah harga faktur setelah penerimaan disetujui hanya memperbarui modal di Manajemen Harga dan hutang supplier, sementara batch stok tetap bermodal harga PO. Perubahan modal batch dicatat di audit log (`PO_INVOICE_BATCH_COST`). Porsi stok yang sudah terjual sebelum harga faktur diisi tetap ber-HPP perkiraan.

## [1.107.44] - 2026-10-05

### Fixed
- Retur kini mengurangi penjualan, bukan hanya memotong piutang:
  - **Laba Rugi**: pendapatan dan HPP dikurangi retur yang diproses dalam periode (berdasarkan tanggal retur), sehingga laba kotor & laba bersih ikut turun. Nilai retur ditampilkan di bawah angka pendapatan/HPP dan ikut ke Export CSV.
  - **Penjualan per Produk**: qty, pendapatan, dan HPP produk dikurangi retur; produk yang dijual periode lalu tapi diretur periode ini muncul dengan angka negatif agar total sama dengan Laba Rugi. Ikut ke Export CSV.
  - **Riwayat Transaksi**: nota yang punya retur menampilkan nilai bersih (nilai nota − retur). Detail nota menampilkan qty yang diretur per item, daftar retur, dan Total Bersih.
  - **Dashboard**: omzet & estimasi laba hari ini dikurangi retur hari ini.
- HPP retur dihitung sesuai porsi yang diretur (HPP baris × qty retur ÷ qty baris). Sebelumnya data retur menyimpan HPP seluruh baris transaksi, sehingga retur parsial akan tercatat dengan HPP terlalu besar.
- Retur yang dibatalkan tidak ikut dihitung di laporan mana pun.

## [1.107.43] - 2026-10-05

### Added
- Purchase Order bisa disimpan sebagai **PDF** atau **foto (PNG)** dari halaman detail PO untuk dikirim ke supplier. Dokumen memuat supplier, cabang tujuan, target terima, catatan, dan daftar produk (SKU, qty, satuan) — **tanpa harga satuan dan subtotal**. Setelah PO dibuat, pengguna langsung diarahkan ke halaman detail PO tersebut.
- Tombol **Cocokkan Harga Faktur** di detail PO (OWNER/GM) setelah barang diterima: isi nomor faktur dan harga faktur per produk, lengkap dengan selisih terhadap harga PO. Harga faktur dipakai sebagai modal saat penerimaan disetujui; bila penerimaan sudah disetujui, modal diperbarui lewat sinkron modal seperti biasa.

### Changed
- Form Buat Purchase Order: pencarian produk kini memakai jendela pilih produk seperti Bulk Sale (cari beberapa kata dalam urutan bebas, ↑ ↓ + Enter, jendela tetap terbuka untuk produk berikutnya), menampilkan satuan beserta modal terakhir dan stok cabang tujuan. Cabang dipilih lebih dulu sebelum menambah produk.
- Satuan default tiap produk di PO = satuan terbesar (mis. SAK/DUS), dan harga satuan otomatis terisi modal terakhir satuan itu di cabang tujuan (diturunkan lewat rasio bila satuan itu belum bermodal). Mengganti satuan mengisi ulang harganya.

### Fixed
- Simpan harga faktur PO: cakupan cabang terbalik — OWNER/GM sebelumnya hanya bisa menyimpan faktur PO cabang yang sedang aktif di sesinya, sementara staf cabang bisa menyentuh PO cabang lain.

## [1.107.42] - 2026-10-05

### Added
- Laporan Nilai & Stok Produk: panel "batch stok bermodal Rp 0" dengan tombol **Hitung modal otomatis** (OWNER/GM, izin Koreksi Modal Batch Stok). Pratinjau menampilkan usulan modal per satuan dasar beserta asal angkanya (modal satuan dasar → modal satuan besar ÷ rasio → modal default produk → modal cabang lain). Usulan yang wajar dicentang otomatis; yang mencurigakan (modal cabang lain, modal ≥ harga jual, atau jauh di atas batch lain) tidak dicentang supaya diperiksa dulu. Hanya batch yang modalnya masih 0 yang diubah, dan setiap perubahan tercatat di log audit.
- Filter **Status Stok → Stok habis (untuk order)** di Nilai & Stok Produk: menampilkan produk yang stok POS-nya 0 atau minus per cabang, untuk daftar pesanan ke supplier. Ikut ke Export CSV.

### Changed
- Satu akun satu perangkat kini juga berlaku untuk GM: login GM di perangkat baru otomatis mengakhiri sesinya di perangkat lain. Hanya OWNER yang masih boleh aktif di beberapa perangkat sekaligus.
- Keluar otomatis saat tidak ada aktivitas: tampilan Web POS setelah 10 menit (semua role, sebelumnya hanya kasir 5 menit), backoffice setelah 30 menit. Peringatan dengan hitung mundur muncul 1 menit sebelumnya, dengan tombol "Tetap masuk".
- Waktu aktivitas terakhir disimpan di browser, jadi PC yang tidur atau browser yang ditutup lalu dibuka lagi setelah lewat batas langsung diminta masuk ulang. Aktivitas di satu tab menjaga tab lain tetap aktif.
- Halaman login menampilkan keterangan "Anda keluar otomatis" setelah logout karena tidak ada aktivitas.
- Surat Jalan / Nota Penjualan: nama konsumen ("Kepada") kini dicetak tebal dan lebar ganda agar mudah terbaca — berlaku di cetak dot-matrix (QZ Tray), printer termal, simpan gambar, dan cetak browser. Nama panjang dibungkus maksimal 2 baris; nama staf pindah ke baris sendiri di bawahnya.

### Fixed
- Stock opname dan penyesuaian stok tidak lagi membuat batch bermodal Rp 0 hanya karena modal di Manajemen Harga diisi di satuan besar (SAK/DUS) dan bukan di satuan dasar. Modal batch baru kini diambil berurutan dari modal satuan dasar, modal satuan besar ÷ rasio, lalu modal default produk — sama dengan perhitungan HPP penjualan.

### Removed
- Variabel lingkungan `KASIR_IDLE_TIMEOUT_MINUTES` tidak dipakai lagi; batas waktu kini tetap 10 menit (POS) dan 30 menit (backoffice).

## [1.107.41] - 2026-10-05

### Added
- Bulk Sale PO Internal: baris yang memakai harga RETAIL ditandai kuning ("GROSIR/RESELLER kosong" atau "ada GROSIR lebih murah"), dan banner atas menampilkan berapa item yang memakai RETAIL.
- PO Internal: tombol **Proses Ulang** di detail transfer untuk transfer yang sudah jadi nota Bulk Sale tapi barangnya belum dikirim. Nota di-void (stok kembali ke gudang, nota tidak lagi dihitung di laporan) dan transfer kembali ke Menunggu Persetujuan untuk diproses lagi dengan item/harga yang benar. Khusus Owner/GM.
- Log Audit: filter aksi baru "PO Internal dibatalkan" dan "PO Internal diproses ulang".
- Transfer Internal: daftar dan detail kini menampilkan **Nilai Dipesan**, **Dikirim**, dan **Diterima**. Nilai Diterima adalah angka yang ditagih di Piutang Internal, jadi Finance bisa langsung mencocokkannya. Barang yang dikirim tapi tidak sampai ditandai terpisah ("kurang Rp … di jalan").

### Changed
- Detail Transaksi: tombol di bagian bawah ditata ulang supaya tidak berdesakan. Tombol kini dikelompokkan per dokumen: kartu **Surat Jalan/Nota** (centang "Sertakan harga", Cetak, Simpan PNG) dan kartu **Struk** (Cetak, Simpan PNG). "Clone ke Bulk Sale" dan "Tutup" ada di baris paling bawah.
- PO Internal yang diproses jadi Bulk Sale (backoffice) maupun dimasukkan ke keranjang kasir kini otomatis memakai harga termurah: **GROSIR**, kalau tidak ada **RESELLER**, dan RETAIL hanya bila keduanya belum diisi. Sebelumnya sering jatuh ke RETAIL (paling mahal). Tier per baris tetap bisa diganti manual.
- Produk yang ditambahkan manual ke Bulk Sale PO Internal, atau satuannya diganti, juga otomatis memakai tier termurah.
- Membatalkan PO Internal di backoffice kini wajib mengisi alasan, dan alasannya tercatat di audit log.
- Detail PO Internal menampilkan riwayat pembatalan/proses ulang: siapa, kapan, alasannya, dan nota yang di-void. Transfer yang dibatalkan ditandai kotak merah di atas.
- Buku Panduan PO Internal: tambah cara membatalkan atau memproses ulang pesanan yang salah, dan arti harga berwarna kuning di Bulk Sale.

### Fixed
- Batalkan / Proses Ulang PO Internal kini ditolak kalau notanya dibayar tunai/non-hutang dan shift kasirnya sudah ditutup. Sebelumnya void tetap jalan dan mengubah rekap setoran shift yang sudah disetor. Nota yang dibayar dengan metode hutang tidak terdampak.
- Pesan gagal saat membatalkan PO Internal kini tampil di dalam dialog, tidak lagi tertutup lapisan gelap di belakangnya.
- PO Internal yang sudah diproses jadi transaksi lalu sudah **Disiapkan** tidak bisa dibatalkan sama sekali: batal transfer menyuruh void nota, void nota menyuruh batalkan transfer. Sekarang transfer bisa dibatalkan selama barang belum dikirim (sampai status Disiapkan). Kalau sudah jadi nota, pembatalan otomatis me-void notanya sekaligus dan hanya bisa dilakukan Owner/GM.
- Void nota Bulk Sale dari PO Internal kini juga diizinkan saat transfernya berstatus Disiapkan, tidak hanya Disetujui.
- Piutang internal salah hitung kalau PO Internal dipesan dalam satu satuan tapi dijual di Bulk Sale dalam satuan lain (mis. dipesan PCS, dijual SAK). Harga per SAK dulu dikalikan jumlah PCS sehingga piutang dan modal stok di toko penerima berlipat. Sekarang harga dikonversi ke satuan transfer dan mengikuti nilai bersih nota (setelah diskon).
- Produk yang ditambahkan di Bulk Sale tapi tidak ada di PO Internal kini ikut menjadi baris transfer (ditandai "tambahan di nota"). Dulu barang itu terjual di nota tapi tidak ikut dikirim/diterima: tidak tertagih ke cabang dan stok toko penerima tidak bertambah.
- PO Internal yang dijual dalam satuan lebih kecil dari pesanan (mis. dipesan 1 DUS, dijual 2 BOX) dulu tercatat "0 terkirim": barangnya tidak pindah ke toko penerima dan tidak tertagih. Sisa yang tidak genap satu satuan pesanan kini ikut dikirim dan ditagih dalam satuan dasar.

## [1.107.40] - 2026-10-05

### Added
- Bulk Sale: tombol **Clone ke Bulk Sale** di detail transaksi (Riwayat Transaksi, khusus Owner/GM/Manager) — isi nota lama (item, satuan, harga, tier, diskon, customer, metode bayar) disalin ke form Bulk Sale untuk dibetulkan lalu disimpan sebagai nota baru. Nota lama tidak otomatis batal; banner mengingatkan untuk mengajukan void-nya.
- Bulk Sale: peringatan stok — baris yang qty-nya melebihi stok cabang ditandai merah ("Stok kurang: sisa 1 PCS, diminta 2 PCS"), ada banner di atas tabel dan di layar tinjau. Kebutuhan dijumlah per produk lintas satuan (DUS + PCS). Hanya peringatan; transaksi tetap bisa disimpan.
- Bulk Sale: jendela pilih produk menggantikan dropdown kecil — kolom Nama Produk (huruf besar, kata yang dicari ditandai), Jenjang Harga per satuan, dan Stok (plus padanan di satuan terbesar). Navigasi ↑ ↓ / Enter / Esc, F2 membuka jendela.
- Bulk Sale: tombol **Ubah Tier Semua Item** (seperti tombol Tier di POS) — menghargai ulang semua baris ke tier terpilih; baris yang satuannya tidak punya harga di tier itu dibiarkan, baris yang jadi kembar digabung.

### Changed
- Bulk Sale: satuan bawaan baris baru kini satuan **terbesar** yang sudah berharga (DUS/BOX/SAK), bukan PCS. PCS hanya dipakai bila cuma satuan itu yang berharga.
- Pencarian produk Bulk Sale mencocokkan tiap kata secara terpisah, urutan bebas ("royal kitten" menemukan "ROYAL CANIN KITTEN 2KG"); hasil per pencarian dinaikkan ke 30.
- Urutan tier harga di Bulk Sale dikunci RETAIL → RESELLER → GROSIR (jendela pilih produk, dropdown tier per baris, dan tier bawaan), tidak lagi mengikuti urutan acak dari database.
- Layout Bulk Sale: kartu total & pembayaran dipindah ke sebelah kanan daftar item dan menempel (sticky) saat halaman di-scroll; halaman dilebarkan.

## [1.107.39] - 2026-10-04

### Changed
- **Item di nota dan surat jalan kini diurutkan sesuai abjad nama produk (A–Z), bukan lagi urutan input**, supaya barang lebih mudah dicek saat disiapkan, dimuat, dan diterima. Berlaku untuk cetak dot-matrix, termal 80mm, maupun Simpan Nota/Surat Jalan PNG — baik cetak pertama maupun cetak ulang, termasuk Bulk Sale.
  - Produk dengan nama sama (beda satuan/tier) tetap berurutan sesuai input.
  - Struk kasir tidak berubah: tetap mengikuti urutan input, sama dengan yang dipindai kasir.

## [1.107.38] - 2026-10-04

### Fixed
- Cetak ulang struk dari Riwayat Transaksi POS kasir: urutan item kini sama dengan urutan saat diinput, tidak lagi acak. Daftar item di detail transaksi POS ikut berurutan.

## [1.107.37] - 2026-10-04

### Added
- **Filter baru di Laporan Penjualan per Produk: Kategori, Brand, dan Jenis Transaksi.** Jenis transaksi (Retail / Grosir / Reseller) dibaca dari tier harga tiap item nota, jadi satu nota campuran ikut terpecah sesuai tier itemnya. Kategori & brand mengikuti data master produk saat ini.
  - Pilihan produk di filter otomatis menyempit sesuai kategori/brand yang dipilih.
  - Export CSV ikut membawa semua filter.
- **Pilih beberapa produk sekaligus.** Kolom Produk kini bisa memuat banyak produk (centang di daftar, hapus lewat tanda × atau "Hapus semua"). Kartu nilai stok dan daftar nota tetap muncul hanya bila tepat satu produk dipilih.
- **Halaman Panduan (`/panduan`) yang bisa dibaca semua orang, termasuk tanpa login.** Ditulis dengan bahasa sederhana, langkah demi langkah, supaya karyawan baru mudah memahaminya. Isinya hanya cara kerja, tidak ada data toko, dan halamannya tidak diindeks mesin pencari.
  - Panduan pertama: **Minta Barang ke Cabang Lain (PO Internal)**, mulai dari menulis permintaan di POS, memproses permintaan jadi nota (lewat POS atau Bulk Sale), mengirim, menerima, sampai hutang antar cabang. Juga memuat aturan wajib lewat sistem, batas waktu H+1, kapan harus mengabari grup WhatsApp, arti warna status, larangan, dan solusi masalah yang sering terjadi.
  - Bisa dibuka dari menu **Lainnya → Panduan** di sidebar backoffice dan dari tombol **Panduan** di header POS. Tombol "Kembali" di halaman panduan mengantar pembaca ke aplikasi asalnya.

### Fixed
- Penyesuaian Stok kini ikut menyamakan batch FIFO ke qty baru yang diinput, sama seperti Stock Opname. Sebelumnya hanya selisihnya yang diterapkan ke batch, sehingga selisih lama antara stok dan batch terbawa terus — contohnya stok Gudang sudah disesuaikan ke 0 tetapi Laporan Nilai Stok masih menampilkan nilai dari batch yang tersisa. Penyesuaian pengurangan juga tidak lagi gagal "Stok tidak cukup untuk dikurangi" hanya karena batch lebih sedikit dari stok tercatat.
- Cetak ulang nota/surat jalan dari detail transaksi (termasuk Bulk Sale): urutan item kini sama dengan urutan saat diinput, tidak lagi acak.

## [1.107.36] - 2026-10-04

### Fixed
- Bulk Sale tidak lagi membuat baris kembar saat produk yang sama dipilih lagi dari pencarian (atau barcode ter-scan dua kali): qty baris yang sudah ada ditambah 1, sama seperti keranjang web POS. Satuan atau tier harga berbeda tetap jadi baris terpisah.
- Prefill dari Internal PO / Order Portal dan melanjutkan draf daftar tunggu kini menggabung baris produk + satuan yang sama (qty & diskon item dijumlah), supaya nota dan surat jalan tidak menampilkan produk dua kali.

## [1.107.35] - 2026-10-04

### Added
- Bulk Sale punya tombol **Preview (F7)** seperti web POS: rincian pesanan satu lembar untuk di-screenshot, disalin sebagai teks WhatsApp, atau disimpan sebagai gambar PNG, dengan opsi sembunyikan harga. Kop memakai nama struk & telepon cabang yang dipilih.

### Changed
- Lembar preview (web POS & Bulk Sale) kini menampilkan diskon item di baris rinciannya dan diskon transaksi sebelum total, bila ada.

## [1.107.34] - 2026-10-04

### Added
- Quick action Aktifkan/Nonaktifkan Order Online pada daftar customer untuk Owner/GM, dengan status akses, validasi nomor HP dan customer aktif, serta normalisasi nomor agar login OTP bekerja.
- Verifikasi setoran kas shift oleh finance di Riwayat Shift: finance mencatat kas yang benar-benar diterima, sistem menghitung **selisih serah-terima** (kas diterima − setoran menurut kasir) terpisah dari selisih kasir terhadap sistem. Selisih ≠ 0 wajib disertai catatan. Untuk shift tutup paksa, pembandingnya kas sistem.
- Kolom "Setoran" dan filter "Belum diverifikasi / Sudah diverifikasi / Ada selisih serah-terima" di daftar Riwayat Shift.
- Permission baru `shift.deposit.verify` (OWNER, GM, FINANCE), disisipkan lewat migrasi `0029_shift_deposit_verification` — tidak perlu seed manual. User perlu login ulang agar permission masuk ke token.
- Kode OTP sementara ditampilkan pada login portal customer dengan provider console, termasuk di produksi, untuk memudahkan pengujian. Provider WhatsApp tetap tidak menyertakan kode dalam respons API.

### Changed
- Role FINANCE kini bisa membuka Riwayat Shift, terbatas pada cabangnya sendiri.
- Verifikasi setoran yang sudah tersimpan hanya bisa dikoreksi OWNER/GM; nilai lama tercatat di audit log (`SHIFT_DEPOSIT_CORRECT`).

### Fixed
- Perbaiki test hitung ulang SO Besar di CI agar memock penguncian stok dan memverifikasi rekonsiliasi menggunakan hasil hitung ulang.

## [1.107.33] - 2026-10-03

### Changed
- Nama file ekspor PNG struk, nota penjualan, dan surat jalan kini mengikuti format `<nama customer>-<nomor transaksi>.png`. Transaksi tanpa customer menggunakan nomor transaksi saja; dokumen beberapa halaman tetap memiliki akhiran nomor halaman. Karakter yang tidak aman untuk nama file diganti otomatis.

## [1.107.32] - 2026-10-03

### Added
- Ekspor surat jalan dan nota penjualan ke PNG di backoffice setelah Bulk Sale tersimpan dan dari detail semua jenis transaksi, termasuk retail. Pilihan "Sertakan harga" menentukan dokumen surat jalan atau nota; isi mengikuti layout cetak termasuk kontak customer, tonase, penanda VOID, dan waktu cetak. Dokumen beberapa halaman menyediakan tautan unduh PNG per halaman.
- Tombol "Simpan Struk PNG" di detail semua jenis transaksi backoffice dan setelah Bulk Sale tersimpan. Gambar memuat kop toko, rincian item, diskon, total, pembayaran, kembalian, serta penanda cetak ulang/VOID sesuai data cetak struk. Struk panjang dibagi menjadi beberapa PNG dengan tautan unduh per halaman.

### Changed
- Ekspor surat jalan dan nota PNG beserta pilihan "Sertakan harga" di detail transaksi backoffice kini tersedia untuk semua jenis transaksi, termasuk transaksi retail.

## [1.107.31] - 2026-10-03

### Fixed
- Transfer manual memotong batch FIFO lintas satuan dalam qty dasar, serta meneruskan expiry batch pertama yang benar-benar dipotong.
- Bypass Owner mencatat kekurangan sebagai defisit stok dengan referensi transfer/item; supplier berikutnya dapat melunasinya.
- Pengiriman mengunci header dan membaca ulang item dalam transaksi sehingga request ganda tidak memotong stok dua kali. Pengiriman hasil Bulk Sale tetap tidak memotong stok kembali.
- Laporan shortfall menampilkan nomor transfer dan ledger keluar memberi keterangan defisit bypass.
- Approval penerimaan PO mengunci header dan hanya menerima status PARTIALLY_RECEIVED; approval berulang atau bersamaan tidak menggandakan stok maupun hutang supplier.
- Pencatatan penerimaan BO/POS dan reversal memvalidasi status terbaru dalam transaksi dengan lock header yang sama.
- Batch, sinkronisasi modal, payable, audit penerimaan, dan status PO berubah atomik; kegagalan salah satu item membatalkan seluruh approval.
- Write-off shortfall tetap tidak menambah stok; update yang gagal memberi konflik tanpa audit sukses.
- Ringkasan stok memasukkan residual write-off dan produk yang kehabisan batch, dengan qty defisit aktif dan write-off terpisah.
- Recount/opname menutup residual write-off dengan clearing berjejak tanpa menghapus histori write-off. Supplier tetap hanya melunasi shortfall aktif.
- Pengurangan FIFO membaca saldo batch dan agregat terbaru sesudah lock, sehingga checkout bersamaan dan item produk berulang tidak menggunakan cache stok basi.
- Penjualan, koreksi, void, retur, penerimaan PO, adjustment, dan opname memakai urutan lock produk/cabang yang sama, termasuk produk yang belum memiliki row stok.
- Konversi satuan hilang/tidak valid, qty dasar pecahan, dan konflik pengurangan batch membatalkan transaksi serta memberi pesan konflik; FIFO dengan waktu penerimaan sama diurutkan menurut ID batch.

## [1.107.30] - 2026-10-02

### Changed
- Struk yang dicetak ke printer Bluetooth (HP Android) kini memakai huruf lebih besar (Font A, 42 kolom di kertas 80mm), karena Font B 56 kolom terlalu kecil untuk dibaca. Struk dari PC kasir lewat QZ Tray tidak berubah.

## [1.107.29] - 2026-10-02

### Added
- Cetak struk kasir dari HP Android langsung ke printer termal Bluetooth (BLE) lewat Chrome, tanpa QZ Tray maupun PC. Pasangkan printer sekali lewat ikon printer di header POS (tersedia tombol Tes Cetak dan Lepas Printer). Perangkat yang sudah dipasangkan selalu mencetak struk ke printer Bluetooth; PC kasir tetap lewat QZ Tray / cetak browser seperti sebelumnya.

## [1.107.28] - 2026-10-02

### Added
- **Telepon & alamat customer di Nota/Surat Jalan.** Dicetak di bawah baris "Kepada" pada lembar pertama (alamat dibungkus per kata, maks. 2 baris); baris dihilangkan bila data customer kosong. Data diambil dari master customer — `POST /api/bo/bulk-sales` kini mengembalikan `customerPhone`/`customerAddress` untuk cetak-segera, dan `GET /api/bo/transactions/[trxNumber]/detail` menyertakannya untuk cetak ulang.
- **Jam cetak di kanan bawah Nota/Surat Jalan** ("Dicetak: dd/mm/yyyy hh.mm", WIB) pada baris terakhir lembar terakhir — cetak ulang menampilkan waktu cetak ulang, sehingga lembar asli dan salinan bisa dibedakan. Berlaku di dot-matrix maupun termal.
- **Catatan serah-terima di dasar lembar terakhir:** pengingat untuk mengecek jumlah & kondisi barang saat diterima, dan bahwa komplain hanya diterima maksimal 2x24 jam setelah barang tiba.
- **Checkbox "Sertakan harga" untuk Surat Jalan PO Internal di kasir POS.** Sebelumnya dokumen ini selalu dicetak dengan harga; kini default **tanpa harga** (judul "SURAT JALAN"), sama seperti Bulk Sale dan detail transaksi. Saat dicentang, harga & total ikut tercetak dan tombol berubah menjadi "Cetak Nota Penjualan".
- **Surat Jalan PO Internal di kasir POS kini dicetak ke printer termal 80mm.** Kasir tidak punya printer dot-matrix, tapi dokumen ini sebelumnya dikirim ke dialog cetak browser dengan layout continuous form. Sekarang lewat QZ Tray (raw ESC/POS, tanpa dialog, printer struk yang sama) dengan isi baris yang sama persis dengan versi dot-matrix — Font B termal juga 56 kolom — sebagai satu gulungan tanpa pemecahan lembar, lalu kertas dipotong. Fallback cetak browser memakai layout termal 80mm.

### Changed
- **Nota/Surat Jalan dot-matrix disesuaikan ke kertas continuous 4.75" × 5.5" (Epson LQ-310).** Box kertas bertuliskan "9.5"/2 × 11"/2" — artinya seperempat lembar: lebar 4.75", tinggi 5.5". Layout lama mengasumsikan 9.5" × 11" pada 10 cpi, sehingga setengah kanan tiap baris tercetak di luar kertas dan form feed melompati lembar. Berlaku untuk cetak via QZ Tray (ESC/P) dan fallback cetak browser di Bulk Sale & detail transaksi.
  - Cetak di **condensed 17 cpi, lebar 64 kolom** — sama dengan nota sistem lama, satu ukuran huruf untuk seluruh nota. Kolom **Qty kini sebelum Satuan**, dan header "UOM" diganti **"Satuan"**.
  - **Lebar kolom angka mengikuti isi nota** (No/Qty/Satuan/Harga/Subtotal selebar isi terpanjangnya, minimal selebar judul kolom); sisa lebar seluruhnya untuk Nama Produk. Nota tipikal dengan harga memberi Nama Produk ±32 kolom (±99% nama produk aktif muat utuh, mis. "CRYSTAL HAMSTER STRAWBERRY"); angka besar tidak pernah dipotong — kolomnya melebar dan nama yang menyempit.
  - Jalur ESC/P menyetel spasi 6 lpi dan panjang lembar 33 baris (`ESC 2` + `ESC C 33`), jadi tidak bergantung pada setelan form di driver. Sudah diverifikasi di LQ-310: lembar berikutnya mulai tepat setelah perforasi.
  - Nota yang tidak muat satu lembar dipecah otomatis: header diulang dengan penanda **"Hal x/y"**, lembar tengah ditutup "Bersambung ke hal. n", nomor urut item berlanjut, dan tonase/TOTAL/tanda tangan hanya di lembar terakhir. Nota satu lembar muat 8–12 item (tergantung versi harga & ada/tidaknya alamat/telepon); lembar tengah 18–21 item.
  - **Judul dokumen mengikuti opsi harga:** dicetak dengan harga → **"NOTA PENJUALAN"**; tanpa harga → **"SURAT JALAN"** (berlaku juga untuk PO Internal di kasir POS).
  - Baris "Kepada" dan "Staf" digabung dalam satu baris; label "Tanggal" disingkat "Tgl".
  - Fallback cetak browser kini merender baris teks yang sama persis dengan jalur ESC/P (`@page` 120,65 × 139,7 mm, Courier 8pt, tinggi baris 1/6"), sehingga isi dan pemecahan halaman kedua jalur selalu identik. Layout dipusatkan di `lib/delivery-note-layout.ts` beserta unit test-nya.

### Fixed
- **Cetak Surat Jalan yang gagal di QZ Tray tidak lagi menyembunyikan alasannya.** Sebelumnya setiap kegagalan jalur QZ (printer tidak ditemukan, request ditolak, dsb.) langsung jatuh ke dialog cetak browser dengan pesan menyesatkan "QZ Tray tak terdeteksi" — padahal QZ terhubung dan dialog izinnya sudah di-Allow. Kini alasan gagal ditampilkan di layar ("Cetak QZ Tray gagal (…) — memakai cetak browser") dan dicatat di console browser, di detail transaksi maupun form Bulk Sale.
- **Cetak via QZ Tray selalu gagal ("Failed to sign request") di server tanpa kunci QZ.** Bila `QZ_PRIVATE_KEY` belum diisi (mis. dev lokal), `/api/qz/sign` membalas 501 dan seharusnya QZ jatuh ke mode anonim — tapi klien justru menolak promise tanda tangan, sehingga qz-tray.js menggagalkan setiap perintah cetak dan semua dokumen (surat jalan, struk, settlement, BPB) diam-diam pindah ke dialog cetak browser. Kini 501 dijawab dengan tanda tangan kosong (mode anonim: dialog izin muncul, cetak tetap jalan lewat QZ). Produksi yang kuncinya terpasang tidak terpengaruh.

## [1.107.27] - 2026-10-01

### Changed
- Modal SO Besar (FULL): pesan hasil Kunci/Simpan Koreksi dan Setujui/Tolak item kini tampil sebagai **toast** di atas layar, bukan kotak di atas tabel yang mudah terlewat saat sedang menggulir jauh ke bawah. Pesan error (mis. "stok tidak cukup — lakukan hitung ulang") bertahan 10 detik dan bisa ditutup manual.

## [1.107.26] - 2026-10-01

### Added
- Manajemen Harga: modal satuan otomatis dari rasio konversi (SAK → KG dibagi, KG → SAK dikali).
  - Satuan yang modalnya kosong menampilkan saran (mis. "≈ 10.000") bila satuan lain produk itu sudah bermodal; tombol **Isi Modal Otomatis** mengisi semua saran di halaman sekaligus.
  - Setelah modal satu satuan diketik, modal satuan lain yang kosong langsung ikut terisi.
  - Hasil otomatis ditandai garis putus-putus biru dan baru tersimpan saat Simpan/Ctrl+S; modal yang sudah ada atau diketik manual tidak ditimpa.
- **Modal di Manajemen Harga kini diperbarui otomatis dari barang masuk** — tidak perlu lagi diketik ulang setiap harga beli berubah. Pemicunya:
  - approve penerimaan PO (harga faktur, atau harga PO bila faktur kosong);
  - koreksi faktur PO, khusus barang yang sudah masuk stok — faktur PO lama tidak menimpa modal dari penerimaan yang lebih baru;
  - terima transfer internal (IBT) di cabang tujuan, khusus IBT yang diproses lewat Bulk Sale (harga jual Gudang per satuan item). IBT yang dikirim manual dilewati karena harganya masih estimasi modal per satuan dasar cabang peminta;
  - Penyesuaian Stok **penambahan** yang kolom modalnya diisi (> 0). Ini jalur Gudang mencatat pembelian supplier; penambahan tanpa modal atau modal 0 (mis. barang bonus) tidak menyentuh Manajemen Harga.
  - Semua satuan produk ikut diisi dari rasio konversi (SAK → KG dibagi, KG → SAK dikali); satuan masuk memakai angka mentahnya (182.500/SAK tetap 182.500).
  - Perubahan di bawah 30% dari modal sebelumnya langsung diterapkan; modal yang masih kosong langsung diisi.
  - **Lompatan 30% atau lebih (naik maupun turun) ditahan** dan menunggu persetujuan OWNER/GM. Barang masuk berikutnya untuk produk & cabang yang sama menggantikan usulan yang belum diputuskan.
  - Pembatalan penerimaan PO tidak lagi diam-diam meninggalkan modal dari PO itu: sistem membuat **usulan pengembalian modal** yang harus disetujui. Usulan dilewati bila modal sudah diperbarui barang masuk lain sesudahnya.
- **Halaman baru "Tinjauan Modal & Margin"** (`/master-data/cost-review`, menu Master Data, OWNER/GM lewat izin `master.price.manage` yang sudah ada — tidak perlu seed permission):
  - Tab **Modal Perlu Ditinjau**: Menunggu (Setujui / Tolak dengan alasan wajib), Otomatis, Disetujui, Ditolak/Digantikan — lengkap dengan sumber (no. PO/IBT/penyesuaian), modal lama → baru per satuan dasar, dan persentase perubahan.
  - Tab **Margin Menipis / Rugi**: setiap harga jual (per cabang, satuan, tier) yang marginnya **1% atau kurang** terhadap modal, termasuk yang rugi. Ambangnya sama untuk semua tier. Baris hilang sendiri begitu harga jualnya dinaikkan di Manajemen Harga. Tombol **Atur Harga** membuka Manajemen Harga langsung ke cabang & produk itu.
  - Badge di sidebar = usulan modal yang menunggu + jumlah harga jual bermargin ≤ 1%.
- **Riwayat harga di Manajemen Harga ikut mencatat perubahan otomatis**: sumbernya tampil sebagai "Otomatis dari barang masuk (PO-…/IBT-…/Penyesuaian stok #…)" atau "Disetujui dari Tinjauan Modal (…)", dengan modal lama → baru dan pelakunya (penerima barang / penyetuju). Log Audit punya aksi baru "Modal diperbarui dari barang masuk" dan "Usulan modal ditolak".
- Manajemen Harga bisa dibuka langsung ke cabang & pencarian tertentu lewat `?branchId=&q=`.
- Migrasi `0027_product_cost_syncs`: tabel jejak sinkron modal sekaligus antrean tinjauannya.
- Modal SO Besar (FULL): filter **Belum dikonfirmasi** untuk menampilkan hanya item yang masih menunggu keputusan Setujui/Tolak, lengkap dengan jumlahnya. Di tabel input, filter ini menggantikan centang "Hanya yang belum diisi" menjadi pilihan Semua item / Belum diisi / Belum dikonfirmasi; di tabel review (tanpa hak edit) tersedia sebagai centang.

### Changed
- **Kolom Harga Master di Laporan Penjualan per Produk kini mengikuti tier harga nota** (Retail/Reseller/Grosir), bukan selalu harga Retail. Penjualan reseller tidak lagi tampak "di bawah harga master". Header kolom Harga Realisasi, Harga Master, dan HPP diberi keterangan saat kursor diarahkan; kolom di ekspor CSV berganti nama jadi "Harga Master sesuai Tier per Satuan (IDR)".

### Fixed
- Hutang internal dan stok masuk cabang tujuan tidak lagi dobel ketika satu produk muncul di lebih dari satu baris PO Internal (IBT) yang diproses lewat Bulk Sale. Sebelumnya qty terjual disalin ke setiap baris produk yang sama, sehingga 1 DUS terjual tercatat terkirim 2 DUS (kasus IBT-20261001-0001, selisih Rp 160.000). Kini qty terjual dibagi ke baris-baris tersebut.
- Membuat atau mengedit PO Internal dengan produk + satuan yang sama dua kali kini otomatis digabung menjadi satu baris (qty dijumlah), tidak lagi tersimpan sebagai baris kembar.
- **HPP di Laporan Penjualan per Produk kini memakai HPP FIFO yang tercatat saat jual**, sama dengan Laporan Laba Rugi. Sebelumnya HPP dihitung ulang dari modal master hari ini (Manajemen Harga), sehingga ikut basi saat harga beli naik dan modal master belum diperbarui — contoh: ACTIVE -2 Toko Pusat 30/09 tampil HPP Rp 11.000 (modal master Rp 5.500/KG) padahal HPP FIFO-nya Rp 12.166 (Rp 6.083/KG). Modal master kini hanya dipakai bila HPP saat jual kosong. Koreksi HPP (pelunasan utang stok, perbaikan audit) sekarang ikut terlihat di laporan ini.
  - Total HPP periode lama bisa bergeser. Contoh September 2026: Gudang turun ±Rp 47 juta, Toko Pusat naik ±Rp 6 juta — angkanya kini sama dengan Laba Rugi.

## [1.107.25] - 2026-09-30

### Changed
- POS → Piutang: kasir kini hanya melihat dan melunasi piutang **cabangnya sendiri** — daftar pelanggan, rincian nota, riwayat pembayaran, alokasi pelunasan, dan peringatan piutang di keranjang semuanya dibatasi ke cabang POS aktif. Piutang lama tanpa cabang tidak tampil di POS dan dilunasi dari backoffice.
- POS → Piutang: tab "Piutang" di navigasi atas dihapus (terlalu sesak di layar kecil), diganti tombol **Piutang** di bar shift halaman kasir; di layar kecil tampil sebagai ikon saja. Halaman piutang punya tautan "Kembali ke Kasir".

### Fixed
- Piutang milik cabang lain (mis. tagihan IBT Gudang ke toko) tidak lagi muncul dan tidak bisa dilunasi dari kasir toko.

## [1.107.24] - 2026-09-30

### Added
- POS: menu baru **Piutang** (`/pos/piutang`) — kasir bisa melihat daftar pelanggan berpiutang, rincian nota yang belum lunas (termasuk jatuh tempo & riwayat pembayaran), lalu mencatat pelunasan. Nominal dialokasikan ke nota paling lama lebih dulu; uangnya tercatat ke cabang & shift kasir yang menerima sehingga ikut dihitung saat settlement. Wajib ada shift aktif dan kasir sudah bergabung di shift itu; metode "hutang" tidak bisa dipakai untuk melunasi.
- POS: saat memilih pelanggan di keranjang, piutang yang belum lunas tampil sebagai peringatan merah beserta tautan "Lihat / bayar".
- Permission baru `debt.pay` (Terima Pelunasan Piutang) untuk OWNER, GM, MANAGER, KASIR.

### Fixed
- Ringkasan pelanggan di POS tidak lagi ikut menjumlahkan piutang yang sudah di-void ke total piutang.

## [1.107.23] - 2026-09-28

### Added
- Kasir → Riwayat Transaksi: kotak pencarian kini juga mencari berdasarkan nama customer (cocok sebagian, tidak peduli huruf besar/kecil), selain nomor struk dan nama produk.

## [1.107.22] - 2026-09-28

### Added
- Kasir → Riwayat Transaksi: tombol "Tampilkan Indikasi Double Input" untuk menyaring nota kembar (kasir, customer, total & item sama persis) berjarak ≤ 60 detik yang keduanya belum di-void — berlaku di mode Shift Aktif maupun Pilih Tanggal. Setiap nota yang terindikasi diberi label "DOBEL? ↔ <no. nota kembaran>" walau filter tidak aktif, supaya kasir bisa langsung mengecek dan mengajukan void dari POS.

## [1.107.21] - 2026-09-28

### Added
- Ringkasan Mutasi: klik nama cabang atau angka mutasi untuk membuka **Timeline Mutasi Stok** dalam jendela besar — setiap pergerakan stok produk di cabang itu sesuai periode yang dipilih, lengkap dengan jam, jenis, referensi, pelaku, catatan, qty (satuan dasar beserta satuan aslinya), dan saldo berjalan dari stok awal sampai stok akhir.
- Timeline bisa ditampilkan per transaksi (100 baris per muat) atau per hari (masuk, keluar, dan saldo akhir hari), serta difilter per jenis mutasi; saldo tetap dihitung dari semua mutasi walau sedang difilter.
- Nomor nota, PO, transfer internal, dan stock opname di timeline bisa diklik untuk membuka halaman detailnya di tab baru.
- Riwayat Transaksi: filter "Hanya yang terindikasi double input" — menampilkan nota kembar (kasir, cabang, customer, total & item sama persis) berjarak ≤ 60 detik yang keduanya belum di-void. Setiap nota yang terindikasi diberi label "Dobel? ↔ <no. nota kembaran>" untuk memudahkan memilih mana yang diajukan void.

### Fixed
- Kasir: transaksi tidak lagi tercatat dobel saat koneksi lambat. Sebelumnya, bila respons server hilang di jalan, kasir melihat pesan "transaksi TIDAK tersimpan" padahal sudah tersimpan, lalu menekan Bayar lagi. Kini setiap isi keranjang membawa kunci unik (`client_request_id`); bayar ulang keranjang yang sama mengembalikan transaksi yang sudah ada, dengan keterangan "sudah tersimpan saat percobaan sebelumnya".
- Pesan koneksi putus di layar pembayaran tidak lagi mengklaim transaksi pasti tidak tersimpan — kasir diarahkan menekan Bayar lagi setelah koneksi pulih, yang kini aman.

## [1.107.20] - 2026-09-28

### Added
- Ringkasan Stok per Produk: tab baru **Ringkasan Mutasi** di drill-down produk — stok awal, pembelian, transfer masuk/keluar, retur, penjualan bersih (setelah void & koreksi), rusak, opname, penyesuaian, dan stok akhir per cabang untuk periode pilihan (bawaan: awal bulan s.d. hari ini), dalam satuan dasar. Stok awal/akhir dihitung mundur dari stok sistem saat ini.

### Fixed
- Mutasi Stok: item SO Besar yang ditolak tidak lagi ikut tercatat sebagai mutasi opname, item yang dihitung ulang memakai selisih hitung ulang (bukan hitungan pertama), dan jam/pelakunya mengikuti keputusan per item.
- Mutasi Stok: filter tanggal kini benar-benar mengikuti hari WIB. Sebelumnya rentang harinya bergeser ke 07:00–06:59 WIB, sehingga mutasi dini hari (00:00–07:00 WIB) masuk ke tanggal sebelumnya, dan tanggal bawaan halaman masih menunjuk kemarin sebelum pukul 07:00 WIB.
- Mutasi Stok: PO Internal yang diproses lewat Bulk Sale tidak lagi tercatat keluar dua kali (sebagai penjualan sekaligus transfer keluar). Transaksinya kini dicatat sebagai Transfer Keluar, sehingga kolom Penjualan hanya berisi penjualan ke pelanggan dan stok awal di Ringkasan Mutasi tidak lagi menggelembung.
- Stock Opname Besar: produk yang hitungan fisiknya cocok (MATCHED) kini ikut disamakan batch-nya ke stok sistem saat SO ditutup, sama seperti selisih 0 di SO Harian. Sebelumnya produk ini dilewati, sehingga kelebihan batch lama (nilai stok hantu di Laporan Nilai Stok) tidak pernah bersih lewat SO Besar.

## [1.107.19] - 2026-09-28

### Added
- Daftar Transfer Internal kini punya kolom pencarian (no. transfer, cabang asal/tujuan, pemohon, catatan, dan nama produk di dalam transfer), filter pemohon, filter rentang tanggal dibuat (tanggal WIB), serta tombol "Reset filter". Semua filter tetap tersimpan saat kembali dari halaman detail.
- Ringkasan jumlah transfer dan total nominal sesuai filter yang aktif, serta pengurutan kolom No. Transfer, Tgl Dibuat, dan Nominal.

### Changed
- Angka di tiap tab status Transfer Internal kini mengikuti filter yang aktif, bukan lagi jumlah seluruh transfer.
- Daftar hitung SO Besar kini memuat semua produk aktif di master data (tetap dibatasi kategori bila SO dibuat per kategori), bukan lagi hanya produk yang terjual 30 hari terakhir atau berstok sistem ≠ 0 — produk berstok sistem 0 yang fisiknya ada di rak (mis. KALUNG PRUSIK L2) tidak lagi terlewat. Berlaku juga untuk ekspor CSV SO Besar.

## [1.107.18] - 2026-09-28

### Added
- **Riwayat perubahan harga di Manajemen Harga.** Tombol ikon riwayat di samping tombol hapus membuka dialog berisi riwayat per produk, per cabang, per satuan: harga tier dan modal dari berapa ke berapa, siapa yang mengubah, kapan, dan sumbernya (manual, impor file, atau salin dari produk lain). Data dimuat saat dialog dibuka saja.

### Fixed
- **Hapus harga per cabang dan salin harga dari produk lain kini tercatat di jejak audit.** Sebelumnya dua jalur ini mengubah harga tanpa meninggalkan riwayat sama sekali.

## [1.107.17] - 2026-09-28

### Added
- **Audit Log — filter cabang.** Pengguna dengan cakupan semua cabang bisa memfilter log per cabang. Pengguna lain otomatis hanya melihat log cabangnya sendiri (sebelumnya API audit log tidak memeriksa sesi maupun cakupan cabang).

### Changed
- **Audit Log — filter aksi lengkap.** Dropdown Aksi kini memuat semua aksi yang dicatat sistem (transaksi, void, retur, stok, stock opname, PO, harga, pengeluaran shift, hutang, pengguna), dikelompokkan dan berlabel Bahasa Indonesia. Aksi lama yang masih ada di data tapi tidak lagi ditulis sistem muncul di grup "Lainnya". Kolom Aksi di tabel ikut memakai label yang sama; kode aslinya tetap terlihat di detail.
- **Rincian cetak settlement lebih ringkas.** Total pembayaran non-tunai ditampilkan per metode, dan pelunasan piutang dicetak satu baris per pembayaran.

### Fixed
- Bulk sale hasil konversi PO Internal (IBT) yang dibayar Hutang tidak lagi ikut tercatat sebagai piutang customer reguler. Tagihannya cukup di halaman Hutang Piutang Internal, sehingga satu tagihan tidak muncul dua kali (contoh: IBT-20260923-0004 / TRX-20260924-2548).
- Membuat Purchase Order gagal (error 500 "Gagal membuat Purchase Order") kalau cabang lain sudah membuat PO di hari yang sama. Nomor urut PO harian sebelumnya dihitung per cabang padahal nomor PO harus unik di semua cabang, jadi PO pertama cabang kedua bentrok dengan `PO-YYYYMMDD-0001` milik cabang pertama. Nomor urut kini dihitung dari nomor PO terbesar hari itu di semua cabang, dan bentrokan saat dua PO dibuat bersamaan dijawab 409 "silakan coba lagi", bukan 500.
- Tanggal pada nomor PO kini mengikuti WIB. Sebelumnya memakai UTC, sehingga PO yang dibuat antara pukul 00.00–07.00 WIB bernomor tanggal kemarin.

## [1.107.16] - 2026-09-22

### Added
- **Koreksi inline modal/unit batch stok di Laporan Nilai Stok.** Owner/GM sekarang bisa membetulkan modal satu batch langsung dari drill-down cabang → batch, tanpa raw SQL manual ke produksi.
  - Permission baru `inventory.stock_batch.correct_cost` (OWNER/GM), perlu di-seed manual ke produksi setelah rilis (`pnpm --filter @petshop/db db:seed-permissions`).
  - Setiap koreksi wajib diisi alasan dan tercatat di `audit_logs` (nilai lama & baru).
  - Qty sisa batch tetap read-only — koreksi qty tetap lewat Stock Adjustment supaya aggregate `product_stocks` tidak drift.

## [1.107.15] - 2026-09-22

### Fixed
- **Nilai selisih stock opname yang dihitung dari batch non-base-UOM (mis. diterima per SAK/KARTON) undervalued sebesar faktor rasionya.** `computeItemVariance` keliru mengalikan `qtyRemaining` batch dan membagi `costPrice` dengan rasio konversi lagi, padahal keduanya sudah tersimpan dalam base UOM sejak `StockService.addStock` menulisnya. Bug ini ada sejak fitur ini dibuat (24 Juni 2026); untuk batch dengan rasio besar, nilai selisih yang tersimpan bisa puluhan kali lebih kecil dari yang seharusnya.
  - Data lama sejak 1 September 2026 (66 item, delta bersih +Rp2.266.080) sudah dikoreksi manual pakai `scripts/analyze-so-variance-cost-drift.sql`. Klaster Juli–Agustus (1.320 item, +Rp1.286.374.200) sengaja belum disentuh — tumpang tindih insiden stok produksi rusak, menunggu review terpisah.

## [1.107.14] - 2026-09-22

### Fixed
- **Nilai selisih stock opname tidak lagi diam-diam jadi Rp0 saat belum ada batch berstok.** Sebelumnya, kalau produk yang selisih belum punya batch stok tercatat di cabang itu (barang baru ditemukan tapi penerimaannya belum diinput, atau batch lama sudah habis), nilai selisihnya dihitung Rp0 walau qty selisihnya nyata — bikin total nilai selisih di laporan SO jauh lebih kecil dari modal sebenarnya.
  - Porsi selisih yang tidak tertutup batch kini jatuh ke fallback modal yang sama dengan `StockService.deductStock`: cost matrix per cabang (`productUomCosts`) → `products.defaultCostPrice`.
  - Data lama (SO APPROVED sejak 1 September 2026, 324 item) sudah dibackfill manual pakai `scripts/backfill-so-variance-cost.sql` — total Rp36.822.784 nilai selisih yang sebelumnya Rp0 sekarang terisi. Item dari sebelum September (klaster Juli–Agustus di Gudang, tumpang tindih dengan insiden stok produksi rusak) sengaja belum disentuh, menunggu keputusan terpisah.

## [1.107.13] - 2026-09-22

### Added
- Halaman detail laporan stock opname (`/reports/stock-opname/*`) kini menampilkan total nilai selisih minus dan plus (khusus SO berstatus APPROVED).

## [1.107.12] - 2026-09-21

### Added
- **Export daftar customer ke CSV.** Tombol "Export CSV" di halaman Master Data > Customer, mengikuti pencarian yang sedang aktif di layar.

### Changed
- **Daftar tunggu (draft) Bulk Sale dipindah dari localStorage ke database.** Sebelumnya draft cuma tersimpan di browser tempat ia dibuat — hilang kalau dilanjutkan dari device lain. Sekarang draft tersimpan per user di server, jadi bisa "Tahan" di satu komputer dan "Lanjutkan" dari komputer lain, selama masih login sebagai user yang sama. Batas 20 draft per user tetap berlaku, sekarang ditegakkan server.
- **Draft pembuatan PO Internal di kasir dipindah dari localStorage ke database.** Sebelumnya draft cuma tersimpan di browser tempat ia diketik — kalau kasir ganti device/browser atau data situsnya terhapus, draft hilang tanpa jejak (salah satu sebab input ganda/tidak dilanjutkan yang dilaporkan). Sekarang satu draft aktif tersimpan per kasir per cabang di server, jadi tetap ada walau berpindah perangkat, selama masih login sebagai user yang sama.
- **Konfirmasi pengiriman PO Internal di kasir kini manual, bukan otomatis.** Sebelumnya begitu PO Internal diproses jadi transaksi Bulk Sale di kasir, statusnya langsung naik ke "Dalam Pengiriman" tanpa langkah tambahan. Sekarang PO tetap terlihat di tab baru "Menunggu Pengiriman" sampai kasir menekan tombol "Konfirmasi Pengiriman" — badge PO Internal di kasir sekarang menghitung gabungan PO yang belum diproses dan yang menunggu konfirmasi kirim.

## [1.107.11] - 2026-09-16

### Fixed
- **Deploy VPS gagal karena build Docker `order-web` gagal.** `apps/order-web/package.json` memakai `argon2: "latest"` (tidak dikunci) — `pnpm install` penuh terbaru menariknya ke versi yang tidak punya prebuilt binary untuk image build, sehingga gagal kompilasi dari source (butuh Python, tidak ada di image builder). Dikunci ke `0.44.0`, sama seperti `apps/backoffice` dan `packages/db`.

## [1.107.10] - 2026-09-16

### Added
- **Toggle tema Light/Dark/System.** Kontrol kecil di footer sidebar untuk memilih tampilan terang, gelap, atau ikut pengaturan OS (default). Pilihan tersimpan otomatis dan tidak berubah saat pindah halaman. Dark mode sebelumnya cuma ikut `prefers-color-scheme` browser tanpa bisa diganti manual.

## [1.107.9] - 2026-09-16

### Added
- **Kotak cari menu di sidebar.** Ketik untuk memfilter semua item menu (termasuk yang ada di grup collapsible — grup otomatis terbuka saat ada hasil yang cocok). Tekan `/` di mana saja (di luar kotak input) untuk langsung fokus ke pencarian.

## [1.107.8] - 2026-09-16

### Added
- **Foto bukti wajib per item saat input barang rusak.** Kasir wajib ambil/pilih foto untuk tiap produk di draft sebelum bisa submit — diunggah langsung, ditampilkan sebagai thumbnail (klik untuk lihat ukuran penuh) di riwayat maupun halaman approval. Tombol "Catat Barang Rusak" nonaktif selama ada item yang belum berfoto.
- **Approval barang rusak oleh OWNER/GM.** Laporan kasir sekarang masuk sebagai "Menunggu Approval" — **stok belum dipotong sama sekali**. Halaman baru "Approval Barang Rusak" (`/inventory/damaged-goods-approval`, menu Inventori) menampilkan semua laporan pending lintas cabang lengkap dengan estimasi kerugian & foto; approve memilih tindak lanjut (Musnahkan / Retur ke Supplier / Jual Diskon / Lainnya) lalu baru memotong stok dengan nilai FIFO saat itu, tolak butuh alasan dan tidak menyentuh stok sama sekali. Badge jumlah pending muncul di sidebar. Permission baru `damaged_goods.approve` (OWNER/GM) — **perlu di-seed manual ke produksi setelah deploy** (`pnpm db:seed-permissions`), pipeline tidak menjalankan seed otomatis.
- **Tab riwayat Disetujui/Ditolak di halaman Approval Barang Rusak**, selain tab Menunggu — menampilkan siapa yang memutuskan, kapan, dan tindak lanjut/alasan penolakannya. Sebelumnya laporan yang sudah diputuskan langsung hilang tanpa jejak di halaman ini.

### Changed
- **Laporan Barang Rusak (`/reports/damaged-goods`) sekarang cuma menampilkan laporan yang sudah APPROVED** — nilai kerugian (HPP) di laporan ini jadi murni kerugian yang benar-benar terjadi, bukan campuran estimasi yang masih pending. Ada tautan ke halaman approval untuk yang masih menunggu.
- **Riwayat di halaman input barang rusak (POS) menampilkan status** (Menunggu Approval / Disetujui / Ditolak) per laporan, plus alasan penolakan kalau ada.

## [1.107.7] - 2026-09-16

### Added
- **Assign kategori & brand massal di Master Data Produk.** Tabel produk sekarang punya checkbox pilih-banyak (termasuk "pilih semua" untuk hasil filter saat ini); dengan produk terpilih, tombol "Assign Kategori & Brand" membuka dialog untuk menerapkan kategori dan/atau brand yang sama ke semua produk terpilih sekaligus — kategori dan brand masing-masing opsional, bisa isi salah satu saja.

## [1.107.6] - 2026-09-16

### Added
- **Ganti tier harga per item di keranjang POS.** Sebelumnya "Ubah Tier" hanya bisa menerapkan satu tier ke seluruh keranjang. Sekarang label satuan/tier di tiap baris item (mis. "KG · RETAIL") jadi dropdown — pilih tier lain langsung mengubah harga & subtotal baris itu saja, tanpa mempengaruhi item lain. Dropdown hanya muncul kalau produknya memang punya lebih dari satu tier harga.

## [1.107.5] - 2026-09-16

### Changed
- **Urutan prioritas tier harga di POS diubah jadi RETAIL → RESELLER → GROSIR → MEMBER → DISTRIBUTOR → PROMO** (sebelumnya RESELLER ada di urutan ke-4). Ini mempengaruhi urutan tampilan tier di dialog pilih satuan/harga saat menambah produk ke keranjang, tier yang ditampilkan di kartu produk saat belum ada pelanggan terpilih, dan tier fallback saat harga tier pelanggan belum diisi.

### Fixed
- **Kotak jumlah di dialog pilih satuan/harga POS tidak lagi memaksa jadi 1 saat dikosongkan.** Sebelumnya, menghapus semua angka lewat keyboard otomatis mengembalikannya jadi "1" — sehingga angka baru yang diketik ikut menempel di belakang "1" tadi (mis. mau isi "5" jadi "15"). Sekarang kotaknya boleh kosong (dianggap 0), dan tombol "Tambah ke Keranjang" otomatis nonaktif selama jumlahnya 0.

## [1.107.4] - 2026-09-16

### Added
- **Dashboard sekarang bisa difilter per cabang.** Dropdown "Semua Cabang" di kanan atas dashboard membatasi Total Pendapatan, Jumlah Transaksi, Estimasi Laba Kotor, Total Pengeluaran, dan Status Shift ke satu cabang saja. Defaultnya tetap gabungan semua cabang seperti sebelumnya.
- **4 metrik baru di Ringkasan Hari Ini:** Rata-rata Nilai Transaksi, Kas di Tangan (kas yang seharusnya ada di laci shift yang masih OPEN), Pelunasan Piutang Tunai hari ini, dan jumlah Shift Aktif.

### Changed
- **Status Shift per Cabang dibuat lebih compact** — dari daftar baris penuh lebar jadi chip yang wrap berdampingan.

### Removed
- **Card "Status Operasional Cabang" (cabang offline) dihapus dari dashboard.** Servicenya (`getOfflineBranches`) dan API route-nya tetap ada, tidak dipakai halaman ini lagi.

## [1.107.3] - 2026-09-16

### Changed
- **Produk yang baru ditambahkan ke keranjang POS muncul di paling atas.** Sebelumnya baris baru selalu masuk ke bawah, jadi kasir harus scroll tiap kali menambah item ketika keranjang sudah panjang. Item yang qty-nya bertambah karena scan ulang produk yang sama tetap di posisinya, tidak ikut naik.

## [1.107.2] - 2026-09-16

### Added
- **Halaman detail PO Internal kini menampilkan riwayat Bulk Sale yang pernah dibuat dari transfer tersebut lalu dibatalkan (void).** Sebelumnya riwayat ini hilang total dari layar karena void mereset transfer ke status "Menunggu Approval" — staf yang membuka ulang PO tidak tahu bahwa PO ini sebelumnya sempat diproses lalu dibatalkan, sehingga rawan diproses ulang jadi Bulk Sale duplikat (atau, lebih buruk, sudah lebih dulu dipenuhi manual di POS tanpa tertaut ke PO ini). Banner peringatan tampil di atas halaman berisi nomor transaksi, nilai, dan waktu pembatalannya.

### Changed
- **Rasio panel produk dan keranjang di kasir POS dibuat 60:40.** Sebelumnya panel produk memakai sisa lebar layar dan keranjang tetap 320px, sehingga di layar lebar keranjang jadi terlalu sempit dibanding daftar produk.

## [1.107.1] - 2026-09-15

### Changed
- **Laporan Nilai Stok FIFO & Ringkasan Stok per Produk tidak lagi merender semua baris sekaligus.** Kedua halaman sekarang dipaginasi (20 baris/halaman) supaya tidak kepanjangan ke bawah untuk katalog besar.
- **Total nilai stok (dan total utang stok di Ringkasan per Produk) dipindah ke bagian atas halaman**, sejajar dengan ringkasan jumlah produk — tidak perlu scroll ke bawah lagi untuk melihat totalnya.

## [1.107.0] - 2026-09-15

### Added
- **Kasir otomatis logout saat idle di POS.** Setelah 5 menit tanpa aktivitas (tanpa klik/ketik/sentuh/scroll), sesi kasir dicabut dan dikembalikan ke halaman login. Role lain (OWNER/GM/MANAGER/GUDANG/FINANCE) tidak terpengaruh. Durasinya bisa diatur lewat env var `KASIR_IDLE_TIMEOUT_MINUTES`.
- **Halaman "Ringkasan Stok per Produk" (`/reports/stock-overview`).** Menampilkan stok & nilai FIFO diagregasi lintas cabang (satu baris per produk, bukan per produk×cabang), termasuk jumlah cabang, jumlah batch aktif, dan total utang stok (oversell) yang masih terbuka. Klik baris untuk lihat breakdown per cabang, lalu per batch (kode batch, PO asal, qty diterima/sisa, harga modal, tanggal masuk/kedaluwarsa). Diakses lewat tombol "Ringkasan per Produk" di halaman Laporan Nilai Stok FIFO. Dibatasi untuk role Owner, GM, dan Manager lewat permission baru `report.stock_overview.view` — **perlu di-seed manual ke produksi setelah deploy** (`pnpm db:seed-permissions`), pipeline tidak menjalankan seed otomatis.
- **Kode batch & link PO pada `product_stock_batches`.** Batch stok sekarang dapat kode tampilan `BTC-YYYYMMDD-NNNN` (mirip nomor PO) dan, khusus batch dari penerimaan PO, tertaut ke PO asalnya. Batch lama (sebelum migrasi ini) tetap tanpa kode/link — ditampilkan sebagai "Batch #\<id\>".
- **Halaman "Utang Stok (Oversell)"** (`/inventory/stock-shortfalls`, khusus Owner/GM) — daftar kekurangan stok akibat penjualan/koreksi nota yang melebihi stok tercatat dan masih belum lunas, dengan tanda "tinjau" untuk yang sudah terbuka 7 hari atau lebih. Bisa difilter per cabang & cari produk.
- Tombol **Tutup (Write-off)** di halaman itu untuk kasus barang terbukti hilang/rusak (bukan sekadar telat input PO) — wajib isi alasan, dicatat ke log audit. Angka stok tidak berubah; ini cuma menghentikan pengharapan pelunasan otomatis dari PO berikutnya.
- Badge jumlah utang stok terbuka di sidebar (menu Inventori → Utang Stok).
- **Ledger utang stok (shortfall) untuk penjualan yang melebihi stok (oversell).** Sebelumnya kekurangan stok saat oversell cuma tercatat di log audit dan hilang begitu saja dari angka stok — akibatnya, saat barang datang berikutnya, sistem menganggap semua qty yang masuk itu "bersih" tersedia dijual, padahal sebagian sebenarnya cuma menutup kekurangan lama, sehingga stok yang ditampilkan jadi lebih tinggi dari stok fisik yang sebenarnya. Sekarang setiap oversell (penjualan maupun koreksi nota) tercatat sebagai baris utang tersendiri (produk, cabang, qty kurang, referensi transaksi asal), dan dilunasi otomatis (FIFO, tertua dulu) oleh penerimaan PO berikutnya untuk produk yang sama — sisa qty PO setelah pelunasan baru dianggap stok baru. Kalau harga beli PO pelunas beda dari estimasi harga saat oversell terjadi, HPP nota penjualan asal ikut disesuaikan (tanpa mengubah qty/harga yang tercetak di nota).
- Stock opname dan penyesuaian stok manual (penambahan) yang menghitung ulang stok suatu produk otomatis menutup utang shortfall yang masih terbuka untuk produk itu — hasil hitung fisik dianggap kebenaran baru, jadi PO berikutnya tidak lagi salah "melunasi" utang yang sebenarnya sudah terjawab oleh hitungan ulang.
- Pembatalan penerimaan PO (reverse-receiving) yang sempat melunasi utang shortfall sekarang ditolak dengan pesan jelas, bukannya diam-diam meninggalkan ledger yang salah — pembatalan penuh untuk kasus ini menyusul di pekerjaan terpisah.
- **Nomor transaksi di halaman Piutang bisa diklik.** Klik langsung membuka modal detail transaksi yang sama dengan yang dipakai di halaman Transaksi, tanpa perlu pindah halaman.

### Changed
- Migrasi `0022_batch_code_po_link`: tambah kolom nullable `batch_code` dan `purchase_order_id` ke `product_stock_batches`.
- **Daftar Transfer Internal sekarang default menampilkan yang menunggu approval.** Sebelumnya tab default "Semua" membuat item yang butuh approval tenggelam di antara transfer yang statusnya sudah lanjut.

### Fixed
- **Koreksi nota (transaction edit) yang menaikkan qty/menambah item melebihi stok kini ikut tercatat ke log audit `OVERSELL`** — sebelumnya jalur ini menyerap kekurangan stok ke HPP tanpa jejak audit sama sekali, berbeda dari jalur penjualan biasa yang sudah lebih dulu tercatat.
- **Daftar Transfer Internal tidak lagi terpotong di 100 baris.** Batas pengambilan data dinaikkan ke 1000 (total data saat ini masih ratusan baris), jadi transfer lama tidak hilang dari daftar.
- **Filter list tidak lagi hilang setelah balik dari halaman detail, di semua halaman yang tabelnya punya filter.** Selain Piutang (sudah dibetulkan sebelumnya), perbaikan yang sama sekarang berlaku juga di: Pelunasan Hutang, Purchase Order, Order Pelanggan, Transfer Internal, Tagihan Transfer Internal, Produk, dan Customer. Filter pencarian/tab/dropdown di halaman-halaman ini kini ikut disimpan bersama nomor halaman tabel, lewat hook baru yang bisa dipakai ulang (`usePersistedFilterState`) — jadi tidak perlu ditulis ulang tiap ada halaman baru yang butuh ini.
- **Filter pencarian/status/cabang di halaman Piutang tidak lagi hilang setelah masuk ke detail customer.** Sebelumnya balik dari halaman detail me-reset filter ke default, sehingga posisi halaman yang tersimpan jadi menampilkan data yang tidak sesuai (efeknya terlihat seperti "kembali ke halaman pertama"). Filter kini disimpan di sessionStorage seperti posisi halaman tabel.
- **Perbaikan invarian ledger utang stok (shortfall) saat PO melunasi sebagian.** Sebelumnya, saat penerimaan PO melunasi utang stok yang terbuka, `product_stocks.qty` dipotong dua kali untuk porsi yang dilunasi (sekali karena batch baru dicatat tanpa dikurangi porsi pelunasan, sekali lagi karena agregat sengaja dikurangi sebesar porsi itu) — hasilnya angka stok jadi lebih rendah dari yang seharusnya sebesar 2× qty yang dilunasi. Sekarang batch yang baru diterima yang dikurangi porsi pelunasannya, dan agregat selalu ditambah qty PO penuh — hasilnya konsisten dengan `qty = SUM(batch) − SUM(utang stok terbuka)`.
- Penyesuaian stok manual (penambahan) yang otomatis menutup utang stok terbuka kini ikut menambahkan kembali nilai yang dimaafkan ke agregat — sebelumnya penutupan utang di jalur ini meninggalkan selisih pada agregat karena jalur ini (beda dari Stock Opname Besar) tidak merekonsiliasi ulang stok dari nol.

## [1.106.2] - 2026-09-14

### Fixed
- Field customer di form Bulk Sale sekarang terkunci otomatis ke customer internal cabang tujuan saat diproses dari Internal PO — mencegah salah pilih ke customer lain yang kebetulan punya nama sama (mis. dua data "Toko Pusat"), yang sebelumnya bisa membuat piutang tertaut ke customer yang salah.
- Tombol konfirmasi & judul modal "Setujui"/"Tolak" di halaman Permintaan Persetujuan (`/void-requests`) selalu menampilkan teks "Void Transaksi" meski permintaan yang sedang diproses berjenis Koreksi. Sekarang teksnya mengikuti jenis permintaan (Void atau Koreksi).

## [1.106.1] - 2026-09-14

### Added
- **Halaman terakhir yang dilihat di daftar produk, customer, pengguna, PO, transfer internal, piutang, pelunasan, laporan stock opname, dan resolusi SO tetap tersimpan.** Sebelumnya, tabel-tabel ini selalu kembali ke halaman pertama setiap kali dibuka lagi dari halaman detail (mis. klik baris produk lalu kembali). Kini posisi halaman terakhir disimpan per sesi browser (sessionStorage), khusus untuk daftar yang punya tautan ke detail.

## [1.106.0] - 2026-09-13

### Added
- **Tombol "Kunci" per baris di tabel input SO Besar.** Setelah qty fisik sebuah produk diisi, admin
  bisa klik "Kunci" di baris itu untuk langsung menyimpan & mengunci baris tersebut tanpa menunggu
  semua baris lain selesai dihitung. Untuk item yang belum pernah tersimpan, stok sistem pembanding
  dibaca server pada saat baris itu disimpan — sebelumnya, kalau penghitungan satu SO Besar
  berlangsung lama (draft-nya di-autosave ke localStorage, baru disimpan sekaligus lewat "Simpan
  Koreksi" di akhir), transaksi jual/beli yang terjadi selama penghitungan ikut menggeser stok
  sistem yang dibandingkan, sehingga selisih yang tercatat bukan lagi selisih hitung fisik yang
  sebenarnya. "Kunci" menutup jendela itu per item begitu qty fisiknya selesai dihitung.

### Fixed
- **Modal review SO Besar tidak lagi menampilkan dua tombol "Simpan Koreksi".** Tombol footer modal
  yang dulu selalu ikut tampil di sebelah tombol "Simpan Koreksi" milik tabel input SO Besar kini
  disembunyikan untuk SO Besar — tombol itu memang tidak pernah aktif untuk SO Besar (state dirty-nya
  dikelola tabel input sendiri), jadi keberadaannya cuma membingungkan.

## [1.105.0] - 2026-09-13

### Added
- Kasir bisa menambah, mengubah qty, atau menghapus produk pada PO Internal yang sudah
  dibuat, selama status masih Draft/Menunggu Approval (sebelum diproses cabang pengirim)
  — dari halaman PO Internal di kasir, tombol "+ Tambah Produk" di detail PO.
- Form Buat PO Internal dan form tambah-produk-ke-PO-existing kini menampilkan stok
  cabang tujuan berdampingan dengan stok cabang pengirim yang sudah ada sebelumnya.

## [1.104.2] - 2026-09-13

### Fixed
- **HPP batch baru dari retur penjualan tidak lagi kegedean.** `ReturService.processRetur` sebelumnya mengirim total HPP baris transaksi asli (`item.cogs`) sebagai *cost per unit* ke `StockService.addStock`, tanpa dibagi dulu dengan qty asli baris tersebut.
  - Dampaknya: setiap retur pada baris dengan qty > 1 — dan lebih parah lagi pada retur parsial — membuat batch stok baru dengan `costPrice` yang jauh lebih tinggi dari seharusnya, ikut mencemari FIFO untuk penjualan berikutnya.
  - Sekarang cost per unit dihitung dari `item.cogs ÷ item.qty` (qty asli baris, bukan qty yang diretur), sama seperti pola yang sudah dipakai di `void-service.ts` dan `transaction-edit-service.ts`.

## [1.104.1] - 2026-09-13

### Fixed
- HPP Estimasi di form "Buat PO Internal" (kasir) selalu tampil 0 — field `defaultCostPrice` yang dipakai untuk mengisinya tidak pernah dikirim oleh API pencarian produk POS. Sekarang dihitung dari modal (`productUomCosts`) milik cabang peminta sendiri, sesuai data yang sudah tersedia dari API yang sama.
- Prefill Bulk Sale dari Internal PO memakai harga tier pertama yang kebetulan terbaca dari database, bukan tier harga yang sudah ditetapkan untuk toko cabang tujuan (mis. GROSIR) — kadang jatuh ke RETAIL padahal tokonya sudah punya tier sendiri. Sekarang mengambil tier sesuai `defaultTierType` customer cabang tujuan, dengan fallback ke harga pertama bila tier itu belum tersedia untuk satuan terkait.

## [1.104.0] - 2026-09-13

### Changed
- **Nominal bayar terisi otomatis saat metode non-tunai dipilih di kasir.** QRIS, transfer
  bank, dan e-wallet biasanya dibayar pas tanpa kembalian, jadi kolom "Jumlah Bayar" langsung
  terisi sesuai total tagihan begitu metode tersebut dipilih — kasir tak perlu ketik manual
  atau tekan F1. Nominal ikut menyesuaikan otomatis bila total berubah (mis. diskon diedit)
  selama metode non-tunai masih terpilih. Metode Tunai dan Hutang tidak terpengaruh.

### Fixed
- **Cancel PO Internal yang sudah dijual via Bulk Sale meninggalkan sales & piutang menggantung.**
  Transfer internal yang sudah diproses lewat Bulk Sale (auto-approve, status APPROVED +
  tertaut nomor transaksi) sebelumnya masih bisa langsung di-cancel dari halaman detail
  transfer. Aksi cancel itu hanya mengubah status transfer jadi CANCELLED tanpa menyentuh
  transaksi penjualan maupun hutang customer yang sudah tercatat — kalau pembayarannya
  hutang, piutangnya jadi menggantung tanpa transfer yang menaunginya lagi.
  - Tombol "Batalkan" disembunyikan saat transfer sudah tertaut Bulk Sale.
  - `PATCH /api/bo/internal-transfers/[id]/status` menolak aksi `cancel` (409) untuk transfer
    yang `convertedTransactionId`-nya sudah terisi, dengan pesan mengarahkan user untuk
    membatalkan lewat void transaksi penjualannya — jalur itu sudah otomatis mengembalikan
    transfer ke PENDING_APPROVAL sekaligus membatalkan hutang customer terkait.
- **Pengajuan void tidak lagi nyangkut selamanya kalau transaksinya keburu di-void owner lewat PIN.** Sebelumnya, saat kasir mengajukan void untuk disetujui lalu owner sempat hadir dan langsung void transaksi yang sama pakai PIN di POS, pengajuan tetap berstatus `PENDING` di halaman Permintaan Persetujuan — mencoba menyetujuinya selalu gagal (transaksi sudah `VOIDED`) sehingga tidak bisa diapa-apakan lagi. Sekarang pengajuan yang jadi basi seperti ini otomatis ditandai `REJECTED` (dengan jejak audit `VOID_REQUEST_AUTO_REJECTED`) begitu transaksinya divoid lewat jalur lain, sehingga hilang dari antrean.

## [1.103.0] - 2026-09-10

### Added
- **Stok cabang pengirim tampil saat memilih produk di form "Buat PO Internal" kasir.** Ketika kasir mencari dan menambahkan produk ke permintaan PO Internal, stok yang tersedia di cabang pengirim langsung terlihat — di hasil pencarian maupun di kolom "Stok" pada daftar item — sehingga permintaan tidak melebihi stok yang ada.
  - Endpoint baru `GET /api/pos/branch-stock?branchId=&productIds=` — meringkas stok sebuah cabang untuk beberapa produk ke base UOM (agregasi `qty × rasio` lintas satuan, pola sama dengan stock-check transfer internal).
  - Angka stok ikut berubah kalau cabang pengirim diganti.
  - Kolom stok bertanda merah bila stok cabang pengirim lebih kecil dari qty yang diminta (dihitung dalam base UOM).

## [1.102.0] - 2026-09-10

### Added
- **Draft otomatis untuk pembuatan PO Internal di halaman kasir.** Form "Buat PO Internal" (`/pos` → PO Internal) kini menyimpan isian ke browser setiap ada perubahan, jadi kasir yang terdistraksi — menutup tab, pindah halaman, atau reload — tidak kehilangan cabang, produk, qty, HPP, maupun catatan yang sudah diketik.
  - Draft dipulihkan otomatis saat form dibuka lagi, dan di-scope per cabang kasir.
  - Tombol **Tahan sebagai draft** untuk kembali ke daftar tanpa mengirim permintaan.
  - Banner di daftar PO Internal: "Ada draft PO Internal yang belum dikirim" dengan aksi **Lanjutkan** dan **Buang**.
  - Draft terhapus sendiri setelah permintaan berhasil dikirim, atau lewat tombol **Buang draft** di form.

## [1.101.0] - 2026-09-10

### Added
- **PO Internal masuk bisa diproses langsung dari halaman kasir (`/pos`).** Cabang pengirim
  melihat permintaan PO Internal yang ditujukan padanya dan memprosesnya seperti bulk sale
  tanpa harus buka backoffice.
  - Permission baru `internal_transfer.process_pos` (OWNER, GM, MANAGER, KASIR) — perlu
    dijalankan `seed-permissions` manual di produksi karena pipeline deploy tidak seed.
  - `GET /api/pos/internal-po` — daftar PO Internal (status `DRAFT`/`PENDING_APPROVAL`, belum
    dikonversi) yang cabang pengirimnya = cabang sesi POS.
  - `GET /api/pos/internal-po/[id]` — detail item yang diminta, stok tersedia di cabang
    (dihitung dalam base UOM), harga retail per item, dan customer internal cabang tujuan.
  - `POST /api/pos/transactions` menerima `sourceIbtId`: transaksi ditandai `saleType` BULK,
    PO Internal-nya otomatis di-approve & ditautkan (`convertedTransactionId`) lewat jalur
    yang sama dengan Bulk Sale backoffice. Divalidasi (cabang pengirim, belum dibatalkan,
    belum pernah dikonversi) dan digerbang permission `internal_transfer.process_pos`.
  - Keranjang POS menyimpan tautan PO Internal aktif; ikut bersih saat keranjang
    dikosongkan atau daftar tunggu dilanjutkan.
  - Tombol **PO Internal** (+ badge jumlah) di halaman kasir, di samping Daftar Tunggu.
    Membuka drawer daftar PO Internal masuk; klik satu record menampilkan detail item +
    stok tersedia (helper text merah bila kurang/kosong).
  - Tombol **Proses** menyalin produk ke keranjang pada harga retail (seluruh tier harga
    ikut dibawa sehingga **Ubah Tier** tetap berfungsi setelah impor); bila ada stok
    kurang/kosong muncul konfirmasi 3 pilihan (pakai stok yang ada / oversell / hapus
    produk kurang). Tombol **Batalkan** membatalkan PO Internal langsung dari kasir
    (`PATCH /api/pos/internal-po/[id]/cancel`).
  - Banner di kasir menandai keranjang yang berasal dari PO Internal; checkout meneruskan
    `sourceIbtId` sehingga nomor transaksi otomatis tertaut ke PO Internal saat selesai.
  - Transaksi PO Internal dari kasir otomatis "dikirim": IBT langsung naik ke `IN_TRANSIT`
    (qty kirim = qty terjual, tanpa pemotongan stok gudang kedua) sehingga langsung muncul
    di Transfer Masuk cabang tujuan tanpa langkah ship manual.
  - Tombol **Cetak Surat Jalan** di layar transaksi berhasil (khusus transaksi PO Internal),
    memakai format nota dot-matrix yang sama dengan Bulk Sale backoffice.

### Changed
- Operator non-OWNER/GM tetap hanya bisa meretur transaksi cabangnya sendiri; permintaan retur atas nota cabang lain ditolak dengan pesan yang jelas (`code: FOREIGN_BRANCH`).

### Fixed
- Pembatalan retur: OWNER/GM (`branchScope === 'ALL'`) kini bisa membatalkan retur cabang mana pun tanpa harus mengganti cabang aktif. Verifikasi PIN owner, pembalikan stok, dan pengembalian piutang mengikuti cabang retur itu sendiri — bukan cabang aktif operator. Sebelumnya pembatalan retur cabang lain gagal (retur "tidak ditemukan") atau, kalau lolos, membalik stok ke cabang yang salah.
- Pembatalan retur: retur yang tidak ditemukan / sudah dibatalkan kini balas 404 / 400, bukan lagi 500.
- Retur: OWNER/GM (`branchScope === 'ALL'`) kini bisa mencari dan memproses retur untuk transaksi cabang mana pun tanpa harus mengganti cabang aktif lebih dulu. Sebelumnya pencarian transaksi di layar Retur selalu dipaksa ke cabang aktif operator, sehingga nota milik cabang lain — termasuk mayoritas bulk sale yang dikerjakan dari Gudang — selalu balas 404 "Transaksi tidak ditemukan atau bukan milik cabang ini".
- Retur: pembalikan stok, baris `returns`, dan audit log sekarang mengikuti cabang transaksi aslinya, bukan cabang aktif operator. Sebelumnya OWNER yang meretur nota cabang lain menambah stok ke cabang aktifnya sendiri.

## [1.100.0] - 2026-09-09

### Added
- **Pembayaran hutang global di halaman detail customer.** Tombol "Bayar Semua Hutang" menerima satu nominal lalu mengalokasikannya otomatis ke record hutang dari yang paling lama ke paling baru; hutang yang tertutup penuh jadi `LUNAS`, satu sisanya jadi `SEBAGIAN`. Endpoint baru `POST /api/bo/customers/:id/debts/pay-bulk` (satu baris `debt_payments` per hutang yang tersentuh, menempel ke shift seperti pelunasan tunggal).

### Changed
- **Halaman detail customer dibagi menjadi dua tab: "Riwayat Transaksi" dan "Hutang / Piutang".** Masing-masing tab kini punya kotak pencarian, filter status, dan pagination sendiri (10 baris per halaman) memakai komponen tabel standar.
  - Tab transaksi: cari per no. transaksi + filter status (Selesai / Menunggu Batal / Dibatalkan).
  - Tab hutang: cari per no. transaksi atau keterangan + filter status (Belum Bayar / Sebagian / Lunas / Dibatalkan / Jatuh Tempo Terlewat); banner Total Outstanding & tombol "Tambah Hutang Manual" tetap ada.
  - Query transaksi customer dinaikkan dari 50 → 200 baris terbaru agar filter lebih berguna.
- **Input nominal pelunasan & hutang manual kini berformat ribuan** ("1.250.000", rata kanan) untuk menghilangkan ambiguitas dan salah ketik; yang dikirim ke API tetap integer polos.

### Fixed
- **Pelunasan piutang tak lagi menampilkan error "Hutang ini sudah lunas" padahal pembayaran berhasil.** Bila hutang sudah lunas dari tab lain, kasir lain, atau submit ganda, daftar/riwayat kini diselaraskan diam-diam dengan pesan info netral, bukan alarm merah.
  - Halaman Laporan Piutang & detail customer: baris hutang yang ternyata sudah lunas langsung dibuang/di-set `PAID` dari state lokal saat server membalas 409.
  - Tambah guard anti submit ganda (`if (submitting) return`) di form pencatatan pembayaran kedua halaman, supaya klik/Enter beruntun tidak mengirim dua request.

## [1.99.0] - 2026-09-08

### Added
- Menu Riwayat Shift: breakdown kasir kini bisa dilihat untuk shift yang masih berlangsung, tanpa menunggu settlement. Angkanya dihitung langsung dari transaksi & pengeluaran berjalan dan ditandai sebagai estimasi.
- Detail shift berstatus "Berlangsung" menampilkan estimasi penjualan, estimasi pengeluaran, dan estimasi kas expected (kas penjualan + pelunasan piutang tunai, di luar modal awal).

### Changed
- Halaman Riwayat Shift kini melebar penuh mengikuti lebar layar (sebelumnya dibatasi), dan modal detail shift diperlebar supaya tabel breakdown 10 kolom tidak perlu digeser.

## [1.98.0] - 2026-09-08

### Added
- POS: peringatan mencolok saat kasir memasukkan barang yang stok sistemnya kosong atau tidak cukup — dialog satuan & harga menampilkan "Stok di sistem KOSONG" (atau sisa stok yang ada) beserta pengingat untuk memastikan stok fisik di rak dulu, karena barang yang ternyata tidak ada berujung void struk.
- POS: kartu produk di panel pencarian menulis "Stok kosong di sistem — cek fisik dulu" menggantikan "Stok: 0".
- **Preview lengkap isi keranjang untuk dikirim ke pelanggan.** Tombol **Preview** di panel keranjang POS (juga di bar keranjang mobile, hotkey `F7`) membuka satu lembar berisi seluruh item keranjang — nama produk, qty, satuan, harga satuan, subtotal, dan total — lengkap dengan kop berisi nama toko (diambil dari field "Nama di Struk" cabang), telepon, tanggal, dan nama pelanggan. Dipakai reseller yang minta rincian sebelum memutuskan.
  - Lembarnya selalu berlatar putih walau POS dipakai dalam mode gelap, supaya hasil screenshot/foto tetap terbaca di ponsel.
  - Tombolnya diletakkan di luar lembar putih supaya gampang dipotong dari hasil screenshot; keranjang di atas 12 item otomatis dibagi dua kolom agar muat dalam satu tangkapan layar.
  - **Simpan Gambar** mengunduh lembar itu sebagai berkas PNG siap kirim — tanpa perlu screenshot manual. Nama berkasnya sudah terisi, mis. `Rincian-Pesanan_HAMMIELION_Budi-Santoso_20260908-1432.png`. Gambarnya digambar langsung ke canvas (lebar 720px, dirender 2× supaya tetap tajam saat di-zoom), bukan lewat pustaka penangkap DOM — tidak menambah dependensi dan tidak tersandung warna `oklch` Tailwind v4.
  - **Salin Teks** menyalin rincian keranjang sebagai teks siap tempel ke WhatsApp — dengan penyalin cadangan untuk stasiun POS yang dibuka lewat http dan tidak punya `navigator.clipboard`.
  - **Sembunyikan Harga** mengirim daftar barang tanpa angka harga sama sekali, ikut berlaku untuk salinan teks dan berkas gambarnya.

### Changed
- POS: tombol "Tambah ke Keranjang" jadi dua langkah kalau jumlahnya melebihi stok sistem — ketukan pertama berubah jadi "Stok kosong — Lanjut?", ketukan kedua ("Ya, stok fisik ada — Tambahkan") yang benar-benar memasukkan ke keranjang. Konfirmasi ini hangus setiap satuan, tier harga, atau jumlahnya diubah. Penjualan tetap tidak diblokir.

### Fixed
- POS: konfirmasi di dialog satuan & harga dikunci setelah dipakai sekali, supaya satu penekanan Enter di kotak jumlah tidak berpeluang menambah barang dua kali (handler input dan handler window sama-sama menangkap Enter).

## [1.97.0] - 2026-09-07

### Added
- Laporan Penjualan per Produk: tabel bisa diurutkan per kolom. Klik judul kolom mana pun (Produk, Satuan, Qty Terjual, Harga Realisasi, Harga Master, Jml Transaksi, Pendapatan, HPP, Laba Kotor) untuk mengurutkan; klik kedua membalik arah, klik ketiga kembali ke urutan bawaan. Kolom angka mulai dari terbesar, kolom teks mulai dari A–Z, dan sel kosong selalu ditaruh paling akhir. Rincian per satuan tetap mengikuti baris produk induknya.

## [1.96.0] - 2026-09-07

### Added
- Skrip `apps/db-compare/import-harga-toko-pusat-20260814.mjs` — impor harga & modal per cabang dari Excel dengan mode dry-run bawaan, laporan CSV per baris (lama vs baru), dan penulisan dalam satu transaksi.
- **Migrasi DB kini jalan otomatis saat deploy**, sebelum container app di-restart. Stage `migrator` baru di `infra/apps/Dockerfile` (drizzle-kit + skema + berkas migrasi), diterbitkan sebagai image `ghcr.io/<owner>/migrator`, dijalankan `deploy-vps.yml` lewat `docker compose --profile tools run --rm migrator` di dalam jaringan compose.
- Deployment backoffice & order-web sebagai container Docker di VPS sendiri: `infra/apps/` (Dockerfile, docker-compose, Caddyfile, contoh env) dan workflow `deploy-vps.yml` yang membangun image di GitHub Actions lalu mendorongnya ke GHCR. Caddy mengurus sertifikat HTTPS otomatis.
- Endpoint `/api/health` di order-web, dipakai gerbang sehat saat deploy — sebelumnya hanya backoffice yang punya.
- `DB_POOL_MAX` untuk menyetel batas koneksi pool tanpa membangun ulang image.
- Cadangan database harian otomatis, disimpan 14 hari terakhir. Sebelumnya tidak ada cadangan terjadwal di sisi aplikasi.


- Halaman **Pengaturan → WhatsApp** (khusus OWNER) untuk menautkan nomor WhatsApp toko yang mengirim kode OTP portal pelanggan. Menampilkan status sesi, kode QR, serta tombol mulai, nyalakan ulang, dan putuskan tautan — sebelumnya penautan hanya bisa lewat akses teknis ke server.
- Bulk sale: **Daftar Tunggu** — transaksi yang sedang diisi bisa ditahan (tombol Tahan / F8), lalu
  dilanjutkan atau dihapus lewat panel Daftar Tunggu di kanan atas. Ikut tersimpan: cabang, customer,
  item, diskon transaksi, metode & jumlah bayar, jatuh tempo, serta tautan Internal PO / Order Portal
  bila drafnya berasal dari sana. Draf disimpan di browser komputer itu saja (maksimal 20, terbaru di
  atas) — tidak terlihat di komputer atau browser lain.
- Bulk sale: harga muncul di dropdown pencarian produk, lengkap dengan satuannya (mis. `Rp 12.000/KG`)
  dan tier bila bukan RETAIL. Produk yang belum punya harga sama sekali ditandai `Harga belum diisi`.
- Nomor transaksi di Riwayat Transaksi pada halaman detail customer kini bisa diklik untuk membuka detail transaksi (modal yang sama seperti di halaman Transaksi).
- **Halaman "Pengeluaran Shift" di backoffice (`/expenses`, menu Keuangan).** Sebelumnya pengeluaran yang dicatat kasir dari POS hanya bisa dilihat satu shift pada satu waktu — lewat modal detail di Riwayat Shift — sehingga pertanyaan sesederhana "bulan ini habis berapa untuk galon" tidak punya tempat untuk dijawab. Kini seluruh pengeluaran lintas shift tampil dalam satu daftar dengan filter rentang tanggal (batas hari dihitung WIB, bukan UTC), cabang, kasir, kategori, pencarian catatan, dan penyaring "hanya shift berjalan", plus ringkasan jumlah catatan & total nominal.
- **Ubah & hapus pengeluaran shift** — dari backoffice (permission `shift_expense.manage`) maupun langsung dari POS oleh kasir yang mencatatnya. Sebelumnya salah ketik nominal tidak ada jalan koreksinya sama sekali: satu-satunya cara adalah membiarkannya dan menjelaskan selisihnya saat settlement.
  - **Hanya berlaku selama shift masih `OPEN`.** Setelah settlement, nominalnya sudah ikut terhitung ke `shift_cashier_breakdown` dan `total_closing_cash_expected` — potret kas yang sudah direkonsiliasi dan dicetak. Mengubahnya sesudah itu membuat total laporan tidak lagi cocok dengan rinciannya tanpa jejak ke mana pun, jadi baris untuk shift tertutup ditandai "Terkunci" dan API menolaknya dengan 409.
  - Kasir hanya bisa menyentuh pengeluaran yang ia catat sendiri; pemegang `shift_expense.manage` boleh menyentuh semuanya di cabang yang jadi haknya.
  - Setiap perubahan & penghapusan tercatat di `audit_logs` (`SHIFT_EXPENSE_UPDATED` / `SHIFT_EXPENSE_DELETED`) lengkap dengan nilai lamanya.
- **Daftar pengeluaran di halaman Info Shift POS** — kasir bisa melihat apa saja yang sudah ia catat di shift berjalan beserta totalnya, tanpa harus menunggu layar settlement.
- **Permission baru `shift_expense.read`** (OWNER, GM, MANAGER, FINANCE) dan **`shift_expense.manage`** (OWNER, GM, MANAGER). Jalankan `pnpm --filter @petshop/db db:seed-permissions` agar keduanya masuk ke role — sebelum itu halaman `/expenses` akan menolak dengan 403.
- **Dialog detail di halaman Permintaan Persetujuan.** Tombol "Detail" pada tiap baris membuka
  dialog yang menampilkan info transaksi (cabang, kasir, tanggal, alasan pengajuan).
  - Untuk permintaan **koreksi**, dialog menampilkan tabel perbandingan item sebelum vs
    sesudah (ditambah/diubah/dihapus/tetap), pembayaran sebelum vs sesudah, serta perubahan
    pelanggan bila ada.
  - Untuk permintaan **void**, dialog menampilkan daftar item nota apa adanya.
  - Untuk permintaan koreksi yang **sudah disetujui**, perbandingan sebelum/sesudah diambil
    dari riwayat penerapan koreksi (`transaction_edits`), bukan dari isi nota saat ini —
    setelah diterapkan, nota sudah berubah jadi hasil koreksinya sehingga membandingkannya
    dengan muatan yang diajukan akan selalu terlihat sama.
- **Edit PO Transfer Internal (IBT) setelah dibuat.** Selama status masih Draft/Menunggu
  Approval/Disetujui/Sedang Disiapkan, qty tiap item bisa diubah, item bisa ditambah atau
  dihapus, dan cabang tujuan bisa diganti langsung dari halaman detail transfer internal.
  Begitu status masuk Dalam Pengiriman, transfer tidak bisa diedit lagi — harus dibatalkan lalu
  dibuat ulang.
  - Endpoint baru `PATCH /api/bo/internal-transfers/[id]` (terpisah dari `PATCH .../status` yang
    khusus transisi status alur).
  - Sebelum disetujui: yang boleh mengedit adalah pemilik permission `internal_transfer.manage`
    (Owner/GM) di cabang tujuan. Setelah disetujui/sedang disiapkan: butuh
    `internal_transfer.approve` (Owner/GM/Manager) di cabang pengirim, karena cabang pengirim
    sudah mulai memproses permintaannya.
- Halaman Harga & Modal (`Master Data › Harga`): tombol **Ekspor** (CSV/XLSX) untuk mengunduh daftar harga per cabang, dan tombol **Impor** untuk memuat file XLSX/CSV massal dengan pratinjau sebelum diterapkan.
- Endpoint `GET /api/bo/master-data/prices/export?branchId&format=csv|xlsx&categoryId&search` — permission `master.price.manage`.
- Endpoint `POST /api/bo/master-data/prices/import/preview` (multipart) — mem-parsing file, validasi baris (match SKU dulu, fallback nama; deteksi ambigu, duplikat, satuan tanpa konversi), simpan sesi 15 menit, kembalikan pratinjau perubahan (insert/update/unchanged/rejected).
- Endpoint `POST /api/bo/master-data/prices/import/apply` — menerapkan perubahan yang sudah dipratinjau dalam **satu transaksi** (semua berhasil atau tidak sama sekali). Sel kosong pada file di-skip, autocalc antar UOM tidak dipicu oleh impor (literal).
- **Jejak audit perubahan harga.** Setiap penyimpanan harga — lewat grid Manajemen Harga maupun impor file — kini menulis satu baris `audit_logs` berisi nilai lama dan nilai baru per field, siapa pelakunya, dan nama file kalau dari impor (`PRICE_BULK_UPDATE` / `PRICE_IMPORT`). Sebelumnya `product_prices` sama sekali tidak punya riwayat: tidak ada `updated_at`, tidak ada trigger, sehingga pertanyaan "siapa yang mengembalikan harga ini ke nilai lama" tidak bisa dijawab.
- Laporan Nilai Stok FIFO kini punya filter: cari nama/SKU produk, cabang, kategori, brand, nilai minimum, sertakan produk nonaktif, dan pilihan urutan (cabang, nilai terbesar/terkecil, stok terbanyak, nama A–Z). Filter tersimpan di URL sehingga bisa di-bookmark dan dibagikan.
- Kolom Kategori dan Brand di tabel laporan nilai stok dan di hasil Export CSV-nya.
- **Hapus produk secara permanen dari master data.** Tombol "Hapus" baru di daftar produk
  (selain "Nonaktifkan" yang sudah ada) memanggil `DELETE /api/bo/master-data/products/[id]`.
  - Produk hanya bisa dihapus kalau belum pernah dipakai sama sekali: tidak ada stok tersisa,
    tidak pernah muncul di riwayat transaksi, purchase order, transfer antar cabang, batch stok,
    penyesuaian stok, pemecahan satuan, stock opname, barang rusak/hilang, override harga owner,
    retur, maupun order dari portal pelanggan. Kalau salah satu ada, permintaan ditolak (409)
    dengan pesan yang mengarahkan ke tombol "Nonaktifkan" sebagai alternatif.
  - Kalau lolos semua guard, data konfigurasi milik produk itu sendiri (harga, modal, konversi
    UOM, barcode tambahan, keranjang pelanggan) ikut dihapus dalam transaksi yang sama sebelum
    baris produknya dihapus.
- Laporan Penjualan per Produk kini punya filter Pelanggan (opsional), dengan pencarian nama/nomor telepon seperti di daftar Transaksi. Filter ini juga berlaku pada daftar "Transaksi yang Memuat Produk Ini" dan Export CSV.
- **Halaman baru "Migrasi Satuan Stok" (Inventori) untuk membereskan stok yang menghalangi ganti satuan dasar produk.** Sebelumnya pesan error "Satuan dasar tidak bisa diubah — masih ada baris stok/batch pada satuan lama" tidak punya jalan penyelesaian di UI: Penyesuaian Stok hanya bisa menge-nol-kan qty tanpa menghapus barisnya, dan tidak ada fitur untuk memindahkan stok antar satuan.
  - Cari produk, lihat semua baris stok & batch per cabang/satuan sekaligus.
  - **Hapus baris kosong** (qty = 0 di stok maupun semua batch) — tidak pernah menghapus stok yang masih bermuatan.
  - **Pindahkan stok ke satuan lain** dengan rasio konversi manual: qty stok & batch dikalikan rasio, harga modal per batch dibagi rasio, baris dialihkan ke `uomId` baru dalam satu transaksi + tercatat di audit log.
  - Dibatasi role OWNER/GM (permission `master.product.manage`), sama seperti yang menjaga endpoint ganti satuan dasar produk.
- **Kolom "Stok" di Laporan Nilai Stok, ditampilkan sebagai kombinasi satuan (mis. "5 Dus 0 Box 0 Pcs"), bukan cuma angka satuan dasar mentah.** Qty dipecah greedy dari satuan terbesar ke terkecil pakai rasio konversi produk yang sudah ada (`lib/uom-breakdown.ts`) — qty basis yang dipakai tetap sama seperti sebelumnya (SUM `qty_remaining` batch, tanpa dikali rasio), cuma cara tampilnya yang berubah. Ikut ke export CSV.
- Nomor urut (kolom "No") di tabel laporan.
- Halaman **Pengaturan › Penugasan Owner** (OWNER only) untuk mengatur owner per cabang. Dipakai POS saat verifikasi PIN void — tidak perlu lagi INSERT manual ke `owner_assignments`. API baru: `GET/PUT /api/bo/settings/owner-assignments` dengan audit log per perubahan.
- **Filter pencarian & kolom No. IBT di halaman Hutang Piutang Internal.** Bisa mencari berdasarkan nomor IBT, nama cabang debitur/kreditur, atau catatan; daftar kini juga menampilkan kolom No. IBT tersendiri.
- **Penerimaan barang PO kini bisa dicatat langsung dari backoffice oleh OWNER/GM.** Halaman baru
  `/purchase-orders/[id]/receive` menampilkan form qty diterima, qty rusak, dan tanggal
  kedaluwarsa per item, menggantikan kebutuhan mencatat lewat POS untuk PO yang ditangani BO.
  - Endpoint baru `POST /api/bo/purchase-orders/[id]/receive` (permission `po.approve`) memakai
    alur validasi yang sama dengan penerimaan POS (qty rusak tidak boleh melebihi qty diterima,
    qty diterima tidak boleh melebihi sisa item).
  - Tombol "Catat Penerimaan Barang" / "Lanjutkan Penerimaan" muncul di halaman detail PO untuk
    status `APPROVED`, `IN_TRANSIT`, dan `PARTIALLY_RECEIVED`, hanya untuk role OWNER/GM.
- **Riwayat penerimaan barang di halaman detail PO.** Setiap sesi penerimaan (bisa lebih dari
  satu kalau bertahap) kini muncul sebagai daftar: waktu, siapa yang menerima, status
  invoice/surat jalan, daftar item beserta qty diterima/rusak, dan catatan.
  - Tiap sesi punya tombol "Cetak Bukti" yang mencetak bukti penerimaan barang (format thermal
    80mm) berisi info PO, supplier, cabang, penerima, dan item yang diterima pada sesi itu.
- Kotak pencarian di Riwayat Transaksi POS kini juga mencari nama produk, bukan cuma nomor struk. Kasir mengetik "bolt" lalu semua nota yang memuat produk itu muncul, tanpa perlu tahu nomor struknya. Cocok sebagian dan tidak peduli huruf besar/kecil, berlaku di mode Shift Aktif maupun Pilih Tanggal, dan tetap terbatas pada cabang (serta kasir, di mode tanggal) seperti sebelumnya.
- **Refresh stok terkini di dialog review persetujuan stock opname.** Tombol "Refresh Stok Terkini" pada dialog review memuat ulang stok sistem secara live dari `productStocks`, ditampilkan berdampingan dengan snapshot "System" (yang diambil saat item dihitung) sehingga admin bisa melihat kalau stok berubah (mis. ada penjualan) selagi SO menunggu persetujuan, sebelum menyetujuinya.
- Halaman **Riwayat Retur** (`/retur/riwayat`): daftar semua retur beserta nomor transaksi asal, cabang, siapa yang memproses, jumlah item, nilai refund, dan statusnya. Filter nomor retur/transaksi, rentang tanggal, status (aktif/dibatalkan), dan cabang (khusus yang scope-nya `ALL`); ada paginasi dan tiga kartu ringkasan (retur aktif, nilai refund aktif, retur dibatalkan) yang dihitung atas **seluruh hasil filter**, bukan hanya halaman yang tampil.
- Modal **Detail Retur**: item yang diretur (produk, satuan, qty, harga satuan, refund per baris), alasan retur, dan — bila sudah dibatalkan — waktu, pelaku, serta alasan pembatalannya.
- Tombol **Batalkan Retur** di baris riwayat (permission `return.cancel`, PIN Owner + alasan). Endpoint pembatalannya sudah ada sejak lama tapi **tidak pernah bisa dipanggil dari layar mana pun**: tidak ada satu pun halaman yang menampilkan `returnId`, sehingga retur yang salah input hanya bisa dibatalkan lewat panggilan API manual.
- Endpoint `GET /api/bo/retur?page&limit&q&status&dateFrom&dateTo&branchId` — riwayat retur dengan ringkasan, dibatasi sumbu scope cabang (`branchScope === 'ALL'` boleh memilih cabang, selain itu dipaksa ke cabang aktif).
- Endpoint `GET /api/bo/retur/[returnId]` — detail satu retur beserta itemnya, dengan pembatasan cabang yang sama.
- `ReturService.listReturns()` dan `ReturService.getReturnDetail()`.
- Kotak "Customer" di Riwayat Transaksi kini juga menerima ketikan bebas: mengetik "pusat" lalu Terapkan Filter menampilkan semua nota milik customer yang namanya memuat kata itu, cocok sebagian dan tidak peduli huruf besar/kecil. Memilih satu customer dari daftar saran tetap menyaring persis customer itu seperti sebelumnya.
- Endpoint `GET /api/bo/transactions` menerima parameter `customerQ` untuk keperluan yang sama.
- Riwayat Transaksi bisa dicari berdasarkan nama produk. Mengetik "bolt" menampilkan semua nota yang memuat produk itu, cocok sebagian (tidak perlu nama lengkap) dan tidak peduli huruf besar/kecil. Pencariannya digabung dengan filter lain yang sedang aktif — periode, cabang, status, metode bayar — bukan menggantikannya.
- Endpoint `GET /api/bo/transactions` menerima parameter `productQ` untuk keperluan yang sama.

Nama dicocokkan ke snapshot nama produk pada item nota sekaligus ke master produk, jadi nota tetap ketemu walau produknya sudah dihapus atau berganti nama. Item yang dibuang lewat koreksi nota tidak ikut dicocokkan.
- Riwayat Transaksi punya tombol pintas periode (Hari Ini, Kemarin, Minggu Ini, Bulan Ini) di atas filter. Menekannya langsung mengisi rentang tanggal, mengembalikan daftar ke halaman 1, dan memuat ulang hasilnya — sama seperti di Laporan Penjualan per Produk.
- **SO Besar kini disetujui per item, bukan satu SO sekaligus.** Produk yang fisiknya pas otomatis dianggap selesai tanpa perlu ditinjau; produk yang selisih ditahan menunggu keputusan admin, dan bisa dihitung ulang dulu di POS sebelum diputuskan — supaya selisih yang cuma salah hitung tidak sampai mengubah stok.
  - Halaman **Stock Opname — Persetujuan**: tiap item selisih punya tombol Setujui/Tolak sendiri (tolak wajib alasan). SO ditutup otomatis begitu semua item selesai diputuskan.
  - POS: tombol **Hitung Ulang Selisih** muncul di layar SO Besar kalau masih ada produk yang perlu dicek ulang — hitungannya tetap disembunyikan dari stok sistem, sama seperti hitungan pertama.
  - Berlaku khusus SO Besar; SO Harian tidak berubah, tetap disetujui satu SO sekaligus.
- **SO Besar kini bisa dihitung/diinput penuh langsung dari backoffice, tanpa harus lewat POS.** Dialog Review pada SO Besar berstatus Dihitung/Menunggu menampilkan daftar produk kandidat: produk dengan histori penjualan 30 hari terakhir atau stok sistem tidak nol di cabang tersebut, ditambah produk yang sudah pernah dihitung dari POS.
  - Daftar kandidat punya pencarian nama/SKU, paginasi dengan pilihan jumlah data per halaman, dan filter "Hanya yang belum diisi".
  - Qty fisik & alasan yang belum disimpan otomatis tersimpan ke penyimpanan lokal browser, jadi reload halaman tidak menghapus input yang belum di-"Simpan Koreksi".
  - Stok sistem tetap realtime — tombol "Refresh Stok Terkini" menyegarkan angka stok terkini per baris.
  - POS tetap bisa dipakai sebagai jalur hitung SO Besar seperti biasa; keduanya menulis ke SO yang sama.
- Kasir bisa membatalkan satu baris hitungan yang terlanjur tersimpan ke SO Besar, lewat tombol hapus di layar Hitung Ulang. Sebelumnya produk yang salah dipindai cuma bisa dihitung ulang dan tetap menyeret admin untuk memutuskan selisih yang sebetulnya tidak pernah dimaksud ada. Item yang sudah diputuskan admin tetap terkunci, dan SO kembali ke status "Dihitung" kalau baris terakhirnya dibatalkan.
- **Harga modal manual saat resolusi selisih minus.** Kalau SO tidak berhasil menghitung HPP otomatis untuk suatu item (nilai selisih tidak diketahui), admin sekarang bisa mengisi harga modal per unit secara manual — sistem menghitung total nilai selisih dari situ. Kalau HPP sudah berhasil dihitung otomatis, nilai itu tetap dipakai apa adanya (tidak bisa ditimpa).
- **Filter & pagination di halaman Resolusi Selisih SO.** Antrean sekarang bisa disaring per cabang, rentang tanggal diputuskan, dan pencarian teks (nama produk/SKU/nomor SO), plus tabelnya sudah mendukung pagination & pengurutan kolom.
- **Resolusi selisih SO Besar.** Setelah SO Besar disetujui, item yang masih ada selisih kini bisa ditindaklanjuti lewat halaman baru Inventory → Resolusi Selisih SO: ternyata ditemukan (stok dikoreksi balik otomatis), hangus jadi kerugian toko, dibebankan ke satu/beberapa karyawan (boleh sebagian, sisanya otomatis jadi kerugian toko — penanggung jawab tidak wajib punya akun sistem), atau lebih dengan alasan tertentu.
  - Permission baru `stock_opname.resolve` (OWNER/GM) mengatur akses aksi ini.
  - Laporan Hasil Stock Opname punya tab baru "Resolusi Selisih": total Rp per disposisi dan rekap total tagihan per karyawan.
  - Halaman detail SO menampilkan status resolusi tiap item selisih.
- **Export CSV item Stock Opname.** Di halaman Inventory → Stock Opname (Persetujuan) tiap baris SO punya tombol "Export CSV" di kolom Aksi, dan tombol yang sama ada di header modal Review — tarik seluruh item ke satu berkas tanpa harus buka modal.
  - **SO Besar: seluruh cakupan produk ikut diekspor**, termasuk yang belum dihitung (qty fisik & selisih kosong, kolom "status hitung" = "Belum dihitung"). Tombol SO Besar selalu aktif walau belum ada satu pun item dihitung.
  - Kolom: produk, sku, satuan, status hitung, qty sistem, qty fisik, selisih, nilai selisih, alasan selisih, status item, qty hitung ulang, selisih hitung ulang, catatan keputusan.
  - Berkas diawali BOM UTF-8 supaya Excel Windows tidak menampilkan nama produk beraksen sebagai mojibake; sel string yang berpotensi formula injection dinetralkan, angka ditulis polos.
  - Endpoint `GET /api/bo/stock-opnames/[id]/export` (izin `stock_opname.read`, non-privileged dibatasi cabang sendiri). Logika daftar cakupan SO Besar dipindah ke `lib/services/stock-opname-candidates.ts` dan dipakai bersama endpoint `/candidates`.
- **Indeks unik `lower(username)` & `lower(email)` pada `petshop.users`** (migrasi `0016`). Cek duplikat di route hanya berlaku per-request, jadi dua permintaan bersamaan masih bisa lolos berdua — `UNIQUE` lama tidak menganggap "Budi" dan "budi" bentrok. Indeks fungsional ini membuat Postgres sendiri yang menolaknya, dan pelanggarannya sudah dipetakan ke 409 lewat penanganan SQLSTATE `23505` yang ada.
  - `UNIQUE` lama pada kolomnya sengaja dibiarkan meski jadi berlebihan: keduanya dideklarasikan `.unique()` di `schema/users.ts`, dan menghapusnya membuat schema dan DB berbeda.
  - Baris dengan `username`/`email` NULL tidak terpengaruh — staf POS-only yang hanya punya `staff_number` tetap bisa ditambah lebih dari satu.
  - Diperiksa lebih dulu ke produksi (hanya SELECT): 13 user, **0 bentrokan beda-huruf**, jadi indeks bisa dibuat tanpa membersihkan data. Ada 2 username & 3 email berhuruf besar yang tetap sah dan tetap bisa login.
- **Indeks untuk enam tabel yang dihitung badge navigasi** (migrasi `0017`). `GET /api/bo/nav-badges` menghitung tujuh angka "menunggu diproses" dan dipanggil setiap sidebar dimuat serta tiap 60 detik per tab terbuka — pemanggil DB paling sering di seluruh aplikasi. Enam dari tujuh subquery itu sebelumnya tidak punya indeks yang bisa dipakai sama sekali dan berakhir sebagai sequential scan; hanya `customer_orders` yang sudah terlayani.
  - Ini **bukan** penyebab 504 yang diperbaiki di rilis yang sama — hang itu lahir di antrean pool koneksi, bukan di lambatnya query, dan tabel-tabelnya masih kecil sehingga seq scan-nya pun cepat. Indeks ini mencegah pembusukan pelan: biayanya tumbuh linier selamanya tanpa ada yang memperhatikan, dan `customer_debts` bertambah tiap transaksi kredit.
  - Urutan kolom `(status, branch_id)` bukan kebalikannya, karena OWNER/GM menyaring status saja (`branchScope = 'ALL'`) dan prefix indeks tetap melayani mereka. Dengan `branch_id` di depan, kasus itu kembali jadi seq scan.
  - `inter_branch_transfers` dan `inter_branch_payables` dapat dua indeks masing-masing: cabang user bisa muncul sebagai asal ATAU tujuan (debitur ATAU kreditur), dan kondisi `OR` tidak bisa dilayani satu indeks gabungan.
- **Kolom "Tgl. Transaksi" di Laporan Piutang.** Menampilkan tanggal transaksi penjualan yang menyebabkan piutang itu ada, berdampingan dengan kolom No. Transaksi dan Jatuh Tempo yang sudah ada.
- **Tombol "Kembali ke PO Internal" di halaman Bulk Sale** setelah transaksi dari transfer internal berhasil diproses, mengarahkan langsung ke detail transfer internal asalnya.
- **Tanda tangan request QZ Tray (opsional).** Dengan mengisi env `QZ_PRIVATE_KEY` +
  `QZ_CERTIFICATE`, tiap request cetak ke QZ Tray ditandatangani server (RSA SHA-512), jadi
  QZ Tray mempercayainya. Kalau sertifikatnya juga dipasang di PC pencetak
  (`override.crt`), dialog izin "Action Required" hilang total; kalau belum, dialognya kini
  bisa di-"Remember + Allow" permanen (dulu tombol Allow terkunci untuk situs untrusted).
  Endpoint baru `/api/qz/cert` & `/api/qz/sign`, helper `lib/qz-security.ts`, skrip
  `scripts/qz-gen-cert.mjs`. Env kosong = perilaku lama (mode anonim, cetak tetap jalan).
  Panduan: `docs/work/specs/2026-08-30-qz-tray-signing.md`.
- Kolom `returns.debt_reduction_amount` (migrasi `0018_retur_piutang`) — berapa dari refund yang benar-benar dipotongkan ke piutang. Disimpan, bukan dihitung ulang saat pembatalan: di antara kedua momen itu hutangnya bisa sudah menerima pembayaran atau dipotong retur lain, dan menebak di sini artinya angka piutang yang salah. Baris lama di-backfill `0` — retur-retur itu memang tidak pernah memotong hutang apa pun.
- `lib/retur-debt.ts` — aritmetika pemotongan & pengembalian piutang sebagai fungsi murni, dengan 12 unit test. Sengaja tidak dikubur di dalam transaksi database supaya bisa diuji sendiri.
- Layar retur menampilkan rincian sebelum dikonfirmasi: sisa piutang transaksi, berapa yang akan memotong piutang, dan berapa yang benar-benar harus dikembalikan tunai. Untuk penjualan kredit yang belum dibayar, peringatan "kembalikan dana secara manual" diganti keterangan bahwa tidak ada uang yang perlu berpindah.
- `POST /api/bo/retur` mengembalikan `debtReductionAmount` dan `cashRefundAmount`; keduanya juga masuk ke audit log `RETURN_PROCESSED`, dan `debtRestoredAmount` masuk ke `RETURN_CANCELLED`.
- **Guard izin di halaman tambah & edit pengguna.** Keduanya menuntut `user.manage`, sama dengan
  API-nya. Sebelumnya form bisa terbuka untuk orang yang pasti ditolak server saat menekan Simpan.

### Changed
- Harga jual dan modal Toko Pusat diperbarui dari `HARGA_TOKO_PUSAT.xlsx` (166 modal + 325 harga di 1.065 produk). Harga lama yang tidak disebut di Excel dibiarkan apa adanya.
- Matriks build `deploy-vps.yml` memakai `include` dengan `target` eksplisit per image, karena migrator memakai stage lain di Dockerfile yang sama. Stage `migrator` sengaja ditaruh **sebelum** `runner`: target bawaan `docker build` adalah stage terakhir, dan build backoffice/order-web memanggilnya tanpa `--target`.
- Halaman portal pelanggan (katalog, keranjang, checkout, pesanan) kini dirender per permintaan, bukan dibekukan saat build. Nama toko yang berubah langsung terlihat tanpa deploy ulang.
- Batas koneksi DB tiap app naik dari 3 ke 10. Angka lama dipilih karena serverless membuat tiap instance punya pool sendiri; di server sendiri jumlah prosesnya tetap, jadi 10 + 10 benar-benar 20 koneksi.
- Deploy otomatis ke Vercel dimatikan (workflow-nya disisakan untuk dijalankan manual sebagai jalur rollback selama masa peralihan).
- Database pindah ke server yang sama dengan aplikasi. Sebelumnya setiap query menyeberang internet ke server lama; sekarang tidak pernah meninggalkan mesin, sehingga lebih cepat sekaligus tidak lagi bisa disadap di jalur.
- `GET /api/products` memakai aturan pencarian yang sama dengan POS: kata kunci dipecah per spasi dan semua potongan harus cocok, jadi urutan kata tidak lagi menentukan. Berlaku untuk pemilih produk di modal Salin Harga, dialog Buat PO, dan halaman Barang Rusak POS — "crystal tuna" kini menemukan CRYSTAL PC TUNA MACKAREL yang sebelumnya tidak ketemu. Filter kategori, SKU, dan barcode berperilaku seperti sebelumnya.
- **Salin harga dari cabang lain ("Salin Dari Cabang Lain") tidak lagi otomatis ikut menyalin
  modal (HPP).** Sekarang ada checkbox opsional "Sertakan modal (HPP)" di modal salin cabang,
  default **tidak dicentang** — menyusul perilaku yang sama yang sudah ada di "Salin dari Produk
  Lain". Kalau tidak dicentang, harga modal di cabang tujuan tetap seperti semula.
- **Salin harga dari produk lain tidak lagi otomatis ikut menyalin modal (HPP).** Modal kini
  jadi checkbox opsional "Sertakan modal (HPP)" di modal salin, default **tidak dicentang** —
  konsisten dengan pola pemilihan satuan yang sudah ada. Kalau tidak dicentang, harga modal
  di baris tujuan tetap seperti semula (tidak ditimpa maupun dikosongkan).
- `apps/backoffice/lib/services/price-service.ts` baru: ekstrak logika `applyPriceBulk` (dari PUT `/api/bo/master-data/prices`) supaya bisa dipakai ulang endpoint import + tetap dipakai endpoint edit lama.
- `applyPriceBulk` sekarang memotong INSERT per 500 baris **di dalam** transaksinya sendiri, bukan di pemanggil. Satu INSERT dengan puluhan ribu baris menembus batas 65.535 parameter Postgres, sementara pemanggil yang memotong per chunk meninggalkan impor separuh jadi kalau chunk di tengah gagal.
- Tombol Export CSV laporan nilai stok mengikuti filter yang sedang aktif, bukan lagi selalu mengekspor seluruh produk.
- Header laporan nilai stok menampilkan jumlah produk unik dan jumlah baris (produk × cabang), serta penanda "(terfilter)" saat filter aktif.
- **Halaman dipindah dari menu Laporan ke menu Inventori**, nama menu jadi "Nilai & Stok Produk" — URL tetap `/reports/stock-valuation`, tidak ada yang perlu diubah di bookmark/link lama.
- **OWNER & GM boleh login di beberapa perangkat sekaligus.** Aturan "satu akun, satu sesi" sebelumnya berlaku untuk semua role, sehingga pemilik dan GM yang berpindah antara ponsel, laptop, dan PC kantor saling menendang sesinya sendiri setiap kali login. Kini `startSession()` hanya mencabut sesi lain untuk role di luar `MULTI_SESSION_ROLES` (`OWNER`, `GM`).
  - Role lain (`MANAGER`, `KASIR`, `GUDANG`, `FINANCE`) tidak berubah: login di perangkat baru tetap mencabut sesi lama dengan alasan `TAKEN_OVER`.
  - Parameter `role` pada `startSession()` wajib diisi — tanpa default, supaya pemanggil baru harus menyebut role-nya secara sadar alih-alih mewarisi kebijakan yang salah tanpa bersuara.
  - **Konsekuensi yang perlu diketahui:** untuk OWNER & GM, sesi di perangkat yang hilang tidak lagi bisa diputus dengan cara login dari perangkat lain, dan belum ada layar untuk mencabutnya manual. Menonaktifkan akun hanya menutup login berikutnya, bukan token yang sudah terbit — token mati sendiri dalam 1 hari.
- **Urutan default tabel Hutang Piutang Internal kini berdasarkan No. IBT**, sebelumnya berdasarkan tanggal dibuat.
- Kotak cari produk di layar kasir POS tidak lagi menuntut kata kunci berurutan persis. Kata kunci dipecah per spasi dan semua potongan harus cocok, jadi "crystal tuna" kini menemukan CRYSTAL PC TUNA MACKAREL dan "salmon bolt" menemukan BOLT SALMON FRESHPACK — sebelumnya keduanya kosong karena dicocokkan sebagai satu blok utuh. Tiap potongan boleh cocok di nama produk atau SKU; barcode tetap dicocokkan utuh supaya hasil pindai tidak terpecah. Pencarian satu kata berperilaku sama seperti sebelumnya.
- Perbaikan ini ada di `GET /api/pos/products`, jadi dialog koreksi nota dan alat barcode di POS ikut mendapatkannya.

Catatan: ini memperbaiki urutan kata, bukan toleransi salah ketik — "blot" tetap tidak menemukan "bolt".
- Aturan pencocokan nama produk dipindahkan ke `lib/transaction-search.ts` dan dipakai bersama oleh Riwayat Transaksi back office dan POS, supaya kata kunci yang sama menghasilkan daftar nota yang sama di kedua layar.
- **Cetak laporan settlement shift kini lewat QZ Tray (raw ESC/POS) tanpa dialog cetak browser.** Tombol "Cetak Settlement" di POS (layar sukses tutup shift) dan di Riwayat Shift backoffice mengirim laporan langsung ke printer termal 80mm — printer yang sama dengan struk kasir (`struk_printer_name`). Bila QZ Tray tidak terpasang/aktif, otomatis jatuh ke cetak browser lama seperti sebelumnya, jadi tidak ada stasiun yang kehilangan kemampuan cetak.
  - Penyusun perintah baru `lib/escpos-settlement.ts` (56 kolom / Font B, CP437) dengan angka omzet & rekonsiliasi yang identik dengan tampilan `settlement-print.tsx`.
  - Jalur pengirim `lib/qz-settlement.ts` + satu pintu `lib/print-settlement.ts` mengikuti pola struk & surat jalan yang sudah ada.
- **Cetak Bukti Penerimaan Barang (BPB) transfer masuk di POS kini lewat QZ Tray (raw ESC/POS) tanpa dialog cetak.** Setelah konfirmasi "Barang Diterima" dan lewat tombol "Cetak BPB", BPB dikirim langsung ke printer termal 80mm; fallback ke cetak browser bila QZ Tray tidak ada.
  - Penyusun baru `lib/escpos-goods-receipt.ts` setara tampilan `receiving-note-print.tsx`.
  - Plumbing koneksi QZ untuk dokumen termal non-struk dipusatkan di `lib/qz-thermal.ts`; primitif ESC/POS bersama di `lib/escpos-common.ts`.
- **Cetak bukti penerimaan Purchase Order (backoffice) kini lewat QZ Tray tanpa dialog cetak.** Tombol "Cetak Bukti" di riwayat penerimaan PO (`purchase-orders/[id]`) mengirim BPB PO langsung ke printer termal 80mm; fallback ke cetak browser. Penyusun baru `lib/escpos-po-receipt.ts` setara `po-receiving-note-print.tsx`.
- **Cetak ulang BPB transfer internal (backoffice) kini lewat QZ Tray tanpa dialog cetak.** Tombol "Cetak Ulang BPB" di detail transfer internal memakai jalur QZ yang sama dengan BPB transfer masuk POS (bertanda "CETAK ULANG"); fallback ke cetak browser. "Print Surat Jalan" tetap A4 lewat dialog browser — bukan dokumen termal.
- `/retur` dan `/retur/riwayat` kini punya tab bersama (**Proses Retur** / **Riwayat Retur**), dan "Riwayat Retur" ditambahkan ke sidebar grup Transaksi.
- Setelah retur berhasil diproses, kotak suksesnya menautkan langsung ke riwayat dengan nomor retur itu sudah terisi di filter.
- Pembatalan retur tetap memverifikasi PIN Owner **cabang aktif**, sesuai perilaku endpoint yang sudah ada. Karena itu baris retur milik cabang lain hanya bisa dilihat, tidak bisa dibatalkan, sampai cabang aktifnya dipindah lewat pemilih cabang di header — tombolnya diganti keterangan, bukan dibiarkan gagal saat diklik.
- Enter di kotak Customer langsung menerapkan filter kalau daftar saran sedang tidak terbuka, jadi tidak perlu memilih dari daftar dulu.

Pencarian customer digabung (AND) dengan filter lain yang sedang aktif — periode, nama produk, cabang, status, metode bayar — jadi hasilnya tetap mengikuti periode dan bisa dipakai bersamaan dengan pencarian produk. Nota tanpa customer (penjualan umum) tidak pernah cocok karena tidak punya nama untuk dicocokkan.
- Preset periode dipindahkan ke `lib/date-ranges.ts` dan dipakai bersama oleh Riwayat Transaksi, Laporan Penjualan per Produk, Laba Rugi, serta Barang Rusak, supaya label dan perhitungan rentangnya tidak lagi bercabang di tiap halaman.
- SO Besar yang sudah ada hitungannya (status "Menunggu") kini bisa dibatalkan sekaligus dari halaman Stock Opname, selama belum ada satu pun itemnya yang disetujui. Item yang masih menunggu ikut ditutup supaya POS tidak bisa mengirim hitung ulang ke SO yang sudah batal. Begitu ada item yang disetujui — stok cabang sudah bergeser karenanya — pembatalan borongan ditolak dan sisanya wajib diselesaikan per item lewat halaman Review.
- Tombol pembatalan SO memakai label "Batalkan" untuk SO Besar dan SO yang masih dihitung, "Tolak" hanya untuk SO Harian yang hitungannya sudah lengkap.
- Waktu selesai ikut dicatat saat SO ditolak atau dibatalkan dari backoffice, jadi laporan detail SO tidak lagi menampilkan "—" pada SO yang batal.
- **Halaman Resolusi Selisih SO kini dikelompokkan per SO.** Sebelumnya daftar item lintas semua SO tertumpuk di satu tabel; sekarang halaman utama menampilkan daftar SO yang masih punya item belum diresolusi (jumlah item, total nilai minus/plus), klik satu SO untuk masuk ke daftar item khusus SO itu dan menyelesaikannya. Filter cabang/tanggal/pencarian yang sudah ada tetap bekerja di level daftar SO.
- Filter cabang di **Hutang Piutang Transfer Internal** kini hanya menyaring sisi **penerima** (debitur). Sebelumnya ia menyaring dua sisi sekaligus, jadi memilih satu cabang memunculkan hutang yang cabang itu terima bercampur dengan yang ia tagihkan ke cabang lain — dan angka pada kartu ringkasan jadi jumlah dua arah yang tidak bisa dipakai siapa pun. Daftar pilihan cabang ikut menyempit ke cabang penerima saja, supaya tidak ada opsi yang selalu menghasilkan tabel kosong.
- **Konfirmasi penerimaan transfer internal kini sekali-jalan (final).** Begitu status jadi Diterima Sebagian atau Diterima Penuh, tidak ada lagi tombol untuk menerima susulan — berlaku untuk semua transfer internal, baik lewat Bulk Sale maupun manual. Piutang antar cabang tetap langsung tercatat begitu ada qty yang diterima.
- Halaman Laporan Penjualan per Produk kini fullwidth (hapus batas `max-w-7xl`) dan teks deskripsi di bawah judul dihapus.
- **Login tidak lagi menuntut alamat email — username juga bisa, dan huruf besar/kecil tidak lagi berpengaruh.** Kedua halaman login (backoffice & Web POS) sebelumnya memaksa format email lewat `type="email"` dan skema `email_password`, padahal akun yang dibuat di Settings > Pengguna wajib punya username sementara emailnya opsional. Akibatnya staf tanpa email tidak punya cara masuk sama sekali.
  - Kedua halaman kini memakai mode `bo` yang sudah lama ada di server (email ATAU username) tetapi belum pernah dipakai satu klien pun; kolomnya berganti label jadi "Email atau Username" dengan `type="text"`, plus `autoCapitalize="none"` supaya papan kunci ponsel tidak mengubah huruf pertama.
  - **Pencarian akun jadi case-insensitive.** Identifier dinormalkan ke huruf kecil, lalu dibandingkan dengan `lower()` di kedua sisi — bukan `ilike`, karena `ilike` memperlakukan `%` dan `_` sebagai wildcard sehingga identifier `"%"` akan cocok ke user mana pun. Berlaku juga untuk mode `email_password` yang masih dipakai `pos-desktop`.
  - **Username & email kini disimpan huruf kecil** di `POST`/`PATCH /api/bo/settings/users`, dan pengecekan duplikatnya ikut memakai `lower()` supaya baris lama yang tersimpan campur huruf tetap terdeteksi. Nomor staf sengaja dibiarkan apa adanya — kodenya sering memang berhuruf besar (mis. `M-001`).
  - Mode `email_password` tetap memvalidasi format email dan tetap ada di union, karena `apps/pos-desktop` masih memakainya.
- **Transfer internal (IBT) otomatis berstatus APPROVED saat selesai diproses via Bulk Sale**, tidak lagi lewat persetujuan manual. Tombol "Setujui"/"Ajukan & Setujui" dihapus dari halaman detail transfer internal — sebelum diproses via Bulk Sale, transfer tetap berstatus "Menunggu Approval" dan hanya bisa dibatalkan.
- **Tambah & edit pengguna pindah dari modal ke halaman sendiri.** Pengaturan → Pengguna kini
  membuka `/settings/users/new` dan `/settings/users/[id]`, bukan dialog di atas daftar.
  - Formnya dapat ruang penuh, jadi daftar cabang tugas tidak lagi berdesakan di kotak sempit.
  - Alamatnya bisa ditautkan, di-bookmark, dan dibuka di tab baru; tombol Kembali browser
    bekerja sebagaimana mestinya.
  - Sesudah simpan, daftar dimuat ulang dari server dan pesan hasilnya dibawa lewat query
    `?success=` — sebelumnya daftar diperbarui lewat fetch terpisah di klien.
  - "Reset kredensial ke default" sekarang tetap di halaman edit dan menampilkan konfirmasi di
    tempat, supaya OWNER bisa langsung membacakan kredensial barunya tanpa kehilangan konteks.

### Fixed
- **Sebelum ini tidak ada tempat sama sekali untuk menjalankan migrasi ke produksi.** Sejak Postgres pindah ke dalam jaringan Docker VPS (sengaja tanpa `ports:`), DB-nya tidak terjangkau dari laptop; sementara image runtime hanya berisi keluaran standalone Next — tanpa drizzle-kit, tanpa berkas `.sql` — dan repo tidak pernah dikirim ke VPS (hanya `docker-compose.yml` + `Caddyfile`). Migrasi `0018` menabrak tembok ini, tapi masalahnya berlaku untuk semua migrasi berikutnya.
- Urutannya migrasi dulu, baru `docker compose up -d`. Kode baru sering menyeleksi kolom yang baru dibuat migrasinya, jadi restart lebih dulu berarti app hidup sebentar di atas skema lama dan melempar error ke pengguna. Kalau migrasinya gagal, `set -e` menghentikan deploy — app lama tetap jalan di atas skema lama, jauh lebih baik daripada app baru di atas skema separuh jadi.
- `.gitattributes` memaksa `*.sql` dan `*.sh` LF di working tree. drizzle-kit menandai migrasi yang sudah jalan dengan **hash isi berkas**, sementara `core.autocrlf=true` (bawaan Git for Windows) membuat berkas yang sama punya isi berbeda di worktree Windows (CRLF) dan di container Linux (LF) — drizzle menganggapnya dua migrasi berlainan lalu menjalankan ulang. Terbukti saat menguji image migrator: `0018` tercatat dua kali dengan hash berbeda. Isi yang tersimpan di repo tidak berubah, jadi hash migrasi yang sudah terlanjur jalan di produksi tetap sama.
- Lampiran yang diunggah dari POS kini benar-benar tersimpan. Di Vercel berkasnya hilang begitu instance-nya berganti; sekarang ditulis ke penyimpanan tetap dan disajikan langsung oleh web server.
- **Onboarding pasca-reset kredensial menampilkan pesan error saat submit gagal.** Sebelumnya kegagalan `fetch`/parse JSON tertelan `catch` diam-diam dan respons non-OK tanpa `role` membuat halaman navigasi tanpa umpan balik apa pun.
  - Body respons di-parse defensif; pesan error dari backend (401/400/500) ditampilkan apa adanya, fallback `Gagal menyimpan kredensial (HTTP <status>)`.
  - Kegagalan jaringan menampilkan pesan `Gagal menghubungi server: ...` alih-alih pesan generik yang menyesatkan.
  - Banner error diberi `role="alert"` + `aria-live="assertive"` dan auto-scroll+focus agar terlihat di layar kecil dan terbaca screen reader.
- **Onboarding pasca-reset tidak lagi terjebak di gerbang `mustChangePin` setelah submit sukses.** API `/api/auth/onboarding` sudah mereset `mustChangePin` di database, tetapi token yang di-reissue hanya menghapus flag `mustChangeCredentials`, sehingga middleware masih melempar user ke `/change-pin` alih-alih landing sesuai peran. Sekarang kedua gerbang ditutup bareng dalam token baru.
- Bulk sale: produk yang satuan kecilnya belum punya harga (atau harganya 0) kini bisa dimasukkan —
  barisnya otomatis memakai satuan berharga terkecil, bukan memakai harga 0 atau baris harga acak yang
  kebetulan terbaca lebih dulu dari database. Satuan yang belum berharga tetap terlihat di dropdown
  satuan tetapi tidak bisa dipilih dan diberi keterangan `(harga belum diisi)`, karena server memang
  menolaknya saat disimpan.
- Bulk sale dari Internal PO / Order Portal: item yang harganya tercatat 0 kini dilewati dengan
  keterangan "harga belum tersedia" seperti item tanpa harga. Sebelumnya seluruh proses impor gagal
  dengan pesan "Gagal memuat Internal PO. Coba lagi." yang tidak menyebut penyebabnya.
- **`GET`/`POST /api/pos/shifts/[id]/expenses` sama sekali tidak memverifikasi sesi.** Siapa pun yang tahu URL-nya bisa membaca seluruh pengeluaran sebuah shift, dan — karena `cashierId` diambil mentah dari body — mencatat pengeluaran atas nama kasir mana pun di shift mana pun, termasuk shift yang sudah ditutup. Kini keduanya memverifikasi `accessToken`, `cashierId` selalu diambil dari token (bukan body), dan pencatatan ditolak (409) bila shift-nya tidak `OPEN`.
- **Nominal pengeluaran dikirim sebagai string ke kolom `integer`.** `POST .../expenses` memanggil `amount.toString()` pada kolom yang sudah bertipe integer sejak migrasi 2026-05-21; sekarang divalidasi sebagai integer positif dengan batas 2147483647, sehingga nominal kelewat besar ditolak dengan pesan Bahasa Indonesia alih-alih error mentah dari Postgres.
- `POST /api/bo/master-data/prices/import/preview` menolak `branchId` yang tidak ada (404). `product_prices.branch_id` tidak punya foreign key, jadi cabang ngawur sebelumnya menghasilkan baris harga yatim yang tidak muncul di cabang mana pun.
- Ekspor CSV memberi awalan apostrof pada sel yang diawali `=` `+` `-` `@` supaya Excel memperlakukannya sebagai teks, bukan rumus — mengikuti pola ekspor laporan lain. Parser impor membuang awalan itu lagi, jadi file hasil ekspor tetap bisa diimpor balik apa adanya.
- `xlsx` dipasang dari rilis resmi SheetJS (`cdn.sheetjs.com`, 0.20.3), bukan dari npm. Versi terakhir yang terbit di npm (0.18.5) punya kerentanan prototype pollution (CVE-2023-30533) dan ReDoS (CVE-2024-22363) yang perbaikannya tidak pernah dirilis ke npm — padahal paket ini mem-parsing berkas unggahan pengguna.
- `argon2` dipin ke `0.44.0` (sebelumnya `latest` di `apps/backoffice` dan `packages/db`). Versi 0.45.1 tidak punya binary prebuilt yang cocok untuk `node:20-bookworm-slim`, jadi ia dikompilasi dari sumber dan gagal karena image itu tanpa Python — `pnpm install` siapa pun bisa merusak image produksi tanpa mengubah satu baris kode.
- Sisa stok di Laporan Nilai Stok FIFO dan di kartu "Nilai Stok Saat Ini" pada Laporan Penjualan per Produk tidak lagi dikalikan rasio satuan. `product_stock_batches.qty_remaining` memang sudah disimpan dalam satuan dasar — kolom `uom_id` di tabel itu cuma jejak audit satuan penerimaan — sehingga mengalikannya lagi adalah konversi dobel. Akibatnya batch yang diterima dalam satuan besar tampil berlipat: 25 SAK terbaca 625 padahal 25. Angka laporan kini cocok dengan Penyesuaian Stok.
- Konversi stok ke satuan dasar di daftar produk Penyesuaian Stok memaksa rasio 1 untuk baris bersatuan dasar, tidak lagi memercayai baris `product_uom_conversions` yang bisa saja rusak.
- Penyaringan instan di sisi kasir tidak lagi membuang nota yang sudah dicocokkan server lewat nama produk di master — dulu daftar bisa tampak kosong padahal servernya menemukan hasil.
- **Petugas sekarang memilih dulu SO Besar mana yang mau dikerjakan kalau ada lebih dari satu aktif di cabangnya.** Sebelumnya POS diam-diam selalu memakai SO Besar pertama yang ditemukan, jadi hitungan bisa nyasar ke SO yang salah kalau admin membuat beberapa SO Besar sekaligus (mis. per kategori/petugas).
  - `GET /api/pos/stock-opnames/active-full` sekarang juga menyembunyikan SO yang ditugaskan (`assignedUserIds`) ke petugas lain — OWNER/GM/MANAGER tetap melihat semuanya.
- **Laporan Stock Opname tidak lagi ikut menjumlah nilai selisih item SO Besar yang ditolak per item.** Sejak persetujuan per item ada, satu SO Besar yang sudah ditutup bisa berisi campuran item disetujui (stok disesuaikan) dan ditolak (stok tidak berubah) — laporan sebelumnya menjumlah nilai selisih semua item begitu SO-nya berstatus selesai, tanpa membedakan mana yang benar-benar menyentuh stok.
- **Kotak alasan penolakan SO (header maupun per-item) kehilangan fokus tiap satu karakter diketik.** Definisi kolom tabel yang dibangun ulang tiap render membuat React memperlakukan sel input sebagai komponen baru tiap ketikan. Kolom tabel kini stabil lintas render — nilai yang sering berubah dibawa lewat `table.options.meta`, bukan closure.
- **Tab "Harga Modal" di Detail Produk tidak lagi menimpa balik harga modal yang baru diubah di layar lain.** Sebelumnya, Simpan di tab ini menghapus lalu menulis ulang SELURUH harga modal produk-cabang dari data yang ke-load saat tab dibuka — kalau tab itu dibuka sebelum ada perubahan modal di grid Master Data > Harga (oleh diri sendiri di tab lain atau staf lain), Simpan di sini diam-diam mengembalikan harga modal ke nilai lama. Ini bug yang sama seperti yang pernah diperbaiki untuk tab "Harga" (lihat `fix-harga-tier-tertimpa`), tapi belum kepasang di tab modal — sekarang hanya sel yang benar-benar diubah/dikosongkan di tab ini yang dikirim ke server.
- **Perubahan harga modal lewat Detail Produk sekarang tercatat di audit log**, sama seperti tab "Harga".
- **Halaman Detail Produk → tab Harga tidak lagi menimpa balik harga yang baru diubah di layar lain.** Sebelumnya, Simpan di tab ini menghapus lalu menulis ulang SELURUH harga produk-cabang dari data yang ke-load saat tab dibuka — kalau tab itu dibuka sebelum ada perubahan harga di grid Master Data > Harga (oleh diri sendiri di tab lain atau staf lain), Simpan di sini diam-diam mengembalikan harga ke nilai lama. Sekarang hanya sel yang benar-benar diubah/dikosongkan di tab ini yang dikirim ke server.
- **Perubahan harga lewat Detail Produk sekarang tercatat di audit log.** Sebelumnya jalur ini sama sekali tidak meninggalkan jejak siapa/kapan mengubah harga.
- **IBT yang dijual via Bulk Sale: item yang tidak ikut terjual (stok kosong) tidak lagi salah tercatat "terkirim".** Qty kirim untuk transfer internal yang sudah dikonversi jadi Bulk Sale sekarang diambil dari transaksi penjualannya, bukan dari input manual — item yang direquest tapi tidak ikut terjual otomatis tidak dikirim dan ditandai "Tidak diproses" di halaman detail, tidak lagi menyisakan sisa kirim hantu yang membuat transfer nyangkut di status Diterima Sebagian selamanya.
- **Form kirim & terima transfer internal tidak lagi menampilkan item yang qty-nya nol** (tidak ikut terjual di Bulk Sale / belum dikirim), mengurangi kebingungan operator saat konfirmasi.
- **Pencocokan qty terjual di Bulk Sale sekarang lewat base UOM, bukan satuan mentah.** Kasir yang menjual dalam satuan berbeda dari yang direquest di IBT (mis. diminta PCS, dijual per DUS) sebelumnya membuat item itu salah dianggap "tidak terjual" dan gagal dikirim, padahal benar-benar terjual — sekarang dikonversi dulu ke base UOM sebelum dicocokkan.
- Koreksi nota pada transaksi berbayar hutang: nilai piutang pelanggan kini ikut turun mengikuti total nota hasil koreksi. Sebelumnya baris hutang diambil apa adanya dari nominal lama yang dikirim kasir, sehingga saat qty/harga dikurangi, total & laba nota berubah tapi piutang tetap di angka semula (dan `paidAmount`/`changeAmount` header jadi tidak konsisten). Baris hutang sekarang selalu dihitung sebagai sisa tagihan setelah pembayaran tunai/transfer; kalau tunai sudah menutup tagihan, hutangnya dibatalkan.
- **Membuka `/pos` tidak lagi mengantre di pool koneksi.** Sekali masuk POS dulu menjalankan empat query serentak lewat `Promise.all` melawan pool berukuran 3, jadi satu request selalu menunggu — dan antrean pool postgres.js tidak punya batas waktu, sehingga begitu satu slot dipegang koneksi yang sudah mati, antrean itu menggantung sampai dibunuh platform (`504 Task timed out after 300 seconds`). Ini pola yang persis sama dengan yang sudah diperbaiki di `nav-badges/route.ts`, tapi masih tertinggal di halaman yang paling sering dibuka kasir.
  - Satuan ukur & metode pembayaran kini di-cache 5 menit (`lib/pos-master-data.ts`) — tabel master kecil yang nyaris tidak pernah berubah tapi ditarik ulang lengkap setiap kali POS dibuka. Ongkosnya: perubahan pada keduanya baru terlihat di POS setelah paling lama 5 menit, atau segera bila route yang mengubahnya memanggil `revalidateTag('pos-master-data')`.
  - Shift aktif & total pengeluarannya digabung jadi satu query lewat subquery skalar, bukan dua query terpisah.
  - Bersamaan dengan itu, total pengeluaran kini dihitung untuk shift yang benar-benar ditemukan, bukan dijumlahkan dari semua shift berstatus `OPEN` di cabang itu. Keduanya sama saja selama satu cabang hanya punya satu shift terbuka; kalau lebih dari satu, angka yang lama tidak cocok dengan shift yang ditampilkan.
- **Batas waktu 20 detik (`maxDuration`) di jalur panas POS** — halaman POS, `/api/pos/open-bills`, dan kedua route nav-badges. Sebelumnya berlaku plafon Vercel 300 detik, sehingga satu request macet menyandera slot fungsi selama lima menit penuh. Ini membatasi kerusakan, bukan menyembuhkan penyebabnya.

- **Tab yang sesinya sudah habis kini diantar ke halaman login, bukan diam-diam basi.** Badge navigasi di-polling tiap 60 detik selama tab terbuka. Access token berumur 1 hari dan tidak ada route refresh, jadi tab yang ditinggal semalam — atau sesi yang dicabut karena orangnya login di perangkat lain — mulai menerima 401 terus-menerus. Sebelumnya `if (!res.ok) return` menelan 401 itu tanpa jejak: sidebar tetap menampilkan angka lama, orangnya tidak pernah tahu sesinya sudah mati, dan server menerima satu 401 per menit per tab yang terlantar. Sekarang 401 mengantar ke `/api/auth/session-ended`, mekanisme yang sudah dipakai kedua layout.
  - Pengalihannya lewat `window.location`, bukan `router.push`. Yang memutus lingkaran login adalah penghapusan cookie di route handler, dan navigasi client-side tidak menjalankannya.
  - Logikanya ditaruh di `lib/nav-badges-client.ts` dan dipakai bersama sidebar backoffice serta tab navigasi POS. Keduanya punya salinan kode polling yang identik; dibiarkan terpisah, yang satu akan diperbaiki dan yang lain tertinggal.
- **Koneksi database didaur ulang setiap 10 menit (`max_lifetime`).** Instance serverless yang dibekukan lalu dicairkan bisa memegang soket yang sudah ditutup di sisi server. postgres.js tidak punya batas waktu untuk antrean pool, jadi begitu ketiga slot dipegang soket zombi seperti itu, query berikutnya menunggu tanpa batas sampai platformnya yang membunuh request — muncul sebagai `504 Task timed out after 300 seconds`, bukan sebagai error koneksi. `connect_timeout` tidak menolong karena koneksinya sudah terlanjur jadi; yang memutus hanya membuang koneksi karena umur.
- **Nilai PO di Transfer Internal kini selalu cocok dengan transaksi & piutang internalnya.** Kolom `total_transfer_value` hanya diisi saat IBT dibuat/diedit dan tidak pernah dihitung ulang; begitu IBT dikonversi ke Bulk Sale, harga modal per item (`cost_price_at_transfer`) ditimpa harga jual gudang, sehingga nilai PO yang tersimpan menyimpang dari transaksi bulk sale dan piutang internal yang keduanya memakai harga baru itu. Halaman daftar & detail Transfer Internal (backoffice maupun POS) sekarang menghitung nilai PO langsung dari `SUM(qty_requested × cost_price_at_transfer)` item, jadi tidak bisa lagi basi. Untuk IBT legacy yang sudah tidak punya baris item sama sekali, nilai PO jatuh kembali ke kolom `total_transfer_value` (satu-satunya angka yang tersisa). Kolom itu masih ditulis saat buat/edit tapi tidak lagi jadi sumber utama tampilan.
- Setelah onboarding login pertama (ganti password + PIN), user kini benar-benar diarahkan ke halaman tujuan sesuai peran. Sebelumnya `router.replace` menyajikan hasil redirect `/onboarding` yang masih ter-cache dari saat cookie lama aktif, sehingga user mentok di halaman onboarding meski kredensial sudah tersimpan. Kini memakai full-page navigation agar middleware dievaluasi ulang dengan cookie baru.
- **Daftar tunggu (hold) Web POS kini memulihkan pelanggan yang sempat dipilih sebelum ditahan.**
  Sebelumnya `customerId` disimpan di `open_bills` tapi tidak pernah dipakai lagi saat "Lanjutkan"
  ditekan — pelanggan (beserta tier harganya) hilang begitu keranjang dipulihkan, padahal item-nya
  sendiri sudah benar tersimpan apa adanya. Snapshot `items` sekarang membungkus `cartItems` +
  `customer` sekaligus, dan `restoreCart` memulihkan keduanya langsung tanpa lewat
  `setSelectedCustomer` — supaya harga per item yang sudah diedit kasir (mis. lewat "Ubah Tier")
  tidak diam-diam dihitung ulang berdasar tier pelanggan saat daftar tunggu dibuka kembali.
- **Nonaktifkan sementara "Pindahkan Stok" di halaman Migrasi Satuan Stok — berpotensi konversi dobel qty & harga modal batch.** Logikanya salah mengasumsikan `qtyReceived`/`qtyRemaining`/`costPrice` pada `product_stock_batches` tersimpan dalam satuan yang dipilih user (`fromUomId`), padahal kolom itu **selalu** dalam satuan dasar produk — `uom_id` di tabel itu cuma jejak audit satuan pembelian, bukan penanda satuan penyimpanan qty. Akibatnya rasio konversi diterapkan dua kali, sama seperti insiden lama "batch 25 SAK tampil 625". Tombol & endpoint-nya dimatikan sampai di-desain ulang; "Hapus baris kosong" tidak terpengaruh (tidak ada perhitungan konversi sama sekali).
- **Buat PO gagal dengan pesan "Invalid input: expected string, received null" saat kolom catatan dikosongkan.** Form mengirim `notes: null`, tapi skema validasi hanya menerima `undefined`. Skema `POST /api/bo/purchase-orders` kini menerima `null` juga.
- **Gagal menambahkan produk saat membuat Purchase Order dengan error "Invalid ISO Date".** Skema validasi backend mewajibkan `targetDeliveryDate` berupa datetime ISO penuh, padahal form hanya mengirim tanggal (`YYYY-MM-DD`) atau `null` saat kosong. Validasi sekarang menerima format tanggal saja dan `null`.
- **Tab "Transfer Masuk" di web POS tersembunyi dari Kasir**, padahal permission `internal_transfer.receive` sudah mengizinkan Kasir menerima transfer antar cabang (IBT). Tab sekarang tampil untuk semua role sehingga Kasir bisa melihat & konfirmasi penerimaan barang transfer masuk.
- Tolak Purchase Order kini benar-benar mengubah status PO menjadi "Ditolak" (`REJECTED`).
  Sebelumnya endpoint `PATCH /api/bo/purchase-orders/[id]/reject` menyetel status balik ke
  `PENDING_APPROVAL`, sehingga PO yang ditolak tetap nyangkut di "Menunggu Approval" dan
  tombol Setujui/Tolak muncul lagi seolah aksi tolak tidak terjadi.
- Reject PO sekarang menolak permintaan (404) bila PO sudah tidak lagi berstatus
  "Menunggu Approval" (mis. sudah disetujui atau ditolak lebih dulu), mencegah reject ganda.
- POS PWA: saat akun dipakai login di perangkat lain, perangkat lama tidak lagi terlempar ke `http://0.0.0.0:3000` lalu blank. Route `/api/auth/session-ended` sekarang memakai header `Location` relatif, jadi browser tetap di domain yang benar dan mendarat di halaman login dengan pesan "Akun Anda dipakai di perangkat lain". Sisi backoffice ikut sembuh karena memakai route yang sama.
- **Shortcut F2 tidak lagi menembus ke panel produk saat modal POS terbuka.** Panel produk
  memasang listener `keydown` di `window` untuk F2 (fokus kotak cari) dan buffer barcode
  scanner, tanpa tahu ada modal di atasnya — jadi saat modal pembayaran dibuka, F2 yang
  dimaksudkan sebagai pecahan tunai Rp 20.000 ikut memindahkan fokus ke kotak cari di
  belakang modal, dan kasir kehilangan tempat mengetik nominal. Sekarang ada kunci
  bersama (`components/pos/shortcut-lock.ts`): setiap modal yang butuh keyboard mengambil
  kunci selama terpasang, dan shortcut latar — F2 serta buffer scanner di panel produk,
  F8/F9/F10 di `pos-client` — berhenti diproses selama kunci dipegang. Kuncinya dihitung,
  bukan boolean, supaya modal bertumpuk (dialog UOM di atas panel produk) baru melepas
  setelah lapis terakhir tertutup. Efek sampingnya: F8/F9/F10 yang dulu masih menyala di
  balik dialog Expense (dialog itu terlewat dari daftar pengecualian manual) sekarang ikut
  terkunci. Setelah modal ditutup, semua shortcut kembali normal.
- Produk yang dinonaktifkan tidak lagi muncul di pemilih produk halaman Migrasi Satuan Stok. Selector produk lain di aplikasi (POS, penjualan borongan, PO, transfer internal, penyesuaian stok, kelola harga, cetak barkod, laporan penjualan per produk) memang sudah menyaring produk nonaktif.
- **Cetak ulang struk di web POS tidak lagi langsung jatuh ke dialog cetak browser** meski QZ
  Tray terpasang dan aktif. Dua penyebab diperbaiki:
  - Status `unavailable` dari probe saat halaman dimuat (mis. QZ Tray belum sempat menyala)
    dulu mengunci tombol cetak untuk seluruh sesi. Kini aksi cetak yang dipicu user (Cetak
    Ulang Struk di Riwayat Transaksi POS dan di detail transaksi backoffice) selalu mencoba
    menyambung ulang, mengabaikan status basi itu. Cetak otomatis pasca-transaksi tetap di
    jalur cepat supaya kasir tak menunggu timeout tiap penjualan.
  - Batas tunggu koneksi untuk cetak yang dipicu user dinaikkan dari 2,5 dtk menjadi 8 dtk —
    cold start QZ Tray plus negosiasi sertifikat anonim sering lewat dari 2,5 dtk lalu langsung
    dicap gagal.
- **Halaman Riwayat Transaksi POS kini menyambungkan QZ Tray sejak dibuka** (seperti layar
  kasir), jadi tombol Cetak Ulang tak menanggung ongkos cold start.
- **Perubahan ratio konversi (kolom "Konversi") di Manajemen Harga tidak lagi hilang diam-diam saat pindah halaman/kategori/pencarian sebelum Simpan.** Sebelumnya, saat menyimpan, ratio yang diketik dicocokkan ulang ke daftar produk pada halaman yang sedang tampil (`rows`) untuk mengambil `conversionId` dan nilai lama — kalau baris itu sudah tidak ada di halaman aktif (pindah halaman, ganti kategori, atau ganti pencarian), perubahannya langsung dibuang tanpa error maupun dialog konfirmasi, padahal badge "N perubahan belum disimpan" dan pesan sukses tetap menganggapnya tersimpan. Sekarang metadata baris (nama produk, kode UOM, `conversionId`, ratio lama) disimpan langsung saat sel diedit, jadi Simpan tidak lagi bergantung pada isi halaman yang sedang tampil.
- **Filter di halaman Resolusi Selisih SO tidak lagi reload penuh.** Submit form (klik "Tampilkan" atau tekan Enter) sebelumnya memicu navigasi browser biasa alih-alih client-side routing Next.js seperti tombol rentang cepat — sekarang keduanya konsisten pakai soft navigation.
- **Retur sekarang memotong piutang pelanggan.** Sebelumnya `processRetur` sama sekali tidak menyentuh `customer_debts`: pelanggan kredit yang mengembalikan barang tetap ditagih penuh atas barang yang sudah dia kembalikan, sementara stoknya sudah masuk lagi ke gudang. Void (`void-service`) dan koreksi transaksi (`transaction-edit-service`) sudah lama menangani hutang — retur satu-satunya yang terlewat, padahal koreksi transaksi justru mengarahkan ke retur begitu shift ditutup.
- Yang dipotong adalah **sisa** hutang, bukan totalnya. Kalau pelanggan sudah membayar sebagian, uang yang sudah masuk itu miliknya dan tetap harus dikembalikan tunai — bukan dihapus dari catatan. Batas `min(refund, sisa)` sekaligus menjamin `total_amount` tidak pernah jatuh di bawah `paid_amount`, jadi invarian `remaining = total - paid` tetap benar termasuk saat nilai retur melebihi sisa hutang.
- Pembatalan retur mengembalikan piutang yang dulu dipotong, kecuali transaksinya sudah di-void (hutangnya sudah `VOIDED` dan sisanya dikosongkan — menambahkannya kembali akan menghidupkan tagihan atas transaksi yang resmi tidak pernah terjadi).
- **Retur atas kiriman antar cabang diblokir**, di layar maupun di API (`ReturError` → 400). Transaksi hasil konversi Internal PO (`transactions.source_ibt_id`) punya dua masalah yang tidak bisa dibereskan dari layar retur: hutangnya hidup di `inter_branch_payables` yang berkunci `transfer_id` (bukan di transaksi itu, dan terbit saat IBT *diterima*), dan barangnya sudah masuk stok cabang penerima. Retur di sini hanya menambah stok cabang penjual tanpa mengurangi cabang penerima — satu barang fisik tercatat di dua tempat. Pesannya mengarahkan ke transfer internal arah sebaliknya, yang membereskan stok kedua cabang sekaligus hutangnya.
- Retur atas transaksi yang sudah di-void ditolak (sebelumnya bisa jalan dan menambah stok dua kali: sekali oleh void, sekali oleh retur).
- **Laporan Nilai Stok tidak lagi beda dengan stok POS setelah stock opname disetujui.** Sebelumnya `applySOStockAdjustment` cuma menambah/mengurangi batch sebesar selisih hitungan (`physicalQty - systemQty`), dengan asumsi total batch sebelum SO sudah akurat. Kalau produk itu punya drift lama antara `product_stocks` dan `product_stock_batches` (mis. stok pernah minus tanpa batch pendukung), drift itu ikut terbawa terus dan Nilai Stok tidak pernah sama dengan POS walau SO sudah di-approve.
  - Sekarang approval SO (baik SO Harian lewat `/approve` maupun SO Besar lewat `/items/decide`) merekonsiliasi total batch ke *target agregat* (`agregat sebelum + variance`), bukan cuma menambah variance ke batch yang sudah ada — drift lama ikut tertutup di momen SO itu juga.
  - Selisih ditulis sebagai satu batch koreksi baru (kalau bertambah) dengan cost fallback yang sama seperti sebelumnya, atau dikurangi FIFO dari batch tertua (kalau berkurang); kalau batch tidak cukup untuk menutup rekonsiliasi, tetap dilempar `InsufficientStockError` seperti sebelumnya supaya approver diminta hitung ulang.
- Stok di menu Nilai Stok tidak lagi menjauh dari stok yang tampil di POS. Setiap penjualan yang melebihi stok (oversell) dulu memotong stok agregat sebanyak qty yang dijual, padahal batch FIFO hanya terpotong sebanyak stok yang benar-benar ada — selisihnya menumpuk permanen dan tidak pernah bisa kembali sejajar. Sekarang keduanya dipotong dengan angka yang sama.
- Produk yang belum punya baris stok tidak lagi dibuatkan stok bernilai minus saat dijual; barisnya dibuat dengan nilai 0.
- Pengiriman transfer antar cabang yang dipaksakan lewat PIN Owner saat stok kurang tidak lagi membuat stok cabang pengirim jadi minus tanpa batch pasangannya. Kekurangannya tetap tercatat di Log Audit sebagai `INTERNAL_TRANSFER_SHIP_STOCK_BYPASS`.
- Persetujuan Stock Opname tidak lagi melewati item yang hitungan fisiknya sudah cocok dengan sistem. Item seperti itu justru bukti stok POS sudah benar, jadi kini batch FIFO-nya ikut disamakan ke sana — sebelumnya dilewati, sehingga SO Besar tidak pernah membersihkan selisih Nilai Stok pada produk yang hitungannya pas.
- **Tambah pengguna baru tidak lagi gagal dengan "Invalid input: expected string, received undefined".** Validasi Zod di `POST /api/bo/settings/users` menaruh `.optional()` di luar `z.preprocess()`, sehingga hanya field yang key-nya benar-benar absen yang dianggap opsional. Form selalu mengirim key-nya (`email`/`staffNumber` bernilai `null`, `password`/`pin` bernilai string kosong), jadi nilai itu tetap masuk pipe, diubah preprocess menjadi `undefined`, lalu ditolak `z.string()` — membuat pembuatan pengguna gagal total.
  - `.optional()` dipindahkan ke dalam preprocess untuk `email`, `staffNumber`, `password`, dan `pin`; email/nomor staf kosong kembali tersimpan `null`, password/PIN kosong kembali mengambil default dari `app_settings`.
  - Cacat yang sama pada `receiptName` di `POST /api/bo/settings/branches` ikut diperbaiki (belum terlihat karena form cabang selalu mengirim nilai berisi).
  - Ditambah tes regresi `create-user-route.test.ts` yang memakai bentuk body persis seperti kiriman form.
- **Urutan tabel Hutang Piutang Internal kini konsisten dan diurutkan di server.** Sebelumnya server mengambil data urut `created_at` terbaru dulu, lalu client diam-diam mengurut ulang seluruh daftar berdasarkan No. IBT menaik — jadi piutang terbaru selalu jatuh di baris paling bawah dan urutan di kode saling bertentangan. Sekarang server (halaman & API) mengurutkan `No. IBT` terbaru dulu dengan `id` sebagai tie-breaker, dan client memakai urutan itu apa adanya.
- **Void nota bulk sale hasil pemenuhan transfer internal (IBT) tidak mengembalikan status transfer.** Saat nota bulk sale yang diproses dari IBT otomatis disetujui (`status = APPROVED`, `convertedTransactionId` tertaut), lalu nota itu di-void, transfer internalnya tetap `APPROVED` menunjuk ke transaksi yang sudah VOIDED — request cabang tujuan jadi buntu tanpa cara memprosesnya ulang. Void sekarang mereset transfer terkait (`convertedTransactionId = null`, `status = PENDING_APPROVAL`, `approvedById = null`) dalam transaksi DB yang sama dengan void, supaya cabang asal bisa memproses ulang dari awal. Kalau transfer sudah lanjut diproses (disiapkan/dikirim/diterima) sejak nota dibuat, void diblokir dengan pesan agar transfer dikoreksi manual dulu — reset otomatis di kondisi itu berisiko menyesatkan karena barang mungkin sudah bergerak fisik antar cabang.
- **Cetak Surat Jalan (nota penjualan/bulk sale): angka 2 digit di kolom sempit bisa terpotong ke baris berikutnya.** Tabel item Surat Jalan memakai `table-layout: fixed` dengan lebar kolom sempit (`3ch` dst) sekaligus `word-break: break-word` di semua sel — saat lebar konten efektif (lebar kolom dikurangi padding) lebih kecil dari 2 karakter, browser memaksa memotong angka di tengah (mis. "10" jadi "1" di satu baris dan "0" di baris berikutnya). Kolom pendek (No, UOM, Qty, Harga, Subtotal) kini `white-space: nowrap`; hanya kolom Nama Produk yang tetap boleh menyesuaikan baris (`sj-wrap`).
- **Surat Jalan Transfer Internal mencetak qty yang salah untuk item yang gagal dikirim penuh.** Kolom Qty di Surat Jalan memakai fallback `qtyShipped > 0 ? qtyShipped : qtyRequested` — begitu approver mengosongkan qty kirim suatu item (mis. stok habis saat konfirmasi pengiriman), qty yang tercetak diam-diam kembali ke qty yang **diminta**, bukan qty yang benar-benar **dikirim** (0). Sekarang Surat Jalan selalu memakai `qtyShipped` apa adanya.
- **Item transfer internal yang qty kirimnya dikosongkan tetap muncul di Surat Jalan.** Item dengan `qtyShipped = 0` (mis. approver menandai tidak ada stok saat konfirmasi pengiriman) tetap ikut dicetak di baris tabel Surat Jalan, seolah-olah barang itu ikut terkirim. Surat Jalan sekarang hanya menampilkan item yang benar-benar dikirim (`qtyShipped > 0`); logika ini diekstrak ke `lib/internal-transfer-sj.ts` (`filterShippedSjItems`) beserta unit test-nya.

## [1.95.0] - 2026-08-11

### Added
- **CI baru memverifikasi setiap PR — sebelumnya tidak ada pemeriksaan otomatis sama sekali, hanya workflow deploy.** `.github/workflows/ci.yml` menjalankan typecheck, lint, test, validasi potongan changelog, dan cek keutuhan migrasi DB pada setiap pull request serta push ke `main`. Semua langkah dijalankan sampai habis walau ada yang gagal, jadi satu kali push langsung memperlihatkan seluruh masalahnya.
  - `pnpm changelog:check` dan `pnpm migrations:check` ikut jadi gate PR.
  - `pnpm migrations:check` (`scripts/check-migrations.mjs`) menolak `_journal.json` yang idx-nya bolong/ganda, nama file yang awalannya tidak cocok dengan idx, dan file `.sql` yang tidak terdaftar. Ini menangkap kasus dua branch paralel yang sama-sama membuat `0013_*` — kondisi yang selama ini lolos dari git merge dan baru meledak saat `db:migrate` di server.
  - `pnpm test` ditambahkan di root sebagai pintasan `turbo test`.
  - `typecheck` ditambahkan ke `backoffice` dan `order-web`. Sebelumnya `pnpm typecheck` hanya benar-benar memeriksa `pos-desktop` karena kedua app Next.js itu tidak punya script-nya.
  - `pnpm test` ditambahkan di root, dan `pnpm pos:check` sebagai satu-satunya cara memeriksa `pos-desktop`.

- **`pnpm worktree:new <branch>` menyiapkan satu worktree siap kerja dalam satu perintah**, dan `pnpm worktree:remove` membereskannya lagi. Ini yang membuat beberapa fitur bisa dikerjakan paralel di satu repo tanpa saling mengganggu.
  - Selain `git worktree add`, skrip menyalin `.env` root dan `.env.local` tiap app — ketiganya gitignored, jadi worktree baru lahir tanpa satu pun dan tidak bisa menjalankan apa-apa sebelum disalin.
  - `DATABASE_URL` di worktree baru **selalu** ditulis ulang ke Postgres lokal. `.env` root berisi URL produksi, dan menyalinnya apa adanya ke tempat beberapa orang/agent bekerja paralel adalah cara tercepat merusak data sungguhan.
  - Tiap worktree dapat database sendiri, `petshop_wt_<slug>` yang dibuat `TEMPLATE petshop_db` — isinya identik dengan DB lokal saat itu (terverifikasi: 1.092 produk, 7 cabang, 4 user), jadi bebas di-reset, di-seed, atau dimigrasi tanpa mengganggu worktree lain.
  - Port dipilih otomatis dari yang benar-benar kosong; 6969/7070 dicadangkan untuk worktree utama.
  - `worktree:remove` menolak menghapus kalau masih ada perubahan belum di-commit atau commit yang belum masuk `main` (`--force` untuk menimpa). Ia juga menghapus foldernya sendiri, karena `git worktree remove` selalu menolak folder berisi `node_modules`.
  - Di Windows ada palang panjang path: folder tujuan + nama berkas terpanjang repo ini harus < 260 karakter, dan skripnya menolak sebelum membuat apa pun. Tanpa palang ini `git worktree add` gagal di tengah checkout dan meninggalkan branch setengah jadi.

- **`docs/agents/claims.md`: papan klaim untuk kerja paralel.** Berisi kunci migrasi, tabel klaim aktif, peta domain, dan daftar berkas magnet. Aturan ringkasnya masuk `CLAUDE.md` dan `AGENTS.md`.
  - **Kunci migrasi:** hanya satu branch boleh menambah migrasi DB pada satu waktu. `pnpm migrations:check` menangkap tabrakan *sesudah* terjadi, dan membereskannya berarti menomori ulang migrasi yang mungkin sudah dijalankan orang lain di DB lokalnya — jauh lebih mahal daripada mencegahnya.
  - **Klaim di-commit ke `main` sebelum branch dibuat.** Klaim yang ditulis di branch sendiri baru terlihat saat di-merge, yaitu saat tabrakannya sudah terlanjur terjadi.
  - **Peta domain** memetakan 11 domain ke path UI, API, service, dan schema-nya masing-masing (seluruh path sudah dicek ada). Gunanya membagi pekerjaan secara vertikal — satu orang pegang UI + API + service satu domain. Pembagian mendatar ("semua API" vs "semua UI") dijamin bertabrakan di tiap berkas.
  - **Berkas magnet** dicatat beserta aturannya: `sidebar.tsx` (440 baris daftar menu), `packages/db/src/schema/*.ts`, `lib/authz.ts`, `lib/db.ts`, dan `CHANGELOG.md`. Di sinilah konflik paralel sebenarnya terjadi, bukan di kode domain masing-masing.
- Filter cabang di halaman Hutang Piutang Transfer Internal. Menyaring dua sisi sekaligus
  (debitur maupun kreditur), jadi semua hutang yang melibatkan cabang terpilih tetap muncul.
  Pilihannya diturunkan dari data yang sudah dibatasi server, sehingga tiap opsi dijamin
  ada isinya dan tidak ada nama cabang yang bocor ke user yang tak berhak melihat barisnya.
- Parameter `branchId` di `GET /api/bo/inter-branch-payables`. Di-AND dengan scope cabang
  user, jadi ia hanya bisa mempersempit hasil — bukan jalan pintas melihat cabang lain.
- **Laporan penjualan per produk sekarang menyebut satuannya dan harga jual per 1 satuan.** Setiap
  produk punya satu baris induk yang sudah disetarakan ke satuan terkecil, dan baris itu bisa dibuka
  untuk melihat rincian apa adanya per satuan jual.
  - Baris induk: qty dalam satuan dasar produk (mis. 32 KG), harga per 1 satuan dasar.
  - Rincian: satu baris per satuan yang benar-benar dipakai di nota, qty tanpa konversi
    (mis. 1 SAK dan 2 KG), lengkap dengan pengingat isi satuannya (`1 SAK = 30 KG`).
  - Produk yang hanya terjual dalam satuan dasar tidak punya tombol buka — rinciannya sudah sama
    dengan induknya.
- **Dua kolom harga berdampingan: Harga Realisasi dan Harga Master.** Realisasi = pendapatan ÷ qty,
  yaitu harga yang benar-benar terjadi termasuk diskon item. Master = daftar harga tier RETAIL yang
  berlaku sekarang di cabang yang menjual. Selisih keduanya memperlihatkan diskon dan harga yang
  belum diperbarui.
  - Bila harga master antar cabang berbeda, yang ditampilkan rentangnya (`Rp5.000 – Rp5.500`),
    bukan satu angka yang dipilih diam-diam.
  - Produk tanpa baris harga master ditampilkan `—`, bukan `Rp 0`.
- **Export CSV ikut memuat dua tingkat baris.** Kolom `Tingkat` membedakan `Total produk` dari
  `Per satuan`, dengan kolom terpisah untuk isi per satuan, qty apa adanya, dan qty dalam satuan dasar.
- **Kasir bisa MENGAJUKAN void & koreksi, tidak harus meminta PIN atasan di tempat.** Sebelumnya keduanya hanya punya satu jalur: orang yang berwenang harus hadir di mesin kasir dan mengetikkan PIN-nya. Kalau ia sedang tidak di toko, kasir tidak punya pilihan — notanya dibiarkan salah, atau PIN-nya dipinjam lewat telepon, yang membuat jejak audit mencatat persetujuan dari orang yang tidak ada di sana.
  - Dialog void dan dialog koreksi di POS kini punya **dua pilihan**: `Input PIN` (langsung, seperti sebelumnya) atau `Ajukan persetujuan`.
  - Yang diajukan masuk ke satu daftar bersama di **Pengaturan → Permintaan Persetujuan** (sebelumnya "Persetujuan Void"), dengan penanda jenis `VOID` / `KOREKSI` di tiap baris.
  - Setelah mengajukan, layar POS menyatakan terang-terangan bahwa **notanya belum berubah** — tidak menutup diri seolah pembatalan/koreksinya sudah jadi.
  - Migrasi `0015` menambah `void_requests.kind` (VOID | KOREKSI) dan `void_requests.payload` (muatan koreksi). Baris lama semuanya VOID lewat DEFAULT, tanpa backfill.

- **Shift tidak bisa ditutup selama masih ada permintaan void/koreksi yang belum diputuskan.** Settlement memotret kas: begitu shift tertutup, angkanya jadi arsip, dan persetujuan yang mendarat sesudahnya mengubah nota milik potret itu — selisihnya tidak lagi bisa direkonsiliasi ke mana pun. Settlement kini menolak dengan 409 dan **menyebut nota mana** yang menahan, bukan sekadar "gagal".
  - Dibatasi pada nota **shift itu sendiri**, bukan seluruh cabang: permintaan atas nota kemarin tidak ada urusannya dengan kas hari ini, dan menahannya hanya akan mengunci kasir untuk sesuatu yang bukan miliknya.
  - Jalan keluarnya selalu ada — **menolak permintaan juga membuka kuncinya**, jadi shift tidak bisa terkunci permanen selama ada penyetuju yang bisa memutuskan. Ini penting karena satu cabang hanya boleh punya satu shift OPEN; shift yang menggantung akan menghalangi cabang membuka shift berikutnya.
  - Layar shift POS menampilkan daftar permintaan yang menahan **sepanjang hari**, bukan baru muncul saat kasir menekan tutup shift — pada saat itu ia sudah tidak punya waktu mengejar persetujuan.
  - Badge di menu Permintaan Persetujuan ikut menghitung koreksi tanpa perubahan kode: `void_requests` yang berstatus PENDING sudah dihitung, dan KOREKSI tinggal di tabel yang sama.
- **Harga POS otomatis mengikuti tier pelanggan.** Memilih pelanggan bertier RESELLER (atau GROSIR,
  MEMBER, DISTRIBUTOR, PROMO) membuat POS langsung memakai harga tier tersebut — di kartu produk,
  dialog pilih satuan, dan seluruh isi keranjang. Melepas pelanggan mengembalikan harga ke RETAIL.
  Tombol **Ubah Tier** tetap bisa dipakai untuk menyetel manual sesudahnya.
- **Tier harga pelanggan kini bisa diisi dari Back Office.** Kolomnya sudah lama ada di database
  (dipakai portal order online) tapi tidak pernah bisa diubah dari mana pun; sekarang tersedia di
  form tambah/edit customer, kolom daftar customer, dan halaman detailnya.
- **Satu akun hanya bisa aktif di satu perangkat.** Login di perangkat baru mencabut sesi di perangkat lama, dan token lamanya mati **seketika** — bukan menunggu kedaluwarsa. Tabel baru `user_sessions` (migrasi `0014`) menyimpan sesi aktif per user; JWT membawa `sessionId`, dan `verifyAccessToken` memeriksa sesinya di setiap request.
  - Yang berhak merebut sesi adalah pemilik akun itu sendiri, tanpa persetujuan siapa pun — kasus lazimnya justru perangkat lama sudah tidak di tangannya.
  - **Perangkat yang terlempar keluar diberi tahu alasannya**: halaman login menampilkan "Akun Anda dipakai di perangkat lain", bukan sekadar mendarat di layar login tanpa penjelasan.
  - **Logout kini benar-benar mencabut sesi**, bukan cuma menghapus cookie. Sebelumnya token yang sama masih sah sampai kedaluwarsa, jadi siapa pun yang sempat menyalinnya tetap bisa masuk setelah pemiliknya "keluar".
  - Riwayat sesi tidak pernah dihapus — kapan sebuah akun berpindah perangkat ikut tercatat, lengkap dengan ringkasan perangkatnya (mis. `Chrome / Android`).
- **Staf bisa ditugaskan di lebih dari satu cabang, dan memilih cabang aktifnya sendiri.** Sebelumnya `users.branch_id` tunggal: staf yang hari ini di cabang A dan besok di cabang B harus diubah datanya setiap kali pindah. Tabel baru `user_branch_assignments` (migrasi `0013`) menentukan cabang mana saja yang boleh dijadikan cabang aktif; yang aktif tetap **satu** pada satu waktu.
  - Penugasan diatur di **Pengaturan → Pengguna**: pilihan "Cabang" kini bernama **"Cabang utama"**, ditambah daftar centang **"Cabang tugas lain"**. Cabang utama selalu ikut tanpa perlu dicentang. Daftar pengguna menampilkan penanda `+N cabang` (nama lengkapnya di tooltip) supaya dua staf dengan cabang utama sama tidak terlihat identik padahal cakupannya berbeda.
  - **Backoffice** mendapat pemilih cabang di header, muncul hanya bagi yang punya lebih dari satu cabang.
  - JWT membawa `branchIds` (daftar cabang yang boleh). Bersifat additif — sesi lama tanpa field ini diperlakukan sebagai cabang utamanya saja, persis perilaku sebelumnya. **Semua user perlu login ulang** agar penugasannya masuk ke token.
  - Migrasi mem-backfill satu baris per user dari `users.branch_id`, sehingga tidak ada yang kehilangan akses ke cabangnya sendiri. `users.branch_id` sengaja **dipertahankan** sebagai cabang utama: ±470 pemakaian `branchId` sudah benar artinya ("cabang yang sedang dikerjakan"), dan membongkarnya tidak membuat satu pun jadi lebih benar.
- **Struk kasir bisa dicetak langsung ke printer termal via QZ Tray, tanpa dialog cetak browser.**
  Kasir menekan "Cetak Struk" dan kertas langsung keluar — tidak ada dialog, tidak ada setelan
  skala yang harus diubah manual.
  - Dicetak sebagai **teks ESC/POS**, bukan gambar halaman web. Printer termal adalah perangkat
    grid karakter: hasilnya tajam dan jauh lebih cepat daripada mode grafis.
  - Memakai **Font B (56 kolom)** pada kertas 80mm. Terhadap Font A (42 kolom) rasionya 0,75 —
    praktis sama dengan permintaan "perkecil jadi 70%", tapi berupa huruf yang memang dirancang
    sekecil itu, bukan raster yang dikecilkan.
  - Berlaku di empat jalur cetak struk: **kasir POS**, **cetak ulang dari riwayat POS**,
    **cetak ulang dari riwayat transaksi backoffice**, dan **bulk sale**.
  - **Selalu ada jalan mundur.** Bila QZ Tray tidak terpasang atau tidak jalan, struk otomatis
    dicetak lewat dialog browser seperti sebelumnya — sama sekali tidak ada stasiun yang kehilangan
    kemampuan mencetak.
  - Printer struk bisa ditentukan per stasiun lewat
    `localStorage.setItem('struk_printer_name', 'NAMA PERSIS PRINTER')`; bila kosong dipakai printer
    default QZ Tray. Polanya sama dengan surat jalan.
- Daftar Transfer Internal kini menampilkan kolom **Nominal**, berisi nilai total transfer (HPP saat pengiriman) dalam rupiah. Kolom No. Transfer tetap ada seperti sebelumnya.

### Changed
- **Port app tidak lagi ditulis mati di `package.json`; sekarang dari `PORT`.** `scripts/next-with-port.mjs` menentukan port berurutan dari env `PORT` → `PORT=` di `.env.local` app → bawaan (6969 backoffice, 7070 order-web). Tanpa ini, worktree kedua yang menjalankan `pnpm dev:backoffice` langsung mati dengan `EADDRINUSE` — `next dev -p` tidak mencari port lain, ia berhenti.
  - Pembacaannya dilakukan di skrip, bukan diserahkan ke `.env.local`, karena Next menentukan port sebelum memuat berkas env-nya.

- **`apps/pos-desktop` resmi dibekukan: dikeluarkan dari `build`, `typecheck`, `lint`, dan `test`.** Script root sekarang menyaring `--filter=!petshop-pos`, jadi app Electron itu tidak lagi ikut CI maupun perintah verifikasi lokal mana pun. Kodenya tetap di repo dan `pnpm dev:pos` tetap jalan; `pnpm pos:check` untuk memeriksanya manual kalau suatu saat dihidupkan lagi.
  - Alasannya: aplikasi itu tidak lagi dikembangkan (pekerjaan POS ada di `apps/backoffice/app/pos/`) dan pemeriksaannya sudah merah sejak lama — ±8 error TypeScript dan 162 error ESLint. Mengikutkannya berarti setiap PR merah, dan CI yang selalu merah sama saja dengan tidak punya CI.
  - Efek sampingnya `pnpm test` turun dari ~30 detik jadi ~2 detik, karena beban terbesarnya adalah 67 test pos-desktop di lingkungan jsdom. Yang tersisa: 28 test `@petshop/shared`.

- **Changelog pindah ke potongan per-branch supaya beberapa pekerjaan paralel tidak lagi bertabrakan.** Selama ini setiap perubahan menyisipkan entry di baris paling atas `CHANGELOG.md`; dua branch yang berjalan bersamaan otomatis konflik di baris yang sama pada setiap merge. Sekarang setiap pekerjaan menulis satu file sendiri di `apps/backoffice/changelog.d/`, dan penggabungan hanya terjadi sekali saat rilis.
  - `pnpm changelog:release <versi|patch|minor|major>` menggabungkan semua potongan menjadi satu entry versi baru (section terurut Added → Changed → Fixed → Removed), lalu menghapus potongannya. `--dry-run` untuk mengintip hasil, `--keep` untuk tidak menghapus.
  - `pnpm changelog:check` memvalidasi format semua potongan tanpa mengubah apa pun.
  - Skrip menolak potongan yang memakai section di luar keempat nama itu, yang menulis heading versi sendiri, atau yang menaruh teks sebelum heading section — supaya salah tulis ketahuan saat itu juga, bukan hilang diam-diam waktu digabung.
  - Aturan wajib di `CLAUDE.md` dan hook `PostToolUse` di `.claude/settings.json` ikut diarahkan ke `changelog.d/`; format lengkapnya di `apps/backoffice/changelog.d/README.md`.
- List hutang internal: kolom **No. Transfer** diganti **Tanggal**. Nomor transfernya tetap
  terjangkau lewat tooltip dan halaman transfer yang ditautkan dari tanggal tersebut.
- Kartu ringkasan dan hitungan di tab status kini mengikuti filter cabang, dengan keterangan
  "dari N total" saat filter aktif. Sebelumnya keduanya selalu menghitung seluruh data
  sehingga angkanya membantah isi tabel.
- **Menyetujui KOREKSI menerapkan muatan yang diajukan, dengan validasi ulang.** Muatan disimpan saat pengajuan dan bisa sudah basi ketika disetujui: nota telanjur di-void, dikoreksi lewat PIN, atau bentuk datanya berubah. Persetujuan memeriksa ulang schema muatan **dan** status transaksi sebelum menerapkan, lalu menolak dengan alasan yang jelas ("minta kasir mengajukan ulang") alih-alih diam-diam menerapkan sesuatu yang berbeda dari yang dilihat kasir.
  - Urutannya klaim → terapkan → kembalikan klaim bila gagal, karena `TransactionEditService.editTransaction` membuka transaksi DB sendiri dan tidak bisa ditumpuk. Klaim memakai `UPDATE ... WHERE status = 'PENDING'` sehingga dua penyetuju yang menekan tombol bersamaan tidak bisa dua-duanya menang — tanpa itu koreksi yang sama bisa diterapkan dua kali dan stok terpotong dobel.
  - Kalau penerapannya gagal, permintaan **dikembalikan ke PENDING**. Kalau tidak, ia tercatat disetujui padahal notanya tidak berubah sama sekali, dan tak seorang pun akan tahu.
- **Peringatan "shift sudah settle" hanya muncul untuk VOID.** Koreksi tidak mengembalikan uang ke pelanggan, jadi tidak ada refund yang perlu dicatat manual — menampilkannya di koreksi hanya menakut-nakuti tanpa sebab.
- **Bentuk data koreksi disatukan di `lib/transaction-edit-schema.ts`**, dipakai bersama oleh koreksi-dengan-PIN, pengajuan, dan penerapan saat disetujui. Pengajuan dan penerapan terpisah waktu; kalau masing-masing punya salinan schema sendiri, keduanya akan menyimpang dan yang lolos saat diajukan bisa ditolak saat diterapkan — atau lebih buruk, sebaliknya.
- Produk yang **belum punya harga di tier pelanggan tetap bisa dijual** — harganya jatuh ke RETAIL,
  bukan ditolak. Supaya harga yang belum diisi tidak menyamar jadi harga yang benar, tier yang
  sedang dipakai ditandai di tiga tempat: label kuning di kartu produk, keterangan di dialog satuan
  (`Harga RESELLER belum diisi untuk satuan ini — memakai RETAIL`), dan hitungan item di keranjang.
- **`middleware.ts` memakai verifikasi tanda tangan saja (`verifyAccessTokenSignatureOnly`).** Middleware berjalan di Edge runtime dan tidak bisa memanggil Postgres, jadi cek sesi mustahil dilakukan di sana. Middleware tetap hanya mengatur pengalihan (role guard, gerbang onboarding & ganti PIN); gerbang keamanan sesungguhnya ada di `verifyAccessToken` yang dilewati setiap halaman dan route handler.
  - Cek sesi sengaja ditaruh di `verifyAccessToken` — **97 berkas memanggilnya langsung**, di samping `getAuth()` dan `verifyAccessTokenCached`. Ditaruh di lapisan atas, sebagian jalur akan memeriksa sesi dan sebagian tidak, dan yang tidak memeriksa tetap melayani token yang sudah dicabut tanpa error yang kelihatan.
  - Ongkosnya satu `SELECT` ber-index per request, di-dedupe per render lewat `cache()` React, melalui PgBouncer yang sudah terpasang.
- **Sesi tercabut diantar lewat `GET /api/auth/session-ended`** yang membersihkan cookie lalu mengarahkan ke login. Tanpa langkah ini terjadi lingkaran: middleware (yang cuma melihat tanda tangan) menganggap orangnya masih login dan memantulkannya dari `/login` kembali ke aplikasi, sementara aplikasi memantulkannya lagi ke `/login`. Hanya route handler yang boleh menghapus cookie, jadi lingkarannya tidak bisa diputus dari server component.
- **Token lama tanpa `sessionId` tetap diterima sampai kedaluwarsa sendiri.** Disengaja: kalau ditolak, deploy migrasi ini akan melempar keluar semua orang yang sedang bekerja saat itu juga. Begitu mereka login ulang, sesinya terdaftar dan aturan satu-perangkat mulai berlaku.
- Settlement shift di POS kini "buta hitung": sebelum kasir menyetor, layar tidak lagi menampilkan kas yang seharusnya ada, selisih, maupun rincian rupiah per sesi kasir. Kolom input uang fisik juga tidak lagi terisi otomatis dengan angka sistem, sehingga kasir benar-benar menghitung uang di laci sendiri.
- Sesudah shift ditutup, ringkasan layar dan struk settlement tetap menampilkan kas harus ada, kas disetor, dan selisih seperti sebelumnya.
- **Ganti cabang aktif ditolak selama masih ada shift terbuka atas nama orang itu** (409, di POS maupun backoffice). Tanpa ini satu shift bisa berisi transaksi dua cabang: kas yang masuk di cabang A disettle bersama penjualan cabang B, dan selisihnya tidak bisa ditelusuri ke mana pun.
- **Cabang aktif backoffice disimpan di token, bukan cookie terpisah.** Hanya 31 berkas backoffice yang membaca cabang lewat `getAuth()`; 42 lainnya memanggil `verifyAccessToken` sendiri (32 di antaranya memakai `branchId`). Cookie terpisah berarti hanya sebagian layar ikut berpindah dan sisanya diam-diam tetap di cabang asal — tanpa error apa pun. Menaruh cabang aktif di token membuat semua pembaca ikut tanpa kecuali; berpindah cabang menandatangani ulang token, dan `permissions`/`role` tidak ikut berubah.
- **Layar pilih cabang POS menampilkan alasan penolakan yang sebenarnya** (mis. "Masih ada shift terbuka…"), bukan lagi "Terjadi kesalahan" yang menelan pesan server.
- **`apps/backoffice` kini menjalankan test-nya.** Paket itu punya `vitest.config.ts` tapi tidak punya script `test`, sehingga 424 test yang sudah ada di dalamnya tidak pernah dijalankan `pnpm test` maupun CI. Ditambahkan; seluruhnya lulus.
- **Struk tercetak pada ukuran 70% secara otomatis.** Sebelumnya kasir harus mengubah sendiri kotak
  "Scale" di Advanced options dialog cetak setiap kali; halaman web tidak bisa menyentuh setelan
  dialog itu, jadi strukya sendiri yang dikecilkan.
  - Isinya mengecil apa adanya — tata letak, lebar kolom, dan pemenggalan barisnya persis sama
    seperti ukuran penuh, hanya lebih kecil.
  - Berlaku untuk semua cetak struk: kasir POS, riwayat POS, riwayat transaksi backoffice,
    dan bulk sale.
  - Bisa ditimpa per pemanggil lewat prop `printScale` (mis. `printScale={1}` untuk ukuran penuh);
    nilai di luar 0,3–1 dijepit agar struk tidak jadi mustahil dibaca.
  - Tidak berlaku untuk cetak setoran (settlement) dan surat jalan — keduanya komponen terpisah.

- **Kop struk mengikuti cabang notanya, bukan cabang yang sedang membuka halaman.** OWNER dan GM
  bisa melihat serta mencetak ulang nota lintas cabang, jadi identitas toko diambil per transaksi:
  detail transaksi membawanya dari cabang nota itu sendiri, dan bulk sale menyalin identitas cabang
  yang dipilih pada saat nota terbit — mengganti pilihan cabang sesudahnya tidak lagi mengubah kop
  struk yang sudah dicetak.

  Kolom `branches.address` dan `branches.phone` sudah ada sejak lama dan bisa diisi lewat
  Pengaturan → Cabang. Baris alamat/telepon hanya muncul di struk bila kolomnya terisi, jadi cabang
  yang datanya masih kosong perlu dilengkapi dulu agar perubahan ini terlihat.
- **Ketersediaan QZ Tray diperiksa sekali saat halaman POS dimuat, bukan tiap kali mencetak.**
  Koneksi QZ yang tidak ada baru gagal setelah jeda; tanpa pemeriksaan awal, kasir di stasiun tanpa
  QZ Tray menunggu jeda itu **di setiap penjualan**. Sekarang hasilnya diingat, sehingga cetak
  berikutnya langsung tahu harus lewat jalur mana.

### Fixed
- **`public/**` dikeluarkan dari ESLint backoffice.** `public/qz-tray.js` adalah pustaka pihak ketiga yang di-vendor, dan satu-satunya *error* lint di seluruh app (`no-require-imports` di baris 737) berasal dari sana — bukan dari kode sendiri. Tanpa ini, lint backoffice selalu exit 1 dan CI tidak akan pernah hijau.
- Halaman Hutang Piutang Transfer Internal menarik hutang **seluruh cabang** untuk siapa pun
  yang membukanya. API-nya sudah memakai `scopeFilterAny`, tapi halamannya query sendiri
  tanpa pembatasan sama sekali. Kini dibatasi di level query, bukan disembunyikan di UI.
- **Kolom "Qty Terjual" tidak lagi menjumlahkan satuan yang berbeda menjadi satu angka.** Sebelumnya
  penjualan 1 SAK (isi 30 KG) dan 2 KG dilaporkan sebagai "3" — hasil `SUM(qty)` mentah lintas satuan
  yang tidak berarti apa-apa. Sekarang angka induk adalah qty dalam satuan dasar (32 KG) dan qty per
  satuan ditampilkan terpisah tanpa konversi.
  - Baris TOTAL sengaja tidak lagi menjumlahkan qty: menjumlahkan satuan dasar lintas produk (KG + PCS)
    sama tidak bermaknanya. Total uang tetap dijumlahkan seperti biasa.
- **Daftar transaksi yang memuat produk terpilih kini menulis satuan di kolom Qty** (`1 SAK`,
  atau `1 SAK + 2 KG` bila satu nota memakai dua satuan), menggantikan angka telanjang yang sebelumnya
  juga hasil penjumlahan lintas satuan.
- **Rasio satuan dasar dipaksa 1, tidak lagi memercayai baris konversinya.** Menurut aturan repo
  `base_uom_id` selalu satuan terkecil, jadi baris `product_uom_conversions` untuk satuan dasar dengan
  ratio selain 1 adalah data rusak. Sebelumnya perhitungan HPP mengalikan ratio itu apa adanya — pola
  persis yang dulu membuat HPP LOQY KLG TUNA jadi 24× lipat.
- **Satu transaksi tidak bisa lagi punya dua permintaan menggantung sekaligus.** Route sudah memeriksanya, tapi cek di aplikasi kalah balapan. Index unik parsial (`status = 'PENDING'`) yang kini menjaminnya — tanpa itu, permintaan void dan koreksi atas nota yang sama bisa sama-sama menunggu, lalu dua orang memutuskan hal yang bertabrakan tanpa saling tahu.
- **Token yang sudah terbit tidak bisa dibatalkan sama sekali.** Auth memakai JWT stateless di cookie tanpa tabel sesi mana pun, sehingga tidak ada satu tombol pun di sistem yang bisa memutus sesi — token tetap sah sepenuhnya selama 1 hari, termasuk di perangkat yang hilang, dipinjam, atau ditinggal login di rumah orang. Sekarang sesi bisa dicabut dan efeknya seketika.
- **Celah otorisasi: pemilihan cabang POS menerima cabang mana pun.** `POST /api/pos/set-branch` hanya memeriksa `role ∈ (OWNER, GM, MANAGER)` lalu menyetel cookie `posBranchId` ke cabang apa pun yang dikirim, tanpa memeriksa hubungan orang itu dengan cabang tujuannya. MANAGER cabang A bisa menyetel cookie ke cabang B, dan sejak itu **seluruh** POS-nya — transaksi, stock opname, penerimaan barang — tercatat di cabang yang bukan wewenangnya. Gerbangnya kini penugasan cabang, bukan role, dan cookie diperiksa ulang di setiap pembacaan (`lib/active-branch.ts`): cookie yang menunjuk cabang bukan haknya jatuh ke cabang utama, bukan diterima.
- **Struk yang dicetak dari backoffice kini memakai identitas cabang transaksinya — nama, alamat, dan telepon.**
  Sebelumnya dua jalur cetak sisi backoffice tidak mengoper informasi toko sama sekali, sehingga
  strukya selalu berkop `HAMMIELION` tanpa alamat dan tanpa telepon, cabang mana pun itu.
  - Cetak ulang nota dari **Riwayat Transaksi** (detail transaksi).
  - Cetak struk setelah membuat **Bulk Sale**.
  - Akibatnya satu penjualan bisa keluar dengan dua kop berbeda tergantung dicetak dari POS atau
    dari backoffice. Untuk cabang yang nama strukya bukan `HAMMIELION` (mis. `RAJA`,
    `MARKAS PETSHOP`), namanya pun ikut salah — bukan hanya alamatnya yang hilang.
  - Tiga jalur cetak POS (checkout, riwayat POS, settlement) sudah benar sejak awal dan tidak berubah.

## [1.94.3] - 2026-08-10

### Fixed
- **Modal master Jagung TT di Toko Depan dibetulkan 305.000 → 255.000 per SAK, menutup rugi yang tinggal menunggu waktu.** Setelah koreksi HPP di `[1.94.2]`, modal master Toko Depan (branch 4) untuk `JAGUNG TT` masih angka lama — GRAM 6.100, KG 12.200, SAK 305.000 — padahal cabang itu menjual SAK 260.000, KG 11.000, GRAM 6.000. Modalnya di atas harga jualnya sendiri di ketiga satuan (−700, −1.400, −45.000). Penjualannya masih untung tipis hanya karena FIFO menutupinya dengan batch 2124 (@5.250, diterima 6 Agu); begitu batch itu habis, `resolveFallbackCostPerBase` mengambil alih dan ruginya berulang persis seperti yang sudah terjadi di Gudang.
  - Modal ditetapkan mengikuti harga kulakan reseller **255.000/SAK** → base 5.100/GRAM, 10.200/KG. Sama persis dengan modal Toko Pusat. Margin Toko Depan kini positif di semua satuan: SAK +5.000, KG +600/+800, GRAM +300/+900.
  - **Yang benar-benar menentukan hanya baris base UOM.** `resolveFallbackCostPerBase` (`stock-service.ts:101-102`) mengembalikan baris base begitu ditemukan dengan `cost_price > 0` — baris KG & SAK tidak pernah dibaca. Karena base Jagung TT adalah GRAM, mengisi modal GRAM dengan harga reseller GRAM Toko Pusat (5.400) justru akan menyiratkan modal SAK 5.400 × 50 = 270.000 dan **mengembalikan rugi −10.000/sak**. Baris KG & SAK tetap diselaraskan agar master data terbaca konsisten.
  - Skrip `apps/db-compare/fix-jagung-tt-modal-toko-depan-20260810.mjs`, lima invarian termasuk penjagaan bahwa tidak ada satuan yang modalnya ≥ harga jualnya dan bahwa Gudang & Toko Pusat tidak ikut berubah. Backup di `petshop.fix_jagung_tt_modal_td_bak_20260810`.
  - **Belum ditangani:** 45 produk lain di Toko Depan yang modal base-nya juga ≥ harga jual terendahnya sendiri — terparah `SPRAY 1L` (modal 215.000 lawan jual 9.000, −206.000), lalu `MAINAN STIK BUNGA` (−5.000), `LOVY` (−4.230), `JAGUNG CRYSTAL SP` (−3.900). Daftar lengkapnya diekspor lewat `apps/db-compare/export-toko-depan-modal-rugi-20260810.mjs`.
  - **Penyebabnya ternyata berbeda dari Jagung TT.** Pendataan menunjukkan modal base Toko Depan **identik dengan Toko Pusat untuk seluruh 936 produk** yang punya keduanya — tidak satu pun berbeda — dan 1.376 baris modal Toko Depan tidak pernah tersentuh sejak impor massal 2026-06-28. Jadi modal 45 produk itu bukan angka basi milik satu cabang, melainkan angka impor yang salah di **kedua** cabang sekaligus. Konsekuensinya, aturan "ikut modal/harga Toko Pusat" tidak bisa memperbaikinya: memakai modal base Toko Pusat menghasilkan margin positif untuk **0** dari 45 produk, dan usulan dari harga reseller Toko Pusat tetap ≥ harga jual untuk 40 di antaranya. Perbaikannya menuntut harga beli riil per produk — masukan bisnis, bukan sesuatu yang bisa diturunkan dari data yang ada.

## [1.94.2] - 2026-08-10

### Fixed
- **Perbaikan data produksi: HPP Jagung TT 1–9 Agustus dinyatakan ulang, laba −1.232.800 → +246.350.** Harga jual `JAGUNG TT` (id 1895) diturunkan sekitar 30 Juli (SAK 310.000 → 260.000, KG 14.000 → 11.000), tapi harga modal di sistem masih memakai angka batch lama: Toko Pusat & Toko Depan 6.100/base (305.000/sak), Gudang 5.900/base (295.000/sak). Modal baru 5.100/base baru masuk lewat batch 2035 di Toko Pusat (5 Agu) dan 5.250 lewat batch 2124 di Toko Depan (6 Agu). Akibatnya 51 item pada 1–9 Agustus membukukan HPP **di atas harga jualnya sendiri** — omzet 8.499.000 lawan HPP 9.731.800.
  - **Gudang tidak pernah menerima batch baru sejak 24 Juli**, sehingga FIFO terus memakai modal 5.900 sampai penjualan terakhir. Puncaknya 9 Agustus: 5 nota, 23 SAK, omzet 5.890.000 lawan HPP 6.785.000 — rugi **−895.000** dalam sehari.
  - HPP dihitung ulang `qty × rasio_ke_base × 5.100` hanya untuk item bermargin minus sejak 1 Agustus WIB. Item bermargin positif, dan seluruh item sebelum 1 Agustus, sengaja tidak disentuh — begitu pula `qty`, `unit_price` & `total_price` yang memang sudah benar.
  - Berbeda dengan kasus LOQY KLG TUNA di `[1.94.1]`, HPP lama di sini **bukan bug data** — 5.900/6.100 memang harga beli riil batch lama. Yang menjadikan koreksi ini sah adalah stok Gudang yang kini **−2.250 base (−45 sak)**: cabang itu menjual barang dari pasokan baru yang lebih murah namun penerimaannya tidak pernah tercatat, sehingga sistem terpaksa memakai modal lama. Stok minus itu sendiri masalah terpisah dan belum ditangani.
- **Modal master Gudang untuk Jagung TT dibetulkan 295.000 → 250.000 per SAK.** Angka lama berada **di atas** harga jual 260.000/sak di cabang yang sama, jadi setiap penjualan Gudang berikutnya dijamin rugi −35.000/sak dan masalahnya akan kambuh esok harinya. Skrip memverifikasi modal master selalu di bawah harga jual di cabang tersebut sebelum commit.
  - Skrip `apps/db-compare/fix-jagung-tt-hpp-20260810.mjs` berjalan dalam satu transaksi dengan tujuh invarian, termasuk penjagaan bahwa item di luar rentang & item bermargin positif tidak ikut masuk backup (bukti tidak tersentuh), dan bahwa tidak ada uom tanpa baris konversi. Backup lossless di `petshop.fix_jagung_tt_bak_20260810`.
  - Tanggal WIB memakai `(created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta')`, konvensi yang sama dengan `report-service.ts:74`. Menghilangkan `AT TIME ZONE 'UTC'` menggeser hasil **mundur satu hari** untuk transaksi sebelum jam 07:00 UTC.
  - **Belum ditangani:** modal master Toko Depan masih 6.100/12.200/305.000. Penjualannya aman selama batch 2124 (@5.250) belum habis, tapi sesudah itu fallback kembali ke 6.100 dan pola ruginya berulang seperti di Gudang.

## [1.94.1] - 2026-08-10

### Fixed
- **Perbaikan data produksi: satuan LOQY KLG TUNA tertukar, membuat labanya minus 33,8 juta.** Produk `LOQY KLG TUNA` (id 2653) dibuat 2026-07-26 dengan base UOM **DUS**, lalu satuan kecilnya didaftarkan sebagai konversi `PCS ratio 24`. Karena `product_uom_conversions.ratio` selalu dibaca **"1 <uom> = ratio × base"**, baris itu berbunyi "1 PCS = 24 DUS" — persis kebalikan dari yang dimaksud. Dua saudara sekeluarganya (`LOQY KLG CHICKEN`, `LOQY KLG SALMON`) sudah benar sejak awal: base PCS, konversi DUS = 24. Produk 2653 adalah satu-satunya produk di seluruh DB dengan pola terbalik ini.
  - Akibatnya di `transaction-service.ts` (`baseQtyToDeduct = qty × ratio`), setiap penjualan **1 kaleng** memotong stok **24 base** dan membukukan HPP sebesar modal per base (282.480/dus) **× 24 = 6.779.520 per kaleng** yang dijual 14.000. Empat nota di Toko Pusat (5 kaleng, omzet 65.500) membukukan HPP 33.897.600 — laba produk ini terjun ke **−33.832.100** dan ikut menyeret Laporan Laba Rugi.
  - Stok Toko Pusat ikut salah 24×: tercatat **−120**, padahal yang benar **−5** (5 kaleng memang terjual tanpa pernah ada stok masuk di cabang itu — minusnya nyata, hanya besarannya yang keliru).
  - Dibetulkan menjadi base **PCS** dengan konversi **DUS = 24**, `default_cost_price` 11.770 mengikuti dua saudaranya. Stok Gudang dinyatakan ulang dalam base baru: 51 DUS → **1.224 PCS**; batch 1847 ikut dikonversi (sisa 1.224, modal 11.770/PCS).
  - Harga **DUS RETAIL** yang ikut rusak dibetulkan mengikuti LOQY KLG CHICKEN/SALMON — Gudang 583 → **295.000**, Toko Pusat & Toko Depan 14.000 → **310.000**. Angka 583 adalah harga kaleng yang terlanjur dibagi 24, dan 14.000 adalah harga kaleng yang belum dikali sama sekali.
- **HPP historis produk yang sama dihitung ulang.** Sepuluh item transaksi dikoreksi menjadi `qty × rasio_ke_base × 11.770`: 4 item PCS turun dari 33.897.600 → 58.850, dan 6 item DUS di Gudang naik dari **0** → 1.694.880. HPP nol itu penyebab terpisah — batch 1847 lahir dari stock opname 352 saat cabang Gudang belum punya baris `product_uom_costs` untuk produk ini, sehingga `resolveInboundCostPrice` tidak menemukan modal apa pun. Baris modal Gudang (PCS 11.770, DUS 282.480) sekaligus ditambahkan supaya penjualan berikutnya tidak mengulang HPP nol. Laba produk ini kini wajar: DUS +60.120, PCS +6.650.
  - Skrip perbaikan `apps/db-compare/fix-loqy-klg-tuna-uom-20260810.mjs` berjalan dalam satu transaksi dengan enam invarian yang harus lolos sebelum commit (antara lain: tidak ada baris stok yang UOM-nya bukan base UOM produk di **seluruh** DB, sisa batch = terima − terjual, dan tidak ada item ber-HPP melebihi omzet). Backup lossless seluruh baris lama tersimpan di `petshop.fix_loqy_tuna_bak_20260810`.
  - `stock_opname_items` 1977 & 1978 sengaja tidak disentuh — arsip hitungan fisik dibiarkan apa adanya. Begitu pula `qty`, `unit_price` & `total_price` transaksi: rupiah penjualannya sudah benar sejak awal, yang salah hanya HPP-nya.

## [1.94.0] - 2026-08-10

### Added
- **Halaman Ganti PIN (`/change-pin`) — PIN akhirnya bisa diganti kapan saja, bukan cuma sekali seumur akun.** Sampai sekarang PIN hanya bisa diisi di gerbang onboarding login pertama; sesudah itu tidak ada jalan sama sekali untuk menggantinya. Padahal PIN dipakai untuk login kasir dan persetujuan di POS, jadi begitu PIN bocor ke rekan kerja, satu-satunya obatnya adalah "reset kredensial" yang ikut menghanguskan password yang masih benar dan masih dipakai.
  - Identitas diverifikasi ulang sebelum PIN berganti — **PIN lama**, atau **password** bagi akun warisan yang `pin_hash`-nya masih kosong. Tanpa ini, siapa pun yang menemukan sesi terbuka bisa mengambil alih PIN persetujuan. Form otomatis menawarkan metode yang memang tersedia untuk akun tersebut.
  - PIN baru ditolak bila sama dengan **PIN default** (nilainya disimpan plaintext dan dibagikan ke semua staf baru) atau sama dengan **PIN lama**.
  - Halaman berdiri sendiri di luar layout dashboard supaya **semua role bisa membukanya, termasuk KASIR** yang tidak pernah diizinkan masuk backoffice. Pintu masuknya: sidebar **Pengaturan › Ganti PIN Saya** untuk backoffice, dan tombol **Ganti PIN** di header POS untuk kasir.
  - `accessToken` diterbitkan ulang setelah berhasil, jadi tidak perlu login ulang.
- **Halaman PIN Staf (`/settings/pin`) — OWNER bisa mereset PIN staf yang lupa PIN-nya tanpa ikut mereset password.** Sebelumnya kasus "lupa PIN" hanya bisa ditolong lewat tombol reset kredensial di form edit pengguna, yang mengembalikan **password sekaligus PIN** ke default lalu melempar staf ke onboarding penuh — jauh lebih besar daripada masalahnya, dan password yang sebenarnya tidak bermasalah ikut jadi korban.
  - Daftar staf dengan **status PIN** per orang: Aktif, Perlu ganti, Belum ada, atau Menunggu onboarding — plus tanggal PIN terakhir diubah pemiliknya. `pin_hash` tidak pernah ikut dikirim ke client, hanya ada/tidaknya.
  - Reset bisa memakai **PIN default** dari Pengaturan › Keamanan, atau **PIN sementara** yang diketik OWNER khusus untuk staf itu. PIN hasil reset ditampilkan dan bertahan di layar sampai ditutup manual, karena OWNER perlu membacanya untuk disampaikan.
  - Setelah reset, staf **wajib memilih PIN sendiri** di login berikutnya — PIN sementara itu diketahui orang lain, jadi tidak boleh bertahan lama.
  - Endpoint `POST /api/bo/settings/users/[id]/reset-pin` (gate `user.manage`) menulis `USER_PIN_RESET` ke audit log. Scope cabang dikunci di level query: pemegang izin yang cabangnya terbatas hanya menjangkau staf cabangnya sendiri. Mereset PIN diri sendiri ditolak dan diarahkan ke halaman Ganti PIN.

### Changed
- **Gerbang "wajib ganti PIN" dipisah dari gerbang onboarding.** Kolom baru `users.must_change_pin` & `users.pin_set_at` (migrasi `0012_pin_management`) sengaja berdiri sendiri, tidak menumpang `must_change_credentials` yang memaksa ganti password **sekaligus** PIN. Reset PIN tidak punya alasan membatalkan password yang masih dipakai. Middleware memeriksa gerbang PIN setelah gerbang onboarding agar keduanya tidak berebut redirect, dan reset kredensial lama sengaja mematikan `must_change_pin` supaya user tidak kena dua halaman berturut-turut untuk hal yang sama.
- `must_change_pin` default `false` dan `pin_set_at` di-backfill dari `credentials_set_at` bagi user yang sudah tuntas onboarding — pengguna lama tidak boleh tiba-tiba terkunci di gerbang ganti PIN hanya karena migrasi ini dijalankan.

## [1.93.0] - 2026-08-08

### Added
- **Halaman Riwayat Pelunasan Piutang (`/reports/debt-payments`) — pelunasan yang salah input akhirnya bisa ditemukan dan dibatalkan.** Endpoint pembatalannya sebenarnya sudah ada sejak lama, tapi satu-satunya tombolnya bersembunyi di dalam modal "Riwayat" pada halaman detail customer. Masalahnya, pelunasan justru paling sering dicatat dari **Laporan Piutang**, dan begitu nominalnya melunasi hutang, barisnya langsung hilang dari laporan itu (query-nya memang menyaring status `PAID`). Akibatnya kesalahan input yang paling merugikan — nominal kebesaran hingga hutang dianggap lunas — adalah justru kesalahan yang paling sulit ditemukan kembali: harus menebak customernya lalu menyusurinya satu per satu dari Master Data. Sekarang semua pelunasan berdiri sebagai daftar tersendiri, lengkap dengan yang sudah dibatalkan.
  - **Rentang tanggal** (bawaan 30 hari terakhir, dihitung menurut WIB bukan jam server UTC), plus pencarian customer/kode/nota/petugas, filter status **Sah / Dibatalkan**, dan filter cabang.
  - **Tiga kartu ringkasan** mengikuti hasil filter: Total Pelunasan Diterima, porsi tunainya (yang masuk laci & rekonsiliasi shift), dan total yang dibatalkan.
  - **Tombol Batalkan langsung di setiap baris** bagi pemegang `debt.payment_void`. Dialog konfirmasinya menyebutkan sisa hutang akan kembali menjadi berapa, jadi dampaknya terbaca sebelum ditekan.
  - **Peringatan khusus bila pelunasan tunai menempel pada shift yang sudah ditutup.** Pembatalan mengubah kas yang seharusnya ada pada shift tersebut, padahal setorannya kemungkinan sudah berpindah tangan — kondisi itu perlu dicocokkan manual dan tidak boleh lewat diam-diam.
  - Kolom **Diterima Oleh** beserta nomor shift-nya dibawa dari `debt_payments.created_by`, untuk penelusuran saat kas selisih. Baris yang sudah dibatalkan menampilkan siapa yang membatalkan dan alasannya.
  - Hutang lama yang `branch_id`-nya masih kosong tetap terjangkau: cabang dibaca dengan fallback `COALESCE(debt_payments.branch_id, customer_debts.branch_id)`, dan opsi **Tanpa Cabang** muncul bila memang ada barisnya.
  - Scope cabang dikunci **di level query**, bukan disembunyikan di UI: hanya OWNER/GM yang melihat lintas cabang, role lain terbatas pada cabangnya sendiri. Dropdown cabang pun hanya dikirim ke role global.
  - Tertaut dua arah dengan Laporan Piutang, dan masuk sidebar grup Laporan sebagai **Riwayat Pelunasan**.

### Fixed
- **Tombol "Batalkan" di detail customer bisa muncul untuk orang yang justru akan ditolak API-nya.** Halaman itu memutuskan lewat daftar role yang ditulis ulang di tempat (`['OWNER','GM']`), sementara `POST .../payments/[paymentId]/void` memeriksa permission `debt.payment_void`. Selama keduanya kebetulan sinkron tidak ada yang terlihat, tapi begitu matriks permission diubah dari Pengaturan, keduanya menyimpang tanpa suara — tombol tetap tampil lalu berakhir 403 saat ditekan, atau sebaliknya tombolnya hilang padahal orangnya berhak. Gate UI kini membaca permission yang sama persis dengan yang diperiksa API-nya.

## [1.92.2] - 2026-08-07

### Fixed
- **Satu produk kini bisa dijual dengan dua satuan berbeda dalam satu nota di POS.** Kasus nyatanya: Jagung TT bersatuan terkecil GRAM yang sebenarnya berisi 500 gr, lalu customer membeli 4,5 kg — di sistem lama diinput sebagai **4 × KG + 1 × GRAM** dalam satu transaksi. Di web POS itu mustahil: `addItem` mencocokkan keranjang **hanya lewat `productId`** lalu menimpa satuan baris yang sudah ada, sehingga menambahkan produk yang sama dengan satuan lain justru mengganti baris pertama, bukan membuat baris kedua.
  - Kunci baris sekarang **produk + satuan + tier harga**, konsisten dengan `updateQty`, `removeItem`, dan `setBulkTier` yang sejak awal memang memakai kunci gabungan ini — hanya `addItem` yang menyimpang.
  - Menambahkan kombinasi produk+satuan+tier yang sama persis kini **mengakumulasi qty** (sebelumnya qty lama dipertahankan dan hanya harganya yang ditimpa). Diskon yang sudah menempel di baris tidak ikut tertimpa.
  - Tidak ada perubahan di sisi server: stok, HPP FIFO, dan agregat sudah menangani beberapa baris untuk produk yang sama dengan benar — batch di memori ikut berkurang antar-baris dan pembaruan stok memakai pengurangan relatif di SQL, jadi tidak ada baris yang saling menimpa. Penjualan Bulk Sale juga sudah mendukung ini sejak awal.

### Changed
- **Mengganti satuan sebuah baris di keranjang POS sekarang lewat hapus baris lalu tambah ulang.** Sebelumnya cukup mencari produknya lagi dan memilih satuan lain — perilaku itulah yang justru menghalangi dua satuan dalam satu nota, jadi ditukar dengan kemampuan menambah baris.

## [1.92.1] - 2026-08-07

### Added
- **Filter cabang di Laporan Piutang.** Dropdown di samping pencarian & filter status, bekerja langsung tanpa muat ulang halaman. Opsi **Tanpa Cabang** hanya muncul bila memang ada hutang lama yang `branch_id`-nya masih kosong, supaya baris itu tidak hilang dari jangkauan.

### Fixed
- **Laporan Piutang bocor lintas cabang.** Halaman ini sebelumnya tidak memverifikasi sesi sama sekali dan menarik hutang seluruh cabang untuk siapa pun yang membukanya. Sekarang sesi diverifikasi (tanpa sesi → diarahkan ke `/login`), dan hanya OWNER/GM yang melihat lintas cabang; role lain dikunci ke cabangnya sendiri **di level query**, bukan sekadar disembunyikan di UI. Dropdown cabang pun hanya dikirim ke role global.
- **Kartu ringkasan tidak lagi membantah isi tabel.** Total Piutang Outstanding, Jatuh Tempo Terlewat, dan Jumlah Hutang Aktif kini mengikuti hasil filter — sebelumnya selalu menghitung seluruh data, sehingga memfilter tabel membuat angka di atasnya tidak nyambung. Saat filter aktif, jumlah hutang diberi keterangan "dari N total".

## [1.92.0] - 2026-08-07

### Added
- **Pelunasan piutang akhirnya masuk kas dan ikut rekonsiliasi shift.** Sebelumnya `POST /api/bo/customers/[id]/debts/[debtId]/pay` hanya menambah `paid_amount` di `customer_debts` lalu berhenti: uang tunai yang diterima kasir tidak tercatat di shift manapun, sehingga saat settlement ia muncul sebagai kelebihan kas tanpa asal-usul dan tidak ada laporan yang bisa menunjukkannya. Satu-satunya cara melihat pelunasan adalah membuka halaman detail customer satu per satu.
  - **Kolom baru `branch_id` & `shift_id` di `debt_payments`** (migrasi `0011_debt_payment_cash`). `branch_id` dibackfill dari `customer_debts.branch_id` dan tetap nullable — ada hutang lama yang cabangnya sendiri masih NULL, dan menebak cabang lebih berbahaya daripada membiarkannya kosong.
  - **Pelunasan tunai wajib menempel ke shift.** Bila cabang penerima belum menjalankan shift, satu shift `origin = BACKOFFICE` dibuka otomatis — perlakuan yang sama seperti bulk sale dari Gudang. Pelunasan non-tunai tidak menyentuh laci, jadi hanya ikut menempel bila kebetulan ada shift terbuka; ia tidak pernah memicu pembukaan shift kosong.
  - **Kas yang harus ada di laci kini = kas penjualan − pengeluaran + pelunasan piutang tunai.** Terlihat di layar settlement POS, struk settlement (bagian `PELUNASAN PIUTANG` + baris rekonsiliasi), dan cetak ulang dari Riwayat Shift. Pelunasan yang sudah di-void otomatis keluar dari perhitungan tanpa perlu koreksi manual.
  - **Tiap baris pelunasan menyebut customer, nomor nota asal hutang, metode bayar, dan petugas yang menerima uangnya.** Nama petugas ada khusus untuk penelusuran saat kas selisih — tanpa itu, yang diketahui hanya "ada uang pelunasan masuk" tanpa tahu siapa yang memegangnya. Hutang yang dicatat manual tanpa transaksi tampil sebagai "Hutang manual" di kolom nota.
- **Informasi Piutang di Laporan Laba Rugi.** Dua angka per cabang plus total: **Penjualan Hutang periode ini** (porsi pembayaran bertipe `DEBT`, sudah termasuk di Pendapatan tapi uangnya belum tentu diterima) dan **Pelunasan Diterima periode ini** (bisa berasal dari penjualan periode sebelumnya). Ikut terbawa ke Export CSV sebagai dua kolom terakhir.
  - Ditaruh di panel terpisah, **bukan** kolom tabel laba rugi, dengan keterangan tegas bahwa angkanya tidak mempengaruhi laba.
  - Pelunasan yang cabangnya belum tercatat tetap dijumlahkan ke TOTAL, supaya angka total tidak diam-diam lebih kecil dari kenyataan.

### Changed
- **Omzet tetap diakui saat transaksi dibuat, bukan saat pelunasan.** Ini keputusan sadar, bukan kelalaian: HPP dan stok keluar di tanggal jual, jadi memindahkan pengakuan omzet ke tanggal bayar akan membuat bulan penjualan rugi sebesar HPP dan bulan pelunasan untung tanpa HPP sama sekali. Laporan per produk juga tidak bisa mengikuti karena pelunasan tidak punya rincian item — cicilan tidak bisa diatribusikan ke produk tertentu. Yang ditambahkan adalah pelacakan kas dan transparansi piutang, bukan pengakuan pendapatan kedua kali.
- `findOpenShiftId` & `resolveShiftId` dipindah dari `app/api/bo/bulk-sales/route.ts` ke `lib/services/shift-resolver.ts` agar dipakai bersama dengan alur pelunasan. Perilaku bulk sale tidak berubah, termasuk kunci `pg_advisory_xact_lock` per cabang dan penolakan 409 saat shift ganda.

## [1.91.2] - 2026-08-06

### Fixed
- **"Gagal mengambil badge navigasi" — produksi kehabisan koneksi database.** Terpantau `max_connections = 40` terpakai penuh, dengan sembilan instance serverless menggenggam 2–7 koneksi **idle** masing-masing (ada yang menganggur 5+ menit). Dua sebab yang saling memperparah, keduanya diperbaiki:
  - **Badge sidebar memakai tujuh koneksi sekaligus.** `GET /api/bo/nav-badges` menjalankan tujuh `COUNT` sebagai query terpisah lewat `Promise.all`, jadi sekali muat sidebar merebut sampai tujuh koneksi serentak dari pool instance-nya — persis angka yang terlihat di `pg_stat_activity`. Ketujuhnya kini digabung menjadi **satu** query berisi subquery scalar; hasilnya diverifikasi identik dengan cara lama pada data produksi untuk scope global maupun per-cabang. `GET /api/pos/nav-badges` (dua query) diperlakukan sama.
  - **Batas pool terlalu besar untuk serverless.** `createDb` memakai `max: 10`, padahal di Vercel angka itu berlaku **per instance** dan otomatis dikali jumlah instance yang hidup — backoffice dan order-web berbagi jatah 40 slot yang sama. Bawaannya diturunkan ke `max: 3` dan kini bisa ditimpa lewat argumen untuk skrip CLI yang jalan sebagai proses tunggal. `idle_timeout` tidak bisa diandalkan sebagai pengaman di sini: instance yang dibekukan antar-invocation tidak menjalankan timer, itulah sebabnya koneksi tetap nangkring jauh melewati batas 30 detik.
- **PgBouncer dipasang di server sebagai pemutus permanen (port 6432, `pool_mode = transaction`).** Menaikkan `max_connections` **bukan** jalan keluar di mesin ini: RAM total hanya 1963 MB dengan 1 core, sementara tiap backend Postgres memakai ~14 MB nyata — 40 koneksi sudah ~560 MB, dan menaikkannya ke 100 berarti ~1.4 GB yang berujung swap parah. PgBouncer memutus kaitan "jumlah instance × ukuran pool" dengan jumlah koneksi server: `max_client_conn = 500` klien dilayani oleh maksimum `max_db_connections = 20` koneksi ke Postgres, menyisakan 20 slot untuk psql, skrip CLI, dan pemeliharaan.
  - **Prepared statement dimatikan di driver (`prepare: false`), dan ini wajib.** Pada `pool_mode = transaction`, pooler memindahkan klien antar koneksi server sehingga statement yang sudah disiapkan lenyap. Diverifikasi dengan uji beban 25 klien di atas pool 15: dengan setelan lama query gagal `prepared statement "..." does not exist`, dengan `prepare: false` lolos. Tanpa perubahan ini, pengalihan ke pooler akan menanam kegagalan acak di produksi.
  - **Timezone dipindah dari parameter koneksi ke setelan role.** Aplikasi mengirim `options=-c timezone=UTC` saat startup; PgBouncer menolak parameter yang tak dikenalnya dan harus disuruh mengabaikannya — kalau hanya diabaikan, setelan UTC hilang diam-diam dan `CURRENT_DATE` bergeser 7 jam karena default server adalah `Asia/Jakarta`. Karena itu UTC kini dijamin lewat `ALTER ROLE admin IN DATABASE petshop_db SET timezone = 'UTC'`, sehingga perilakunya identik dengan sebelumnya baik lewat pooler maupun koneksi langsung.
- **Kegagalan koneksi database tidak lagi menyamar sebagai bug aplikasi.** Sebelumnya semua kegagalan keluar sebagai 500 dengan pesan generik, sehingga insiden kehabisan koneksi tidak bisa dibedakan dari error lain. Kini `lib/db-errors.ts` mengenali kode Postgres terkait koneksi (`53300`, `53400`, `08001`, `08004`, `57P03`) berikut error driver, dan endpoint badge membalas **503** dengan "Database sedang penuh koneksi. Muat ulang halaman beberapa saat lagi."

## [1.91.1] - 2026-08-06

### Fixed
- **Bulk sale mati total di cabang yang tidak menjalankan shift kasir — "Tidak ada shift aktif untuk cabang transaksi".** Paling kentara saat memproses Internal PO: cabang transaksinya dipaksa mengikuti cabang **pengirim** IBT, yaitu Gudang. Selama masih ada shift Gudang yang kebetulan terbuka, semuanya jalan; begitu shift itu ditutup, seluruh bulk sale dari Gudang tertolak dan tidak ada jalan pulih dari backoffice — satu-satunya cara adalah membuka shift lewat POS atas nama cabang Gudang, alur yang memang tidak dipakai gudang sehari-hari. Bukan hanya jalur Internal PO: cabang bawaan pada form bulk sale juga Gudang, sehingga bulk sale biasa dari sana ikut mati bersamanya. Kini `POST /api/bo/bulk-sales` membuka sendiri shift untuk cabang transaksi bila belum ada yang terbuka, alih-alih menolak.
  - Shift yang dibuka otomatis bermodal awal 0, atas nama pengguna yang menyimpan bulk sale, dan bertanda `origin = BACKOFFICE` (kolom baru pada `shifts`, migrasi `0010_shift_origin`) — shift lama semuanya `POS`. Penandanya tampil sebagai badge **Backoffice** di samping status pada daftar dan detail Riwayat Shift, supaya tidak tertukar dengan shift kasir yang menunggu setoran.
  - Perilaku lama sengaja *fail fast* agar tidak membuat "shift palsu" (lihat `docs/work/specs/2026-06-12-backoffice-bulk-sale-design.md`). Yang berubah bukan penolakan atas shift palsu, melainkan pengakuan bahwa cabang non-kasir tetap butuh wadah kas untuk penjualannya — karena `transactions.shift_id` wajib terisi.
  - Pembukaan shift otomatis dikunci `pg_advisory_xact_lock` per cabang. Tanpa itu, dua bulk sale bersamaan di cabang yang sama bisa sama-sama membuka shift, dan cabang tersebut lalu tersangkut permanen di error "Ada lebih dari satu shift aktif" sampai diperbaiki manual di database. Kondisi shift ganda yang sudah terlanjur ada tetap ditolak 409 seperti sebelumnya.

## [1.91.0] - 2026-08-06

### Added
- **Koreksi transaksi di web POS — nomor nota tetap, stok & uang ikut disesuaikan.** Kasus yang ditangani: kasir salah input qty atau salah produk, ketahuan sebelum shift ditutup. Sebelumnya satu-satunya jalan adalah void seluruh transaksi lalu input ulang dari nol. Kini tombol **Koreksi Transaksi** ada di detail transaksi `/pos/history` untuk transaksi `COMPLETED` di shift yang masih terbuka.
  - **Yang bisa diubah:** qty item, harga satuan, hapus item, tambah item. Ganti produk dilakukan dengan menghapus item yang keliru lalu menambahkan yang benar.
  - **Stok menyesuaikan sendiri.** Qty turun atau item dihapus → stok dikembalikan FIFO memakai harga modal saat dipotong (bukan modal terkini, supaya HPP batch tidak melar). Qty naik atau item baru → stok dipotong FIFO seperti penjualan biasa. Total nota, uang diterima, kembalian, dan nominal hutang pelanggan dihitung ulang dalam satu transaksi DB.
  - **Otorisasi per orang, bukan per jabatan.** Kasir yang mengetik koreksinya, lalu memasukkan PIN petugas yang berwenang — mengikuti pola PIN pada void yang sudah ada, tapi daftar orangnya tidak lagi terkunci ke satu Owner per cabang. Penunjukannya lewat **Settings → Pengguna → Izin Khusus** (izin baru `transaction.edit`, tidak diberikan ke role mana pun secara bawaan).
  - **Pagar pengaman.** Koreksi ditolak bila shift sudah ditutup (uangnya sudah direkap & disetor — diarahkan ke retur), transaksi sudah punya retur aktif, hutang pelanggannya sudah menerima pembayaran, atau transaksinya bulk sale hasil konversi Internal PO / order pelanggan (harga jualnya sudah dipakai sebagai modal cabang penerima).
  - **Jejak audit.** Tiap koreksi menambah revisi (`transaction_edits`) berisi alasan, pelaku, penyetuju, dan snapshot lengkap sebelum/sesudah. Badge `REV n` tampil di daftar & detail transaksi POS, dan riwayat koreksinya bisa dibaca di detail transaksi backoffice.
- **Izin khusus per pengguna (`user_permissions`).** Sebelumnya izin hanya bisa diberikan lewat role. Kini izin bisa ditunjuk ke orang tertentu dan digabung dengan izin role saat login — grant hanya menambah, tidak pernah mencabut izin bawaan role.
- **Jenis mutasi `EDIT_IN` & `EDIT_OUT` di Mutasi Stok.** Selisih koreksi tampil sebagai baris tersendiri pada jam koreksi atas nama pelakunya, lengkap dengan alasan koreksi di kolom keterangan.

### Changed
- **Database pengembangan lokal lewat Docker, berisi klon data master produksi.** `apps/backoffice/.env.local` sebelumnya diberi judul "LOCAL DEVELOPMENT (override prod)" tapi isinya URL produksi — artinya `pnpm dev:backoffice` menulis langsung ke data sungguhan, dan setiap percobaan fitur baru meninggalkan jejak di sana. Kini ada `docker-compose.yml` (Postgres 14, versi yang sama dengan produksi, di port 5433 agar tidak bentrok) berikut perintah `pnpm db:local:up`, `db:local:setup`, `db:local:reset`, dan `db:local:studio`.
  - `packages/db/src/seed/clone-master.ts` menyalin 18 tabel master dari produksi apa adanya — 1.092 produk, 7.901 baris harga, 524 konversi satuan, 225 pelanggan, 7 cabang, katalog izin. Daftar kolomnya dibaca dari `information_schema`, bukan didaftar manual, supaya skema yang berubah tidak diam-diam membuat klon kehilangan kolom.
  - **Tidak** diklon: `users`/`owner_assignments` (berisi hash PIN & password staf asli — materi kredensial tidak dibawa ke mesin dev, lagipula PIN-nya tak diketahui sehingga tak bisa dipakai login) dan seluruh state stok (stok produksi sedang minus hampir menyeluruh; menyalinnya membuat pengujian berangkat dari angka yang sudah salah).
  - `packages/db/src/seed/local-fixtures.ts` melengkapi keduanya: user uji berPIN diketahui, stok bersih dua batch FIFO bermodal beda, shift terbuka, dan tiga transaksi contoh yang sengaja salah input — masing-masing mewakili satu kasus koreksi: satuan dasar, **satuan non-dasar** (produk berkonversi, mis. 1 BOX = 12 PCS), dan **pembayaran hutang**.
- **Palang pengaman skrip seed.** `packages/db/src/seed.ts` melakukan `TRUNCATE ... RESTART IDENTITY CASCADE` pada `users`, `roles`, dan `branches` — sekali jalan ke produksi, seluruh transaksi ikut lenyap lewat CASCADE, dan `.env` root memang berisi URL produksi. Kini skrip itu menolak host non-lokal kecuali dipaksa dengan `ALLOW_REMOTE_SEED=1`, dan pembungkus `scripts/with-local-db.mjs` memasang palang yang sama untuk seluruh perkakas DB.

### Fixed
- **Buku besar mutasi stok akan dobel-hitung bila item transaksi diedit di tempat.** `stock-ledger.ts` menurunkan baris `SALE_OUT` langsung dari `transaction_items` yang hidup, sehingga mengubah `qty` membuat mutasi di jam jual ikut berubah surut — lalu selisihnya dihitung sekali lagi lewat baris koreksi. Kini `transaction_items` menyimpan `original_qty`/`original_cogs` (snapshot saat nota terbit) yang dipakai `SALE_OUT`, sementara baris `EDIT_*` memakai selisihnya terhadap qty berjalan; hasil penjumlahannya selalu sama dengan stok yang benar-benar berpindah, termasuk untuk transaksi yang dikoreksi lalu di-void.
- **Item yang dihapus lewat koreksi tidak lagi ikut terhitung di tempat lain.** Barisnya sengaja dipertahankan (ber-`is_removed`, qty 0) supaya mutasi stok aslinya tidak lenyap dari buku besar, jadi void, retur, nota POS, dan detail transaksi backoffice kini menyaringnya — tanpa itu, void akan mengembalikan stoknya untuk kedua kalinya dan item tersebut masih bisa diretur padahal sudah tidak terjual.

## [1.90.0] - 2026-08-05

### Added
- **Indikator & pengaman koneksi terputus di web POS dan dashboard backoffice.** Sebelumnya web POS tidak punya deteksi koneksi sama sekali — kasir baru tahu jaringannya mati setelah menekan "Bayar" dan mendapat pesan `Koneksi gagal` di ujung alur, setelah keranjang penuh dan pelanggan menunggu. Sekarang ada satu sumber kebenaran status koneksi (`components/connection/`) yang dipakai seluruh aplikasi:
  - **Deteksi.** Kombinasi event `online`/`offline` browser dengan probe berkala ke `GET /api/health/ping` (endpoint baru, 204, **tidak** menyentuh database — beda dari `/api/health` yang memang untuk cek DB). Probe tiap 25 detik saat sehat, backoff 3→30 detik saat putus, dan langsung diperiksa ulang tiap kali tab kembali aktif. `navigator.onLine` saja tidak dipercaya karena hanya berarti "ada WiFi tersambung", bukan "internet jalan".
  - **Tahan banting terhadap dua jebakan klasik.** Satu kegagalan probe belum mengubah status (perlu dua kali beruntun) supaya banner tidak berkedip karena satu paket hilang; probe manual dan `navigator.onLine === false` langsung dipercaya. Balasan 200 tanpa header `x-hammielion-ping` dianggap **offline**, bukan online — ini kasus captive portal WiFi kafe/hotel yang membajak request dan membalas halaman login. Sebaliknya, balasan error yang tetap berheader penanda dilaporkan sebagai **"Server tidak merespons"**, bukan "tidak ada internet", karena masalahnya bukan di jaringan kasir. Logika keputusan ini dipisah ke modul murni `connection-logic.ts` dengan 11 unit test.
  - **Banner global.** Tampil di bawah header POS, di dashboard backoffice, dan di halaman login POS. Isinya: penyebab, dampak konkret ("transaksi baru tidak bisa disimpan"), lama sudah terputus, hitung mundur percobaan otomatis berikutnya, dan tombol "Coba Lagi". Saat koneksi pulih, banner hijau konfirmasi muncul 5 detik lalu hilang sendiri. Semua ber-`aria-live` dan `print:hidden`.
  - **Pil status di header POS.** Selalu tampil termasuk saat online (hijau), supaya kasir punya rujukan tetap: kalau pilnya hijau, masalahnya bukan jaringan.
  - **Pengaman aksi.** Tombol "Bayar" & "Tahan" (panel keranjang desktop maupun bar mobile) serta hotkey F8/F10 dinonaktifkan selama koneksi putus, dengan label tombol berubah jadi "Menunggu koneksi" dan keterangan bahwa isi keranjang tetap aman. Bila jaringan mati saat modal checkout sudah terbuka, tombol proses ikut terkunci dan muncul peringatan di dalam modal — rincian pembayaran yang sudah diketik tidak hilang.

### Fixed
- **Pencarian produk web POS gagal diam-diam saat koneksi putus.** `fetchProducts` di `product-search-panel.tsx` sama sekali tidak punya blok `catch`: request yang gagal hanya melahirkan unhandled promise rejection, daftar produk membeku di hasil lama tanpa satu pun tanda, dan respons non-2xx (mis. 401 sesi habis) diteruskan ke `res.json()` sehingga meledak di tempat lain. Kini kegagalan ditangkap, ditandai `⚠️` di atas daftar ("yang tampil adalah hasil terakhir — stok & harga mungkin sudah berubah"), memicu verifikasi status koneksi, dan daftar diambil ulang otomatis begitu koneksi pulih tanpa kasir perlu mengetik ulang kata kuncinya. Pesan "Produk tidak ditemukan" juga tidak lagi muncul menyesatkan saat penyebab sebenarnya adalah gagal muat.
- **Pesan gagal checkout tidak menyebutkan nasib transaksinya.** Teks lama `Koneksi gagal. Periksa internet Anda dan coba lagi.` membuat kasir ragu apakah transaksi sudah tercatat atau belum. Kini eksplisit: **transaksi TIDAK tersimpan**, ulangi setelah koneksi pulih — sekaligus memicu banner global menyala, bukan hanya pesan lokal di dalam modal.

## [1.89.0] - 2026-08-05

### Added
- **Nama pelanggan tampil di daftar riwayat transaksi web POS.** `/pos/history` sebenarnya sudah mengambil `customers.name` lewat `LEFT JOIN` dan meneruskannya ke klien (dipakai saat cetak ulang struk), tapi barisnya tidak pernah menampilkannya — kasir harus membuka detail satu per satu untuk tahu transaksi mana milik pelanggan yang mana. Kini tiap baris punya keterangan pelanggan dengan ikon `User` di bawah tanggal & metode bayar; transaksi tanpa pelanggan terikat ditulis "Pelanggan Umum" agar tinggi baris tetap seragam.

## [1.88.4] - 2026-08-05

### Fixed
- **Selektor cabang di Manajemen Harga tidak terbaca — teks putih di atas background putih.** Aksen yang ditambahkan di 1.88.2 memakai `bg-primary/5`, yaitu warna semi-transparan; pada `<select>` native, daftar `<option>` mewarisi background elemennya, dan background nyaris transparan itu jatuh ke putih sementara teksnya ikut putih. Kembali memakai `bg-background text-foreground` yang opaque seperti selektor lain di halaman ini, dengan penekanan cukup lewat `border-2 border-primary/50`; tiap `<option>` juga diberi warna eksplisit agar popup selalu terbaca di tema terang maupun gelap.

## [1.88.3] - 2026-08-05

### Fixed
- **`next build` gagal total di tahap lint.** Halaman `inventory/stock-opname` memakai `<a href>` untuk dua tautan internal ("Lihat Riwayat & Hasil" dan "+ Mulai SO Besar"), melanggar `@next/next/no-html-link-for-pages` sehingga build produksi berhenti dengan *Failed to compile* walau kompilasi TypeScript-nya sendiri sukses. Keduanya diganti `<Link>` dari `next/link` — sekaligus menghilangkan full page reload saat berpindah dari halaman persetujuan SO.
- **Test `POST /api/pos/stock-opnames` gagal karena mock `tx` sudah usang.** Mock transaksi masih mencerminkan versi route sebelum penomoran SO ber-advisory-lock dan sebelum pemakaian `computeItemVariance`/`resolveSnapshotQty`: `tx.execute` tidak ada (langsung `TypeError` → 500, bukan 201), export `like`/`desc` tidak di-mock, dan satu rantai `where()` generik dipakai untuk empat query berbentuk berbeda. Mock kini men-dispatch berdasarkan tabel yang dilewatkan ke `from()` (nomor SO, stok, konversi item, batch FIFO) dan `resolveSnapshotQty` diberi nilai eksplisit. Ditambah satu test baru untuk jalur snapshot kedaluwarsa (400). Kode route tidak diubah — yang rusak hanya testnya.

## [1.88.2] - 2026-08-05

### Fixed
- **Produk yang ada di web POS tidak muncul di Manajemen Harga.** `GET /api/bo/master-data/prices` memakai `JOIN petshop.product_prices` (INNER), sehingga produk yang belum punya satu pun baris harga di cabang terpilih tidak pernah tampil — halaman hanya bisa mengedit harga yang sudah ada, tidak bisa dipakai mengisi harga produk baru. Padahal `GET /api/pos/products` menarik semua produk aktif tanpa syarat harga. Query diubah jadi CTE `pairs`: satuan dasar setiap produk aktif **selalu** jadi satu baris (walau kosong), digabung `UNION` dengan satuan lain yang sudah berharga di cabang itu; agregasi tier dibungkus `COALESCE(... FILTER (WHERE pp.tier_type IS NOT NULL), '{}')` agar baris tanpa harga tidak gagal di `json_object_agg`. Dampak di data produksi (1.089 produk aktif): Toko Pusat 1.440 → 1.555 baris (+115 produk), Toko Depan +111, Gudang +581, dan Toko Raja / Toko Markas / Toko Gudang / HQ dari **halaman kosong** menjadi 1.089 baris siap isi. Urutan baris kini menempatkan satuan dasar di atas satuan konversi dalam satu produk.
- **Harga sudah terisi di Manajemen Harga tapi kartu web POS menulis "No harga".** `product-search-panel.tsx` hanya membaca satu kombinasi persis — `uomId === baseUomId && tierType === 'RETAIL'` — sehingga harga yang tersimpan di satuan konversi (SAK/DUS) atau di tier non-RETAIL diabaikan total. Kini kartu memakai `pickDisplayPrice()` (modul baru `components/pos/price-tier.ts`, dipakai bersama dialog UOM dan bertest unit): prioritaskan satuan dasar, lalu tier menurut urutan RETAIL → GROSIR → MEMBER → RESELLER → DISTRIBUTOR → PROMO, dan menampilkan penanda kecil (`/SAK`, `RESELLER`) bila yang tampil bukan RETAIL di satuan dasar. Label "No harga" kini hanya muncul kalau produk benar-benar tidak punya baris harga sama sekali. Di data produksi label palsu ini hilang untuk 298 produk di Gudang serta 5 produk masing-masing di Toko Pusat & Toko Depan (mis. `KURUNG AYAM BESAR` yang hanya punya tier RESELLER, `HIPRO 781 -2` yang harganya hanya di SAK).
- **Dialog UOM POS terbuka dalam keadaan tanpa harga.** Satuan awal selalu satuan dasar, jadi produk yang harganya hanya ada di satuan konversi langsung memunculkan *"Tidak ada harga untuk UOM ini"* walau harganya ada. Kini dialog memilih satuan pertama yang berharga bila satuan dasar belum berharga, dan daftar tier diurutkan sehingga RETAIL jadi pilihan awal (sebelumnya mengikuti urutan acak dari DB).

### Changed
- **Manajemen Harga kini default ke cabang pengguna**, bukan cabang pertama menurut abjad. Sebelumnya halaman selalu terbuka di cabang berabjad awal (di data produksi: **Gudang**, yang hanya 123 transaksi/30 hari) sementara POS berjalan di Toko Pusat/Toko Depan — pola yang konsisten dengan harga terisi di cabang yang salah tanpa disadari. `page.tsx` membaca `branchId` dari JWT dan meneruskannya sebagai `defaultBranchId`; bila cabang itu tidak ada di daftar, jatuh ke perilaku lama. Selektor cabang juga diberi label "Cabang" dan aksen warna agar cabang aktif tidak terbaca sekilas sebagai filter biasa.
- **Manajemen Harga hanya menampilkan produk aktif** (`p.is_active = true`), sejajar dengan web POS. Di data produksi ini menyembunyikan 1 produk nonaktif (`MR VET DRY TUNA 1 KG T3`) yang harganya tetap tersimpan di DB dan akan tampil lagi bila produk diaktifkan.

### Added
- **`PUT /api/bo/master-data/prices` menolak harga pada satuan non-dasar yang belum punya konversi** (400, mis. *"Satuan DUS pada produk "SPRAY 1L" belum punya konversi ke satuan dasar. Isi kolom Konversi dulu sebelum menyimpan harga."*). Harga seperti ini tidak akan pernah bisa dipilih kasir karena dialog UOM POS hanya menawarkan satuan dasar + satuan yang punya baris konversi. Validasi berlaku untuk `changes` maupun `costChanges`. Alur simpan yang sudah ada tidak terganggu: pembuatan konversi (baris draft "+ satuan" dan pengisian ratio pada baris harga yatim) berjalan lebih dulu sebelum harga dikirim. Di data produksi ada 16 baris warisan seperti ini pada 4 produk (`CANGKIR K2R`, `SPRAY 1L`, `SPRAY 500ML`, `WHISKAS JUNIOR 1,1KG`, semua satuan DUS di Toko Pusat & Toko Depan) — kini barisnya terlihat di Manajemen Harga dan bisa diperbaiki dengan mengisi kolom Konversi; ratio tidak ditebak otomatis karena rasio tersirat dari harga tidak konsisten antar tier.

## [1.88.1] - 2026-08-05

### Fixed
- **Produk `ACTIVE -5` tidak bisa ditransaksikan di web POS cabang 4.** Satuan dasar produk ini sudah diubah ke KG, tetapi seluruh data operasionalnya masih tertinggal di satuan PCS: 2 baris `product_stocks` (cabang 3 & 4), 2 batch stok, harga cabang 4, dan harga modal cabang 4. Karena PCS bukan satuan dasar dan tidak punya konversi, dialog UOM di POS hanya menawarkan KG & SAK — sedangkan KG tidak punya harga di cabang 4, sehingga muncul *"Tidak ada harga untuk UOM ini"* dan tombol tambah ke keranjang mati. Kartu produk juga menampilkan `Stok: 0` karena stok di-join tepat pada `uom_id = base_uom_id`. Data dinormalisasi ke satuan dasar KG lewat `apps/db-compare/fix-active5-uom-20260805.mjs` (PCS setara 1:1 dengan KG pada produk ini — qty & rupiah tidak berubah); harga modal PCS cabang 3 yang duplikat dengan KG dihapus. Riwayat transaksi lama sengaja tidak diubah.
- **Satuan dasar produk tidak bisa lagi diganti saat stok/harga di satuan lama masih ada.** `PATCH /api/bo/master-data/products/[id]` sebelumnya mengganti `baseUomId` begitu saja tanpa memigrasi `product_stocks`, `product_stock_batches`, `product_prices`, dan `product_uom_costs` — persis yang membuat `ACTIVE -5` rusak. Kini permintaan ditolak dengan 409 beserta rincian jumlah baris yang menghalangi ("masih ada 2 baris stok, 2 harga pada satuan lama (PCS)"). Produk yang belum punya stok & harga tetap bebas ganti satuan dasar.

## [1.88.0] - 2026-07-24

### Added
- **CRUD cabang lengkap di Pengaturan Cabang.** Sebelumnya halaman cabang hanya bisa menampilkan daftar dan mengedit cabang yang sudah ada. Kini:
  - **Tambah cabang baru** lewat tombol **+ Tambah Cabang**. Form membuat cabang dengan kode (huruf/angka/strip, otomatis kapital, unik & tidak dapat diubah setelah dibuat), nama, nama di struk, alamat, dan telepon.
  - **Nonaktifkan / Aktifkan cabang** dari kolom Aksi (soft-delete via `isActive`) — cabang tidak dihapus permanen agar data transaksi & pengguna yang mereferensikannya tetap utuh. Cabang nonaktif tidak dapat dipilih saat menambah pengguna baru.
  - `POST /api/bo/settings/branches` — buat cabang baru; validasi duplikat kode & nama (409). Butuh permission `branch.manage`.
  - `PATCH /api/bo/settings/branches/[id]` kini menerima field `isActive` untuk mengubah status aktif cabang.

### Changed
- **Permission `branch.manage` kini juga dimiliki role GM** (sebelumnya OWNER saja), sejajar dengan permission master data & `shift.read`. Berlaku setelah seed permission dijalankan ulang (`pnpm --filter @petshop/db db:seed-permissions`); baris role_permissions baru ditambahkan idempotent tanpa menghapus yang lama.

### Fixed
- **Cabang nonaktif tidak lagi muncul di dropdown pembuatan stock opname baru** (`inventory/stock-opname/new`). Sebelumnya query cabang di halaman ini tidak memfilter `isActive`, sehingga cabang yang sudah dinonaktifkan masih bisa dipilih — satu-satunya selektor cabang yang belum konsisten. Kini sejajar dengan semua selektor lain (POS, dashboard, laporan, stock-adjustment, bulk-sale, dll) yang sudah hanya menampilkan cabang aktif.

## [1.87.2] - 2026-07-21

### Changed
- **Export laporan stock opname kini hanya untuk satu tanggal.** Semua tombol Export CSV membuka modal pemilihan tanggal dengan nilai awal mengikuti tanggal mulai filter laporan. Setelah dikonfirmasi, export rekap, produk bermasalah, maupun detail item selalu memakai tanggal yang dipilih sebagai tanggal mulai dan akhir.

### Fixed
- **Export detail item tidak lagi dapat memuat rentang tanggal besar.** Endpoint export menolak rentang lebih dari satu hari dengan respons 400, sehingga detail item tidak mengumpulkan data periode panjang dalam memori.

## [1.87.1] - 2026-07-21

### Added
- **Export detail item stock opname per periode.** Sebelumnya laporan hasil SO hanya bisa diekspor sebagai **rekap** (satu baris per SO) atau **produk tidak match** (hanya item selisih). Kini di tab Rekap SO ada tombol **Export Detail Item CSV** yang membawa **seluruh item** tiap SO dalam rentang tanggal terpilih — bukan hanya yang selisih — sehingga satu file export sudah lengkap dengan qty system, real stock, selisih, nilai, kategori, dan alasan tiap baris.
  - `GET /api/bo/reports/stock-opname/export?mode=detail` — mode baru; `mode=recap` & `mode=mismatch` tetap seperti semula. Mengikuti filter tanggal, cabang, dan status yang aktif di halaman.
  - Tombol export rekap diberi label eksplisit **Export Rekap CSV** agar bisa dibedakan dari export detail item.
  - Service `getStockOpnameItems(filter, { onlyMismatch })` menggantikan inti `getStockOpnameMismatchItems` (yang kini jadi pembungkus `onlyMismatch: true`), sehingga query item selisih dan seluruh item berbagi satu jalur. Ekspor mencakup SO berstatus `APPROVED` & `REJECTED` (yang sudah selesai dihitung); nilai selisih hanya diisi untuk SO `APPROVED`.

## [1.87.0] - 2026-07-20

### Added
- **Tonase di surat jalan.** Sebelumnya tidak ada angka berat sama sekali di surat jalan — `buildDeliveryNoteEscp` hanya mencetak item, qty, dan total rupiah. Satu-satunya kode yang menghitung berat ada di `POST /api/pos/delivery-orders` yang cuma dipanggil dari pos-desktop (Electron, di luar scope) dan tidak pernah benar-benar mencetak; tabel `delivery_orders` 0 baris.
  - Baris `TONASE: X,XX kg` kini tercetak di **kedua** versi surat jalan (dengan & tanpa harga) — ini info serah-terima barang, bukan info harga. Muncul di cetak ESC/P dot-matrix (QZ Tray) maupun fallback cetak browser, lewat helper yang sama.
  - Berlaku untuk surat jalan baru dari **Bulk Sale** dan **cetak ulang** dari detail transaksi.
- **`lib/delivery-note-weight.ts`** — sumber tunggal aturan berat: `resolveUomWeightGram()`, `calcTonase()`, `formatTonaseLine()`. Disertai 13 unit test (`lib/delivery-note-weight.test.ts`).

### Fixed
- **Berat tidak lagi mengabaikan UOM.** Perhitungan lama (`qty * products.weight_gram` di `/api/pos/delivery-orders`) memakai berat **base UOM** dikali qty dalam **UOM transaksi** — jual 2 PAX @20 pcs terhitung 2 unit, bukan 40. Kelas bug yang sama dengan HPP MINYAK IKAN di 1.86.1. Aturan sekarang: pakai `product_uom_conversions.weight_gram` (berat riil per UOM itu), fallback ke `ratio × products.weight_gram`.
  - Resolusi berat dilakukan **di server** (`/api/bo/bulk-sale-products` & `/api/bo/transactions/[trxNumber]/detail`) supaya aturannya hidup di satu tempat dan identik antara surat jalan baru dan cetak ulang.
  - Berat baris ikut diperbarui saat **UOM diganti** di form bulk sale; tanpa ini tonase memakai berat UOM lama dan meleset sebesar rasio konversinya.

### Changed
- **Surat jalan tanpa data berat tidak mencetak "0 kg", barisnya dihilangkan.** Saat ini **857 dari 1.056 produk aktif (81%) belum punya `weight_gram`**, jadi angka nol akan sangat sering muncul dan menyesatkan di dokumen serah-terima barang. Bila hanya sebagian item yang belum terdata, tonase tetap dicetak tapi diberi catatan `(n item tanpa data berat)` supaya penerima tahu angkanya belum lengkap.
- **`GET /api/bo/transactions/[trxNumber]/detail` kini menyertakan `weightGram` per item** (berat 1 unit UOM baris itu, `null` bila belum terdata) — dibutuhkan agar cetak ulang bisa menghitung tonase.
- **`GET /api/bo/bulk-sale-products`: tiap entri `availableUoms` kini membawa `weightGram`**, termasuk opsi base UOM.

## [1.86.1] - 2026-07-20

### Fixed
- **HPP MINYAK IKAN (produk 2142) minus di laporan laba rugi.** Dilaporkan lewat `TRX-20260720-6913`: jual 2 PAX seharga Rp 100.000 tapi HPP tercatat Rp 1.700.000. Akar masalahnya bukan di transaksi — harga modal **per PAX** (Rp 42.500) terisi sebagai harga modal **per Pieces** (base UOM) di cabang 3, sehingga seluruh turunan cost jadi 20x lipat: Pieces 42.500 / PAX 850.000 / Kaleng 8.500.000.
  - Basis dibetulkan ke **Rp 2.500 per Pieces** (sesuai harga beli batch terakhir), turunan mengikuti rasio konversi: PAX 50.000, Kaleng 500.000. Cabang 3 dan 4 kini konsisten.
  - `products.default_cost_price` 42.500 → 2.500.
  - `transaction_items.cogs` dihitung ulang untuk 45 item penjualan produk ini. Laba kotor kumulatif: −Rp 4.170.000 → +Rp 126.000; tidak ada lagi item dengan HPP > omzet.
  - `product_stock_batches`: hanya batch yang membawa nilai terinflasi (42.500) yang dikoreksi. Batch dengan harga beli historis wajar (3.500) sengaja **tidak** diubah — itu harga beli sungguhan, bukan bagian dari bug.
  - Script: `apps/db-compare/fix-minyak-ikan-cogs-20260720.mjs` (punya mode pratinjau; jalankan tanpa `--apply` untuk simulasi). Backup nilai lama tersimpan di tabel `petshop.fix_minyak_ikan_bak_20260720`.

## [1.86.0] - 2026-07-18

### Added
- **Koreksi item langsung di modal Review stock opname (`/inventory/stock-opname`).** Sebelumnya hasil hitung kasir hanya bisa disetujui apa adanya atau ditolak seluruhnya — satu angka salah ketik memaksa SO diulang dari nol.
  - Kolom **Qty Fisik** dan **Alasan** jadi input yang bisa diedit per baris; tombol `Simpan Koreksi` mengirim hanya baris yang berubah.
  - **Selisih tidak diketik manual.** Nilainya turunan dari `fisik − sistem`, ditampilkan live saat mengetik dan dihitung ulang di server saat disimpan; `Nilai Selisih` juga dihitung ulang FIFO. Membiarkan selisih diketik bebas akan membuat SO menyetujui penyesuaian stok yang tidak cocok dengan angka manapun di baris itu.
  - `systemQty` **tidak** dibaca ulang dari stok terkini saat koreksi — snapshot saat menghitung dipertahankan, supaya penjualan yang terjadi setelah SO dibuat tidak memunculkan selisih palsu.
  - Tombol `Setujui` terkunci selama masih ada koreksi belum disimpan, agar stok tidak diperbarui dari angka yang sudah basi di layar.
  - Koreksi hanya bisa dilakukan selama SO berstatus `DRAFT` atau `PENDING`; SO yang sudah disetujui/ditolak ditolak dengan 400.
- **Permission baru `stock_opname.edit_item`** (OWNER, GM) — sengaja dipisah dari `stock_opname.approve` (OWNER, GM, MANAGER). Menimpa hasil hitung kasir memutus jejak blind count, jadi MANAGER tetap bisa menyetujui apa adanya tapi tidak bisa mengubah angkanya. Jalankan `pnpm --filter @petshop/db db:seed-permissions` agar permission ini masuk ke role.
- **`PATCH /api/bo/stock-opnames/[id]/items`** — batch update item SO, dengan row lock pada header SO, cek scope cabang, dan audit log `STOCK_OPNAME_ITEM_EDIT` berisi nilai lama & baru per item.

### Changed
- **`GET /api/bo/stock-opnames/[id]` kini menyertakan `id` tiap item**, dibutuhkan agar baris bisa dialamatkan saat koreksi.

## [1.85.0] - 2026-07-18

### Added
- **Halaman Laporan Hasil Stock Opname (`/reports/stock-opname`).** Sebelumnya SO yang sudah disetujui/ditolak hilang dari UI selamanya — hanya antrean persetujuan yang bisa dilihat, sehingga hasil hitungan tidak pernah bisa ditinjau ulang.
  - Filter rentang tanggal (default 30 hari terakhir), cabang, dan status; tombol cepat 7/30/90 hari.
  - Kartu ringkasan: jumlah SO disetujui, item dihitung, akurasi hitungan (%), serta nilai selisih minus & plus.
  - Tab **Rekap SO** — per SO: cabang, tipe/metode, status, penghitung & penyetuju, jumlah item, item tidak match, akurasi, nilai selisih. Klik baris untuk masuk ke detail.
  - Tab **Produk Bermasalah** — agregat lintas SO: berapa kali sebuah produk selisih, total selisih qty, nilai, dan kategori dominan (kadaluarsa/rusak/hilang/salah input).
  - Halaman detail (`/reports/stock-opname/[id]`) menampilkan seluruh item dengan qty system, real stock, selisih, nilai, kategori, dan alasan; ada toggle **hanya tampilkan yang tidak match** dan layout print-friendly.
- **Export CSV & print laporan SO.**
  - `GET /api/bo/reports/stock-opname/export?mode=recap` — rekap daftar SO dalam periode.
  - `GET /api/bo/reports/stock-opname/export?mode=mismatch` — seluruh produk tidak match dalam periode.
  - `GET /api/bo/reports/stock-opname/[id]/export` — produk tidak match pada satu SO, menggantikan script manual di `apps/db-compare`.
  - Semua export memakai escaping anti CSV-injection, sama seperti export laporan nilai stok.
- **Tautan `Lihat Riwayat & Hasil`** di halaman persetujuan stock opname, plus menu `Hasil Stock Opname` di grup Laporan.

### Changed
- **SO yang ditolak lewat script maintenance kini tampil sebagai `Sistem (maintenance)`** pada kolom Diputuskan Oleh, bukan lagi `—`. 150 SO hasil penolakan massal 2026-07-17 punya `rejected_by_id` kosong karena diubah langsung di DB. Kolomnya sengaja **tidak** di-backfill: mengisinya dengan ID seseorang akan mencatat di audit trail bahwa orang tersebut meninjau 150 SO yang tidak pernah dia lihat. Pelabelan dilakukan saat baca, sehingga penolakan asli lewat UI tetap menampilkan nama penolaknya.
- **Nilai selisih SO berstatus DITOLAK tidak ikut dijumlah ke ringkasan.** Hitungannya tetap ditampilkan sebagai data lapangan yang sah, tapi karena SO ditolak tidak pernah mengubah stok, memasukkan nilainya ke total akan melaporkan kerugian yang tidak pernah terjadi. Di tab Produk Bermasalah, SO ditolak tetap ikut dihitung kejadiannya dengan penanda `n dari SO ditolak`.

## [1.84.0] - 2026-07-17

### Added
- **Filter di Master Data Produk (`/master-data/products`).** Sebelumnya daftar produk hanya bisa dibuka apa adanya tanpa cara mempersempit, padahal katalog sudah ribuan baris.
  - Kotak pencarian: cocokkan nama, SKU, atau barcode (case-insensitive, substring).
  - Dropdown `Semua Kategori` dan `Semua Brand` — opsinya diambil dari master kategori & brand yang sudah di-fetch halaman.
  - Dropdown `Semua Status` — Aktif / Nonaktif.
  - Tombol `Reset` muncul hanya saat ada filter aktif; semua filter bisa dikombinasikan.
  - Empty state menyesuaikan: "Tidak ada produk yang cocok dengan filter" saat filter aktif.

### Changed
- **Tombol `+ Tambah Produk` pindah ke toolbar tabel** (sebaris dengan filter), mengikuti pola halaman Customer & Supplier.

### Fixed
- **`product-client.tsx` tidak meng-import `React`** sehingga komponen gagal di-render saat SSR/test (`ReferenceError: React is not defined`).

## [1.83.1] - 2026-07-17

### Changed
- **Nomor SO mandiri di POS kini running number sequential.** 4 digit terakhir `SO-YYYYMMDD-XXXX` bukan lagi angka acak, melainkan nomor urut harian (0001, 0002, dst — reset tiap tanggal). Generate dilakukan di dalam transaksi DB dengan advisory lock agar submit bersamaan tidak menghasilkan nomor yang sama.

## [1.83.0] - 2026-07-17

### Added
- **Metode "Per Kategori" di SO POS (`/pos/produk/stock-opname`).** Kasir bisa memilih satu kategori lalu menghitung seluruh produk aktif di dalamnya.
  - Endpoint baru `GET /api/pos/stock-opname/categories` — daftar kategori yang punya produk aktif beserta jumlah produknya.
  - `GET /api/pos/stock-opname/count-candidates` mendukung `method=BY_CATEGORY&categoryId=N` (produk aktif kategori tersebut, urut nama, tetap blind — tanpa stok).
  - Alur di tahap Hitung: pilih kategori (dengan jumlah produk) → daftar produk kategori tampil sebagai kandidat dengan indikator belum/sudah dihitung yang sama seperti metode lain, plus chip kategori aktif dengan tombol `Ganti`.
  - Nilai `method` baru `BY_CATEGORY` diterima di `POST /api/pos/stock-opnames` (kolom DB sudah varchar, tanpa migrasi).

## [1.82.0] - 2026-07-17

### Added
- **Indikator produk belum dihitung di SO POS (`/pos/produk/stock-opname`).**
  - Endpoint baru `GET /api/pos/stock-opnames/[id]/progress` mengembalikan daftar `countedProductIds` (produk yang sudah tersimpan di SO tersebut) dan `totalActiveProducts`.
  - Banner SO Besar kini menampilkan progres: "Sudah dihitung X dari Y produk aktif · Z belum dihitung" (di-refresh setiap kali hitungan berhasil disimpan).
  - Setiap kandidat produk di tahap Hitung diberi label status: `belum dihitung` (kuning), `sudah dihitung di SO ini` (hijau, khusus SO Besar — tetap bisa dipilih untuk hitung ulang), atau `sudah ditambahkan`.
  - Metode Produk Laris / Terjual Hari Ini menampilkan ringkasan "N produk belum dihitung dari M produk".

### Changed
- **Review SO POS kini sepenuhnya buta (anti manipulasi karyawan).** Tahap review tidak lagi menampilkan qty sistem, selisih plus/minus, maupun nilai rupiah selisih — hanya daftar hitungan fisik yang akan diajukan. Selisih tetap dihitung server saat submit (dengan snapshot stok) dan hanya terlihat oleh admin di halaman persetujuan (`/inventory/stock-opname`).

### Removed
- **Field "Alasan selisih" di SO POS dihapus** (tidak relevan karena kasir tidak lagi melihat selisih). Validasi server "alasan wajib bila ada selisih" ikut dihapus; kolom `varianceReason` disimpan `null` dan admin melihat `-` pada kolom Alasan saat approval.
- **Endpoint `POST /api/pos/stock-opname/preview` dihapus** beserta `computeVariance` di service — endpoint ini membocorkan selisih ke kasir sebelum submit sehingga bisa dipakai mengintip stok sistem lewat API.

## [1.81.2] - 2026-07-17

### Changed
- **Hutang Antar Cabang (`/purchase-orders/internal/payables`) ikut dimigrasi ke `DataTable`.** Form catat bayar dan konfirmasi hapus hutang yang sebelumnya berupa baris expandable (`<tr>` tambahan selebar tabel) dipindahkan ke dalam kolom aksi — muncul sebagai panel kompak di sel aksi saat tombol `Catat Bayar` / `Hapus Hutang` diklik. Logika pembayaran, penghapusan, tab filter status, dan kartu ringkasan tidak berubah.

## [1.81.1] - 2026-07-17

### Changed
- **Migrasi 4 tabel list ke komponen `DataTable` bersama:** Riwayat Shift (`/shift-history`), Arus Kas (`/cash-flow`), Persetujuan Stock Opname (`/inventory/stock-opname`), dan Laporan Piutang (`/reports/receivables`). Semua state domain (filter, modal detail, aksi approve/reject/bayar) tidak berubah — hanya presentasi tabel yang dipindahkan, sehingga keempat halaman kini mendapat paginasi seragam dan ringkasan "Menampilkan X-Y dari Z data".
  - Catatan `Menampilkan X dari Y shift` di bawah tabel Riwayat Shift dihapus karena digantikan ringkasan paginasi bawaan (API mengembalikan `total` = jumlah baris terkirim).
  - Tabel yang sengaja TIDAK dimigrasi: matriks Role & Permission (baris grup + kolom dinamis), Hutang Antar Cabang (baris form expandable), daftar Transaksi & Harga (paginasi server-side), 4 laporan dengan baris total `tfoot`, serta seluruh tabel print/form/detail-item.

### Added
- **Halaman Role & Permission di Pengaturan (`/settings/roles`).** Matriks role–permission yang sebelumnya hanya bisa diubah lewat seed script (`db:seed-permissions`, tambah-saja) kini bisa dikelola dari backoffice: tabel centang permission (baris, dikelompokkan per area — Master Data, Inventori, Pembelian & Transfer, Transaksi & Keuangan, Sistem) × role (kolom, dengan jumlah user aktif per role).
  - Endpoint baru `PUT /api/bo/settings/roles/[id]/permissions` (gate `user.manage`) mengganti seluruh set permission sebuah role dalam satu transaksi.
  - **Guardrail anti self-lockout:** role `OWNER` terkunci (selalu punya semua permission) dan editor tidak bisa mengubah permission role-nya sendiri — keduanya ditolak di API (403) dan tampil sebagai kolom terkunci di UI.
  - Halaman & menu sidebar (`Pengaturan → Role & Permission`) hanya untuk pemilik `user.manage` (OWNER).
  - Banner pengingat: perubahan baru berlaku setelah user yang bersangkutan login ulang, karena daftar permission dibekukan ke dalam sesi (JWT) saat login.

## [1.80.0] - 2026-07-16

### Changed
- **Merge `main` → `feat/customer-order-portal`: Customer Order Portal (Inisiatif #3) digabung dengan main.** Commit duplikat surat jalan dot-matrix di branch digantikan versi main yang lebih baru (sudah termasuk revisi nota 1.75.1); fitur C5 (konversi Order Masuk → bulk sale) dipertahankan utuh. Migrasi `0006_stock_opname_draft_status` di-renumber lagi menjadi `0008` mengikuti urutan kronologis produksi (`0006_salty_wolf_cub` & `0007_fine_nitro` milik portal sudah terpasang lebih dulu di DB produksi); tidak ada migrasi yang berjalan ulang atau ter-skip. Entri CHANGELOG duplikat `1.75.0` milik branch dihapus (isinya identik dengan `1.75.1`).

## [1.79.0] - 2026-07-16

### Changed
- **Merge `main` → `feat/rbac-permission-plumbing`: RBAC Inisiatif #2 digabung dengan hardening Stock Opname.** Semua route SO hasil hardening (status DRAFT, race snapshot, modal review, GM approve) kini memakai otorisasi permission-level (`requirePermission` + `branchScope`) menggantikan cek role hardcoded; perilaku fungsional tidak berubah. Endpoint baru `GET /api/bo/stock-opnames/[id]` (modal review) ikut dimigrasikan ke `stock_opname.read` + `branchScope` (paritas persis dengan role lama OWNER/GM/MANAGER). Migrasi `0005_stock_opname_draft_status` di-renumber menjadi `0006` (tabrakan nomor dengan `0005_curvy_ikaris`); keduanya sudah diverifikasi terpasang di DB produksi sehingga tidak ada migrasi yang berjalan ulang atau ter-skip.

## [1.78.3] - 2026-07-16

### Added
- **Modal review detail di persetujuan Stock Opname backoffice.** Approver sebelumnya hanya melihat header ringkas (nomor, cabang, petugas, jumlah item) lalu langsung diberi tombol `Setujui`, tanpa cara meninjau isi SO terlebih dahulu. Sekarang tiap baris SO punya tombol **Review** yang membuka modal detail dengan ringkasan header (`notes`, status, waktu buat, jumlah item) dan tabel item (`produk`, `UOM`, `systemQty`, `physicalQty`, `varianceQty`, `varianceCostValue`, `varianceReason`) sebelum keputusan diambil.
  - `GET /api/bo/stock-opnames/[id]` (baru) mengembalikan detail satu SO untuk role `OWNER`, `GM`, dan `MANAGER`; manager tetap dibatasi ke cabangnya sendiri.
  - Untuk SO `PENDING`, tombol **Setujui** juga tersedia di footer modal agar approver bisa review lalu approve dari konteks yang sama. SO `DRAFT` tetap bisa direview, tetapi tidak bisa disetujui.
  - Modal memakai **lazy fetch** saat dibuka, lengkap dengan state loading, error, retry, dan pesan kosong bila SO belum memiliki item.

## [1.78.2] - 2026-07-16

### Fixed
- **Review stock opname di POS bisa salah menganggap snapshot gagal padahal request-nya belum sempat jalan.** Snapshot stok dihitung dengan debounce 600ms tiap qty/UOM berubah, tetapi state klien baru menandai `snapshotPending` saat request benar-benar mulai. Kalau kasir menekan Review terlalu cepat di jendela itu, UI masuk ke pesan palsu "gagal dibekukan, ketik ulang jumlahnya" padahal yang benar hanyalah "masih menunggu snapshot". Sekarang perubahan qty/UOM langsung mengosongkan token lama **dan** menandai item sebagai pending sebelum debounce berjalan, sehingga Review konsisten menahan user sampai snapshot terbaru siap.
- **Response snapshot lama bisa menimpa snapshot terbaru untuk produk yang sama.** Saat kasir mengubah jumlah beberapa kali berurutan, beberapa request snapshot dapat pulang tidak berurutan; implementasi lama hanya mencocokkan `productId + uomId`, jadi response lama masih bisa overwrite token yang lebih baru. Ditambahkan `snapshotVersion` per baris hitung dan response hanya diterima bila versinya masih yang terbaru. Kegagalan request lama juga diabaikan agar tidak mematikan status pending milik request yang lebih baru.

## [1.78.1] - 2026-07-16

### Fixed
- **Mutasi produk yang sudah dihapus hilang senyap dari Mutasi Stok.** Buku besar mem-`JOIN` (INNER) ke `products`, padahal `transaction_items.product_id` ber-`onDelete: 'set null'` — produk boleh dihapus dan baris itu justru menyimpan snapshot `product_name`/`product_sku` persis untuk kasus ini, tapi snapshot-nya tidak dipakai. Akibatnya penjualan produk terhapus lenyap dari riwayat meski stoknya benar-benar terpotong. Terverifikasi di produksi: **232 item terdampak (332 qty), dan 232-nya punya snapshot nama** — jadi perbaikan ini memulihkan seluruhnya. Kini `LEFT JOIN` + `COALESCE(p.name, sm.product_name_snapshot, 'Produk Dihapus')`.
  - Pencarian produk ikut diperbaiki lewat `productSearchFilter()` di service (bukan dirakit pemanggil), supaya produk terhapus tetap bisa dicari lewat snapshot-nya — sebelumnya filter hanya melihat `p.name`/`p.sku` sehingga mutasi itu mustahil ditemukan.

## [1.78.0] - 2026-07-16

### Fixed
- **Migrasi backfill DRAFT (1.77.0) tidak akan pernah jalan — salah folder.** File ditaruh di `packages/db/legacy-migrations/`, yang sejak baseline 2026-07-03 hanyalah **arsip historis di luar `out` dir drizzle-kit** (lihat README folder itu); `pnpm db:migrate` membaca `packages/db/src/migrations/` sesuai `drizzle.config.ts`. Dipindahkan ke `src/migrations/0005_stock_opname_draft_status.sql` + entri `meta/_journal.json`, lalu diterapkan ke produksi (tercatat di `drizzle.__drizzle_migrations`). **Nol baris terpengaruh** — tidak ada SO Besar `PENDING` tanpa item di produksi; migrasi tetap dipertahankan agar environment lain konsisten.
- **Void penjualan tampil menambah stok di Mutasi Stok, penjualan aslinya hilang.** Buku besar memancarkan **satu** baris per item penjualan dan membalik tandanya saat transaksi `VOIDED` (`CASE WHEN t.status = 'VOIDED' THEN ti.qty ELSE -ti.qty END`). Akibatnya void bersih `+qty` — seolah barang masuk tanpa pernah keluar — dan penjualan yang di-void lenyap dari riwayat. Sekarang void menghasilkan **dua** baris: `SALE_OUT` (`−qty`, jam penjualan) dan `SALE_VOID` (`+qty`, jam void), sehingga totalnya nol dan kedua peristiwa terlihat pada jamnya masing-masing.
  - Baris `SALE_VOID` memakai **jam void** (`audit_logs.created_at`, fallback `transactions.updated_at`) dan **pelaku void** (`audit_logs.user_id`, fallback kasir) — sebelumnya keduanya ikut nilai penjualan asli, sehingga void yang disetujui Owner tercatat atas nama kasir yang menjual. Join audit memakai `DISTINCT ON (record_id)` agar transaksi dengan >1 audit log void tidak menggandakan baris mutasi.
- **Barang rusak/expired/hilang tidak muncul sama sekali di Mutasi Stok.** `POST /api/pos/damaged-goods` memotong stok lewat `StockService.deductStock`, tapi `damaged_goods` tidak pernah ikut dalam union buku besar — stok berkurang tanpa jejak. Ditambahkan jenis mutasi **`DAMAGED_OUT`** (`−qty`, jam `reported_at`, keterangan berisi alasan + catatan, nilai dari `cost_price`/`loss_value`), lengkap dengan filter "Barang Rusak" dan badge di UI.
- **Penjualan berstatus `PENDING_VOID` hilang dari Mutasi Stok.** Union hanya menyertakan `COMPLETED` dan `VOIDED`, padahal pengajuan void baru mengubah status — stoknya **masih terpotong** dan baru dikembalikan bila disetujui. Selama menunggu keputusan, penjualan itu raib dari riwayat meski barangnya sudah keluar. `PENDING_VOID` kini ikut sebagai `SALE_OUT`.
- **GM terkunci ke satu cabang di Mutasi Stok.** Pengecekan peran global memakai `role === 'OWNER'`, sehingga GM tidak bisa melihat lintas cabang maupun memakai filter cabang — menyimpang dari `GLOBAL_ROLES = ['OWNER', 'GM']` yang dipakai halaman lain (lihat keputusan GM 2026-07-16 pada backlog RBAC). Kini konsisten di halaman & endpoint.
- **Transfer masuk antar cabang memakai jam perkiraan.** `TRANSFER_IN` memakai `ibt.updated_at` (ikut berubah tiap IBT disentuh) padahal `inter_branch_transfers.received_at` tersedia; kini `COALESCE(ibt.received_at, ibt.updated_at)` dan pelakunya mendahulukan `received_by_id`. `TRANSFER_OUT` **masih perkiraan** — tidak ada kolom `shipped_at`; tercatat sebagai sisa SO13 di backlog.

### Changed
- **Buku besar mutasi stok jadi satu sumber tunggal** (`lib/services/stock-ledger.ts`). Union ~100 baris SQL sebelumnya **disalin utuh** di `app/(dashboard)/inventory/stock-logs/page.tsx` (render awal) dan `app/api/bo/inventory/stock-logs/route.ts` (filter) — dua salinan yang dijamin menyimpang begitu salah satu diperbaiki, persis pola yang sudah menggigit di `add-items` (SO7). Keduanya kini memanggil `fetchStockLedger(filters)`; route menyusut 313 → 82 baris, halaman 159 → 68 baris. Tipe `StockLogEntry` pindah ke service (masih di-re-export dari route agar impor lama tetap jalan).

## [1.77.0] - 2026-07-16

### Added
- **Status `DRAFT` untuk stock opname yang masih dihitung di POS.** SO Besar dibuat dari backoffice tanpa item, lalu kasir mengisinya lewat POS — tapi statusnya langsung `PENDING`, sehingga nangkring di daftar persetujuan tertulis "0 item" dan pasti gagal bila ditekan Setujui (`SO_HAS_NO_ITEMS`). Approver tidak bisa membedakan "belum dihitung" dari "siap disetujui". Alur sekarang: **DRAFT** (dibuat, kasir menghitung) → **PENDING** (hitungan masuk, menunggu persetujuan) → APPROVED/REJECTED. SO Harian tetap langsung `PENDING` karena dibuat berikut itemnya.
  - `POST /api/bo/stock-opnames` membuat SO sebagai `DRAFT`; `PATCH /api/pos/stock-opnames/[id]/add-items` menaikkannya ke `PENDING` begitu hitungan pertama masuk.
  - **Submit bertahap tetap didukung** — `add-items` menerima `DRAFT` maupun `PENDING`, dan `active-full` mengembalikan keduanya, karena SO Besar lazim dihitung & disubmit per batch selama berjam-jam. Yang berubah hanya: SO yang belum dihitung tidak lagi muncul sebagai "siap disetujui".
  - Approve pada SO `DRAFT` ditolak **400** dengan "masih dihitung di POS, belum bisa disetujui" — bukan pesan menyesatkan "sudah diproses".
  - **SO `DRAFT` tetap tampil di daftar** dengan badge *Dihitung* dan hanya tombol **Batalkan** (tanpa Setujui). Kalau disembunyikan, SO Besar yang salah dibuat jadi tak terlihat sekaligus tak bisa dibatalkan, padahal ia memblokir pembuatan SO baru di cabang itu — `reject` karenanya juga menerima `DRAFT` sebagai jalan pembatalan.
  - Cek "SO aktif" saat membuat SO baru kini mencakup `DRAFT` + `PENDING` (sebelumnya `PENDING` saja).
  - `packages/db/legacy-migrations/20260716000000_stock_opname_draft_status.sql` — backfill SO Besar lama yang `PENDING` tanpa item satu pun → `DRAFT`. Tidak ada DDL: kolom `status` sudah `varchar(20)`.

## [1.76.1] - 2026-07-16

### Fixed
- **GM tidak bisa menyetujui stock opname, padahal boleh membuatnya.** Peran GM diperlakukan berbeda di lima tempat yang saling bertabrakan: `POST /api/bo/stock-opnames` mengizinkan GM, tapi halaman `/new` menendang GM keluar, `approve`/`reject` menolak dengan 403, dan `pending` memperlakukan GM sebagai non-privileged (hanya melihat cabang sendiri). Menyimpang juga dari konvensi CLAUDE.md (`ALLOWED_MUTATE_ROLES = ['OWNER','GM']`). Kini konsisten: **GM boleh membuat, menyetujui, dan menolak SO lintas cabang**, sejajar OWNER; MANAGER tetap terkunci ke cabangnya sendiri.
  - `app/api/bo/stock-opnames/[id]/approve/route.ts`, `.../reject/route.ts` — `ALLOWED_MUTATE_ROLES` + pesan 403.
  - `app/(dashboard)/inventory/stock-opname/new/page.tsx` — `INITIATOR_ROLES`, disamakan dengan API pembuat SO.
  - `app/api/bo/stock-opnames/pending/route.ts` — daftar role terpisah yang belum sejalan, ikut disamakan.

## [1.76.0] - 2026-07-16

### Fixed
- **Stock opname memunculkan selisih hantu karena toko tetap berjualan saat SO berjalan.** `systemQty` dihitung saat **submit**, bukan saat kasir **menghitung** — padahal keduanya bisa berjarak berjam-jam untuk SO Besar. Urutan yang merusak: kasir hitung rak (100) → customer beli 5 (stok sistem jadi 95, rak jadi 95) → kasir submit fisik 100 → server baca systemQty 95 → selisih tercatat **+5** → approve menambah stok jadi 100, padahal rak isi 95. Errornya selalu memihak kelebihan stok dan membesar seiring lamanya jeda hitung→submit.
  - `lib/so-count-snapshot.ts` (baru) — snapshot `systemQty` yang **dibaca, distempel waktu, dan ditandatangani server**, lalu dikirim balik klien saat submit. Angka stok tidak pernah bersumber dari klien dan tidak bisa dipalsukan. Ditandatangani dengan **kunci turunan** dari `JWT_SECRET` (bukan `JWT_SECRET` langsung) karena `verifyAccessToken` menerima JWT apa pun bertanda tangan `JWT_SECRET` dan meng-cast-nya jadi `JWTPayload` tanpa cek bentuk — kunci terpisah membuat token snapshot mustahil dipakai sebagai access token. Token diikat ke cabang+produk+UOM (tidak bisa dipakai ulang lintas produk) dan kedaluwarsa dalam 24 jam.
  - `app/api/pos/stock-opname/count-snapshot/route.ts` (baru) — POS memanggilnya tepat setelah kasir mengisi jumlah fisik sebuah produk, sehingga jendela error menyusut dari berjam-jam jadi hitungan detik.
  - `app/pos/(authenticated)/produk/stock-opname/_components/stock-opname-client.tsx` — ambil snapshot (debounce 600ms) tiap jumlah fisik atau UOM berubah; Review diblokir bila ada baris yang snapshot-nya belum siap atau gagal, agar tidak diam-diam kembali ke perilaku lama.
  - Selisih tetap diterapkan sebagai **delta** saat approve (tidak diubah) — penjualan **setelah** submit memang sudah aman dengan sendirinya.
- **Angka selisih di layar Review bisa berbeda dari yang tersimpan.** `/api/pos/stock-opname/preview` dan submit menghitung `systemQty` masing-masing, jadi penjualan di antara dua langkah membuat kasir menyetujui angka yang bukan angka final. Keduanya kini memakai snapshot yang sama.

### Changed
- **Item stock opname dari POS kini wajib menyertakan `snapshotToken`** (`/api/pos/stock-opname/preview`, `POST /api/pos/stock-opnames`, `PATCH /api/pos/stock-opnames/[id]/add-items`). Item tanpa token, atau dengan token kedaluwarsa/tak cocok, ditolak **400** dengan pesan minta hitung ulang — bukan diam-diam jatuh ke stok saat ini. Hanya Web POS yang memanggil endpoint ini (POS Electron tidak), jadi tidak ada konsumen lain yang terdampak.
- `add-items` tidak lagi menyalin sendiri logika perhitungan selisih; seluruh jalur SO (preview, submit harian, add-items) kini memakai `computeItemVariance` yang sama, sehingga tidak mungkin lagi berbeda hasil antar-endpoint. `lib/services/stock-opname.ts` mendapat `readSystemQty()` dan opsi `systemQtyOverride`.

## [1.75.3] - 2026-07-16

### Fixed
- **Halaman Stock Opname bocor ke semua role dan semua cabang.** `/inventory/stock-opname` hanya mengecek login, dan filter cabang cuma dipasang untuk `MANAGER` — akibatnya KASIR/GUDANG/FINANCE bisa membuka halaman persetujuan dan melihat SO pending **seluruh cabang**, lengkap dengan tombol Setujui/Tolak yang selalu ditolak API. Melengkapi hardening stock opname 2026-06-11 yang menutup sisi API tapi melewatkan halamannya.
  - `app/(dashboard)/inventory/stock-opname/page.tsx` — guard `VIEW_ROLES` (`OWNER`/`GM`/`MANAGER`) dengan panel "Akses Ditolak" (pola sama seperti Persetujuan Void); filter cabang dibalik jadi berlaku untuk **semua** role kecuali `PRIVILEGED_ROLES` (`OWNER`/`GM`), bukan hanya `MANAGER`.
  - `app/(dashboard)/_components/sidebar.tsx` — entri "Stock Opname" diberi `roles` agar tidak muncul untuk role yang halamannya menolak.
- **Approve stock opname gagal dengan 500 tanpa penjelasan saat stok kurang.** Karena toko tetap melayani penjualan selama SO berjalan, stok bisa berkurang antara SO disubmit dan disetujui; `StockService.deductStock` lalu melempar error yang tidak dipetakan sehingga approver hanya melihat "Terjadi kesalahan" tanpa tahu produk mana pemicunya, dan SO tersangkut `PENDING`.
  - `lib/services/stock-service.ts` — `deductStock` kini melempar `InsufficientStockError` bertipe (membawa `productId` & `shortfallQty` dari `fifoDeduct`) alih-alih `Error` generik. `message` dipertahankan identik sehingga pemanggil lama tidak berubah perilaku.
  - `app/api/bo/stock-opnames/[id]/approve/route.ts` — kegagalan penyesuaian dibungkus per item; stok kurang → **422** menyebut nama produk + jumlah butuh/tersedia + saran hitung ulang. Kegagalan lain tetap 500 aman, dengan nama produk dicatat di log server. Approve tetap all-or-nothing (tidak ada mutasi separuh jalan).
- **`completedAt` tidak pernah terisi** saat stock opname disetujui, padahal kolomnya ada di schema (`app/api/bo/stock-opnames/[id]/approve/route.ts`).
- **Banner sukses "SO Besar berhasil dibuat" tidak pernah muncul.** `searchParams` di halaman stock opname belum di-`await` (breaking change Next.js 15) — satu-satunya halaman di repo yang masih sinkron.

### Added
- Test untuk `PATCH /api/bo/stock-opnames/[id]/approve` (sebelumnya tanpa test): jalur sukses + `completedAt`, 422 stok kurang, 500 aman tanpa bocor, dan item tanpa selisih dilewati. Plus test `InsufficientStockError` di `lib/services/stock-service.test.ts`.
- `docs/superpowers/backlog/2026-07-16-stock-opname-concurrent-sales-hardening.md` — backlog 12 item hasil audit halaman stock opname. Sisa yang belum dikerjakan, terutama **race penjualan saat SO berjalan**: `systemQty` dihitung saat submit, bukan saat menghitung, sehingga penjualan di sela hitung→submit memunculkan selisih hantu.

## [1.75.2] - 2026-07-13

### Fixed
- **Nota dot-matrix terpotong di sisi kanan pada printer narrow 80 kolom.** Setelah uji cetak, kedua versi nota kepotong kanan: versi + harga memakai 132 kolom yang mengandalkan mode **condensed** (ternyata diabaikan/di-cancel printer sehingga jadi 10 cpi ~13 inci → jauh melebihi kertas), dan versi tanpa harga pas 80 kolom (di tepi banget). Perbaikan di `buildDeliveryNoteEscp` (`lib/qz-print.ts`):
  - **Buang ketergantungan condensed** sepenuhnya. Init ESC/P kini eksplisit set **10 cpi (pica, `ESC P`)** + cancel condensed (`DC2`) agar tak bergantung default printer.
  - **Lebar total dijaga 76 kolom** untuk kedua versi (muat aman di printer 80 kolom, 10 cpi). Versi + harga memakai kolom ringkas: No(3) · Nama(32) · UOM(5) · Qty(6) · Harga(12) · Subtotal(13). Versi tanpa harga: No(3) · Nama(56) · UOM(6) · Qty(8).

## [1.75.1] - 2026-07-13

### Changed
- **Nota Surat Jalan/penjualan dot-matrix disesuaikan setelah uji cetak pertama.** Berlaku untuk jalur QZ Tray (ESC/P) maupun fallback cetak browser:
  - Judul dokumen diganti dari "SURAT JALAN" → **"NOTA PENJUALAN"**.
  - Label toko di header **di-hardcode "HAMMIELION"** (bukan lagi nama cabang).
  - **Kolom "Kode" produk dihilangkan** dari tabel item (lebar kolom Nama Produk diperbesar mengisi ruang kosong: 60 kolom versi tanpa harga, 80 kolom versi + harga condensed).
  - **Nama staf/kasir dicantumkan** di header nota (`staffName`, diambil dari `cashierName` transaksi). `DeliveryNoteData` & `BulkSaleDeliveryNotePrint` diberi prop `staffName` opsional.

### Added
- **Cetak Surat Jalan raw ESC/P ke dot-matrix via QZ Tray (mode teks, bukan grafis).** Menghilangkan kendala cetak dot-matrix lewat browser (lambat, mode raster, rawan meleset di continuous form). Tombol "Cetak Surat Jalan" (di detail transaksi & form bulk sale) kini mengirim dokumen sebagai teks ESC/P langsung ke printer via QZ Tray — cepat, presisi ke grid karakter, mendukung rangkap karbon. Bila QZ Tray tak terpasang/aktif, otomatis **fallback** ke cetak browser (layout HTML dot-matrix) sehingga cetak tetap jalan.
  - `apps/backoffice/public/qz-tray.js` — pustaka QZ Tray v2.2.6 (vendored, di-load sebagai `<script>` global `window.qz`; sengaja bukan lewat bundler karena ada cabang Node `require('path')` yang menyandung Turbopack).
  - `apps/backoffice/lib/qz-print.ts` — `buildDeliveryNoteEscp()` (generator ESC/P 80 kolom; versi + harga pakai condensed ~132 kolom + baris TOTAL) & `printDeliveryNoteViaQz()` (loader + koneksi + raw print, printer dari `localStorage.sj_printer_name` atau default QZ, encoding CP437).
  - Setup 1 PC pencetak: `docs/work/specs/2026-07-10-surat-jalan-qz-tray-dotmatrix.md` (install QZ Tray, set form 9.5"×11", printer default, allow prompt).

## [1.74.0] - 2026-07-10

### Changed
- **Surat Jalan diadaptasi untuk printer dot-matrix continuous form (9.5" × 11", 80 kolom).** Desain lama (A4, border penuh, background abu, watermark VOID merah semi-transparan) rusak di printer impact: A4 bikin form-feed/perforasi meleset, warna/shading tak tercetak (monokrom), watermark alfa bisa tercetak hitam menimpa teks. Sekarang layout monospace, `@page` 241mm×279mm, tanpa warna/background/watermark grafis, border horizontal minimal. Penanda VOID jadi banner teks hitam "*** BATAL / VOID ***".

### Added
- **Opsi cetak Surat Jalan dengan / tanpa harga.** Checkbox "Sertakan harga" di modal detail transaksi **dan** di form bulk sale (cetak-segera setelah simpan) — default tanpa harga, sesuai lazimnya SJ ke sopir. Saat aktif, surat jalan menampilkan kolom Harga & Subtotal per item + baris TOTAL. `BulkSaleDeliveryNotePrint` diberi prop `withPrice` + `grandTotal`; `DeliveryNoteItem` diperluas `unitPrice`/`subtotal` opsional (detail API sudah menyediakan `unitPrice`/`totalPrice` per item, form memakai data baris bulk sale).

## [1.73.1] - 2026-07-10

### Added
- **Watermark VOID pada Surat Jalan transaksi yang dibatalkan.** Surat jalan untuk transaksi berstatus `VOIDED` kini dicetak dengan watermark diagonal besar "VOID" (merah, semi-transparan, print-color-adjust exact) menutupi halaman + badge header "*** BATAL / VOID ***", agar dokumen batal tak terpakai sebagai surat jalan sah. `BulkSaleDeliveryNotePrint` diberi prop `isVoided`; modal detail meneruskan `detail.status === 'VOIDED'`. Konsisten dengan penanda VOID pada struk (`ReceiptPrint`).

## [1.73.0] - 2026-07-10

### Added
- **Cetak ulang Surat Jalan dari detail transaksi (khusus BULK).** Sebelumnya surat jalan hanya bisa dicetak sekali dari form bulk sale (state in-memory, hilang begitu pindah halaman) — tak ada cara cetak ulang. Sekarang tombol "📦 Cetak Surat Jalan" muncul di modal detail transaksi untuk transaksi `saleType === 'BULK'`, memakai data persisted dari DB sehingga bisa dicetak ulang kapan pun (kertas nyangkut, rangkap sopir, dsb). Tombol di form bulk sale tetap ada sebagai cetak-segera.
  - `bulk-sale-delivery-note-print.tsx`: tipe prop `items` dipersempit jadi `DeliveryNoteItem` (hanya field tercetak) agar reusable dari detail transaksi; `BulkSaleRow` tetap kompatibel (superset).
  - `api/bo/transactions/[trxNumber]/detail`: response ditambah `saleType` (untuk gating tombol) & `productSku` per item (kolom "Kode" surat jalan, `COALESCE(productSku snapshot, products.sku)`).
  - `transaction-detail-modal.tsx`: state `printMode` ('receipt' | 'delivery-note' | null) memastikan hanya satu komponen cetak ter-mount saat `window.print()` — mencegah konflik CSS `body * { hidden }` yang bisa membuat cetak struk ikut memunculkan surat jalan.

## [1.72.2] - 2026-07-10

### Changed
- **Bulk sale: hardening race konversi-dobel (order & Internal PO) — anti double-potong stok.** Pre-check `convertedTransactionId` di `bulk-sales/route.ts` dilakukan di luar transaksi DB, jadi bila dua konfirmasi sumber yang sama masuk benar-benar bersamaan, sebelumnya transaksi bulk sale kedua tetap ter-commit (stok terpotong dua kali) meski hanya satu yang tertaut. Sekarang `TransactionService.createTransaction` memindahkan keputusan final ke dalam transaksi: UPDATE penautan `customer_orders`/`interBranchTransfers` mengembalikan baris, dan bila 0 baris tertaut (sumber sudah dikonversi transaksi lain) service melempar `SOURCE_ORDER_ALREADY_CONVERTED`/`SOURCE_IBT_ALREADY_CONVERTED` → seluruh bulk sale di-rollback. Route memetakan error ini ke **409** (bukan 500). Menutup celah balapan tanpa mengubah alur normal.

### Fixed
- **Bulk sale: test route `sourceOrderId` tidak sinkron sejak C5.** `route.test.ts` (assert exact-match argumen `createTransaction`) belum diperbarui saat C5 menambahkan `sourceOrderId` ke payload route, sehingga 1 test gagal (terlewat karena e2e/test C5 diskip). Ekspektasi test disesuaikan + ditambah test untuk mapping 409 race dan jalur konversi order di service.

## [1.72.1] - 2026-07-10

### Fixed
- **Bulk sale: banner prefill Order Portal tidak ikut ter-reset saat ganti cabang.** `resetBranchScopedState()` (dipicu OWNER/GM saat mengganti cabang transaksi) sudah me-reset `sourceIbt` tapi lupa `sourceOrder` (kelolosan saat C5 menambah jalur prefill `fromOrder`). Akibatnya setelah prefill dari Order Portal lalu ganti cabang, baris dikosongkan tapi banner "Dari Order Portal" tetap tampil & `sourceOrderId` tertinggal di state — submit berikutnya ditolak server (400, cabang tak cocok dengan order). Sekarang `sourceOrder` ikut di-reset.

## [1.72.0] - 2026-07-10

### Added
- **Deployment pipeline `apps/order-web` (Inisiatif #3 — C6, sisi repo).** Menyiapkan semua yang bisa dilakukan dari dalam repo untuk deploy Customer Order Portal; sisanya (project Vercel, DNS, GitHub Secrets, docker compose di VPS) adalah langkah manual pemilik akun — didokumentasikan di runbook baru.
  - `apps/order-web/vercel.json` — config build Vercel, mirror `apps/backoffice/vercel.json` (`turbo build --filter=order-web`).
  - `.github/workflows/deploy-order-web.yml` — CI deploy ke Vercel (push `main` yang menyentuh `apps/order-web/**`/`packages/**`), memakai secret `VERCEL_TOKEN_ORDER_WEB` (project Vercel terpisah dari backoffice).
  - `infra/waha/docker-compose.yml` + `.env.example` — Docker Compose WAHA (WhatsApp HTTP API) self-host untuk OTP produksi, siap `docker compose up -d` di server manapun.
  - Runbook baru `docs/work/specs/2026-07-10-order-web-deployment-runbook.md`: langkah manual setup project Vercel + domain + env produksi, setup & login sesi WAHA (scan QR nomor toko), serta checklist verifikasi akhir (termasuk uji kirim OTP sungguhan, bukan `console` log).
  - Audit repo mengonfirmasi: **tidak ada Docker/nginx/PM2/VPS config apa pun sebelumnya** — deployment murni Vercel (GitHub Actions → Vercel CLI), jadi setup di atas mengikuti pola yang sama persis dengan `apps/backoffice`.

## [1.71.0] - 2026-07-10

### Added
- **`WahaOtpChannel` — provider OTP produksi final untuk Customer Order Portal (Inisiatif #3).** Keputusan: OTP WhatsApp produksi memakai [WAHA](https://waha.devlike.pro) self-host, bukan Fonnte/Wablas berbayar — hemat biaya SaaS bulanan dengan trade-off tetap menanggung risiko banned nomor (unofficial, sama seperti Fonnte) plus beban ops menjaga instance & sesi WhatsApp tetap login.
  - `packages/shared/src/otp/channel.ts`: tambah `WahaOtpChannel` (implements `OtpChannel`) — `POST {WAHA_BASE_URL}/api/sendText` dengan `chatId`/`text`/`session`, header `X-Api-Key` opsional. `OtpProvider` union & `createOtpChannel` factory di-extend untuk `'waha'`.
  - `apps/order-web/lib/services/otp-service.ts`: wiring env baru (`WAHA_BASE_URL`, `WAHA_API_KEY`, `WAHA_SESSION`) ke factory, aktif via `OTP_PROVIDER=waha`.
  - Env baru terdaftar di `turbo.json` globalEnv & didokumentasikan di plan §5/§9 dan backlog C6 (setup instance WAHA jadi bagian scope deployment).
  - Dev tetap pakai `OTP_PROVIDER=console` (tidak ada perubahan alur dev).

## [1.70.0] - 2026-07-10

### Added
- **Backoffice "Order Masuk" — review & konversi order Customer Order Portal (Inisiatif #3 — C5).** Staff/owner sekarang bisa memproses order PENDING dari `apps/order-web` langsung dari backoffice, reuse maksimal pipeline bulk sale yang sudah ada.
  - **Halaman baru `/orders`** (list, tab status Menunggu/Dikonfirmasi/Ditolak/Dibatalkan, badge jumlah PENDING) dan `/orders/[id]` (detail item, catatan customer, total estimasi) — akses `OWNER`/`GM`/`MANAGER`, scoped per cabang untuk role non-global.
  - **Konfirmasi → bulk sale**: tombol "Proses via Bulk Sale" membuka `/transactions/bulk-sale?fromOrder=<id>` — halaman bulk sale yang sudah ada di-extend (mirip prefill `fromIbt` untuk Internal PO) untuk memuat ulang harga real-time, customer, dan item order sebagai baris yang **bisa diedit** (harga/qty) sebelum staff simpan; guard tier harga & role yang sudah ada di `bulk-sales/route.ts` otomatis berlaku.
  - **Guard anti-konversi-dobel**: `sourceOrderId` (analog `sourceIbtId`) ditambahkan ke skema validasi `bulk-sales/route.ts` — menolak order yang sudah `CONFIRMED`/`REJECTED`/`CANCELLED` atau sudah bertaut ke transaksi lain (409), serta memastikan cabang transaksi sama dengan cabang order. `TransactionService.createTransaction` di-extend untuk menautkan `customer_orders` (set `status=CONFIRMED`, `convertedTransactionId`, `processedById`, `processedAt`) dalam transaksi DB yang sama dengan pembuatan bulk sale — atomik, hanya menautkan order yang masih PENDING.
  - **Tolak order**: `POST /api/bo/customer-orders/[id]/reject` (alasan wajib, tampil ke customer di portal) — guard hanya bisa menolak order berstatus PENDING (409 bila sudah diproses).
  - **Route baru**: `GET /api/bo/customer-orders/[id]` (detail + item, dipakai halaman detail & prefill bulk sale), `POST /api/bo/customer-orders/[id]/reject`.
  - Nav sidebar dapat item "Order Masuk" (grup Transaksi, role `OWNER`/`GM`/`MANAGER`) dengan badge jumlah order PENDING (`/api/bo/nav-badges`).
  - Order **tidak pernah** memotong stok/membuat transaksi di luar alur konfirmasi eksplisit staff — konsisten dengan prinsip C0-C4 (`apps/order-web` hanya menulis PENDING).

## [1.69.0] - 2026-07-10

### Added
- **Checkout & Riwayat Pesanan Customer Order Portal (Inisiatif #3 — C4).** `apps/order-web` kini bisa mengubah keranjang menjadi order sungguhan, dan customer bisa memantau statusnya.
  - **`POST /api/orders`**: buat `customer_orders` berstatus PENDING dari keranjang server-side. **Harga & subtotal dihitung ulang server-side saat submit** (reuse `getCart` dari `cart-service`, bukan percaya nilai dari client) — produk nonaktif atau tanpa harga di tier/cabang tersebut menolak order (`INVALID_ITEMS`), keranjang kosong ditolak (`EMPTY_CART`), dan **minimum order (`ORDER_MIN_AMOUNT`) divalidasi ulang di server** (guard ganda, tak cukup hanya disable tombol di UI). Sukses: insert `customer_orders` + `customer_order_items` (snapshot nama/uom/harga) dalam satu transaksi DB, lalu keranjang dikosongkan. Order **tidak** memotong stok maupun membuat transaksi apa pun.
  - **`GET /api/orders`**: riwayat order milik customer (nomor, status, total estimasi, jumlah item, alasan tolak). **`GET /api/orders/[id]`**: detail 1 order (item, catatan, total final dari `transactions` bila sudah `CONFIRMED` via `convertedTransactionId`) — scoped ketat ke `customerId` pemilik.
  - **`GET /api/me`**: profil customer terautentikasi (nama, telepon, alamat, tier).
  - **`POST /api/orders/[id]/reorder`** ("Pesan Lagi" — keputusan C-UX): isi ulang keranjang dari item order lama dengan **harga real-time** (reuse `upsertCartItem`), bukan harga snapshot lama.
  - **UI baru**: halaman `/checkout` (ringkasan item, alamat read-only dari `customers.address`, catatan opsional, disclaimer estimasi tegas, layar sukses dengan nomor order), `/pesanan` (daftar riwayat, badge status warna), `/pesanan/[id]` (detail, tombol "Pesan Lagi", indikator "disesuaikan admin" bila total final beda dari estimasi). Header portal dapat ikon baru ke "Pesanan Saya".
  - Diuji end-to-end via customer test sementara (dibuat & dihapus lagi): checkout sukses (order PENDING, keranjang kosong setelahnya), keranjang kosong ditolak, di bawah minimum order ditolak (server-side, bypass client dicoba langsung ke API), riwayat & detail order, akses order milik orang lain (404), akses tanpa sesi (401), reorder mengisi ulang keranjang.

## [1.68.0] - 2026-07-10

### Added
- **Katalog & Keranjang Customer Order Portal (Inisiatif #3 — C3).** `apps/order-web` kini punya halaman belanja mandiri untuk customer, sesuai keputusan sesi UX (C-UX).
  - **`/api/catalog` & `/api/catalog/[id]`**: daftar & detail produk untuk cabang tetap (`ORDER_BRANCH_ID`), hanya expose **1 tier** (`customer.defaultTierType` dari token, tier lain tidak pernah dikirim ke client), stok sebagai status kualitatif (Tersedia/Menipis/Kosong — ambang menipis default <10 satuan dasar). Produk tanpa harga di tier/cabang tersebut otomatis tidak muncul (tak bisa dijual).
  - **Keranjang server-side (bukan localStorage)** — tabel baru `customer_cart_items` (migrasi `0007`, diterapkan ke DB dev), 1 baris per `customerId`+`productId`+`uomId` (upsert via `onConflictDoUpdate`), persisten lintas sesi/device. `POST/GET /api/cart`, `PATCH/DELETE /api/cart/[id]`.
  - **Minimum order berbasis Rupiah**: env `ORDER_MIN_AMOUNT` (0 = tanpa minimum), dihitung server-side dengan `big.js` di setiap response keranjang (`meetsMinimum`); tombol Checkout di UI disabled + banner "tambah belanja Rp X lagi" selama belum tercapai.
  - **UI**: grid katalog 2 kolom (search live-debounced 300ms, filter kategori chip horizontal), bottom-sheet pemilihan UOM+qty per produk (pill selector, stepper maks 9999/baris), halaman `/keranjang` (stepper, subtotal live, banner minimum order, tombol checkout sticky), header dengan badge jumlah item & branding dari `branches.receiptName`.
  - Diuji end-to-end via customer test sementara (dibuat & dihapus lagi): search kosong, filter kategori, tambah/upsert/ubah/hapus item keranjang, gerbang minimum order (di bawah & di atas ambang), akses tanpa sesi (401/redirect `/login`), produk/ID tak valid (404/400).
  - **Catatan lingkungan dev**: `ORDER_BRANCH_ID` lokal dipindah dari `1` (Headquarter — tidak ada `productPrices` sama sekali di DB dev) ke `2` (Gudang — data lengkap RETAIL/RESELLER/GROSIR), sesuai prasyarat data di plan §10.

## [1.67.0] - 2026-07-10

### Added
- **Auth OTP WhatsApp untuk Customer Order Portal (Inisiatif #3 — C2).** `apps/order-web` kini punya login mandiri (belum ada UI katalog — itu C3).
  - **Route baru**: `POST /api/auth/request-otp`, `POST /api/auth/verify-otp` (set cookie `customerToken`), `POST /api/auth/logout`.
  - **`FonnteOtpChannel`** baru di `@petshop/shared` (HTTP POST `api.fonnte.com/send`); `ConsoleOtpChannel` tetap dipakai untuk dev. Factory `createOtpChannel` sekarang terima token via opsi, bukan baca `process.env` langsung (testable).
  - **`otp-service.ts`**: `requestOtp` (cooldown 60 detik/nomor, maks 5 permintaan/jam, hash argon2, TTL `OTP_TTL_SECONDS`) & `verifyOtp` (maks 5 percobaan verifikasi, upsert `customer_auth` saat login sukses).
  - **Whitelist tanpa kebocoran informasi**: `request-otp` selalu balas pesan generik ("Kode OTP dikirim jika nomor terdaftar") baik nomor ter-whitelist (`customers.canOrderOnline=true`) maupun tidak — OTP sungguhan (dan biaya gateway) **hanya** dikeluarkan untuk nomor ter-whitelist, mencegah enumeration sekaligus penyalahgunaan biaya. Penolakan eksplisit ("Nomor belum terdaftar, hubungi admin") baru muncul di `verify-otp`.
  - **`normalizePhoneE164`** baru di `@petshop/shared/utils` (format nomor Indonesia → `+62...`). Prasyarat: `customers.phone` harus tersimpan dalam format E.164 agar login cocok.
  - UI login `/login` jadi fungsional (client component 2 langkah: input HP → input kode OTP).
  - Migrasi `0006` (schema C0) **diterapkan ke DB dev**. Diuji end-to-end via customer test sementara (dibuat & dihapus lagi) — alur sukses, whitelist reject, rate-limit, kode salah, dan logout semua terverifikasi manual.

## [1.66.0] - 2026-07-10

### Added
- **Scaffold `apps/order-web` (Inisiatif #3 — C1).** App Next.js 15 baru & terpisah untuk Customer Order Portal (`order.hammielion.com`), dev port `7070`. Bundle **tidak** membawa kode admin backoffice.
  - Wiring `@petshop/db` & `@petshop/shared` (workspace deps), Tailwind v4 + Lucide, konvensi config sama dengan `apps/backoffice` (tsconfig, eslint, postcss).
  - **JWT customer terpisah**: `lib/customer-auth.ts` (`signCustomerToken`/`verifyCustomerToken`, `jose` HS256, secret `CUSTOMER_JWT_SECRET` — beda dari `JWT_SECRET` staff, exp 7d). Tipe `CustomerJWTPayload` baru di `@petshop/shared`.
  - **Middleware auth**: proteksi semua route kecuali `/login` & `/api/auth/*`; cookie `customerToken` tidak valid/absen → redirect `/login` (halaman) atau 401 (API).
  - Halaman placeholder `/` & `/login`; UI login OTP sungguhan menyusul di C2.
  - Env baru terdaftar di `turbo.json` globalEnv: `CUSTOMER_JWT_SECRET`, `ORDER_BRANCH_ID`, `OTP_PROVIDER`, `OTP_TTL_SECONDS`, `FONNTE_TOKEN`.

## [1.65.0] - 2026-07-10

### Added
- **Fondasi Customer Order Portal (Inisiatif #3 — C0).** Skema & shared untuk portal order self-service customer (`order.hammielion.com`); belum ada UI/API — hanya fondasi DB & abstraksi OTP.
  - **Schema baru** `packages/db/src/schema/customer_portal.ts`: `customer_auth` (kredensial login E.164), `customer_otp_codes` (hash argon2 + TTL + rate-limit), `customer_orders` (order PENDING → CONFIRMED/REJECTED/CANCELLED, `estimatedTotal` indikatif, `convertedTransactionId`, `sourceOrderId` guard konversi), `customer_order_items` (snapshot nama/harga **indikatif** — harga final ditentukan staff saat konfirmasi).
  - **Kolom baru** `customers.defaultTierType` (varchar20 default `RETAIL`) & `customers.canOrderOnline` (bool default false, gate whitelist owner); `products.imageUrl` (varchar500 nullable, foto katalog); `transactions.sourceOrderId` (integer cross-ref ke `customer_orders`, analog `sourceIbtId`, plain integer untuk hindari circular import).
  - **Abstraksi OTP** `packages/shared/src/otp/`: interface `OtpChannel`, `ConsoleOtpChannel` (dev — OTP di-log), factory `createOtpChannel(OTP_PROVIDER)` (provider produksi Fonnte/WA Cloud menyusul di C2).
  - Migrasi `0006_salty_wolf_cub.sql`.

## [1.64.0] - 2026-07-10

### Added
- **Dashboard `/staff`: widget per-peran dengan data nyata (Inisiatif #2 — S8, menutup inisiatif).** Service baru `lib/services/staff-service.ts` — semua query **dibatasi ke cabang user** (`payload.branchId`), **tanpa omzet/laba GLOBAL**:
  - **MANAGER** → status shift cabang hari ini, jumlah transaksi selesai hari ini, omzet hari ini (cabang sendiri, tanpa laba kotor), PO menunggu approval.
  - **GUDANG** → stock opname menunggu, transfer internal berjalan, PO menunggu penerimaan.
  - **FINANCE** → piutang pelanggan belum lunas, hutang internal belum lunas.
  - Kartu widget bisa diklik menuju halaman terkait; kondisi hitung selaras dengan badge navigasi (nav-badges). OWNER/GM tetap melihat `/staff` read-only (banner + arahan ke `/dashboard`). Placeholder statis S7 diganti.

## [1.63.0] - 2026-07-10

### Added
- **Manajemen user: username wajib, kredensial default, & reset (Inisiatif #2 — S6).**
  - Create user (`POST api/bo/settings/users`): `username` **wajib & unik** (huruf/angka/`._-`); `password` & `pin` kini **opsional** — bila dikosongkan diambil dari default `app_settings`. Keduanya di-hash argon2. User baru di-set `must_change_credentials=true` (wajib onboarding). Duplikat username → 409.
  - Edit user (`PATCH api/bo/settings/users/[id]`): `username` bisa diubah (unik, exclude diri sendiri). Aksi baru `resetCredentials: true` → set password & PIN ke default, `must_change_credentials=true`, `credentials_set_at=null` (paksa onboarding ulang).
  - Form user: field **Username** (wajib, create & edit); saat create, **Password/PIN Awal** pre-fill dari default (fetch `/api/bo/settings/security`) & bisa diedit/dikosongkan; saat edit, tombol **Reset kredensial ke default** (dengan konfirmasi). Tabel daftar user kini menampilkan kolom **Username**.

### Changed
- Pesan duplikat pada create/edit user kini menyebut username (`Username sudah digunakan`, dan fallback `Username, email, atau nomor staf sudah digunakan`).

## [1.62.0] - 2026-07-10

### Added
- **Settings › Keamanan: OWNER kelola default kredensial staf (Inisiatif #2 — S5).**
  - Route baru `api/bo/settings/security` (GET/PUT) — baca & ubah `default_password` / `default_pin` di `app_settings`. Guard `requirePermission('user.manage')` (OWNER-only); non-OWNER → 403. PUT validasi (password min 6, PIN 4–6 digit), simpan `updated_by = userId`.
  - Halaman baru `app/(dashboard)/settings/security` — form OWNER ubah default password & PIN, dengan toggle tampil/sembunyi dan peringatan keamanan. Guard halaman via `hasPermission('user.manage')` (non-OWNER lihat pesan akses ditolak).
  - Helper `lib/app-settings.ts`: tambah `setSetting(key, value, updatedBy)` (upsert `onConflictDoUpdate`).
  - Sidebar: tambah menu **Keamanan** (grup Pengaturan, `roles: ['OWNER']`) — melengkapi item tertunda dari S7.

## [1.61.0] - 2026-07-10

### Added
- **First-login onboarding: paksa ganti password + buat PIN (Inisiatif #2 — S4).**
  - Route baru `api/auth/onboarding` (POST, butuh auth): validasi `onboardingSchema`, **tolak bila `newPassword`/`newPin` == default** (dibaca dari `app_settings`), hash argon2 ke `password_hash`/`pin_hash`, set `must_change_credentials=false` + `credentials_set_at=now()`, lalu **re-issue accessToken** (`mustChangeCredentials=false`) agar gerbang langsung terbuka tanpa login ulang.
  - Halaman baru `app/(auth)/onboarding/page.tsx`: form password baru + konfirmasi, PIN baru + konfirmasi (4–6 digit angka); konfirmasi dicek di klien, redirect ke landing per-peran setelah sukses.
  - `middleware.ts`: gerbang first-login berprioritas tertinggi setelah auth — `mustChangeCredentials && path != '/onboarding'` → redirect `/onboarding`. Anti-loop: `/api/auth/*` sudah publik dan `/onboarding` dikecualikan.
  - Helper baru `lib/app-settings.ts` (`getSetting`, `getDefaultCredentials`) — ditarik lebih awal dari S5 karena onboarding perlu membaca default kredensial untuk menolak nilai == default. Ada fallback bila seed terlewat.

## [1.60.0] - 2026-07-10

### Added
- **Login backoffice mode `bo`: email atau username, password atau PIN (Inisiatif #2 — S3).** Route `api/auth/login` kini menangani `mode:'bo'` — resolver `identifier` → `WHERE (email = ? OR username = ?) AND is_active`, **tanpa** `staff_number` (staf POS-only tak bisa masuk BO). Verifikasi argon2 ke `password_hash` **atau** `pin_hash` sesuai `credentialType`. Error generik `"Kredensial salah"` (tak membocorkan apakah identifier valid). JWT kini menyertakan `mustChangeCredentials` (semua mode) untuk gerbang onboarding S4. `loginBoSchema` digabung ke `loginSchema` union.
  - **Mode `staff_pin` & `email_password` tidak berubah** — `email_password` sengaja dipertahankan karena web-POS (`app/pos/login`) masih memakainya.
  - Verifikasi manual (dev server + user uji sementara): login bo via email/username × password/PIN → 200; password salah → 401; POS-only via staff_number → 401; JWT membawa `mustChangeCredentials:true`; regresi `staff_pin`/`email_password` → 200. `typecheck` backoffice hijau.

## [1.59.0] - 2026-07-10

### Added
- **Shared schemas untuk login BO generik & onboarding (Inisiatif #2 — S2).** Di `@petshop/shared`:
  - `loginBoSchema` (`mode:'bo'`, `identifier`, `credential`, `credentialType: 'password'|'pin'`) — fondasi login backoffice via email **atau** username, dengan password **atau** PIN. `credential` hanya divalidasi non-empty (verifikasi sebenarnya via argon2 agar kredensial legacy tak tertolak). **Sengaja belum digabung ke `loginSchema`** — penggabungan union ditunda ke S3 agar atomik dengan penulisan ulang route login.
  - `onboardingSchema` (`newPassword` min 6, `newPin` regex 4–6 digit) untuk first-login gate.
  - `JWTPayload.mustChangeCredentials?: boolean` — penanda first-login onboarding (opsional agar additif; token lama tanpa field ini → falsy → tak dipaksa). Diisi login di S3.
  - Schema/type POS (`loginStaffPinSchema`) **tidak berubah**. `typecheck` shared + backoffice hijau.

## [1.58.0] - 2026-07-10

### Added
- **Fondasi kredensial staf & pengaturan aplikasi (Inisiatif #2 — S1).** Migrasi `0005_curvy_ikaris`:
  - Tabel baru `petshop.app_settings` (key PK, value, updated_at, updated_by→users) — penyimpanan key-value pengaturan global. Di-seed `default_password=password123` & `default_pin=123456` (default kredensial staf; plaintext by design agar OWNER bisa menyampaikan ke staf, dapat diubah via Settings › Keamanan nanti di S5).
  - Kolom baru `users`: `username` (varchar 50, unique) untuk login BO via email **atau** username; `must_change_credentials` (boolean, default true) sebagai gerbang first-login onboarding; `credentials_set_at` (timestamp) penanda waktu ganti kredensial.
  - **Backfill:** seluruh akun eksisting di-set `must_change_credentials=false` — akun lama tidak dipaksa onboarding, hanya user baru yang wajib.
  - Verifikasi: migrasi jalan, 9 user eksisting ter-backfill, seed masuk, `typecheck @petshop/db` hijau. Fondasi untuk S2–S6 (login resolver, onboarding, settings security, users create/edit).

## [1.57.1] - 2026-07-10

### Changed
- **Login backoffice kini mengarahkan per peran, tidak lagi hardcode `/dashboard` (Inisiatif #2 — S7, lanjutan).** Setelah login sukses, redirect ditentukan dari `role`: OWNER/GM → `/dashboard`, MANAGER/GUDANG/FINANCE → `/staff`, KASIR → `/pos`. Sebelumnya semua peran didorong ke `/dashboard` lalu dipantulkan middleware ke `/staff`; sekarang tujuan sudah benar sejak awal (menghilangkan satu bounce redirect & ketergantungan pada jaring pengaman middleware). Guard middleware tetap dipertahankan sebagai lapis kedua.

## [1.57.0] - 2026-07-10

### Security
- **Tutup kebocoran data: `/dashboard` (omzet & laba kotor global) kini hanya untuk OWNER/GM (Inisiatif #2 — S7, sebagian).** Sebelumnya MANAGER/GUDANG/FINANCE bisa mendarat & mengakses `/dashboard` dan melihat omzet + laba global. Middleware kini: (a) guard `/dashboard` → non-(OWNER/GM) di-redirect ke `/staff`; (b) landing GUDANG/FINANCE saat login diarahkan ke `/staff`, bukan `/dashboard`; (c) `/staff` masuk daftar path backoffice sehingga KASIR tetap diarahkan ke `/pos`.

### Added
- **Halaman `/staff` (placeholder Dashboard Staff).** Sapaan per peran + pratinjau widget yang akan datang (MANAGER: shift & transaksi cabang; GUDANG: opname/transfer pending; FINANCE: piutang & pembayaran). **Sengaja tanpa omzet/laba global.** OWNER/GM boleh membuka (read-only). Widget rinci menyusul di S8.
- Link "Dashboard" di sidebar kini mengarah ke `/staff` untuk MANAGER/GUDANG/FINANCE (OWNER/GM tetap `/dashboard`).

## [1.56.0] - 2026-07-10

### Changed
- **Verifikasi menyeluruh & DoD RBAC R6 selesai (M8).** Seluruh gerbang otorisasi `app/api/bo/**` kini permission-level — **nol konstanta role** (`_ROLES`/`ALLOWED_*`/`GLOBAL_ROLES`) tersisa di server gate.
  - **Transaksi**: `transactions` (list, `[trxNumber]`, `[trxNumber]/detail`, `[trxNumber]/void-request`) dimigrasi dari `verifyAccessToken` + `isPrivileged = ['OWNER','GM']` → `getAuth()` + `branchScope === 'ALL'`. Menutup role-literal scope terakhir di API. **Parity** (privileged lihat semua cabang, lainnya cabang sendiri).
  - **Sengaja dibiarkan (terdaftar di backlog):** (a) `purchase-orders/[id]/approve` ambang PO > Rp5jt (`role !== 'OWNER'`) — eskalasi nilai di dalam route yang sudah ber-gate `po.approve`, bukan gate domain; (b) route auth-only tanpa gate role (`cash-flow/entries`, `customers/*`, `products/without-barcode`, `reports/*/export`) — adopsi `getAuth` kosmetik, ditunda; (c) role-literal read-side/UI dashboard (show/hide tombol) — bukan gate API.
  - Verifikasi: `pnpm typecheck` hijau (backoffice + `@petshop/db`); **203 unit test hijau**. Anomali A1–A4 final di komentar seed & backlog. **TODO pra-rilis:** uji manual matriks per role.

## [1.55.0] - 2026-07-10

### Changed
- **Otorisasi Payables, Transaksi, Retur & Void pindah ke permission-level + scope cabang (RBAC R6 — M7).** 15 route dimigrasi ke `getAuth()`/`requirePermission()`/`hasPermission()` + `scopeFilter`/`scopeFilterAny`/`branchScope` dari `lib/authz`, menggantikan konstanta role lokal (`GLOBAL_ROLES`, `PAYABLE_PAYMENT_ROLES`, `APPROVER_ROLES`, `VOID_PAYMENT_ROLES`, `ALLOWED_ROLES`, helper `isGlobalRole`/`isAllowedRole`). **Parity penuh** — tanpa perubahan siapa-boleh-apa. Semua kode permission sudah ada di seed (tak ada seed baru).
  - **Gate (capability):** `supplier-payables/[id]/pay` & `inter-branch-payables/[id]/pay` → `payable.pay`; `inter-branch-payables/[id]/waive` → `payable.waive`; `void-requests` (+`[id]/approve`,`/reject`) → `void.approve`; `customers/[id]/debts/[debtId]/payments/[paymentId]/void` → `debt.payment_void`; `retur/[returnId]/cancel` → `return.cancel` **(A2 final: OWNER-only, dipertahankan)**; `bulk-sales` (POST) & `bulk-sale-products` (GET) → `transaction.bulk_sale`.
  - **Scope (tanpa gate role):** `supplier-payables` (list) → `branchScope` pada `purchaseOrders.branchId` (single-column, pertahankan override param untuk peran global); `inter-branch-payables` (list) → **`scopeFilterAny(debtorBranchId, creditorBranchId)`** (kasus utama debitur/kreditur); `damaged-goods` → global-view via `hasPermission('damaged_goods.read_global')`; `nav-badges` → `branchScope`; `retur` (POST) → hanya `getAuth` (branch dari payload).
  - Guard harga custom di bawah tier pada `bulk-sales` kini via `branchScope === 'ALL'` (parity: OWNER/GM bebas, lainnya tak boleh menurunkan). Guard scope pembayaran hutang antar-cabang tetap terbatas **cabang debitur**.
- Test `supplier-payables/[id]/pay` & `bulk-sales` diperbarui (mock payload menyertakan `permissions` + `branchScope`).

## [1.54.0] - 2026-07-10

### Changed
- **Otorisasi Internal Transfers (IBT) pindah ke permission-level + scope cabang (RBAC R6 — M6).** 4 route (`internal-transfers` create/list, `[id]` detail, `[id]/stock-check`, `[id]/status`) kini memakai `getAuth()`/`requirePermission()`/`hasPermission()` + `scopeFilterAny`/`branchScope` dari `lib/authz`, menggantikan konstanta role lokal (`GLOBAL_ROLES`, `MANAGER_ROLES`, `STOCK_ROLES`, `RECEIVE_ROLES`). **Parity penuh** — tiap transisi state machine dipetakan ke permission yang meniru role set aktualnya:
  - `status: approve`/`cancel` → `internal_transfer.approve` (OWNER/GM/MANAGER) + scope cabang **sumber**.
  - `status: prepare`/`ship` → `internal_transfer.stock_check` (OWNER/GM/MANAGER/GUDANG) + scope cabang **sumber**.
  - `status: receive` → `internal_transfer.receive` (OWNER/GM/MANAGER/GUDANG/FINANCE/KASIR) + scope cabang **tujuan**.
  - `stock-check` (GET) → `internal_transfer.stock_check` + scope cabang **sumber**.
  - `create` (POST) & `list`/`detail` (GET): **tanpa gate role** (scope-only via `scopeFilterAny(sumber, tujuan)`) — `GLOBAL_ROLES` di sini adalah **scope**, bukan gate. Membuat/melihat IBT tetap terbuka untuk semua role operasional (mis. POS internal-order oleh KASIR), dibatasi cabang sendiri. Perilaku identik.
- **Seed permission**: tambah kode baru `internal_transfer.approve` (OWNER/GM/MANAGER) agar approve/cancel IBT tetap parity (kode `internal_transfer.manage` yang ada hanya OWNER/GM). Matriks `role_permissions` bertambah 3 baris.
- Test `internal-transfers/[id]/status/route.test.ts` diperbarui (mock payload kini menyertakan `permissions` + `branchScope`).

## [1.53.0] - 2026-07-10

### Changed
- **Otorisasi Purchase Orders pindah ke permission-level + scope cabang (RBAC R6 — M5).** 9 route PO kini memakai `requirePermission()` + `getAuth()` + `branchScope` dari `lib/authz`, menggantikan konstanta role lokal (`GLOBAL_ROLES`, `PO_MUTATE_ROLES`, `ALLOWED_ROLES`) & cek `role` manual:
  - `po.manage` (OWNER/GM/MANAGER): buat PO (`route.ts` POST) & ubah/hapus PO (`[id]/route.ts`).
  - `po.approve` (OWNER/GM): approve, reject, mark-transit, cancel-remaining, approve-receiving, reverse-receiving.
  - `po.financial` (OWNER/GM): update-invoice.
  - Scope cabang **konsisten memakai `branchScope`**: OWNER & GM = semua cabang (`ALL`), lainnya = cabang sendiri — filter `poWhere` menyertakan `branchId` untuk non-global. **Parity** untuk route yang sebelumnya sudah bergerbang.

### Security
- **Tutup celah: `mark-transit` & `cancel-remaining` sebelumnya TANPA autentikasi apa pun** — endpoint PATCH mutasi status PO bisa dipanggil siapa saja tanpa login. Kini keduanya bergerbang `po.approve` + scope cabang + validasi ID + 404 bila PO di luar cabang.
- **Perbaikan bug M5: `reverse-receiving` gagal kompilasi** karena migrasi sebelumnya ikut menghapus import `argon2`, `zod`, dan definisi `reverseSchema` yang masih dipakai (verifikasi PIN Owner & validasi body). Ketiganya dikembalikan.

## [1.52.0] - 2026-07-09

### Changed
- **Otorisasi Stock Opname & Inventory pindah ke permission-level + scope cabang (RBAC R6 — M4).** 8 route (stock-opnames create/history/pending, approve, reject, inventory stock-adjustment, adjustment-logs, stock-logs) kini memakai `requirePermission()` + `scopeFilter`/`branchScope` dari `lib/authz`, menggantikan konstanta role & cek `role === 'MANAGER'/'OWNER'` manual.
  - Scope cabang kini **konsisten memakai `branchScope`**: OWNER & GM = semua cabang (`ALL`), lainnya = cabang sendiri (`OWN`). Riwayat/pending/approve stock opname untuk MANAGER tetap terbatas cabang sendiri (parity).

### Security
- **GM kini dapat approve/reject Stock Opname** (kode `stock_opname.approve` — sebelumnya hanya OWNER & MANAGER; keputusan anomali A1). GM juga melihat daftar pending & dapat approve lintas cabang.
- **Stock Adjustment kini dibatasi OWNER/GM/MANAGER** (kode `inventory.adjustment.manage` — sebelumnya **tanpa gate role**, semua user login bisa adjustment cabang sendiri; keputusan anomali A3). KASIR/GUDANG/FINANCE kehilangan akses adjustment.
- **GM kini konsisten lintas cabang pada Inventory** (stock adjustment view+tulis, adjustment-logs, stock-logs, pending SO) — sebelumnya sebagian route hanya OWNER yang lintas cabang (GM tereksklusi). Kini mengikuti `branchScope='ALL'` untuk OWNER & GM. MANAGER & role lain tetap cabang sendiri.

## [1.51.0] - 2026-07-09

### Changed
- **Otorisasi Cash-flow (kategori) & Shifts pindah ke permission-level (RBAC R6 — M3).** `cash-flow/categories` (+`[id]`) → `cashflow.category.manage` (OWNER/GM/MANAGER); `shifts` (+`[id]`) → `shift.read` (OWNER/GM). **Parity** — perilaku tetap. Bonus: guard shift kini memisahkan 401 (belum login) dari 403 (tanpa akses), sebelumnya keduanya 403. `cash-flow/entries` sengaja dibiarkan (operasi kas per-cabang tanpa gate role & tanpa kode di katalog).

## [1.50.0] - 2026-07-09

### Changed
- **Otorisasi Settings (User & Cabang) pindah ke permission-level (RBAC R6 — M2).** Route `settings/users` (+`[id]`) → `user.manage`; `settings/branches` (+`[id]`) → `branch.manage`, menggantikan konstanta `ALLOWED_MUTATE_ROLES = ['OWNER']`. **Parity** — perilaku tetap sama (OWNER-only), tanpa perubahan siapa-boleh-apa.

## [1.49.0] - 2026-07-09

### Changed
- **Otorisasi Master Data pindah ke permission-level (RBAC R6 — M1).** Semua route master-data kini memakai `requirePermission(kode)` + `getAuth()` dari `lib/authz.ts`, menggantikan konstanta role lokal (`ALLOWED_MUTATE_ROLES`). Perilaku untuk route yang sudah bergerbang **tetap sama** (OWNER/GM): kategori, brand, supplier, satuan (UOM), metode bayar, konversi UOM, barcode, harga jual/beli, salin harga.
  - Kode permission: `master.category.manage`, `master.brand.manage`, `master.supplier.manage`, `master.uom.manage`, `master.payment_method.manage`, `master.product.manage`, `master.price.manage`.

### Security
- **Celah otorisasi ditutup: create & edit produk kini dibatasi OWNER/GM** (sebelumnya **tanpa gate role** — user login apa pun bisa menambah/mengubah produk). Route `POST /api/bo/master-data/products` & `PATCH /api/bo/master-data/products/[id]` kini butuh `master.product.manage`. (Keputusan anomali A4, 2026-07-09.)

## [1.48.0] - 2026-07-09

### Added
- **Fondasi RBAC permission-level (fase plumbing, aditif — belum mengubah otorisasi route mana pun)**. Membangun dua sumbu otorisasi terpisah: **capability** (permission code) & **scope cabang** (`branchScope`), siap dipakai saat migrasi domain (fase R6, terpisah).
  - **Tipe** (`@petshop/shared`): `type BranchScope = 'ALL' | 'OWN'`; `JWTPayload` kini membawa `permissions: string[]` (terisi) + `branchScope?` (R1).
  - **Katalog & matriks** (`packages/db/src/seed/permissions.ts`, script `db:seed-permissions`, idempotent): 28 permission code + 67 baris `role_permissions` (OWNER 28, GM 24, MANAGER 10, FINANCE 2, GUDANG 2, KASIR 1) — **parity** dengan konstanta `_ROLES` yang berlaku sekarang, tak mengubah siapa boleh apa (R2).
  - **Helper** (`apps/backoffice/lib/authz.ts`): `getAuth`, `hasPermission`, `requirePermission` (guard 401/403), `scopeFilter`, `scopeFilterAny` (OR multi-kolom). Belum dipakai route mana pun (R3).
  - **Login** (`app/api/auth/login/route.ts`): JWT kini diisi kode permission nyata (join `role_permissions ⋈ permissions`) + `branchScope = (OWNER|GM) ? 'ALL' : 'OWN'`. `payload.role` tetap ada → semua route lama utuh & backward-compatible (R4).

## [1.47.0] - 2026-07-08

### Changed
- **Modal toko = harga jual gudang saat IBT dikonversi jadi Bulk Sale** (G7 — menutup loop akuntansi desentralisasi, keputusan R2a). Ketika Internal PO (IBT) diproses menjadi bulk sale, `TransactionService.createTransaction` kini **menimpa `interBranchTransferItems.costPriceAtTransfer` tiap item = harga jual (unitPrice) transaksi bulk sale** (dicocokkan per `productId + uomId`), bukan HPP FIFO gudang. Akibatnya saat toko tujuan menerima barang (IBT `receive`), batch masuk toko memakai **harga beli dari gudang** sebagai modal → P&L gudang membukukan untung, P&L toko memakai modal lebih tinggi, konsisten & tanpa dobel stok (potong stok gudang sudah di-skip di G5).
  - `costPriceAtTransfer` & `unitPrice` sama-sama per satuan transfer, jadi tanpa konversi ratio.
  - Hanya dijalankan saat IBT **baru** tertaut (belum pernah terkonversi) — dalam transaksi DB yang sama (atomik). Item yang satuannya diubah operator sehingga tak cocok → nilai `costPriceAtTransfer` lama dipertahankan.
  - Test baru `lib/services/transaction-service.test.ts`: IBT baru terkonversi → `costPriceAtTransfer` di-set ke harga jual; IBT sudah terkonversi / tanpa `sourceIbtId` → tidak diubah.

## [1.46.0] - 2026-07-08

### Added
- **Customer internal per cabang toko + auto-pilih di import Bulk Sale** (G6 — model gudang→toko = penjualan). Karena penjualan gudang ditagihkan ke toko tujuan, tiap cabang toko kini punya 1 record `customers` khusus (ditandai `is_internal_branch`, tertaut `linked_branch_id` ke cabangnya).
  - Migrasi non-breaking `0004_talented_revanche.sql`: kolom baru `customers.is_internal_branch` (boolean, default `false`) + `customers.linked_branch_id` (FK nullable ke `branches`).
  - Seed 4 customer internal (Toko Pusat/Depan/Raja/Gudang) via `apps/excel-tools/seed-internal-customers.js` (idempotent, upsert by kode `INT-<KODE_CABANG>`).
  - **Import IBT → Bulk Sale (G4) kini otomatis memilih customer = toko tujuan IBT.** `GET /api/bo/internal-transfers/[id]` menyertakan `destinationCustomerId`/`destinationCustomerName` (join `customers` pada `linked_branch_id = destination_branch_id`); prefill Bulk Sale men-set customer tsb otomatis (operator tetap bisa mengganti manual). Banner diperbarui: "Customer toko tujuan terpilih otomatis".
  - Efek lanjutan: penjualan gudang dapat difilter per toko lewat customer internal ini di Riwayat Transaksi.

## [1.45.0] - 2026-07-05

### Changed
- **Konfirmasi pengiriman IBT jalur bulk sale tidak lagi melakukan cek stok** (G8). Untuk IBT yang sudah dijual via Bulk Sale (`converted_transaction_id` terisi), form "Konfirmasi Pengiriman" **melewati** panggilan `GET .../stock-check` dan **menyembunyikan kolom "Stok Sistem"** — karena validasi stok nyata sudah terjadi di transaksi bulk sale (FIFO) dan pengiriman ini tidak memotong stok gudang lagi (lihat G5). Menghindari validasi ganda & tampilan stok yang menyesatkan (stok sudah berkurang).
  - IBT transfer murni (non-bulk) **tetap** memuat stok sistem & memvalidasi kekurangan seperti sebelumnya (termasuk alur PIN Owner).

## [1.44.0] - 2026-07-05

### Fixed
- **Guard dobel-potong stok gudang saat IBT dijual via Bulk Sale** (G5 — mitigasi risiko R1). IBT yang sudah diproses jadi bulk sale (`converted_transaction_id` terisi) stok cabang pengirimnya **sudah dipotong** saat transaksi bulk sale (FIFO). Kini aksi **`ship`** pada IBT terkonversi **tidak memotong stok gudang lagi** — hanya menandai barang keluar (update `qtyShipped` + status `IN_TRANSIT`). Sebelumnya stok gudang terpotong dua kali (bulk sale + ship). Cabang tujuan tetap menerima stok normal saat `receive`.
  - Alur PIN Owner stok-kurang di-**skip** untuk IBT terkonversi (tak relevan karena tak ada pemotongan stok) — di server maupun UI.
  - Test baru `internal-transfers/[id]/status/route.test.ts`: IBT terkonversi → `ship` tidak menyentuh `product_stocks`/`product_stock_batches`; IBT biasa → tetap memotong stok.

### Added
- **Tautan & peringatan IBT terkonversi** di detail Transfer Internal (`purchase-orders/internal/[id]`):
  - Badge **"Dijual via Bulk Sale {No. Transaksi}"** yang menaut ke Riwayat Transaksi (`/transactions?q=`).
  - Banner info di form konfirmasi pengiriman: menjelaskan stok gudang sudah dipotong saat bulk sale dan pengiriman ini tidak memotong stok lagi.
  - `GET /api/bo/internal-transfers/[id]` & query detail server kini menyertakan `convertedTransactionId` + nomor transaksinya (join `transactions`).

## [1.43.0] - 2026-07-04

### Added
- **Proses Internal PO (IBT) menjadi Bulk Sale** (G4 — model penjualan antar-cabang; penjual = cabang pengirim). Tombol **"Proses via Bulk Sale"** di halaman detail Transfer Internal (`purchase-orders/internal/[id]`) — untuk OWNER/GM/MANAGER di **cabang pengirim mana pun** (bukan hanya Gudang; toko yang mengirim ke toko lain pun bisa), saat IBT masih pending (`PENDING_APPROVAL`/`APPROVED`) & belum terkonversi. Klik → membuka `transactions/bulk-sale?fromIbt={id}`.
  - **Prefill otomatis** di halaman Bulk Sale: cabang di-set ke cabang pengirim IBT, dan tiap item IBT (produk, satuan, qty) ditarik sebagai baris dengan harga tier cabang tsb (dapat diedit sesuai aturan harga custom B1). Banner biru "Dari Internal PO {No} → tujuan {cabang}" + tombol **"Batalkan & mulai kosong"**.
  - **Item tanpa harga di cabang atau produk nonaktif dilewati & dilaporkan** (daftar item yang di-skip ditampilkan di banner) — tidak menggagalkan seluruh prefill. Customer tetap dipilih manual (auto-pilih toko tujuan menyusul di G6).
  - **Tautan IBT ↔ transaksi**: saat bulk sale hasil import disimpan, `transactions.source_ibt_id` diisi (`sale_type='BULK'`) dan IBT sumber ditautkan lewat kolom baru `inter_branch_transfers.converted_transaction_id` — dalam transaksi DB yang sama (atomik). Dipakai G5 untuk mencegah pemotongan stok gudang kedua saat `ship`.
  - **Guard anti dobel-proses** di `POST /api/bo/bulk-sales`: bila `sourceIbtId` dikirim, IBT divalidasi (ada, cabang pengirim = cabang transaksi, belum dibatalkan, **belum terkonversi** → `409`). Badge **"Dijual via Bulk Sale"** muncul di detail IBT yang sudah dikonversi (tombol proses disembunyikan).
- **Migrasi DB** (drizzle `0003_cheerful_stellaris`): kolom `inter_branch_transfers.converted_transaction_id integer NULL`. Non-breaking. **Belum di-apply ke DB remote** (jalankan `pnpm --filter @petshop/db db:migrate` saat siap, bersama `0002` yang masih pending).

### Changed
- **`GET /api/bo/bulk-sale-products` mendukung parameter `ids`** (daftar id produk dipisah koma) untuk mengambil produk spesifik + harga/UOM/modal per cabang — dipakai prefill IBT. Mode pencarian (search/barcode) tetap seperti semula.
- `GET /api/bo/internal-transfers/[id]` kini menyertakan `convertedTransactionId`. Halaman Bulk Sale kini dibungkus `Suspense` (untuk `useSearchParams`).
- Test: 3 skenario baru di `bulk-sales/route.test.ts` (teruskan `sourceIbtId`, tolak IBT terkonversi `409`, tolak cabang pengirim beda `400`). Suite backoffice hijau (198 test).

## [1.42.0] - 2026-07-04

### Added
- **Diskriminator jenis penjualan pada transaksi** (G9, fondasi import Internal PO → Bulk Sale). Kolom baru `transactions.sale_type` (`'RETAIL'` default | `'BULK'`, ber-index) + `transactions.source_ibt_id` (nullable, FK ke `inter_branch_transfers`) untuk menautkan bulk sale ke Internal PO sumbernya nanti. Migrasi non-breaking (drizzle `0002_deep_sue_storm`): semua transaksi lama otomatis `RETAIL`.
  - Semua transaksi lewat `POST /api/bo/bulk-sales` kini tersimpan sebagai `sale_type='BULK'`; transaksi POS/retail tetap `RETAIL`. `sourceIbtId` sudah diterima payload (opsional) untuk dipakai fitur import IBT (G4).
  - **Riwayat Transaksi**: filter baru **"Jenis Penjualan"** (Semua / Retail / Bulk Sale) di `GET /api/bo/transactions?saleType=` + badge **"Bulk"** di baris agar bulk sale bisa dibedakan/disaring dari retail.
  - Laporan laba-rugi **tidak berubah** — tetap mengagregasi semua transaksi `COMPLETED` lintas jenis.
  - Test: `saleType='BULK'` + penerusan `sourceIbtId` diverifikasi di `bulk-sales/route.test.ts`.

## [1.41.0] - 2026-07-04

### Added
- **Manajemen satuan (konversi UOM) menyatu di grid Manajemen Harga** (`master-data/prices`) — operator tidak perlu lagi bolak-balik ke tab Satuan halaman produk (asal backlog: friksi import Gudang, kategori `KONVERSI_HILANG_KOSONG`):
  - **Kolom "Konversi (global)"** baru menampilkan ratio tiap baris UOM (`= N {UOM dasar}`; baris UOM dasar bertanda "dasar") dan **bisa diedit inline** (warna ungu = kelas global, beda dari harga).
  - **Dialog konfirmasi batch** saat simpan bila ada perubahan ratio: merinci tiap perubahan (produk, satuan, ratio lama → baru, daftar cabang yang sudah punya harga satuan itu) dan wajib dikonfirmasi eksplisit sebelum tersimpan — anti ubah-ratio diam-diam (pelajaran kasus `BERAS MERAH` Gudang vs Toko). Perubahan harga murni tetap tersimpan tanpa dialog.
  - **"+ satuan" memunculkan baris draft inline** di grup produk: pilih UOM (atau buat satuan baru: kode + nama), isi ratio, harga per tier, dan modal dalam satu baris — semuanya tersimpan bersama Ctrl+S. UOM yang sudah punya konversi global tapi belum ber-harga di cabang aktif muncul di dropdown dengan ratio ter-prefill.
  - **Aksi hapus per baris** (ikon tempat sampah) dengan dua pilihan eksplisit: **"Hapus harga cabang ini"** (hanya harga + modal cabang aktif; konversi & cabang lain tidak disentuh) dan **"Hapus satuan GLOBAL"** (konversi + semua harga & modal di SEMUA cabang, dengan konfirmasi keras menampilkan cabang terdampak).
  - **"Salin" dari produk lain**: modal cari produk sumber → preview satuan + ratio + harga tier + modal di cabang aktif dengan checkbox per UOM → salin. Konversi ditulis global (ratio bentrok dengan konversi target ditandai tidak dapat disalin, bukan ditimpa), harga & modal ditulis ke cabang aktif saja.
- **Endpoint baru/berubah**:
  - `PATCH /api/bo/master-data/products/[id]/uom-conversions/[convId]` — ubah ratio/berat konversi (OWNER/GM); `weightGram` yang tidak dikirim tidak disentuh.
  - `DELETE /api/bo/master-data/prices?branchId&productId&uomId` — hapus harga tier + modal satu produk-UOM di satu cabang.
  - `POST /api/bo/master-data/prices/copy-product` (`?preview=1` untuk pratinjau) — salin satuan + harga + modal antar produk.
  - `GET .../uom-conversions` kini menyertakan `priceBranches` (cabang yang sudah punya harga per UOM); `GET .../prices` kini menyertakan ratio konversi + UOM dasar per baris.
  - 26 unit test baru (PATCH, DELETE harga cabang, copy-product: auth, role, validasi, konflik ratio, cascade).

### Changed
- **`DELETE uom-conversions/[convId]` kini bertingkat**: bila satuan masih punya harga di cabang mana pun → `409` + daftar cabang; lanjut dengan `?cascade=1` menghapus konversi beserta seluruh harga & modal satuan itu di semua cabang dalam satu transaksi (sebelumnya konversi dihapus diam-diam meninggalkan harga yatim). Tab Satuan halaman produk ikut memakai alur konfirmasi ini.
- **Form konversi UOM di tab Satuan diperkuat sinyal scope global**: badge **"GLOBAL — berlaku untuk semua cabang"** selalu tampil; memilih UOM yang sudah terpasang masuk mode ubah (menampilkan ratio existing + cabang pemakai harga) dan tombol simpan terkunci sampai checkbox konfirmasi dicentang.

### Changed
- **Guard tier di Bulk Sale dilonggarkan** (`POST /api/bo/bulk-sales`). Semua role yang boleh bulk sale (OWNER/GM/MANAGER) kini dapat memilih tier apa pun (RETAIL/RESELLER/GROSIR/…), tidak lagi dibatasi hanya RETAIL untuk role non-global. Diperlukan agar kasir/manajer cabang **Gudang** bisa menjual di harga GROSIR/RESELLER yang baru diimpor. Tier yang tidak memiliki harga di cabang tsb tetap ditolak otomatis (400 `Harga produk tidak valid untuk cabang dan tier ini`). Guard harga custom (role non-global tidak boleh menurunkan harga di bawah tier) **tetap utuh**.
  - Fungsi `isAllowedPriceTierForRole` dihapus; sisi client sudah menampilkan semua tier yang tersedia (tanpa filter role), jadi tidak perlu perubahan UI.

## [1.39.0] - 2026-07-04

### Fixed
- **HPP (COGS) tidak lagi 0 saat batch FIFO kosong/kurang** (`StockService.deductStock`). Porsi penjualan yang tidak tertutup batch (oversell, atau cabang belum pernah terima barang via sistem — kasus cabang Gudang) kini diberi harga modal fallback bertingkat: **cost matrix UOM dasar** (`product_uom_costs` per cabang) → **cost matrix UOM besar ÷ ratio konversi** (dipilih ratio terbesar = satuan pembelian grosir) → `defaultCostPrice` produk. Sebelumnya hanya `defaultCostPrice`, sehingga produk yang modalnya diisi per SAK/DUS di cost matrix tetap ber-HPP 0 → laba kotor menggelembung.
  - Berlaku juga untuk batch yang ada tapi tanpa harga modal (`totalCogs = 0`).
  - `TransactionService.createTransaction` mem-prefetch `product_uom_costs` sekali per transaksi (tanpa query tambahan per item). Jalur lain (`retur`, `stock adjustment`, `reverse receiving`, `barang rusak`) otomatis ikut memakai fallback ini.
  - Kalkulasi memakai `big.js`; shortfall tetap tercatat ke audit log `OVERSELL` seperti sebelumnya.
  - Unit test: batch penuh tanpa modal, batch sebagian, tanpa batch, fallback UOM dasar/UOM besar/default, modal 0 diabaikan.
- **7 unit test lama yang gagal diperbaiki** (mock basi — tertinggal saat route-nya berevolusi, bukan bug produksi): mock `@/lib/db` di test `prices` bulk belum punya `db.transaction` + `productUomCosts` (route PUT kini menyimpan harga+modal dalam satu transaksi); test `pos/bootstrap` belum meng-mock sesi (`cookies`/`verifyAccessToken`/`getPosBranchId`) & export `productUomCosts`; test `pos/stock-opnames` (POST & add-items) belum punya export `productUomConversions` + chain `leftJoin` untuk agregasi stok lintas UOM (`computeItemVariance`). Suite backoffice kini hijau penuh (173 test).

## [1.38.1] - 2026-07-04

### Added
- **Data harga jual & modal cabang Gudang terisi** dari sheet `GUDANG` (`DAFTAR PRODUK 03-07-2026.xlsx`): 1.214 harga jual (tier RETAIL/RESELLER/GROSIR per UOM, 415 produk), 367 harga modal per UOM besar (`product_uom_costs`), dan 19 konversi UOM baru. Konversi yang bentrok dengan DB **tidak ditimpa** (keputusan: DB always win).
  - Skrip import: `apps/excel-tools/import-gudang.js` (dry-run default, `--execute`, idempotent, batch multi-row upsert; laporan lengkap ke `import-gudang-report.txt`).
  - Skrip `apps/excel-tools/export-admin-corrections.js` menghasilkan **`koreksi-admin-gudang.csv`** (245 baris, berprioritas) — daftar tindak lanjut manual admin: produk baru (86), modal kosong (125), cek fisik ratio MEO/PUSSBITE (21), satuan diskip/typo (8), info typo sheet (5).
  - Terverifikasi: harga UOM besar Gudang tampil di pencarian produk **Bulk Sale** (`bulk-sale-products` per cabang) dan modal Gudang per UOM tampil & dapat diedit di tab **Harga Modal** produk (cost matrix); tidak ada baris harga/modal yatim tanpa konversi.

## [1.38.0] - 2026-07-03

### Added
- **Cetak Bukti Penerimaan Barang (BPB) saat penerimaan transfer internal** (`pos/incoming-transfers`). Setelah cabang tujuan menekan "Konfirmasi Diterima", struk thermal 80mm otomatis tercetak berisi: No. IBT, tanggal terima, cabang asal → cabang penerima, nama penerima, dan daftar item (qty dikirim vs qty diterima, selisih + alasan bila kurang), serta blok tanda tangan penerima.
  - Data penerimaan di-snapshot sebelum `router.refresh()` sehingga struk tetap dapat dicetak walau transfer sudah hilang dari daftar.
  - Tombol **"Cetak BPB"** pada notifikasi sukses untuk cetak ulang.
  - Komponen baru `receiving-note-print.tsx` mengikuti pola thermal `receipt-print.tsx` (qty saja, tanpa nominal).
- **Cetak ulang BPB dari halaman detail transfer internal** (`purchase-orders/internal/[id]`). Tombol **"Cetak Ulang BPB"** muncul untuk transfer berstatus `PARTIALLY_RECEIVED`/`FULLY_RECEIVED`, mencetak ulang struk penerimaan (thermal, bertanda `*** CETAK ULANG ***`) berdasarkan qty yang sudah tercatat diterima.
  - Print halaman detail kini memakai `printMode` (`surat-jalan` | `bpb`) agar dokumen A4 Surat Jalan dan struk BPB thermal tidak saling bentrok saat dicetak.
- **Pencatatan penerima & waktu penerimaan transfer internal** (kolom baru `received_by_id` & `received_at` di `inter_branch_transfers`, nullable). Aksi `receive` kini menyimpan siapa yang menerima dan kapan.
  - BPB cetak ulang dari halaman detail kini menampilkan **nama penerima** dan **waktu terima** yang sebenarnya (sebelumnya `-` dan memakai `updated_at`). Transfer lama yang diterima sebelum perubahan ini tetap fallback ke `updated_at`.
  - **Perlu migrasi DB:** `pnpm db:migrate` (migrasi `0001_melted_mantis.sql` — hanya menambah 2 kolom nullable, tanpa perubahan destruktif).
- **Modal tinjau transaksi (review summary) sebelum simpan di Bulk Sale** (`transactions/bulk-sale`). Klik "Simpan Bulk Sale" kini memvalidasi lalu membuka dialog ringkasan: data customer (+ belanja 30 hari & sisa hutang), cabang, metode pembayaran (atau Hutang + DP + jatuh tempo), tabel item (menandai harga custom), serta subtotal/diskon item/diskon transaksi/grand total/bayar/kembali atau sisa hutang. POST hanya terjadi setelah menekan "Konfirmasi & Simpan". `Esc` / klik luar / "Kembali" menutup tanpa kehilangan data; tombol konfirmasi difokus otomatis.
- **Harga custom per item di Bulk Sale** (`transactions/bulk-sale` + `POST /api/bo/bulk-sales`). Kolom harga di tiap baris kini benar-benar tersimpan (sebelumnya selalu ditimpa harga tier oleh server).
  - **OWNER/GM**: bebas mengisi harga berapa pun (> 0), termasuk di bawah harga tier.
  - **Role lain (MANAGER)**: hanya boleh **menaikkan** harga; harga di bawah harga tier resmi ditolak (HTTP 403).
  - Setiap harga yang berbeda dari harga tier dicatat ke tabel **`owner_price_overrides`** (transaksi, produk, user, harga asal → harga override) dalam transaksi DB yang sama.
  - Baris dengan harga custom ditandai visual (border kuning + label "custom (tier …)").
- **Diskon keseluruhan transaksi (nominal) di Bulk Sale** (`transactions/bulk-sale`). Field baru **"Diskon Transaksi"** di panel ringkasan; dihitung setelah diskon per item. Grand total & kembalian/sisa hutang menyesuaikan otomatis. Diskon di-clamp ke maksimal (subtotal − diskon item) dan submit ditolak bila melebihinya.
  - Saat simpan, diskon transaksi **dialokasikan proporsional** ke tiap item (terhadap nilai bersih baris) lalu digabung ke `discountAmount` item — sehingga penyimpanan per item di DB tetap konsisten dan header transaksi mencatat total diskon gabungan. Tanpa perubahan kontrak/skema server.
  - Fungsi murni `allocateTransactionDiscount` menjamin jumlah alokasi tepat (sisa pembulatan dibagikan ke baris ber-fraksi terbesar) dan tidak pernah melebihi bruto per baris. Ditutup unit test.
- **Hotkey di halaman Bulk Sale** (`transactions/bulk-sale`). Mempercepat entri transaksi grosir tanpa mouse:
  - **F2** — fokus + seleksi kolom "Cari Produk" dari posisi manapun di halaman.
  - **F4** — fokus + seleksi kolom "Customer".
  - **Delete** — hapus baris produk yang sedang difokus; fokus otomatis kembali ke kolom cari produk (`Backspace` tetap untuk mengedit karakter di dalam field).
  - **F6** — fokus + seleksi kolom "Diskon Transaksi".
  - **F9** — tinjau & simpan transaksi (membuka modal review).
  - Label kolom, tombol simpan, & tombol hapus kini menampilkan petunjuk hotkey-nya.
- **Default cabang di Bulk Sale = Gudang** (`transactions/bulk-sale`). Saat halaman dibuka, dropdown cabang otomatis memilih cabang bernama/berkode "Gudang" (fallback ke cabang user bila tidak ada). Memudahkan penjualan grosir yang sumber stoknya dari gudang.
- **Info pelanggan di halaman Bulk Sale** (`transactions/bulk-sale`). Saat pelanggan dipilih, muncul dua chip di bawah kolom Customer: **"Belanja 30 hari: Rp …"** dan **"Sisa hutang: Rp …"** (disorot kuning bila > 0). Info di-reset saat pelanggan diganti/dihapus atau cabang diganti.
  - Endpoint **`GET /api/customers/[id]/summary`** diperluas dengan field **`outstandingDebt`** — `SUM(customer_debts.remaining_amount)` untuk hutang berstatus bukan `PAID`.

### Changed
- **Metode pembayaran & penjualan kredit di Bulk Sale disatukan** (`transactions/bulk-sale`). Checkbox "Penjualan Kredit (Hutang)" **dihapus**; "Hutang" kini menjadi salah satu opsi di dropdown **Metode Pembayaran** dan **default terpilih**. Status kredit diturunkan dari metode terpilih (`type === 'DEBT'`), menghilangkan kondisi tak sinkron antara checkbox dan dropdown.
  - Saat "Hutang" dipilih → muncul field **Uang Muka (DP)**, dropdown **Metode Uang Muka (DP)** (hanya metode non-hutang, tampil bila DP > 0), dan **Jatuh Tempo**.
  - Saat metode non-hutang dipilih → alur bayar normal (Jumlah Bayar + Kembali).
  - Payload ke `POST /api/bo/bulk-sales` tetap sama: saat kredit, `paymentMethodId` = metode DP; kontrak server tidak berubah.

### Fixed
- **Penjualan kredit Bulk Sale gagal tersimpan** karena klien mengirim `change` bernilai negatif (`amountPaid - grandTotal`) sedangkan skema server mewajibkan `change >= 0`, menyebabkan HTTP 400. Nilai `change` kini di-clamp ke minimal 0 (`Math.max(0, ...)`).

## [1.37.0] - 2026-07-03

### Changed
- **Baseline ulang migrasi database dengan drizzle-kit** (`packages/db`). Journal drizzle-kit lama sudah usang (berhenti di `0007`, sementara migrasi nyata ditulis-tangan & diterapkan manual). Setelah memverifikasi schema Drizzle sinkron 1:1 dengan produksi (58 tabel, 491 kolom, 16 index — via `drizzle-kit pull` + diff snapshot), seluruh riwayat di-squash menjadi satu baseline `packages/db/src/migrations/0000_baseline.sql`. Produksi ditandai sudah berada di baseline (row di `drizzle.__drizzle_migrations`, `created_at=1783016739763`) tanpa mengeksekusi ulang DDL, via `apps/db-compare/baseline-drizzle-20260703.mjs`. Diverifikasi end-to-end: `drizzle-kit migrate` = no-op, `drizzle-kit generate` = "No schema changes".
  - Migrasi lama dipindah ke `packages/db/legacy-migrations/` (di luar `out` dir drizzle) sebagai arsip historis; lihat README di sana.
  - Ke depan: cukup `pnpm --filter @petshop/db db:generate` lalu `db:migrate` — hentikan pola SQL tulis-tangan + runner manual.

### Removed
- **6 tabel backup ad-hoc di produksi** (`bak_20260703_*` dan `transaction_items_cogs_bak_20260701`) sisa script ops di-drop setelah dipastikan tanpa FK-masuk. Produksi kini 58 tabel, cocok 1:1 dengan schema Drizzle.

## [1.36.0] - 2026-07-03

### Changed
- **Rekonsiliasi & penambahan index database** (`packages/db/src/schema/*`). Introspeksi DB produksi (`drizzle-kit pull`) menemukan 2 index yang ada di DB tapi belum tercermin di schema Drizzle — kini dideklarasikan agar schema setia terhadap DB: `idx_product_barcodes_product` (`product_barcodes`) dan `cash_flow_entries_branch_created_idx` (`cash_flow_entries`).
- **10 index baru pada kolom FK/filter jalur-panas** yang selama ini tanpa index (Postgres tidak mengindeks FK otomatis), dipilih dari pola query nyata di backoffice. Migrasi `packages/db/src/migrations/20260703000001_add_hot_path_indexes.sql` (idempotent) + diterapkan ke produksi via `apps/db-compare/create-hot-path-indexes-20260703.mjs` (`CREATE INDEX CONCURRENTLY`):
  - `transactions (branch_id, created_at)` & `transactions (shift_id)` — laporan/dashboard per cabang-tanggal & settlement shift.
  - `transaction_items (transaction_id)` & `transaction_payments (transaction_id)` — join detail transaksi (struk, laporan, void, retur).
  - `product_stock_batches (product_id, branch_id)` — FIFO & perhitungan COGS tiap penjualan.
  - `customer_debts (customer_id)`, `customer_debts (transaction_id)`, `debt_payments (debt_id)` — hutang & pembayaran hutang customer.
  - `shifts (branch_id, status)` & `shift_expenses (shift_id)` — cari shift OPEN per cabang (tiap load POS) & join biaya per shift.

## [1.35.0] - 2026-07-03

### Added
- **Info belanja 30 hari pelanggan di kasir POS** (`components/pos/cart-panel.tsx`). Saat kasir memilih pelanggan pada keranjang, di bawah nama muncul chip **"Belanja 30 hari: Rp …"** — total nilai transaksi (`payable_amount`) pelanggan tersebut selama 30 hari terakhir, tidak termasuk transaksi `VOIDED`. Ditampilkan status "Memuat belanja..." saat fetch berlangsung.
  - Endpoint baru **`GET /api/customers/[id]/summary`** — auth via `accessToken`, mengembalikan `{ customerId, days, total, transactionCount }` untuk agregat 30 hari terakhir.

### Changed
- **Index baru `idx_transactions_customer_created`** pada `petshop.transactions (customer_id, created_at)` — sebelumnya tabel `transactions` tidak punya index apa pun sehingga query summary belanja pelanggan melakukan sequential scan (lambat, memburuk seiring bertambahnya transaksi). Ditambahkan ke schema Drizzle (`packages/db/src/schema/transactions.ts`), dicatat sebagai migrasi `packages/db/src/migrations/20260703000000_add_transactions_customer_index.sql` (idempotent), dan diterapkan ke DB produksi via `apps/db-compare/create-index-trx-customer-20260703.mjs` (`CREATE INDEX CONCURRENTLY`).

## [1.34.0] - 2026-07-03

### Added
- **Riwayat & koreksi pembayaran hutang customer** (detail customer → seksi Hutang/Piutang). Setiap hutang kini punya tombol **Riwayat (n)** yang membuka daftar pembayaran (tanggal, metode, nominal, keterangan). Owner/GM dapat **membatalkan** satu pembayaran (soft-void, dengan alasan opsional): baris pembayaran ditandai `Dibatalkan`, lalu `paid_amount`/`remaining_amount`/`status` hutang dihitung ulang dari total pembayaran yang masih aktif, dan dicatat ke `audit_logs` (`VOID_DEBT_PAYMENT`).
  - Endpoint baru **`POST /api/bo/customers/[id]/debts/[debtId]/payments/[paymentId]/void`** — role-gated OWNER/GM, kunci baris hutang (`FOR UPDATE`), tolak pembayaran yang sudah dibatalkan (409).
  - Kolom baru di `petshop.debt_payments`: `voided_at`, `voided_by`, `void_reason` (schema `packages/db/finance.ts` + ALTER pada DB produksi).
  - `POST .../debts/[debtId]/pay` kini mengembalikan objek `payment` yang dibuat (field hutang tetap di top-level, backward-compatible) sehingga pembayaran baru langsung muncul di riwayat, dan menambahkan kunci baris (`FOR UPDATE`) untuk mencegah race pada pelunasan paralel.

## [1.33.3] - 2026-07-03

### Fixed
- **Hutang hantu saat invoice di-void** (`lib/services/void-service.ts`). Void transaksi hanya mengembalikan stok & menulis audit log, tanpa menyentuh `customer_debts` — sehingga hutang customer yang terbit dari penjualan bertipe `DEBT` tetap `UNPAID` dengan sisa penuh meski penjualannya sudah dibatalkan (piutang menggelembung & bisa salah tagih). Sekarang `performVoidWithinTx` mengunci (`FOR UPDATE`) lalu **membatalkan hutang** transaksi tersebut (status `VOIDED`, `remainingAmount` = 0). Jika hutang sudah menerima pembayaran (`paidAmount > 0`, uang riil sudah masuk), void **diblokir** dengan error `DEBT_HAS_PAYMENT` — kasir/owner harus mengoreksi pembayaran hutang lebih dulu.
- **Filter status `VOIDED` pada piutang**: Laporan Piutang (`reports/receivables/page.tsx`) kini mengecualikan hutang `VOIDED` (`notInArray(['PAID','VOIDED'])`), dan detail customer (`customer-detail-client.tsx`) menampilkan badge "Dibatalkan", menyembunyikan tombol Catat Pembayaran, serta mengeluarkannya dari Total Outstanding. Badge navigasi (`nav-badges`) sudah aman karena memakai whitelist `UNPAID/PARTIAL`.

## [1.33.2] - 2026-07-03

### Fixed
- **HPP membengkak & profit minus untuk penjualan satuan non-dasar** (`lib/services/transaction-service.ts`). Regresi dari refactor performa `create transaction` (prefetch + batch insert): objek prefetched mengirim `ratio: ratioToQty` ke `StockService.deductStock`, padahal qty sudah dikonversi ke base UOM (`baseQtyToDeduct`) dan `uomId` yang dikirim sudah `baseUomId`. Akibatnya rasio konversi diterapkan dua kali (`qty × ratio²`) sehingga HPP dan pengurangan stok membengkak sebesar faktor rasio untuk produk yang dijual per Dus/Pak/Lusin (mis. Dus isi 12 → HPP & stok terpotong 12× lipat), membuat laba rugi minus. Satuan dasar (ratio=1) tidak terpengaruh — karena itu bug hanya muncul saat penjualan produk bersatuan. Diperbaiki dengan mengirim `ratio: 1`. Catatan: transaksi test yang tercatat selama periode bug punya snapshot `cogs` yang salah — perlu di-void/koreksi manual.

## [1.33.1] - 2026-07-02

### Changed
- **Update harga & satuan produk Toko Pusat** dari `DAFTAR PRODUK 02-07-2026.xlsx` via script baru `apps/excel-tools/update-daftarproduk-020726.js` (diff-based: hanya menyentuh baris yang beda antara file dan DB, dry-run default). Diterapkan: 5 update modal (ACTIVE -2/-3/-4/-5, BIO PC CHIC TUNA IN GRAVY), 15 update harga (ACTIVE, BOLT FRESHPACK, MR VET KLG OMEGA 3, TOPSONG), 1 hapus tier harga (ASAHI PCS/GROSIR), 3 konversi DUS=120 (LOQY PC CHICKEN/SALMON/TUNA). Catatan: baris `MR VET KLG OMEGA 3` di Excel punya grup satuan DUS ganda dengan harga retail konflik (345.000 vs 445.000) — dipakai 345.000 (konsisten dengan produk MR VET KLG lain); mohon dikoreksi di file sumber.

## [1.33.0] - 2026-07-02

### Added
- **Inbox Persetujuan Void** (`app/(dashboard)/void-requests/`). Halaman baru untuk Owner/GM meninjau pengajuan void: tab Menunggu/Disetujui/Ditolak, kartu pengajuan (nomor & nominal transaksi, cabang, pengaju, alasan, waktu), tombol Setujui (modal konfirmasi + peringatan bila shift sudah settle) dan Tolak (catatan opsional). Menu "Persetujuan Void" ditambahkan ke grup Transaksi di sidebar (hanya OWNER/GM) dengan badge jumlah pengajuan `PENDING` via `GET /api/bo/nav-badges`.
- **Jalur approval void async (backend)** — pengajuan void kini bisa diproses Owner/GM tanpa PIN di tempat:
  - **`GET /api/bo/void-requests`** — daftar pengajuan void (default `PENDING`, filter `?status=`) beserta nomor transaksi, nominal, cabang, pengaju, dan alasan. Hanya OWNER/GM.
  - **`POST /api/bo/void-requests/[id]/approve`** — setujui pengajuan: void transaksi (kembalikan stok FIFO + audit log via `performVoidWithinTx`) dan tandai pengajuan `APPROVED` dalam satu transaksi DB. Baris pengajuan dikunci (`FOR UPDATE`) agar approve/reject tidak balapan; pengajuan yang sudah diproses ditolak (409).
  - **`POST /api/bo/void-requests/[id]/reject`** — tolak pengajuan (catatan opsional): tandai `REJECTED`, pulihkan status transaksi `PENDING_VOID` → `COMPLETED`, tulis audit log `VOID_REQUEST_REJECTED`.
- **Peringatan void setelah settlement**. Void pada shift yang sudah di-settle tidak otomatis mencatat refund ke pelanggan — angka settlement adalah snapshot historis. Ditambahkan: (a) catatan peringatan di modal "Ajukan Void Transaksi" (`transaction-list-client.tsx`) agar pengeluaran refund dicatat manual di Keuangan → Pendapatan & Pengeluaran; (b) field `shiftSettled` di `GET /api/bo/void-requests` serta `shiftSettled` + `warning` di response approve, untuk ditampilkan inbox owner.

### Changed
- **Pengajuan void kini men-set transaksi ke `PENDING_VOID`** (`app/api/bo/transactions/[trxNumber]/void-request/route.ts`). Sebelumnya hanya membuat baris `void_requests` tanpa mengubah status transaksi, padahal UI riwayat sudah menampilkan badge "Menunggu Void". Selama menunggu keputusan, transaksi tidak dihitung dalam laporan (laporan hanya menghitung `COMPLETED`); ditolak → kembali `COMPLETED`, disetujui → `VOIDED`.
- **`void-service`**: `assertVoidable` & `performVoidWithinTx` menerima opsi `fromStatuses` (default `['COMPLETED']`) agar jalur approval async dapat mem-void transaksi berstatus `PENDING_VOID`. Jalur sync (PIN Owner) tetap hanya menerima `COMPLETED` — transaksi yang sedang menunggu approval harus diputuskan lewat inbox.

## [1.32.1] - 2026-07-02

### Changed
- **Refactor logika void jadi service reusable** (`lib/services/void-service.ts`). Inti void (validasi kelayakan, pengembalian stok FIFO, set status VOIDED, audit log) diekstrak dari route `app/api/pos/transactions/[id]/void/route.ts` menjadi `assertVoidable`, `performVoidWithinTx` (komposabel di dalam transaksi DB lain), dan `performVoid`. Perilaku & status code jalur void sync (PIN Owner) tidak berubah; ini fondasi untuk jalur approval void async. Ada guard status ganda di dalam transaksi untuk mencegah double-void.

## [1.32.0] - 2026-07-02

### Added
- **Laporan Barang Rusak di dashboard Back Office** (`app/(dashboard)/reports/damaged-goods/`). Halaman baru untuk melihat riwayat barang rusak/kadaluarsa/hilang per periode: filter tanggal (+ filter cabang untuk OWNER/GM), kartu ringkasan (total kerugian, jumlah catatan, breakdown per alasan), dan tabel detail (waktu, cabang, alasan, item + qty + nilai, pelapor, catatan). Peran non-global otomatis dikunci ke cabangnya. Ditambahkan ke menu **Laporan** di sidebar.
- **`GET /api/bo/damaged-goods`** — endpoint laporan barang rusak (auth, filter `startDate`/`endDate`/`branchId`; OWNER/GM lihat semua cabang atau filter, peran lain dikunci ke cabangnya).
- **`getDamagedGoodsReport`** (`lib/services/report-service.ts`) — agregasi catatan barang rusak beserta item, total kerugian, dan breakdown per alasan dalam periode (WIB).

## [1.31.0] - 2026-07-02

### Added
- **Input Barang Rusak di Web POS** (`app/pos/(authenticated)/produk/barang-rusak/`). Halaman baru untuk mencatat barang rusak/kadaluarsa/hilang: cari produk, tambah beberapa item + qty, pilih alasan (RUSAK/EXPIRED/HILANG) dan catatan, lalu simpan. Stok dipotong FIFO dan nilai kerugian (HPP) dihitung otomatis. Menampilkan riwayat shift aktif (atau hari ini bila tidak ada shift) beserta total kerugian. Entry point berupa kartu "Barang Rusak" di hub Produk (`app/pos/(authenticated)/produk/page.tsx`).
- **Kerugian Barang Rusak masuk Laporan Laba Rugi** (`lib/services/report-service.ts`). `getProfitLossReport` kini mengagregasi `damaged_goods.total_loss_value` per cabang dalam periode dan menambah kolom **Kerugian Rusak** serta **Laba Bersih** (`Laba Kotor − Kerugian Rusak`) di halaman (`app/(dashboard)/reports/profit-loss/page.tsx`) dan export CSV (`app/api/bo/reports/profit-loss/export/route.ts`).
- **`GET /api/pos/damaged-goods`** — daftar barang rusak shift/hari ini untuk cabang sesi POS.

### Fixed
- **Celah keamanan API barang rusak** (`app/api/pos/damaged-goods/route.ts`). Endpoint sebelumnya tidak memverifikasi `accessToken` dan mengambil `branchId`/`reportedById` mentah dari body (bisa dipalsukan). Sekarang wajib auth; `branchId` dari sesi POS, `reportedById` dari token, `shiftId` diisi otomatis dari shift OPEN, payload divalidasi Zod, dan barang rusak ditolak (409) bila stok tidak mencukupi (tidak lagi membuat stok minus).

## [1.30.2] - 2026-07-01

### Fixed
- **React warning "Each child in a list should have a unique key" di halaman Hutang/Piutang Internal** (`app/(dashboard)/purchase-orders/internal/payables/_components/payables-client.tsx`). Baris tabel dibungkus Fragment `<>` sementara `key` dipasang pada `<tr>` di dalamnya, bukan pada elemen terluar list. Diganti ke `<Fragment key={p.id}>`.

## [1.30.1] - 2026-07-01

### Added
- **Badge di nav tab Web POS** (`components/pos/pos-nav-tabs.tsx`). Endpoint baru `GET /api/pos/nav-badges` (di-scope ke cabang sesi POS) mengembalikan jumlah item yang perlu tindakan; badge kecil ditumpuk di pojok ikon tab. Di-refresh saat mount, pindah halaman, dan tiap 60 detik.
  - **Kasir** (`/pos`) — jumlah open bill (transaksi ditahan) cabang.
  - **Transfer Masuk** (`/pos/incoming-transfers`) — transfer antar cabang berstatus `IN_TRANSIT` menuju cabang (barang perlu diterima).

## [1.30.0] - 2026-07-01

### Added
- **Badge jumlah item pending di menu sidebar** (`app/(dashboard)/_components/sidebar.tsx`). Endpoint baru `GET /api/bo/nav-badges` mengembalikan jumlah item yang butuh aksi per menu, di-scope ke cabang & peran (OWNER/GM lihat semua cabang, peran lain hanya cabangnya). Badge muncul di item menu; saat grup diciutkan, total badge grup tampil di header. Di-refresh saat mount, pindah halaman, dan tiap 60 detik.
  - **Purchase Orders** — PO `PENDING_APPROVAL`.
  - **Transfer Internal** — transfer antar cabang yang masih berjalan (belum `FULLY_RECEIVED`/`CANCELLED`) yang melibatkan cabang.
  - **Hutang/Piutang Internal** — inter-branch payables `UNPAID`/`PARTIAL`.
  - **Stock Opname** — opname `PENDING`.
  - **Piutang** — piutang pelanggan `UNPAID`/`PARTIAL`.

## [1.29.3] - 2026-07-01

### Added
- **Badge jumlah open bill di tombol "Daftar Tunggu"** (`components/pos/pos-client.tsx`). Jumlah bill tertahan cabang aktif ditampilkan sebagai badge; di-refresh saat halaman dimuat, setelah menahan transaksi, dan setelah drawer Daftar Tunggu ditutup (mencakup lanjutkan/hapus). Badge disembunyikan saat tidak ada bill.

## [1.29.2] - 2026-07-01

### Added
- **Hotkey Web POS: `F8` → Tahan transaksi, `F9` → Pilih pelanggan** (`components/pos/pos-client.tsx`). Aktif dari mana saja saat tidak ada modal terbuka; `F8` hanya jalan bila keranjang berisi item. Hint `kbd` ditambahkan pada tombol Tahan dan baris Pilih Pelanggan di keranjang (`cart-panel.tsx`).

## [1.29.1] - 2026-07-01

### Fixed
- **Hapus/lanjutkan open bill selalu error "Open bill tidak ditemukan"** padahal bill terhapus di DB (`app/api/pos/open-bills/[id]/route.ts`). Penyebab: driver `postgres-js` mengembalikan `RowList` array-like dengan `length === 0` saat `DELETE` tanpa `RETURNING`, sehingga cek 404 selalu terpicu. Route kini memakai `.returning({ id })` dan menentukan 404 dari jumlah baris yang benar-benar terhapus.

## [1.29.0] - 2026-07-01

### Added
- **Open Bill (Tahan Transaksi) di Web POS** (`components/pos/`). Backend (`/api/pos/open-bills`) & tabel `open_bills` sudah ada sebelumnya, kini punya UI penuh:
  - **Tombol "Tahan"** di keranjang (desktop `cart-panel.tsx` & mobile `mobile-cart-bar.tsx`) membuka dialog `hold-bill-dialog.tsx` untuk menyimpan keranjang aktif sebagai bill tertahan (nama bill opsional, default otomatis berdasarkan jam). Keranjang dikosongkan setelah berhasil ditahan.
  - **Drawer "Daftar Tunggu"** (`open-bills-drawer.tsx`) di bar info shift menampilkan daftar bill tertahan cabang aktif (nama, waktu, jumlah item, total). Aksi **Lanjutkan** memuat kembali item ke keranjang lalu menghapus bill dari daftar; aksi **Hapus** membuang bill. Konfirmasi muncul bila keranjang aktif akan tergantikan saat melanjutkan bill.
  - Cart store menambah `restoreCart(items)` untuk memuat ulang item bill ke keranjang (`cart-store.ts`).

## [1.28.2] - 2026-07-01

### Fixed
- **HPP Laporan Penjualan per Produk salah untuk sebagian produk (memakai harga modal UOM tertinggi).** Penyebab: snapshot `transaction_items.cogs` historis sebagian korup — sebagian memakai harga modal UOM tertinggi (mis. per SAK/DUS diterapkan per unit base) dan sebagian ×1000 dari format desimal lama sebelum migrasi 21 Mei 2026. Master cost (`default_cost_price` & `product_uom_costs`) saat ini sudah benar per base UOM.
  - **Report kini menghitung ulang HPP** dari harga modal per base UOM saat ini (`product_uom_costs` UOM dasar → `default_cost_price`) × qty base (`qty × ratio`), memakai snapshot lama hanya bila master cost tidak tersedia (`lib/services/report-service.ts`).
  - **Migrasi data:** 174 baris `transaction_items.cogs` yang menyimpang materiil (>2% & >Rp100) diperbaiki dengan formula yang sama (total HPP baris tsb Rp 223.344.607 → Rp 6.169.555). Backup di tabel `petshop.transaction_items_cogs_bak_20260701`. Laporan Laba Rugi (yang membaca kolom `cogs`) ikut terkoreksi. Script: `apps/db-compare/fix-cogs-highest-uom-20260701.mjs`.
- **Duplikat `product_uom_conversions` menggelembungkan SUM di laporan.** 7 baris duplikat (UOM DUS, rasio identik) dihapus, dan ditambahkan unique constraint `(product_id, uom_id)` untuk mencegah terulang (`packages/db/src/schema/products.ts`).

## [1.28.1] - 2026-07-01

### Changed
- **Laporan Penjualan per Produk — layout muat 1 layar penuh** (`app/(dashboard)/reports/sales-by-product/`). Halaman kini memakai tinggi penuh (`h-full flex flex-col`) sehingga header, filter, kartu nilai stok, dan tabel muat tanpa scroll halaman.
  - **Tabel transaksi produk kini scroll mandiri** di area sendiri (`flex-1 min-h-0 overflow-auto`) dengan header tabel sticky.
  - Saat produk dipilih, tabel laporan menyusut ringkas (produk tunggal) dan sisa ruang diberikan ke tabel transaksi; saat tanpa filter produk, tabel laporan yang mengisi sisa tinggi dan scroll mandiri (header + baris TOTAL sticky).
  - Padding sel tabel & kartu dirampingkan (`py-3`, kartu `p-4`) agar lebih padat.

## [1.28.0] - 2026-07-01

### Added
- **Laporan Penjualan per Produk — filter toko, daftar transaksi, & kartu nilai stok** (`app/(dashboard)/reports/sales-by-product/`).
  - **Filter Toko (opsional)** di form filter — kosong = semua toko. Diteruskan ke `getSalesByProductReport()` (memfilter `transactions.branchId`) dan ikut ke Export CSV (`branchId`).
  - **Kartu Nilai Stok** produk terpilih: total nilai stok saat ini (`qtyRemaining × costPrice`) beserta sisa qty (base UOM), dengan rincian per toko bila stok tersebar di lebih dari satu toko. Service baru `getProductStockValue()`.
  - **Daftar transaksi yang memuat produk terpilih** pada periode & toko terpilih (No. Transaksi, Tanggal, Toko, Qty, Subtotal Produk), maksimal 200 transaksi terbaru. Service baru `getTransactionsWithProduct()`.
  - Kartu nilai stok & daftar transaksi hanya muncul saat sebuah produk dipilih.

## [1.27.0] - 2026-07-01

### Fixed
- **Error `Processing image failed — The PNG is not in RGBA format!` saat dev/build.** `app/favicon.ico` (dan sumbernya `public/icon-512.png`) tersimpan sebagai PNG **RGB** tanpa alpha, sedangkan decoder gambar Next.js/Turbopack mewajibkan **RGBA** untuk entri PNG di dalam ICO. Kedua file digenerate ulang sebagai RGBA (favicon multi-ukuran 16/32/48/64/256 px).

### Added
- **Laporan Penjualan per Produk** (`app/(dashboard)/reports/sales-by-product/`). Halaman laporan baru yang merinci penjualan per produk pada periode pilihan: **Qty Terjual**, **Jumlah Transaksi**, **Pendapatan**, **HPP**, dan **Laba Kotor**, lengkap dengan baris **TOTAL**.
  - Filter tanggal (dengan preset **Hari Ini / Kemarin / Minggu Ini / Bulan Ini**) plus **selector produk opsional** memakai komponen `ProductSelect` yang sudah ada (`components/ui/product-select.tsx`) — kosong = semua produk.
  - Service `getSalesByProductReport()` di `lib/services/report-service.ts` mengagregasi `transactionItems` dari transaksi `COMPLETED`, memakai HPP fallback (`cogs` → `productUomCosts` → `defaultCostPrice × ratio`) yang konsisten dengan Laporan Laba Rugi. Pendapatan = `totalPrice - discountAmount`, diurutkan menurun berdasarkan pendapatan.
  - Export CSV via `app/api/bo/reports/sales-by-product/export/route.ts`.
  - Menu ditambahkan di sidebar grup **Laporan**.

## [1.26.9] - 2026-07-01

### Added
- **Rincian pengeluaran di cetak settlement shift** (`components/pos/settlement-print.tsx`). Struk settlement kini menampilkan section **RINCIAN PENGELUARAN** berisi tiap item pengeluaran (kategori, nominal, waktu, kasir, dan catatan) beserta baris **Total Pengeluaran**, tidak lagi hanya angka total. Berlaku untuk cetak saat tutup shift maupun cetak ulang dari Riwayat Shift.
  - API settle (`app/api/pos/shifts/[id]/settle/route.ts`) kini mengembalikan daftar `expenses` (join ke kategori) pada response settlement.
  - Tipe `ShiftBreakdownSummary` ditambah field `expenses?: ShiftExpenseDetail[]` (`packages/shared/src/types/shift.ts`).

## [1.26.8] - 2026-07-01

### Changed
- **Favicon web kini sama dengan icon PWA.** `app/favicon.ico` (sebelumnya favicon default Next.js) diganti dengan logo Hammielion (kucing + anjing + kasir) yang dibuat dari `public/icon-512.png`. File ICO multi-ukuran (16/32/48/64/256 px) agar tajam di tab browser maupun bookmark.

## [1.26.7] - 2026-07-01

### Added
- **Hotkey di modal pembayaran Web POS** (`components/pos/checkout-modal.tsx`) untuk transaksi lebih cepat tanpa mouse:
  - **`Esc`** → tutup/batal modal (nonaktif saat sedang memproses).
  - **`Alt+1` … `Alt+9`** → pilih metode pembayaran sesuai urutan tombol (mode bayar tunggal).
  - **`F1`** → isi **Uang Pas** (nominal pas sebesar total).
  - **`F2` / `F3` / `F4`** → isi pecahan tunai **20rb / 50rb / 100rb** (hanya saat metode tunai).
  - Setiap tombol terkait diberi label `kbd` kecil sebagai petunjuk hotkey.

## [1.26.6] - 2026-07-01

### Fixed
- **Tombol "Bayar" di Web POS tertutup / harus scroll dulu pada PWA desktop (mode standalone).** Root layout POS (`app/pos/(authenticated)/layout.tsx`) memakai `min-h-dvh` (tinggi *minimum*), sehingga keranjang dengan banyak item membuat seluruh dokumen membesar & ikut ter-scroll, mendorong tombol Bayar ke bawah lipatan. Diubah ke `h-dvh` + `overflow-hidden` (tinggi *tetap* sebesar viewport) agar tombol Bayar selalu terkunci di bawah panel keranjang. `<main>` diberi `overflow-y-auto` supaya halaman menu POS yang panjang (mis. Kelola Produk) tetap bisa di-scroll di dalam area konten.

## [1.26.5] - 2026-07-01

### Added
- **Notifikasi update PWA.** Saat service worker versi baru terdeteksi (deploy baru) sementara tab masih terbuka, muncul banner "Versi baru tersedia" + tombol **Muat ulang** (`app/_components/service-worker-register.tsx`). SW baru kini **menunggu** (tidak `skipWaiting` otomatis) dan hanya mengambil alih setelah user menekan tombol — menghindari mismatch chunk di tengah sesi. Instalasi pertama tetap aktif langsung tanpa banner.
- **Identitas app stabil di manifest** (`id: '/'`) agar browser mengenali PWA sebagai aplikasi yang sama lintas perubahan `start_url`.

### Changed
- **Cache aset statis SW dibatasi maksimal 100 entri** (`public/sw.js`, `trimCache` FIFO) supaya chunk `_next/static` ber-hash dari deploy lama tidak menumpuk tanpa batas. Halaman `/offline` dikecualikan dari pembersihan.

### Fixed
- **Manifest gagal di-parse browser ("Manifest: Line 1, column 1, Syntax error").** `middleware.ts` memproteksi semua path, sedangkan browser mem-fetch `/manifest.webmanifest` **tanpa cookie** → di-redirect 307 ke `/login` (HTML) sehingga gagal di-parse sebagai JSON. Aset PWA (`/manifest.webmanifest`, `/sw.js`, `/offline`, `/icon*`) kini dikecualikan dari proteksi auth. Route lain tetap terjaga.

## [1.26.4] - 2026-06-30

### Added
- **Halaman fallback offline untuk PWA** (`app/offline/page.tsx`). Saat service worker aktif dan koneksi putus, navigasi/refresh tidak lagi menampilkan layar putih melainkan halaman "Tidak ada koneksi" bermerek dengan tombol **Coba lagi**.
  - `public/sw.js` di-naikkan ke `hammielion-static-v2`: precache `/offline` saat `install`, dan request navigasi (`request.mode === 'navigate'`) memakai strategi network-first dengan fallback ke `/offline` bila network gagal. Aset statis & strategi HTML/API-selalu-network lainnya tidak berubah.

### Fixed
- **Atribut `lang` root layout diperbaiki dari `en` → `id`** (`app/layout.tsx`) agar konsisten dengan `lang: 'id'` pada manifest dan konten dashboard berbahasa Indonesia.

## [1.26.3] - 2026-06-30

### Fixed
- **Scan barcode di checkout POS kini mengenali barcode alternatif (`product_barcodes`).** Sebelumnya `GET /api/pos/products?barcode=` hanya mencocokkan `products.barcode` & `products.sku`, sehingga produk dengan barcode tambahan tidak ditemukan saat transaksi (padahal bisa di stock-opname). Query ditambah subquery ke `product_barcodes` agar konsisten dengan `findProductByBarcode`.
- **Scan HID scanner ke kotak cari membuka produk salah.** Saat kotak cari sedang fokus, karakter scanner masuk ke query dan Enter tiba sebelum debounce 300ms, sehingga produk yang dibuka diambil dari daftar basi. Ditambahkan deteksi burst keystroke (`<50ms`/karakter) di `onKeyDown`: bila terdeteksi scan, panel langsung melakukan lookup barcode persis alih-alih membuka item ter-highlight.
- **Scanner kamera tidak fokus pada barcode kecil.** Komponen `BarcodeScanner` kini meminta resolusi tinggi (1920×1080), mengaktifkan continuous autofocus via `applyConstraints({ advanced: [{ focusMode: 'continuous' }] })` setelah stream jalan, dan menampilkan slider zoom bila perangkat mendukungnya — sehingga barcode kecil bisa difokuskan/diperbesar.

## [1.26.2] - 2026-06-29

### Added
- **Copy harga antar cabang kini juga menyalin harga modal (cost price).** Endpoint `POST /api/bo/master-data/prices/copy-branch` menambahkan INSERT kedua ke `product_uom_costs` (tanpa markup). Preview menampilkan jumlah harga jual dan harga modal secara terpisah. Response mencatat total gabungan.

## [1.26.1] - 2026-06-29

### Fixed
- **Harga modal per-satuan (matriks cost) kosong setelah reset master.** `product_uom_costs` ikut terhapus saat wipe dan tidak diisi importer (file hanya punya 1 angka MODAL per produk). Dibangun ulang untuk cabang Toko Pusat dari `default_cost_price`: satuan dasar = modal, satuan konversi = modal × rasio (1.379 baris). `products.default_cost_price` sendiri tetap terisi (932/966; 34 sisanya memang tanpa MODAL di sumber).

## [1.26.0] - 2026-06-29

### Changed
- **Reset total master produk + reimport bersih dari `DAFTARPRODUK.xlsx` (sheet TOKO PUSAT).** Master lama kotor (48 grup nama duplikat/typo → base unit & modal banyak salah). Seluruh produk (1.566) + relasinya dihapus, lalu dibangun ulang 966 produk kanonik dari file.
  - Base unit, modal, harga (tier A=RETAIL, B=RESELLER, C=GROSIR), dan konversi satuan kini bersumber langsung dari file → konsisten, tanpa duplikat.
  - Berat (`weight_gram`) & SKU diisi dari `apps/db-compare/product-weights.csv`.
  - **Histori transaksi aman:** `transaction_items` mempertahankan snapshot nama; 1.274 item di-relink otomatis ke produk baru via nama, 233 sisanya tetap bernama lewat snapshot (product_id NULL).
  - **Konsekuensi yang disetujui:** harga/katalog cabang selain Toko Pusat dikosongkan; histori non-transaksi yang terhapus = `stock_adjustments` (478) & `inter_branch_transfer_items` (131).
  - Tooling di `apps/excel-tools`: `backup-wipe.js`, `wipe-products.js`, `import-daftarproduk.js`, `relink-txn-items.js` (semua punya dry-run). Backup penuh tersimpan sebelum eksekusi.

## [1.25.0] - 2026-06-29

### Added
- **Snapshot identitas produk di item transaksi.** `transaction_items` kini menyimpan `product_name` & `product_sku` yang dibekukan saat penjualan, sehingga struk & riwayat lama tetap akurat walau master produk diubah, di-merge, atau dihapus.
  - Migration `20260629000000_transaction_item_product_snapshot.sql`: tambah kolom + backfill 1.507 baris lama dari master saat ini.
  - `TransactionService.createTransaction` (jalur tunggal untuk POS online, offline-sync, & bulk sale) mengisi snapshot saat insert.
  - Pembacaan riwayat (`api/bo/transactions/[trxNumber]/detail`, halaman POS `history`) memakai `COALESCE(snapshot, nama master)` agar tahan terhadap produk yang hilang.

### Changed
- **FK `transaction_items.product_id` dilonggarkan** jadi nullable + `ON DELETE SET NULL`. Produk yang benar-benar dihapus tidak lagi merusak histori transaksi — `product_id` menjadi NULL, nama tetap terbaca dari snapshot.
  - Void transaksi & proses retur kini melewati / menolak item yang produknya sudah dihapus (stok tidak bisa dikembalikan ke produk yang tiada).
  - Clone-to-cart menyaring item produk terhapus; cetak ulang struk tetap menampilkannya via snapshot.

## [1.24.0] - 2026-06-29

### Changed
- **Re-import katalog produk cabang Toko Pusat dari `DAFTARPRODUK.xlsx`** (sheet TOKO PUSAT, 966 produk) via `apps/excel-tools/import-daftarproduk.js`. Operasi **branch-scoped** agar transaksi & cabang lain tetap utuh:
  - **Harga** cabang Toko Pusat dihapus lalu dibangun ulang (3.098 baris); tier dipetakan **HARGA JUAL A→RETAIL, B→RESELLER, C→GROSIR**. Harga cabang lain **tidak** disentuh.
  - **Konversi satuan** dibangun ulang per-produk dari kolom KONVERSI (`SATUAN 1/2/3`).
  - **Produk** di-upsert by name (95 insert, 871 update); **base unit dipertahankan** untuk produk lama (aman terhadap stok). 28 produk leftover Toko Pusat dinonaktifkan; 572 produk milik cabang lain dibiarkan aktif.
  - **Berat/tonase** (`weight_gram`) & **SKU** diisi dari `apps/db-compare/product-weights.csv` (join by name).
  - 913 transaksi, 1.507 item, dan 567 baris stok tetap utuh (0 orphan).

### Added
- **Tooling impor & backup produk** di `apps/excel-tools`: `import-daftarproduk.js` (dry-run default, `--execute`), `backup-products.js` (dump JSON tabel `products`, `product_prices`, `product_uom_conversions`), dan `restore-products.js` untuk restore dari backup.

## [1.23.0] - 2026-06-28

### Added
- **Backoffice kini menjadi PWA (installable / app-like).** Dashboard bisa di-**Install / Add to Home Screen** dan dibuka mode standalone (fullscreen tanpa address bar) di desktop maupun HP:
  - **Web App Manifest** (`app/manifest.ts` → `/manifest.webmanifest`): nama, `display: standalone`, `theme_color` brand amber `#d97706`, `background_color` `#f9fafb`.
  - **Icon PWA** persegi `192×192`, `512×512`, dan versi **maskable** (`public/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`).
  - **Service worker minimal** (`public/sw.js`) yang **hanya** men-cache aset statis (`/_next/static`, icon, manifest); HTML & API **selalu** dari network agar data dashboard ber-auth tidak pernah basi. SW hanya diregistrasi di **production** (`ServiceWorkerRegister`).
  - Metadata `manifest`, `themeColor`, `appleWebApp`, dan apple-touch-icon ditambahkan di `app/layout.tsx`.
  - **Catatan:** ini PWA installable, **bukan** offline penuh — tetap butuh koneksi untuk data.

## [1.22.1] - 2026-06-28

### Fixed
- **Error tipe pada refactor performa create transaction.** `productIds` di `transaction-service.ts` ter-infer sebagai `unknown[]` (karena `items` bertipe `any`), sehingga `inArray(...)` gagal kompilasi. Ditambahkan anotasi `: number[]` agar typecheck backoffice lolos.

## [1.22.0] - 2026-06-28

### Added
- **Ubah Tier Harga massal di keranjang Web POS.** Tombol **"Ubah Tier"** di header keranjang (`/pos`) membuka dialog pemilih tier; saat dipilih, **semua item di keranjang** langsung di-_re-price_ ke tier tersebut tanpa perlu menghapus & menambah ulang.
  - Tiap item kini menyimpan peta tier harga (`tierPrices`) saat ditambahkan, sehingga ganti tier massal tidak perlu fetch ulang harga.
  - Item yang tidak memiliki tier terpilih **dibiarkan apa adanya** (dialog menampilkan berapa item yang tercakup tiap tier).
  - Item yang menjadi identik (produk+UOM+tier sama) setelah diubah **otomatis digabung** dan qty-nya dijumlahkan.

## [1.21.0] - 2026-06-28

### Added
- **Fitur Pendapatan & Pengeluaran (Arus Kas).** Menu baru **Keuangan** di sidebar untuk mencatat arus kas masuk/keluar per cabang:
  - **CRUD Kategori Kas** (`/cash-flow/categories`): kelola kategori terpisah untuk tipe **Pendapatan** dan **Pengeluaran**. Nama unik per tipe (kategori dengan nama sama boleh ada di tipe berbeda). Kategori yang sudah dipakai transaksi tidak bisa dihapus. Akses mutasi: OWNER, GM, MANAGER.
  - **Pencatatan transaksi kas** (`/cash-flow`): form input dengan **tipe** (pendapatan/pengeluaran), **user input** (otomatis dari sesi login/JWT), **kategori** (daftar mengikuti tipe yang dipilih), **total**, dan **catatan** (opsional). Halaman menampilkan ringkasan total pendapatan, pengeluaran, dan selisih, beserta riwayat transaksi cabang dengan filter per tipe.
- **Tabel baru** `petshop.cash_flow_categories` dan `petshop.cash_flow_entries` (migrasi `20260628000000_cash_flow.sql`). Total disimpan sebagai **integer** (Rupiah), `branch_id` dan `created_by` diisi otomatis dari JWT.
- **Endpoint API**: `GET/POST /api/bo/cash-flow/categories`, `PATCH/DELETE /api/bo/cash-flow/categories/[id]`, `GET/POST /api/bo/cash-flow/entries` (daftar transaksi otomatis difilter per cabang sesuai JWT).

## [1.20.0] - 2026-06-25

### Added
- **Generator & Cetak Label Barcode massal** untuk produk yang belum punya barcode (`Master Data → Cetak Barcode`, `/master-data/products/barcode-print`).
  - **Generate barcode internal EAN-13** (prefix GS1 in-store `2`) yang deterministik & unik dari ID produk. Kode dijamin terbaca scanner dan tidak bentrok dengan barcode pabrikan. Hasil generate **disimpan ke `products.barcode`** sehingga produk langsung bisa di-scan di kasir.
  - **Cetak massal dalam lembar**: pilih produk (multi-select + pilih semua hasil filter), atur **jumlah label per produk**, pilih **preset layout lembar A4** (3×8, 3×11, 4×10, 5×13), dan **offset awal** untuk memakai sisa lembar stiker yang sudah terpakai sebagian. Preview tampil sebelum cetak; render via `window.print()` (bisa Simpan sebagai PDF).
  - Toggle tampilkan **nama produk** & **kode angka** pada label.
- **Endpoint `GET /api/bo/products/without-barcode`** — daftar produk aktif yang belum memiliki barcode.
- **Endpoint `POST /api/bo/products/generate-barcodes`** — bulk-generate barcode EAN-13 internal (idempoten, hanya untuk role `OWNER`/`GM`).
- Dependency baru: `jsbarcode` untuk render barcode EAN-13 ke SVG di sisi client.

## [1.19.0] - 2026-06-24

### Added
- **Stock Opname Besar (FULL) dari admin kini bisa dikerjakan kasir di Web POS.** Sebelumnya admin sudah bisa **memulai SO Besar** dari dashboard (`Inventory → Stock Opname → Mulai SO Besar`) dan endpoint POS-nya (`active-full`, `add-items`) sudah ada, tetapi **belum ada tampilan di POS** untuk mengerjakannya. Kini:
  - Saat ada SO Besar aktif untuk cabang, halaman SO mandiri (`/pos/produk/stock-opname`) menampilkan **banner pemberitahuan** yang mengarahkan kasir ke `/pos/produk/stock-opname/besar`.
  - Alur penghitungan **sama dengan SO mandiri** (hitung buta → review selisih, alasan wajib untuk item ber-selisih), namun hasil hitungan **disimpan ke SO Besar yang dibuat admin** (`PATCH /api/pos/stock-opnames/[id]/add-items`), bukan membuat SO baru.
  - Penghitungan bersifat **bertahap**: kasir bisa menyimpan sebagian, lalu lanjut menghitung produk lain (item di-_upsert_ per produk+UOM). Admin menyetujui SO di dashboard saat sudah lengkap.

### Changed
- Komponen `stock-opname-client.tsx` digeneralisasi dengan prop `mode` (`MANDIRI` | `FULL`) agar UI hitung-buta, scanner, pemilih UOM, dan review selisih dipakai ulang oleh kedua alur. Mode `FULL` mendeteksi SO aktif via `GET /api/pos/stock-opnames/active-full` dan menampilkan status muat/kosong bila tidak ada SO.

## [1.18.0] - 2026-06-24

### Added
- **Stock Opname mandiri dari Web POS (mobile).** Menu **Kelola Produk → Stock Opname** (`/pos/produk/stock-opname`) kini aktif, memungkinkan kasir melakukan SO harian (`DAILY`) lewat HP dengan alur **2 tahap**:
  - **Tahap 1 — Hitung (buta):** pilih produk via pencarian manual, daftar **Produk Laris**/**Terjual Hari Ini**, atau **scan barcode** kamera. Stok sistem **disembunyikan** selama penghitungan agar hitungan objektif. Tiap baris bisa memilih satuan (UOM) dan input jumlah fisik.
  - **Tahap 2 — Review Selisih:** sistem menghitung selisih; hanya item ber-selisih yang ditampilkan (qty sistem vs fisik + nilai rupiah). **Alasan wajib diisi** untuk tiap item ber-selisih sebelum diajukan. SO masuk antrian persetujuan admin di dashboard (status `PENDING`).
- **Endpoint `POST /api/pos/stock-opname/preview`** — menghitung selisih per item tanpa menyimpan (dipakai Tahap 2).
- **Endpoint `GET /api/pos/stock-opname/count-candidates`** — daftar produk kandidat SO tanpa stok (blind count), lengkap dengan opsi UOM; mendukung mode `method`/`q` (browse) dan `barcode` (hasil scan).

### Changed
- Logika perhitungan selisih SO (agregasi UOM + FIFO) diekstrak ke `lib/services/stock-opname.ts` dan dipakai bersama oleh endpoint submit & preview.
- `POST /api/pos/stock-opnames` kini memvalidasi **alasan wajib** dari sisi server bila sebuah item memiliki selisih (pengaman dari bypass).

## [1.17.2] - 2026-06-23

### Fixed
- **Mutasi stok dari transfer antar cabang (PO internal) kini tercatat di halaman Mutasi Stok.** Sebelumnya stok yang masuk ke cabang penerima saat transfer diterima — dan stok yang keluar dari cabang pengirim saat dikirim — tidak pernah muncul di laporan Mutasi Stok karena view mutasi tidak membaca tabel `inter_branch_transfer_items`.
  - Ditambahkan dua sumber mutasi baru: **Transfer Keluar** (`TRANSFER_OUT`, stok berkurang di cabang pengirim, berbasis `qty_shipped`) dan **Transfer Masuk** (`TRANSFER_IN`, stok bertambah di cabang penerima, berbasis `qty_received`).
  - Filter "Jenis Mutasi" di halaman Mutasi Stok kini punya opsi Transfer Keluar & Transfer Masuk; harga satuan memakai HPP saat transfer (`cost_price_at_transfer`).

## [1.17.1] - 2026-06-23

### Changed
- **Catatan pada form PO Internal (Web POS) kini wajib diisi.** Label diubah dari "Catatan (opsional)" menjadi "Catatan *" dan ditambahkan validasi: permintaan transfer tidak dapat dikirim bila catatan kosong.

## [1.17.0] - 2026-06-23

### Added
- **Daftar & detail PO Internal di Web POS.** Tab **PO Internal** (`/pos/internal-order`) kini menampilkan **daftar PO internal yang sudah dibuat di cabang tersebut** (transfer dengan cabang tujuan = cabang aktif), lengkap dengan nomor IBT, cabang pengirim, tanggal, status, dan estimasi nilai.
  - Setiap baris dapat diklik untuk membuka **modal detail** (status, pemohon, penyetuju, daftar produk beserta qty minta/kirim/terima, catatan) via `GET /api/bo/internal-transfers/[id]`.
  - Form pembuatan PO dipindah ke tampilan terpisah yang dibuka lewat tombol **+ Buat PO Internal**; setelah berhasil dibuat, tampilan otomatis kembali ke daftar dan me-refresh data.

### Changed
- **Refactor komponen tab PO Internal.** `internal-order-client.tsx` kini menjadi orkestrator daftar/detail/buat; form pembuatan dipisah ke `internal-order-form.tsx` dan detail ditampilkan oleh `internal-order-detail-modal.tsx`.

## [1.16.0] - 2026-06-23

### Changed
- **Kasir kini dapat melihat & mengonfirmasi Transfer Masuk di Web POS.** Tab **Transfer Masuk** (`/pos/incoming-transfers`) sebelumnya disembunyikan dan diblokir untuk role `KASIR`; kini tab tampil untuk semua role POS dan kasir dapat menerima barang transfer internal yang ditujukan ke cabangnya.
  - Tab navigasi POS selalu menampilkan **Transfer Masuk** (gate `role !== 'KASIR'` dihapus).
  - Halaman `/pos/incoming-transfers` tidak lagi me-redirect kasir ke `/pos`.
  - API `PATCH /api/bo/internal-transfers/[id]/status` menambahkan `KASIR` ke daftar role yang boleh melakukan aksi `receive`. Pembatasan cabang tetap berlaku — kasir hanya bisa menerima transfer yang ditujukan ke cabangnya sendiri.

## [1.15.0] - 2026-06-23

### Added
- **Bypass stok kurang saat konfirmasi pengiriman Transfer Internal (otorisasi PIN Owner).** Pada detail transfer internal, saat admin/gudang mengonfirmasi pengiriman dan qty kirim melebihi **stok sistem** cabang pengirim, pengiriman kini tetap bisa dilanjutkan tanpa harus menurunkan qty.
  - Form pengiriman mendeteksi kekurangan stok dan menampilkan peringatan; tombol berubah menjadi **"Kirim dengan Otorisasi Owner"**.
  - Sebelum dikirim, muncul **challenge PIN Owner** cabang pengirim. PIN divalidasi di server (`argon2`) terhadap owner aktif cabang sumber.
  - Setelah PIN valid, stok cabang pengirim **dipotong penuh sebesar qty kirim** sehingga baris stok produk (unik per cabang) menjadi **minus** sebesar kekurangannya — deficit tetap terekam dan dapat direkonsiliasi via Stock Adjustment / Stock Opname.
  - Aksi bypass dicatat di `audit_logs` (`INTERNAL_TRANSFER_SHIP_STOCK_BYPASS`) berisi user, cabang, nomor IBT, dan rincian item yang kekurangan stok.
  - API `PATCH /api/bo/internal-transfers/[id]/status` menerima parameter opsional `ownerPin`. Tanpa PIN, perilaku lama dipertahankan (pengiriman melebihi stok ditolak `409`).

## [1.14.1] - 2026-06-23

### Added
- **Pagination di Riwayat Transaksi Web POS.** Halaman Riwayat (`/pos/history`) kini dipaginasi (20 transaksi per halaman) sehingga kasir dapat melihat **seluruh** transaksi pada shift aktif, tidak lagi terbatas 50 transaksi terakhir (mode tanggal sebelumnya terbatas 100).
  - Kontrol **‹ Sebelumnya / Berikutnya ›** dengan indikator **Halaman X dari Y** di bagian bawah daftar; nomor halaman tersinkron ke URL (`?page=`).
  - Label ringkasan kini menampilkan **total transaksi sebenarnya** (hasil `COUNT`), bukan jumlah baris yang sedang ditampilkan.
  - Berlaku untuk mode **Shift Aktif** maupun **Pilih Tanggal**. Saat mencari nomor struk, semua hasil yang cocok tetap dimuat sekaligus (pagination nonaktif) dan halaman otomatis kembali ke awal.

## [1.14.0] - 2026-06-23

### Added
- **Filter Customer & Metode Bayar di Riwayat Transaksi.** Halaman Riwayat Transaksi (Dashboard Back Office) menambahkan dua filter baru:
  - **Customer** — input **autocomplete** yang mengambil dari daftar customer yang sudah ada (`GET /api/customers`, cari nama/telepon, debounce 300 ms, navigasi keyboard ↑/↓/Enter, tombol × untuk menghapus). Filter dilakukan berdasarkan customer terpilih (`customerId`), bukan teks bebas.
  - **Metode Bayar** — dropdown daftar metode pembayaran; menampilkan transaksi yang memuat metode terpilih (mendukung transaksi pembayaran campuran), diterapkan via subquery `EXISTS`.
  - Kedua filter ikut tersinkron ke URL (shareable) dan ke tombol **Terapkan**/**Reset Filter**. API `GET /api/bo/transactions` menerima parameter `customerId` dan `paymentMethodId`; total & paginasi tetap akurat.

## [1.13.1] - 2026-06-23

### Changed
- **Header struk tidak lagi menampilkan baris nama cabang.** Karena Nama di Struk sudah dapat diatur per cabang (mewakili identitas cabang), baris nama cabang yang terpisah dihapus dari header struk penjualan & settlement. Header kini ringkas: **Nama di Struk**, alamat, lalu **Telp: kontak**.

## [1.13.0] - 2026-06-23

### Added
- **Konfigurasi header struk per cabang.** Header struk (penjualan & settlement) yang sebelumnya hardcode `HAMMIELION` kini dapat diatur per cabang.
  - **Skema `branches.receipt_name`.** Kolom baru `receipt_name` (varchar 100, NOT NULL, default `HAMMIELION`) untuk menyimpan teks header besar struk per cabang. Migrasi: `20260623000000_add_receipt_name_to_branches.sql`. Field `address` & `phone` cabang yang sudah ada kini ikut dipakai sebagai alamat & kontak di struk.
  - **Pengaturan Cabang.** Form edit cabang (Settings → Cabang) menambahkan input **Nama di Struk** (default `HAMMIELION`). API `PATCH /api/bo/settings/branches/[id]` menerima & memvalidasi `receiptName` (1–100 karakter); hanya OWNER yang dapat mengubah.
  - **Tampilan struk.** Header struk penjualan & laporan settlement kini menampilkan **Nama di Struk** (header besar), nama cabang, **alamat**, dan **Telp: kontak** — semua diambil dari data cabang aktif (mendukung override cabang multi-branch). Default tetap `HAMMIELION` bila belum diisi.

### Fixed
- **Pembayaran non-tunai (Transfer Bank / E-Wallet) tidak terhitung di total omzet settlement shift.** Pada cetak settlement, pembayaran via `BANK_TRANSFER` (mis. TRANSFER_BCA) atau `E-WALLET` muncul di daftar "TRANSAKSI NON-TUNAI" tetapi **tidak ikut** dijumlahkan ke total **Non-Tunai** maupun **OMZET**.
  - **Penyebab:** route `breakdown` (`GET .../breakdown`) dan `settle` (`POST .../settle`) membagi pembayaran per metode hanya menangani tipe `QRIS`, `DEBIT`, dan `CREDIT` untuk non-tunai. Tipe `DEBIT`/`CREDIT` bahkan tidak ada di sistem (legacy), sedangkan tipe non-tunai yang sebenarnya — `BANK_TRANSFER` dan `E-WALLET` — tidak masuk bucket manapun, sehingga nilainya hilang dari total non-tunai dan omzet.
  - **Perbaikan:** logika pembagian dibuat menyeluruh — `BANK_TRANSFER` dipetakan ke `totalSalesDebit`, dan `E-WALLET` (serta metode non-tunai lain di luar `CASH`/`DEBT`/`QRIS`) ke `totalSalesCredit`. Ketiga kolom non-tunai memang selalu dijumlahkan sebagai satu nilai "Non-Tunai" di tampilan, sehingga total kini benar tanpa perubahan skema DB.
  - **Catatan data lama:** shift yang sudah ditutup sebelum perbaikan (mis. 22 Juni) sudah menyimpan breakdown lama di tabel `shift_cashier_breakdown`, sehingga cetak ulang dari Back Office masih menampilkan angka lama. Perbaikan berlaku untuk shift yang ditutup setelah ini.

## [1.12.1] - 2026-06-23

### Fixed
- **Scanner barcode menampilkan kamera blank di HP.** Dua perbaikan: (1) elemen video memakai `autoPlay` dengan `muted`/`playsinline` yang di-set langsung pada properti elemen (bukan hanya atribut React) untuk mengatasi kebijakan autoplay browser mobile; (2) start kamera ditunda satu tick (`setTimeout`) agar tahan terhadap pemanggilan ganda React Strict Mode di dev — sebelumnya preview muncul sepersekian detik lalu blank karena `stop()` dari stream mount pertama ikut menghapus `srcObject` milik stream mount kedua. Constraint kamera belakang juga dilonggarkan ke `facingMode: { ideal: 'environment' }`.
- **Sidebar dashboard backoffice tidak muncul di tampilan mobile.** Sidebar sebelumnya `hidden md:flex` tanpa tombol pembuka, sehingga di layar < 768px navigasi dashboard tidak bisa diakses sama sekali. Kini sidebar menjadi **drawer geser** di mobile: tombol hamburger di pojok kiri header membuka drawer (dengan backdrop), menutup otomatis saat pindah halaman, dan mengunci scroll body saat terbuka. Definisi menu tetap satu sumber (dipakai ulang untuk tampilan desktop & drawer mobile).

## [1.12.0] - 2026-06-22

### Added
- **Menu Kelola Produk mobile di POS Web (barcode & stock opname).** *(dalam pengerjaan)*
  - **Skema `product_barcodes`.** Tabel baru untuk menampung barcode tambahan/alternatif per produk (kasus "kemasan sama, barcode berbeda"). Bersifat additive — `products.barcode` tetap menjadi barcode utama sehingga alur POS, sync bootstrap, dan master-data yang ada tidak terpengaruh. Migrasi: `20260622000000_add_product_barcodes.sql`.
  - **API barcode POS.** Helper lookup terpusat (`lib/services/barcode.ts`) yang mencari produk di kedua sumber barcode sekaligus, plus endpoint: `GET /api/pos/barcodes/lookup` (cari produk dari hasil scan), `GET`/`POST /api/pos/products/[id]/barcodes` (lihat & tambah barcode), `DELETE /api/pos/products/[id]/barcodes/[barcodeId]`. Saat menambah barcode: bila produk belum punya barcode utama, nilai diisi ke `products.barcode`; jika sudah, disimpan sebagai barcode tambahan. Uniqueness divalidasi lintas kedua tabel (konflik → 409).
  - **Menu "Produk" di POS Web (mobile).** Tab baru di navigasi POS berisi hub Kelola Produk. Halaman **Tambah / Scan Barcode**: cari & pilih produk, lihat barcode terdaftar (utama + tambahan), tambah barcode manual atau lewat **kamera HP** (`@zxing/browser`), dan hapus barcode tambahan. Scanner menampilkan peringatan bila bukan koneksi aman (kamera butuh HTTPS).

## [1.11.8] - 2026-06-22

### Fixed
- **Form PO Internal di POS Web: cabang yang dikunci ke kasir sekarang cabang tujuan (penerima), bukan cabang pengirim.** PO Internal adalah permintaan stok **masuk** ke cabang kasir dari cabang lain, sehingga yang seharusnya terkunci adalah cabang tujuan.
  - **Front-end:** untuk role non-global (KASIR, dll), **Cabang Tujuan** kini terkunci ke cabang kasir dan **Cabang Pengirim** yang dapat dipilih. Role OWNER/GM tetap bisa mengubah keduanya.
  - **Back-end:** validasi pembuatan transfer diubah dari `sourceBranchId === branchId` menjadi `destinationBranchId === branchId` agar konsisten — non-global user hanya boleh membuat permintaan transfer **ke** cabangnya sendiri.

## [1.11.7] - 2026-06-22

### Fixed
- **Settlement shift tidak menggabung penjualan kasir yang menyusul (gabung di tengah shift).** Saat kasir 1 buka shift lalu kasir 2 gabung dan melanjutkan sampai tutup toko, ringkasan settlement hanya menampilkan penjualan kasir 1 — transaksi kasir 2 tidak ikut dihitung.
  - **Penyebab:** breakdown (`GET .../breakdown`) dan settle (`POST .../settle`) menghitung per-kasir hanya dengan looping `shifts.assignedCashiers`, yang merupakan snapshot saat **buka** shift. Route `join` hanya membuat baris `shiftCashierSessions` tanpa menambahkan kasir ke `assignedCashiers`, sehingga transaksi kasir yang menyusul tidak pernah masuk perhitungan.
  - **Perbaikan:** daftar kasir untuk breakdown & settle kini diambil dari gabungan (union) `assignedCashiers` + sesi kasir (`shiftCashierSessions`) + `cashierId` aktual pada transaksi & expense shift tersebut. Bersifat self-healing — shift yang sedang terbuka pun kini tutup dengan total yang benar.
  - Route `join` juga ikut menambahkan kasir ke `assignedCashiers` agar jumlah kasir pada laporan shift akurat.
  - **Sembunyikan kasir tanpa aktivitas dari rincian settlement.** Kasir yang gabung shift tapi tidak melakukan penjualan dan tidak ada pengeluaran tidak lagi ditampilkan sebagai baris bernilai 0 di breakdown maupun settlement (dan tidak disimpan ke `shift_cashier_breakdown`).
- **Perbaiki error TypeScript yang menggagalkan build deployment.**
  - `stock-service.ts`: `batches` kini di-resolve dengan `??` sehingga selalu bertipe array (sebelumnya `possibly undefined` saat FIFO deduction).
  - `bootstrap-route.test.ts`: argumen `Request` di-cast agar cocok dengan tipe `NextRequest` yang diharapkan handler `GET`.

## [1.11.6] - 2026-06-22

### Added
- **Pilih produk minim mouse di POS Web (alur keyboard penuh).**
  - **Navigasi panah pada hasil cari.** Tekan `↑`/`↓` untuk memindah sorotan antar kartu produk, lalu `Enter` membuka produk yang **disorot** (sebelumnya `Enter` selalu mengambil produk pertama). Kartu tersorot otomatis di-scroll agar tetap terlihat, dan sorotan ikut mengikuti posisi mouse.
  - **Auto-refokus kotak cari.** Setelah menekan "Tambah ke Keranjang" atau menutup dialog, fokus otomatis kembali ke kotak cari sehingga alur "ketik → Enter → ketik → Enter" berjalan tanpa menyentuh mouse.
  - **Navigasi satuan & harga via keyboard di dialog.** Di dialog Pilih UOM & Harga: `←`/`→` mengganti satuan, `↑`/`↓` mengganti tier harga (petunjuk shortcut muncul di label bila ada lebih dari satu pilihan). `Enter` tetap menambah ke keranjang, `Esc` membatalkan.

## [1.11.5] - 2026-06-22

### Changed
- **Sederhanakan modal Pembayaran POS Web agar muat di layar kecil tanpa scroll.** Tata letak dirapatkan dan disusun ulang supaya kasir bisa fokus tanpa menggulir:
  - **Input Diskon kini collapsible** — disembunyikan di balik chip **+ Diskon** (otomatis tampil bila ada diskon). Tidak lagi memakan ruang di setiap transaksi yang umumnya tanpa diskon.
  - **Toggle Diskon & Bayar Gabungan (Split) digabung jadi sebaris chip** yang ringkas dan menunjukkan status aktif.
  - **Ringkasan total dipadatkan** jadi satu baris (item · subtotal · diskon di kiri, Total besar di kanan).
  - Ritme vertikal antar-bagian dirapatkan (`mb-5/mb-6` → `mb-3/mb-4`) tanpa mengubah ukuran target sentuh tombol utama. Semua fitur (split, hutang, quick fill nominal, kembalian) tetap lengkap.

## [1.11.4] - 2026-06-22

### Added
- **Pilihan satuan + konversi di form Penyesuaian Stok.** User kini bisa memilih satuan (satuan dasar maupun satuan konversi seperti Dus/Karton) saat menyesuaikan stok. Service `getProductsWithStock` mengembalikan `baseUomName` dan daftar `uoms` (base UOM + konversi dari `product_uom_conversions`) per produk.

### Changed
- **Rombak UX form Penyesuaian Stok jadi berbasis tambah/kurang (delta).** Sebelumnya user harus mengetik kuantitas absolut akhir; sekarang cukup memilih mode **+ Tambah Stok** / **− Kurangi Stok**, mengisi jumlah, dan satuan dipilih lewat dropdown inline di sebelah input. Form menampilkan pratinjau "Stok akhir" hasil konversi ke base UOM dan memvalidasi stok tidak cukup sebelum submit.
  - API `POST /api/bo/inventory/stock-adjustment` kini menerima `adjustmentType` (`add`/`subtract`), `qty`, dan `uomId`; jumlah dikonversi ke base UOM (×ratio), HPP dikonversi (÷ratio), lalu kuantitas akhir dihitung dari stok saat ini ± delta sebelum diterapkan.

## [1.11.3] - 2026-06-21

### Fixed
- **Perbaikan pergeseran zona waktu transaksi (+7 jam) di database lokal.** Koneksi database (`createDb` di `@petshop/db`) kini otomatis memaksa parameter session timezone ke `UTC` dengan menyisipkan `options=-c timezone=UTC` ke `DATABASE_URL`. Hal ini memastikan `now()` PostgreSQL mengevaluasi sebagai UTC untuk kolom `timestamp` tanpa timezone, menyelaraskan penyimpanan data baru baik di lingkungan lokal maupun produksi.
- **Sinkronisasi filter rentang tanggal di API dan Web POS.** API filter rentang tanggal (`transactions`, `stock-logs`, `adjustment-logs`, `shifts`, `audit-log`) dan halaman riwayat POS (`resolvedFrom`/`resolvedTo`) kini diparse menggunakan batas offset WIB (`+07:00`) alih-alih `Z` (UTC) atau parser lokal server, agar pencarian filter riwayat transaksi tepat mencakup batas hari WIB (00:00:00 sampai 23:59:59.999 WIB) secara konsisten di semua lingkungan.

## [1.11.2] - 2026-06-21

### Added
- **Bagian "PENJUALAN" di cetak settlement** menampilkan omzet per metode (Tunai / Non-Tunai / Hutang) dengan total **OMZET**. Komponen Tunai = kas penjualan net kembalian (sebelum dipotong pengeluaran).

### Changed
- **Rombak layout cetak settlement untuk hilangkan redundansi.** Sebelumnya beberapa angka tampil berulang (Tunai = Kas Bersih di tiap kasir; Non-Tunai muncul 3x di per-kasir/omzet/total; Kas Penjualan Harus Ada = Kas Bersih). Sekarang:
  - **PENJUALAN** (omzet per metode) jadi ringkasan tunggal di atas.
  - **RINCIAN PER KASIR** selalu tampil (termasuk bila hanya 1 kasir). Baris Tunai = penjualan tunai net, sehingga Tunai − Pengeluaran = Kas Bersih (tidak lagi dua angka kembar). Baris "TOTAL SEMUA KASIR" dihapus.
  - **TRANSAKSI NON-TUNAI** tidak lagi menampilkan baris "Total Non-Tunai" (sudah ada di PENJUALAN).
  - **REKONSILIASI KAS**: derivasi `Kas Penjualan Tunai − Pengeluaran` hanya muncul bila ada pengeluaran; "Kas Penjualan Harus Ada" → "Kas Harus Ada"; modal awal jadi baris info di bawah.

### Fixed
- **Tendered (uang tunai diterima) tidak pernah lagi dicatat sebagai penjualan.** Sebelumnya `totalSalesCash` & `totalSales` di breakdown shift menyimpan nilai *tendered* (termasuk kembalian), sehingga kolom "Cash" & "Total Jual" di detail Riwayat Shift menggelembung sebesar kembalian. Sekarang yang disimpan adalah nilai **NET** (setelah kembalian): `totalSalesCash = ΣCASH − kembalian`, `totalSales = net penjualan (omzet)`, `expectedCash = totalSalesCash(net) − pengeluaran`. Diterapkan di endpoint `settle`, `force-close`, dan `breakdown` (preview). Nilai `expectedCash`/variance tidak berubah. (Catatan: data shift lama yang sudah ditutup perlu di-backfill agar ikut terkoreksi.)

### Changed
- **Baris "Tunai" di RINCIAN PER KASIR cetak settlement kini menampilkan nilai kas bersih** (sudah dikurangi kembalian & pengeluaran), bukan lagi penjualan tunai bruto. Sebelumnya nilainya ambigu karena berbeda dengan baris "Kas Bersih" sehingga membingungkan user. Berlaku juga untuk baris Tunai pada "TOTAL SEMUA KASIR".

## [1.11.1] - 2026-06-21

### Fixed
- **Semua tampilan & cetakan tanggal/waktu kini konsisten WIB (Asia/Jakarta).** Sebelumnya format tanggal tidak meng-set timezone, sehingga yang dirender di server (UTC) tergeser 7 jam dari WIB (mis. cetak settlement, header tanggal dashboard, "Dibuat pada" laporan nilai stok, nama bill default). Timestamp di DB tetap UTC; perbaikan murni di lapisan format.
  - Helper bersama baru `formatWIB(date, options)` di `@petshop/shared` (memaksa `timeZone: 'Asia/Jakarta'`), plus preset `formatDate`, `formatDateTime`, `formatDateTimeShort`, `formatTime`, `formatDateLong`.
  - Semua call site `toLocaleDateString`/`toLocaleTimeString`/`Intl.DateTimeFormat` untuk tanggal di backoffice dialihkan ke helper ini (struk POS, riwayat transaksi & shift, settlement, PO, transfer internal, audit log, stock/adjustment logs, retur, piutang, dll).

## [1.11.0] - 2026-06-20

### Added
- **Daftar transaksi non-tunai di cetak settlement** (kolom: Tgl | Nominal | Metode, Nominal rata kiri) beserta total non-tunai. Data diambil dari pembayaran bertipe QRIS/Debit/Kredit pada shift (`CASH` & `DEBT`/Hutang tidak termasuk).
  - Field baru `nonCashPayments` di `ShiftBreakdownSummary` (`@petshop/shared`), diisi oleh endpoint `settle` & `GET /api/bo/shifts/[id]`.
- **Baris "TOTAL SEMUA KASIR"** pada rincian per kasir di cetak settlement (muncul bila shift punya lebih dari satu kasir): total tunai, non-tunai, hutang, pengeluaran, dan kas bersih.

### Changed
- **Hapus footer tanda tangan** (Kasir/Penyetor) pada cetak settlement.

## [1.10.0] - 2026-06-20

### Added
- **Cetak laporan settlement shift (thermal 80mm).** Setelah shift ditutup, muncul layar sukses dengan tombol "🖨️ Cetak Settlement" dan "Selesai".
  - Komponen baru `settlement-print.tsx`: header toko, info shift (buka/tutup/ditutup oleh), rincian penjualan per kasir (tunai, non-tunai, hutang, pengeluaran, kas bersih), rekonsiliasi (modal terpisah, kas harus ada, kas disetor, selisih), catatan settlement, dan kolom tanda tangan kasir/penyetor.
  - `settlement-client.tsx` kini menahan respons `settle` untuk menampilkan ringkasan + opsi cetak sebelum kembali ke POS (sebelumnya langsung redirect).
  - `page.tsx` settlement meneruskan `branchName` & `cashierName` dari JWT untuk dicetak.
- **Cetak ulang settlement dari Riwayat Shift.** Modal detail shift (`shift-history-client.tsx`) kini punya tombol "🖨️ Cetak Settlement" untuk shift yang sudah ditutup (CLOSED/FORCE_CLOSED), memakai ulang komponen `settlement-print.tsx`.

## [1.9.1] - 2026-06-20

### Changed
- **Modal dipisahkan dari rekonsiliasi kas settlement (modal terpisah, dikembalikan utuh).** Melengkapi 1.9.0:
  - Ekspektasi kas = **net cash penjualan** = `Σ(tunai diterima) − kembalian − pengeluaran tunai` (pengurangan kembalian dari 1.9.0 tetap dipertahankan).
  - `total_closing_cash_expected` & input kas fisik kini **hanya net cash penjualan (di luar modal)**; modal awal **tidak lagi dijumlahkan** ke ekspektasi kas.
  - UI settlement (`settlement-client.tsx`): input berlabel "Total Uang Tunai di Luar Modal", modal ditampilkan terpisah sebagai info, selisih dihitung dari net cash penjualan saja.
  - Riwayat shift: kolom breakdown "Kas Bersih" diganti "Kas Penjualan".
  - Berlaku di `settle`, `breakdown`, dan `force-close`.

## [1.9.0] - 2026-06-20

### Fixed
- **Settlement shift salah hitung kas (kembalian & modal):** kalkulasi kas yang harus ada di laci sebelumnya keliru sehingga setiap shift dengan kembalian selalu tampak "kurang".
  - **Kembalian kini dikurangi dari kas tunai.** Sebelumnya `totalSalesCash` memakai nominal uang yang diserahkan customer (tendered) tanpa mengurangi kembalian (`changeAmount`) yang keluar dari laci. Rumus diperbaiki menjadi `kas tunai bersih = Σ(tunai diterima) − Σ(kembalian)`.
  - **Modal awal tidak lagi dibagi per kasir.** Sebelumnya modal dibagi rata (`floor(openingCash / jumlahKasir)`) sehingga sisa pembagian hilang dan ekspektasi kas per kasir tidak akurat. Kini modal dihitung utuh sekali di level shift.
  - Rumus final: `Kas Harus Ada = Modal Awal + Σ(kas tunai bersih per kasir) − Σ(pengeluaran tunai)`.
  - Berlaku di `POST /api/pos/shifts/[id]/settle`, `GET /api/pos/shifts/[id]/breakdown`, dan `POST /api/pos/shifts/[id]/force-close`. Shift yang sudah ditutup sebelumnya tidak ikut dihitung ulang (data lama tetap).

### Changed
- **Rekonsiliasi kas settlement jadi per-shift (satu laci), bukan per kasir.** Karena kasir berbagi satu laci, input kas fisik saat settlement (`settlement-client.tsx`) kini berupa **satu** kolom "Kas Fisik di Laci" beserta selisihnya, bukan input per kasir. Rincian penjualan per kasir tetap ditampilkan sebagai informasi.
  - Di riwayat shift (`shift-history`), tabel breakdown kasir menyederhanakan kolom rekonsiliasi per-kasir (Modal Share/Kas Expected/Kas Real/Selisih) menjadi satu kolom "Kas Bersih"; angka Expected/Real/Selisih level shift tetap di header detail.

### Added
- **Verifikasi auth pada API shift settlement:** route `settle`, `breakdown`, dan `force-close` kini memverifikasi `accessToken` (sebelumnya tidak ada). Operasi `settle` dan `force-close` juga dibungkus dalam satu transaksi DB agar tidak setengah jalan bila gagal.

## [1.8.2] - 2026-06-20

### Fixed
- **History POS web kosong saat shift dibuka akun lain:** mode shift pada halaman riwayat (`/pos/history`) sebelumnya memfilter `cashierId = user yang login`, sehingga ketika shift dibuka/diisi transaksi oleh akun lain lalu dibuka oleh akun berbeda (mis. owner yang join shift), daftar transaksi tampil kosong. Filter `cashierId` dihapus di mode shift sehingga menampilkan semua transaksi pada shift aktif tersebut, lintas kasir yang join.

## [1.8.1] - 2026-06-20

### Changed
- **Struk penjualan dirapatkan & ganti font:** font struk diganti dari `monospace` ke jenis condensed (`Arial Narrow`) dengan `letter-spacing` dirapatkan (-0.4px) dan `line-height` lebih padat, sehingga karakter tidak terlalu renggang (`receipt-print.tsx`).

### Added
- **Nama pelanggan & diskon tampil di struk:** nama customer (jika ada) kini ikut tercetak di struk penjualan, baik saat checkout (`checkout-modal.tsx` → `pos-client.tsx`) maupun cetak ulang dari riwayat transaksi (query history di-`leftJoin` ke tabel `customers`). Baris diskon juga dipastikan muncul saat transaksi memiliki potongan.

## [1.8.0] - 2026-06-20

### Added
- **Split payment (bayar gabungan) di POS web:** kasir dapat melunasi satu transaksi dengan beberapa metode pembayaran sekaligus pada modal pembayaran (`checkout-modal.tsx`).
  - Tombol "Bayar Gabungan (Split)" mengalihkan modal ke editor multi-metode; "← Bayar Tunggal" untuk kembali ke mode lama.
  - Setiap baris pembayaran punya dropdown metode + input nominal (format ribuan otomatis). Tombol "+ Tambah Metode" menambah baris, dan tombol "Isi Sisa" mengisi kekurangan ke baris terkait.
  - Ringkasan menampilkan Total Terbayar, Sisa (jika kurang), dan Jumlah Hutang (jika ada baris bertipe Hutang). Tombol proses aktif saat total terbayar ≥ total transaksi.
  - Baris bertipe Hutang menghasilkan pencatatan piutang otomatis (memerlukan customer terpilih) lengkap dengan input jatuh tempo; kembalian dihitung saat ada kelebihan bayar tunai tanpa hutang.
  - Rincian semua metode pembayaran dikirim ke `POST /api/pos/transactions` lewat array `payments` (sudah didukung `TransactionService`), serta tercetak per baris di struk penjualan dan ringkasan transaksi berhasil.

## [1.7.1] - 2026-06-20

### Changed
- **Semua fitur terkait pelanggan kini dapat diakses oleh semua role:** seluruh batasan role pada modul pelanggan dihapus, sehingga setiap pengguna yang sudah login (termasuk KASIR dan GUDANG) dapat:
  - Menambah, mengubah, dan menghapus data customer (`POST/PUT/DELETE /api/bo/customers` & `/api/bo/customers/[id]`).
  - Melihat dan mencatat utang customer serta mencatat pembayaran utang (`POST /api/bo/customers/[id]/debts` & `/api/bo/customers/[id]/debts/[debtId]/pay`).
  - Membuka tab Hutang pada halaman detail customer (sebelumnya hanya OWNER/GM/MANAGER/FINANCE).
  - Mengakses Laporan Piutang (`/reports/receivables`) — menu sidebar dan halaman tidak lagi dibatasi role.

## [1.7.0] - 2026-06-20

### Added
- **Master Data Metode Pembayaran — CRUD lengkap:** halaman `/master-data/payment-methods` untuk mengelola daftar metode pembayaran yang tersedia di kasir.
  - Tabel menampilkan nama dan tipe (Tunai, Transfer Bank, E-Wallet, QRIS, Hutang).
  - Form tambah/edit di modal dengan field nama dan dropdown tipe.
  - Konfirmasi hapus; metode pembayaran yang sudah dipakai pada transaksi tidak dapat dihapus.
  - API route `GET/POST /api/bo/master-data/payment-methods` dan `PATCH/DELETE /api/bo/master-data/payment-methods/[id]` dengan auth, validasi Zod, cek duplikat nama, dan proteksi role (hanya OWNER & GM).
  - Menu "Metode Pembayaran" ditambahkan ke grup Master Data pada sidebar.

## [1.6.0] - 2026-06-20

### Added
- **Diskon nominal per transaksi di POS web:** kasir dapat memasukkan potongan harga berupa nominal rupiah langsung (bukan persentase) pada modal pembayaran (`checkout-modal.tsx`).
  - Input "Diskon (Rp)" dengan format ribuan otomatis. Diskon dibatasi maksimal sebesar subtotal (tidak bisa membuat total negatif).
  - Ringkasan pembayaran menampilkan Subtotal, Diskon, dan Total bersih. Validasi jumlah bayar, tombol "Uang Pas", pecahan cepat, dan jumlah hutang semuanya mengikuti total bersih (setelah diskon).
  - Diskon dikirim ke `POST /api/pos/transactions` lewat `totals.discountTotal` (subtotal kotor di `totals.subtotal`, total bersih di `totals.grandTotal`) dan tersimpan di `transactions.discount_amount`.
  - Struk penjualan mencetak baris Subtotal dan Diskon saat diskon > 0.

## [1.5.0] - 2026-06-20

### Changed
- **Penjualan produk stok 0 (oversell) kini diizinkan — stok minus tetap tercatat:** kasir dapat menjual produk meski stok 0 atau tidak mencukupi, tanpa otorisasi tambahan. Stok agregat (`product_stocks.qty`) akan turun menjadi negatif dan tercatat apa adanya.
  - **Backend:** `TransactionService.createTransaction` tidak lagi memblokir transaksi karena stok kurang (validasi inventory dihapus). `StockService.deductStock` menerima parameter `allowNegative` (transaksi POS mengirim `true`): batch yang ada dikuras via FIFO, sisa kekurangan dicatat sebagai stok minus. Jika row aggregate belum ada, dibuat baru dengan nilai negatif (upsert).
  - **HPP porsi oversell:** untuk qty yang melebihi stok batch, HPP dihitung dari `products.defaultCostPrice`.
  - **FIFO engine (`fifoDeduct`):** menerima flag `allowNegative` dan mengembalikan `shortfallQty` (qty yang tidak tertutup batch). Tanpa flag, perilaku lama (gagal jika stok kurang) tetap dipertahankan untuk retur, barang rusak, dan reverse-receiving.
  - **POS web:** dialog UOM & harga tidak lagi memblokir qty melebihi stok — qty bisa dinaikkan bebas, satuan dengan stok habis tetap dapat dipilih, dengan peringatan "Stok akan tercatat minus". Kartu produk menandai stok 0/minus dengan warna amber.

## [1.4.0] - 2026-06-19

### Added
- **Master Data Supplier — CRUD lengkap:** halaman `/master-data/suppliers` untuk mengelola daftar supplier.
  - Tabel menampilkan nama, kontak, telepon, email, dan termin pembayaran.
  - Form tambah/edit di modal dengan field: nama, nama kontak, telepon, email, rekening bank, alamat, dan termin pembayaran (hari).
  - Konfirmasi hapus; supplier yang memiliki riwayat purchase order tidak dapat dihapus.
  - API route `GET/POST /api/bo/master-data/suppliers` dan `PUT/DELETE /api/bo/master-data/suppliers/[id]` dengan auth, validasi Zod, dan cek duplikat nama.
  - Hanya role Owner dan GM yang dapat menambah, mengubah, atau menghapus supplier.

## [1.3.0] - 2026-06-13

### Added
- **Utang Piutang Customer — penjualan kredit & laporan piutang:** fitur hutang customer kini berfungsi penuh dari hulu ke hilir.
  - **Pembuatan hutang terpusat:** `TransactionService.createTransaction` otomatis mencatat `customer_debts` ketika ada baris pembayaran bertipe `DEBT`. Karena Bulk Sale, POS online, dan POS offline-sync semua memakai service ini, ketiganya langsung mendukung penjualan kredit.
  - **Bulk Sale:** opsi "Penjualan Kredit (Hutang)" dengan uang muka (DP) opsional dan tanggal jatuh tempo. Sisa setelah DP dicatat sebagai hutang.
  - **POS:** memilih metode pembayaran "Hutang" mencatat seluruh total sebagai hutang (wajib pilih customer, jatuh tempo opsional).
  - **Input hutang manual:** endpoint `POST /api/bo/customers/[id]/debts` dan tombol "Tambah Hutang Manual" di halaman detail customer untuk mencatat hutang tanpa transaksi (mis. saldo awal piutang).
  - **Laporan Piutang terpusat:** halaman `/reports/receivables` (menu Laporan → Piutang) menampilkan seluruh hutang belum lunas lintas customer & cabang, ringkasan total outstanding & jatuh tempo terlewat, filter status/pencarian, dan aksi catat pembayaran. Akses: Owner, GM, Manager, Finance.
  - **Jatuh tempo:** kolom `due_at` kini diisi; hutang yang lewat jatuh tempo ditandai di halaman detail customer & laporan piutang.

### Changed
- **Schema `customer_debts` & `debt_payments`:** penambahan kolom `branch_id`, `note`, `created_by` (customer_debts) dan `note`, `created_by` (debt_payments) untuk pelaporan per cabang, keterangan, dan audit. Catatan pembayaran (`note`) kini benar-benar tersimpan.

## [1.2.78] - 2026-06-13

### Fixed
- **Master Data Customer — gagal tambah customer baru:** form mengirim `null` untuk field opsional yang dikosongkan (telepon, email, alamat), tetapi `createSchema` di API POST hanya menerima `string | undefined` sehingga validasi Zod selalu gagal dengan status 400. Field `code`, `phone`, `email`, dan `address` pada schema create kini diberi `.nullable()` agar konsisten dengan schema update (PUT) yang sudah berfungsi.

---

## [1.2.77] - 2026-06-13

### Fixed
- **Bulk Sale — tier harga & harga kosong setelah produk dipilih:** API mengembalikan kolom harga dengan nama field `tierType`, padahal komponen klien (tipe `BulkSalePriceOption` & dropdown Tier) membaca `priceTier`. Akibatnya tier harga selalu blank dan harga/subtotal tidak terisi. API bulk sale kini menambahkan field `priceTier` (dipetakan dari `tierType`) pada tiap harga sehingga dropdown tier dan harga otomatis terisi saat produk ditambahkan.

---

## [1.2.76] - 2026-06-13

### Fixed
- **Bulk Sale — produk tidak muncul di kolom pencarian:** seluruh produk memiliki `sku` kosong (NULL) sehingga API mengembalikan `code: null`, lalu divalidasi gugur di sisi klien (`code` wajib string) dan setiap produk tersaring habis — dropdown selalu kosong. API bulk sale kini mengisi `code` dengan `COALESCE(sku, barcode, '')` sehingga selalu berupa string dan menampilkan barcode sebagai identitas produk.

---

## [1.2.75] - 2026-06-13

### Fixed
- **Master Data Produk — gagal simpan "UOM yang dipilih bukan UOM dasar":** validasi pembuatan/perubahan produk mengharuskan `units_of_measure.is_base = true`, padahal tidak ada satu pun UOM yang ditandai sebagai satuan dasar sehingga semua produk gagal disimpan. Validasi `isBase` dihapus dari API produk; UOM mana pun kini bisa dijadikan satuan dasar produk (konsisten dengan cara `isBase` diturunkan per-produk di halaman detail). Pengecekan keberadaan UOM tetap dipertahankan.

---

## [1.2.74] - 2026-06-13

### Changed
- **POS — keyboard shortcut untuk minim klik di PC:**
  - `F2` → fokus ke kotak pencarian produk dari mana saja
  - `Enter` di kotak cari → langsung buka produk pertama di hasil
  - Kotak cari auto-focus saat halaman dimuat
  - `Enter` di dialog pilih UOM/harga → konfirmasi tambah ke keranjang (input qty auto-focus)
  - `F10` → buka modal pembayaran (Bayar) dari mana saja
  - `Enter` di input nominal bayar → proses pembayaran
  - `Enter` di layar sukses transaksi → langsung transaksi baru
  - Hint shortcut ditampilkan di tombol Bayar (`F10`), Tambah ke Keranjang (`Enter`), dan Proses Pembayaran (`Enter`)

---

## [1.2.73] - 2026-06-13

### Changed
- **POS — sembunyikan menu Penerimaan:** tab navigasi Penerimaan dihapus dari nav POS.

---

## [1.2.72] - 2026-06-13

### Fixed
- **POS — nomor struk salah (TRX-1):** client membaca field `receiptNumber` yang tidak ada, seharusnya `trxNumber`. Nomor struk kini menampilkan format yang benar, contoh `TRX-20260613-XXXX`.

---

## [1.2.71] - 2026-06-13

### Fixed
- **Tambah Produk — dropdown UOM kosong:** dropdown UOM Dasar di form tambah/edit produk tidak menampilkan pilihan karena hanya memfilter UOM dengan `isBase = true`, padahal default saat buat UOM adalah `false`. Filter dihapus sehingga semua satuan ukur kini tampil di dropdown.

---

## [1.2.70] - 2026-06-12

### Added
- Menambahkan halaman **Bulk Sale** di backoffice untuk input transaksi penjualan banyak produk dengan pilihan customer, branch, UOM, tier harga, diskon nominal, cetak struk, dan cetak surat jalan.

---

## [1.2.69] - 2026-06-12

### Fixed
- **Manajemen Harga — build backoffice gagal karena type error:** hasil query `cost_price` dari `db.execute` kini diberi tipe row secara eksplisit sehingga Next.js build tidak lagi gagal pada cast data harga modal.

---
## [1.2.68] - 2026-06-12

### Added
- **Manajemen Harga — hint shortcut keyboard di atas tabel:** ↑↓, Enter, Tab, dan Ctrl+S ditampilkan sebagai badge `<kbd>` di sebelah kanan baris summary, tepat sebelum tabel harga.

---

## [1.2.67] - 2026-06-12

### Fixed
- **Manajemen Harga — 500 error saat ambil data harga:** query `cost_price` dipisah ke query terpisah dengan try/catch; jika tabel `product_uom_costs` belum ada di DB (migration belum jalan), halaman tetap bisa dimuat dan kolom Harga Modal tampil kosong (null) tanpa mematikan seluruh endpoint.

---

## [1.2.66] - 2026-06-12

### Fixed
- **Manajemen Harga — loading state awal salah:** `isLoading` diinisialisasi `true` sehingga skeleton langsung tampil saat halaman dibuka; sebelumnya nilai awal `false` menyebabkan "Tidak ada data" muncul sesaat sebelum data dimuat.

### Added
- **Manajemen Harga — skeleton loading tabel:** tampilan loading kini berupa skeleton tabel 8 baris yang menyerupai struktur kolom asli (Produk, UOM, Harga Modal, RETAIL/RESELLER/GROSIR/MEMBER), menggantikan teks "Memuat data..." yang kurang informatif.

---

## [1.2.65] - 2026-06-12

### Added
- **Manajemen Harga — kolom Harga Modal per UOM:** Halaman `/master-data/prices` kini menampilkan kolom "Harga Modal" di samping harga jual per tier. Pengguna dapat mengedit harga modal langsung dari tabel (inline edit), dan perubahan disimpan bersama harga jual dalam satu kali klik Simpan atau Ctrl+S.

---
## [1.2.64] - 2026-06-12

### Fixed
- **Internal Transfer — type error `expiryDate` saat ship:** `firstExpiryDate` bertipe `Date` (dari kolom timestamp `productStockBatches`) dikonversi ke ISO string sebelum di-set ke `interBranchTransferItems.expiryDate` yang bertipe `varchar`; sebelumnya build gagal dengan type error.

---

## [1.2.63] - 2026-06-11

### Fixed

- Memperketat stock opname POS agar submit, tambah item, approve, reject, skip, dan baca data selalu mengambil cabang serta pengguna dari sesi terautentikasi, sekaligus menolak spoofing branch dan actor dari payload request.
- Memperketat create, history, dan halaman stock opname Backoffice agar akses manager tetap terbatas pada cabang sesi dan error dikembalikan secara aman.

---

## [1.2.62] - 2026-06-11

### Fixed

- Memperketat endpoint penerimaan Purchase Order POS agar actor, cabang, item PO, dan qty diterima tidak dapat dipalsukan dari payload request.

---

## [1.2.61] - 2026-06-11

### Fixed

- Memperketat endpoint bootstrap, snapshot stok, user POS, dan open bill agar akses cabang selalu mengikuti sesi POS.

---

## [1.2.60] - 2026-06-11

### Fixed

- Memperketat sinkronisasi transaksi POS agar branch, kasir, shift, dan flag oversell tidak dapat dipalsukan dari payload request.

---

## [1.2.59] - 2026-06-11

### Fixed

- Memperketat otorisasi Purchase Order dan hutang supplier agar role, actor, branch, dan pembayaran tidak dapat dipalsukan dari payload request.

---
## [1.2.58] - 2026-06-12

### Fixed
- **Internal Transfer — false STOK_PERLU_PECAH saat UOM ratio desimal:** kondisi `remainingInBase > 0` diganti `> 1e-9` untuk toleransi floating-point; sebelumnya aritmetika JS bisa meninggalkan residu `1e-15` setelah deduct cukup stok dengan ratio seperti 0.1 atau 0.5, menyebabkan transfer valid diblok dengan error palsu.

---

## [1.2.57] - 2026-06-12

### Fixed
- **Internal Transfer — pesan error STOK_PERLU_PECAH lebih informatif (M-1):** error kini menyertakan nomor produk (`#ID`) yang bermasalah dan menjelaskan dua opsi tindakan: kurangi qty agar sesuai kelipatan satuan, atau pecah stok via Stock Adjustment.
- **Internal Transfer — validasi notes partial receive di client (M-2):** `handleReceiveSubmit` sekarang memvalidasi sebelum request dikirim bahwa setiap item yang qty-terimanya kurang dari sisa kirim sudah diisi alasannya; error muncul langsung di UI dengan nama produk spesifik tanpa perlu round-trip ke server.

---

## [1.2.56] - 2026-06-12

### Fixed
- **Internal Transfer — kalkulasi stok tersedia konsisten dengan logika pengiriman:** stock-check kini mengumpulkan total base unit dari semua baris stok terlebih dahulu lalu membagi sekali dengan `Math.floor`, menggantikan pola sum-of-floors per baris yang bisa menghasilkan angka lebih kecil dari aktual. Hasilnya sekarang konsisten dengan validasi di ship action.
- **Internal Transfer — batch query stock-check (M-3):** query stock-check tidak lagi N+1 per item; semua produk, konversi UOM, dan stok diambil dalam 3 query flat lalu di-group di memory, mengurangi beban DB secara signifikan untuk transfer dengan banyak item.

---

## [1.2.55] - 2026-06-12

### Fixed
- **Internal Transfer — eliminasi race condition penomoran IBT:** generasi nomor IBT (COUNT + 1) kini dilindungi `pg_advisory_xact_lock` level transaksi; request simultan antri satu per satu dan tidak lagi menghasilkan duplikat nomor yang berakhir dengan error 409.

---

## [1.2.54] - 2026-06-12

### Fixed
- **Internal Transfer — expiry date batch diteruskan ke cabang tujuan:** saat ship, expiry date batch pertama yang dideduct (FIFO = tertua) kini disimpan ke `interBranchTransferItems.expiryDate`; saat receive, nilai tersebut diteruskan ke `StockService.addStock` sehingga batch baru di cabang tujuan mewarisi expiry date asli dari batch sumber, bukan null.

---

## [1.2.53] - 2026-06-12

### Added
- **Payable Antar Cabang — fitur hapus hutang (waive):** endpoint `PATCH /api/bo/inter-branch-payables/[id]/waive` untuk Owner dan GM; melengkapi status `WAIVED` yang sudah ada di guard pembayaran dan display UI tetapi belum punya endpoint. UI payables menambahkan tab "Dihapus" dan tombol "Hapus Hutang" dengan konfirmasi inline.

---

## [1.2.52] - 2026-06-12

### Fixed
- **Internal Transfer — validasi UOM conversion wajib saat ship & stock-check:** fallback diam-diam ke ratio = 1 ketika satuan ukur transfer atau stok tidak terdefinisi di `productUomConversions` dihapus. Sekarang sistem melempar error eksplisit (`409`) dengan pesan yang mengarahkan user ke master data produk, mencegah deduction stok yang salah tanpa peringatan.
- **Internal Transfer — penyatuan update status transaksi:** pola double-update pada action `receive` (update pertama tanpa mengubah status, update kedua mengisi status final) diganti menjadi satu SELECT fail-fast di awal dan satu UPDATE tunggal di akhir untuk semua action, mencegah potensi inconsistent state dan memperjelas alur transaksi DB.
- **Internal Transfer — auto-fill harga modal saat buat transfer:** item dengan `costPrice = 0` kini otomatis diisi dari `productUomCosts` cabang sumber (per produk + satuan), dengan fallback ke `defaultCostPrice × ratio konversi UOM`, sebelum transfer disimpan; mencegah payable tercatat dengan nilai nol akibat kelalaian input.

---

## [1.2.51] - 2026-06-11

### Added

- **POS API — sinkronisasi harga modal per cabang & UOM:** bootstrap POS
  dan pencarian produk POS kini mengirim `product_uom_costs` sesuai cabang.
  POS desktop, payload transaksi penjualan, sync batch, HPP server, cart,
  dan grid kasir tidak diubah pada milestone ini.

---

## [1.2.50] - 2026-06-11

### Fixed
- **Laporan Laba Rugi — fallback HPP per cabang & UOM:** item transaksi lama tanpa `cogs` kini menghitung HPP dari `product_uom_costs` sesuai cabang, produk, dan satuan transaksi sebelum fallback ke `defaultCostPrice`; nilai `cogs` transaksi yang sudah tersimpan tetap dipakai apa adanya.

---

## [1.2.49] - 2026-06-11

### Added

- **Inventory — harga modal default per cabang & UOM:** penambahan stok dari stock opname dan manual adjustment tanpa HPP eksplisit kini memakai `product_uom_costs` sebagai fallback. HPP eksplisit dari PO, retur, void transaksi, dan internal transfer tetap tidak diubah.

---

## [1.2.48] - 2026-06-11

### Added

- **Master Data Produk — harga modal per cabang & UOM:** tambah tabel `product_uom_costs`, API detail produk untuk simpan/muat harga modal per cabang dan satuan, serta tab "Harga Modal" di detail produk. Milestone ini hanya mengelola data master; stok, laporan, dan POS belum diubah.

---

## [1.2.47] - 2026-06-11

### Fixed

- **Manajemen Harga — debounce double-fetch:** filter cabang, kategori, search, dan page digabung ke satu state objek; reset `page` ke 1 kini atomik dengan perubahan search sehingga tidak ada lagi dua request berurutan saat mengetik di kotak pencarian

### Changed

- **Manajemen Harga — grouping multi-UOM:** produk dengan lebih dari satu UOM kini ditampilkan dalam baris yang dikelompokkan — nama produk muncul sekali dengan `rowspan`, baris UOM ke-2 dst di-indent ringan dan bertanda badge jumlah UOM
- **Manajemen Harga — format angka:** kolom harga beralih dari `type="number"` ke `type="text" inputMode="numeric"`; nilai ditampilkan dengan pemisah ribuan format Indonesia (contoh: `150.000`); input menerima angka mentah maupun yang sudah diformat (strip otomatis titik/koma saat parse), sehingga tidak ada lagi konflik ArrowUp/Down dengan increment bawaan browser
- **Manajemen Harga — keyboard navigation:** navigasi tanpa mouse — ↑↓ atau Enter untuk pindah baris, Tab untuk pindah kolom; Ctrl+S menyimpan dari mana saja; semua cell auto-select saat difokus sehingga bisa langsung ketik nilai baru

---

## [1.2.46] - 2026-06-11

### Added

- **API GET /api/bo/master-data/prices:** endpoint bulk harga produk — mengembalikan data flatten product × UOM dengan harga per tier (RETAIL/RESELLER/GROSIR/dll), mendukung filter `branchId`, `categoryId`, `search`, dan pagination 50 baris per halaman
- **API PUT /api/bo/master-data/prices:** endpoint batch upsert harga — terima array hingga 500 perubahan `{productId, uomId, tierType, price}` sekaligus, hanya OWNER dan GM yang dapat mengakses
- **API POST /api/bo/master-data/prices/copy-branch:** salin semua harga dari cabang sumber ke cabang tujuan dengan opsional markup persentase; mendukung `?preview=1` untuk cek jumlah data sebelum eksekusi
- **Halaman Manajemen Harga** (`/master-data/prices`): tabel inline-edit harga massal per cabang — filter cabang, kategori, dan search; highlight sel yang diubah; tombol simpan batch hingga 500 perubahan sekaligus; pagination 50 baris; link ditambahkan di sidebar Master Data
- **Modal Salin Harga Antar Cabang:** tombol "Salin dari Cabang Lain" di halaman Manajemen Harga — pilih cabang sumber, atur markup %, preview jumlah harga sebelum eksekusi, konfirmasi salin

---

## [1.2.45] - 2026-06-11

### Changed

- **Struk POS:** Ukuran cetak dikunci ke 80mm (`@page { size: 80mm auto; margin: 3mm }`); konten mengisi lebar penuh halaman (`width: 100%`) tanpa batasan `maxWidth` berbasis pixel; tambah `padding: 0 4mm` agar harga di sisi kanan tidak terpotong tepi kertas; font dinaikkan ke 18px (1.5x dari sebelumnya)

---

## [1.2.44] - 2026-06-11

### Fixed

- **Deployment B — Normalisasi stok (write layer):** Semua operasi tulis stok kini menyimpan dalam base UOM secara otomatis, sehingga tidak akan ada lagi row duplikat per (productId, branchId) dengan UOM berbeda.
  - `StockService.addStock()` — konversi qty dan costPrice ke base UOM sebelum insert batch dan upsert aggregate; batch menyimpan uomId asli sebagai audit trail
  - `StockService.deductStock()` — FIFO deduction lintas semua batch (tanpa filter uomId); update aggregate selalu di row base UOM
  - `applySOStockAdjustment()` — refactor menggunakan `StockService.deductStock/addStock` untuk konsistensi base UOM
  - Receive action internal transfer — mengganti direct insert `productStocks`/`productStockBatches` dengan `StockService.addStock()` agar qty diterima langsung tersimpan di base UOM
- **Schema:** Ditambahkan `UNIQUE INDEX(productId, branchId)` pada tabel `productStocks` untuk mencegah regresi multi-row setelah migrasi data
- **Skrip migrasi data:** `scripts/migrate-stock-to-base-uom.ts` — menggabungkan semua row `productStocks` per (productId, branchId) ke satu row base UOM; harus dijalankan sekali dalam maintenance window sebelum `pnpm db:push`

---

## [1.2.43] - 2026-06-11

### Fixed

- **Deployment A — Normalisasi stok (read layer):** Semua operasi baca stok kini mengagregasi semua UOM row dan mengonversi ke base UOM, sehingga produk yang stoknya tersimpan dalam SAK/UOM besar tidak lagi tampil 0 di listing, validasi POS, laporan nilai stok, dan stock opname.
  - `getProductsWithStock()` — subquery agregasi cross-UOM dengan konversi ratio ke base UOM
  - `asyncValidateInventory()` — agregasi semua UOM sebelum bandingkan dengan qty transaksi (fix potensi double-count SAK + PCS)
  - `getStockValuationReport()` — `totalQty` kini dalam base UOM via konversi ratio; `totalValue` tetap benar
  - Stock opname create & add-items — `systemQty` dihitung dari total semua UOM yang dikonversi ke UOM item opname; FIFO cost calculation juga dilakukan dalam base UOM

---

## [1.2.42] - 2026-06-11

### Fixed

- **Internal transfer — stok sistem salah (0) saat UOM transfer berbeda dari UOM stok** — stock-check dan aksi ship kini mendukung konversi lintas UOM menggunakan `productUomConversions`. Stok yang tersimpan dalam SAK dapat memenuhi transfer yang meminta PCS (dan sebaliknya), dengan deduction diprioritaskan ke UOM yang sama dulu lalu fallback ke UOM lain. Jika qty tidak habis terbagi secara bulat (butuh pecah stok), sistem menampilkan pesan error yang jelas.

---

## [1.2.41] - 2026-06-10

### Changed

- **Semua popup/modal tidak bisa ditutup dengan klik di luar area** — backdrop click dihapus dari seluruh dialog dan modal (expense, void PIN, open shift, checkout, customer search, UOM price, transaction detail, shift history, void transaksi) agar tidak ada yang tidak sengaja menutup popup saat sedang bekerja.

---

## [1.2.40] - 2026-06-10

### Fixed

- **Internal transfer — stok tidak terbarukan saat proses selesai** — aksi `ship` kini juga melakukan FIFO deduction dari `productStockBatches` di cabang sumber (sebelumnya hanya mengurangi aggregate `productStocks`), dan aksi `receive` kini membuat entri batch baru di `productStockBatches` cabang tujuan dengan HPP dari transfer, sehingga FIFO tracking konsisten dan produk yang diterima bisa langsung dijual.

---

## [1.2.39] - 2026-06-10

### Fixed

- **Tooling gate lint backoffice** — `@typescript-eslint` kini dioverride ke versi kompatibel ESLint 9 untuk `eslint-config-next`, sehingga lint tidak crash sebelum memeriksa kode dan tetap cocok dengan lint phase Next build.

---

## [1.2.38] - 2026-06-09

### Fixed

- **Hardening login backoffice dan POS** — endpoint login kini menyetel `accessToken` dan `refreshToken` sebagai cookie HTTP-only dari server, tidak lagi mengirim token lewat JSON response, dan halaman login tidak lagi membuat cookie token dari client-side JavaScript.
- **Konfigurasi JWT wajib eksplisit** — signing/verifikasi token kini gagal jika `JWT_SECRET` atau `JWT_REFRESH_SECRET` belum dikonfigurasi, sehingga tidak ada fallback secret di runtime.

### Added

- **Regression test login session response** — menambah guard Vitest untuk memastikan token login dikirim via cookie HTTP-only dan tidak bocor ke body JSON.

---

## [1.2.37] - 2026-06-09

### Fixed

- **Atomic status transition transfer internal** — update status kini dijaga dengan kondisi status lama di dalam transaction sebelum efek samping stok/payable, sehingga double-submit ship/receive/cancel tidak bisa memproses status yang sudah berubah.
- **Pembayaran payable anti-overpay** — pembayaran hutang internal kini memakai guarded update di database; request paralel yang melebihi sisa hutang ditolak dengan 409 dan tidak membuat payment log baru.
- **Branch-scope authorization** — MANAGER/non-global kini hanya bisa create, approve, cancel, prepare, ship, receive, dan membaca transfer/payable yang terkait cabang sesinya.
- **Receive parsial lanjutan** — transfer `PARTIALLY_RECEIVED` bisa diproses lagi untuk sisa qty yang belum diterima; payable existing ditambah sesuai nilai penerimaan lanjutan tanpa membuat duplikat payable.
- **Detail transfer internal** — halaman detail kini mengambil `receiveNotes` langsung dari query server dan tidak lagi menutup mismatch type dengan cast paksa.
- **UI aksi transfer internal** — tombol aksi hanya tampil untuk role/cabang yang sesuai dengan aturan API; qty kirim/terima dikunci ke batas maksimal valid saat input.
- **POS internal order** — hanya OWNER/GM yang dapat memilih cabang pengirim lintas cabang; MANAGER mengikuti cabang sesi.

---

## [1.2.36] - 2026-06-09

### Added

- **Route `GET /api/bo/internal-transfers/[id]/stock-check`** — endpoint baru dengan autentikasi penuh; hanya role GUDANG/MANAGER/GM/OWNER yang boleh akses, dan non-global hanya boleh melihat stok cabang sendiri.
- **Unique index `idx_ibp_transfer_unique`** pada kolom `transfer_id` di tabel `inter_branch_payables` — DB-level guard agar satu transfer tidak bisa memiliki dua payable (migration `20260609000005`).

### Fixed

- **Spoofing `requestedById`** — field ini dihapus dari payload POST create transfer; server selalu pakai `userId` dari JWT, client tidak bisa spoof identitas user lain.
- **Default status transfer dari POS** — transfer yang dibuat dari POS kini langsung berstatus `PENDING_APPROVAL` (sebelumnya `DRAFT`), sehingga wajib melalui approval manager sebelum diproses.
- **Validasi cabang asal untuk non-global role** — user biasa (bukan OWNER/GM/MANAGER) tidak bisa membuat transfer dari cabang lain selain cabang sesinya sendiri.
- **Validasi cabang aktif saat create** — API menolak jika cabang asal atau tujuan tidak aktif.
- **Atomic stock deduction saat ship** — pengurangan stok kini memakai kondisi `qty >= qty_kirim` di level SQL; jika stok tidak mencukupi, transfer tidak berubah ke `IN_TRANSIT` dan API mengembalikan 409.
- **Validasi qty kirim tidak melebihi qty request** — API menolak jika qty kirim per item melebihi `qtyRequested`, meski client dimanipulasi.
- **Authorization per aksi status** — prepare/ship hanya boleh dilakukan GUDANG/MANAGER/GM/OWNER dari cabang asal; receive hanya boleh dilakukan dari cabang tujuan; approve/cancel hanya MANAGER/GM/OWNER.
- **Idempotency receive/payable** — sebelum insert payable, API cek dulu apakah sudah ada; jika sudah ada, skip insert (tidak duplikat). Race condition dijaga oleh unique index DB.
- **Cancel IN_TRANSIT diblokir jika sudah ada payable** — transfer yang sudah berdampak finansial tidak bisa dibatalkan; API mengembalikan 409.
- **Pembayaran payable dibatasi ke cabang sendiri** — MANAGER/FINANCE non-global hanya bisa mencatat pembayaran untuk hutang cabangnya sendiri (sebagai debitur).
- **Pesan sukses POS** — setelah submit permintaan transfer, pesan kini berbunyi "berhasil dibuat dan menunggu approval" sesuai lifecycle baru.
- **Hapus `as any` di halaman detail transfer** — `payload?.role` kini diakses dengan type-safe tanpa cast.
- **Hapus `currentUserId` dari props POS internal-order** — props tidak lagi dikirim dari server ke client karena server sudah handle via JWT.

### Changed

- **Nomor IBT digenerate di dalam transaction** — mengurangi potensi race condition pada nomor urut; unique constraint menangkap konflik yang tersisa dengan respon 409.

---

## [1.2.35] - 2026-06-09

### Added

- **Kolom `receive_notes`** di tabel `inter_branch_transfer_items` — menyimpan alasan selisih penerimaan per item.
- **Kolom "Alasan Selisih"** di tabel item halaman detail transfer internal — tampil oranye jika ada alasan.

### Fixed

- **Status `PARTIALLY_RECEIVED`** — penerimaan yang tidak penuh kini mengubah status transfer menjadi `Diterima Sebagian` (bukan `Diterima Penuh`). Status ditentukan otomatis: semua item `qtyReceived = qtyShipped` → `FULLY_RECEIVED`, ada yang kurang → `PARTIALLY_RECEIVED`.
- **Alasan selisih wajib diisi** — jika qty terima < qty dikirim pada item manapun, field alasan wajib diisi sebelum konfirmasi. API menolak request dengan error 400 jika ada item parsial tanpa alasan. Field alasan tampil otomatis di form (backoffice & POS) hanya saat qty dikurangi.
- **Aksi tersembunyi setelah `PARTIALLY_RECEIVED`** — section aksi di halaman detail tidak lagi tampil setelah status `PARTIALLY_RECEIVED` (sebelumnya masih muncul karena hanya `FULLY_RECEIVED` dan `CANCELLED` yang dikecualikan).

---

## [1.2.34] - 2026-06-09

### Added

- **Halaman Transfer Masuk POS** (`/pos/incoming-transfers`) — halaman baru di POS untuk non-KASIR melihat semua transfer internal berstatus `IN_TRANSIT` yang ditujukan ke cabang ini. Menampilkan daftar transfer dengan item (produk, qty dikirim), tombol "Terima Barang", dan inline form input qty terima per item sebelum konfirmasi.
- **Tab "Transfer Masuk"** di navigasi POS — muncul untuk semua role selain KASIR.

### Fixed

- **Penerimaan Transfer Internal** — tombol "Konfirmasi Diterima" sebelumnya langsung eksekusi tanpa validasi manual (stok langsung ditambah sejumlah `qtyShipped`). Kini diganti dengan form konfirmasi: staff input qty aktual yang diterima per item (pre-fill dari `qtyShipped`, bisa dikurangi jika ada selisih), dilengkapi warning oranye jika qty kurang dari yang dikirim.
- **API `PATCH /api/bo/internal-transfers/[id]/status` (receive)** — kini wajib menerima `items: [{itemId, qty}]` sebagai qty terima aktual. Validasi: `qty ≤ qtyShipped`, minimal satu item > 0. Stok cabang tujuan diperbarui berdasarkan `qtyReceived` (bukan `qtyShipped`). Hutang piutang juga dihitung dari `qtyReceived × costPrice`.
- **API `PATCH /api/bo/internal-transfers/[id]/status` (ship)** — payload item diubah dari `{itemId, qtyShipped}` menjadi `{itemId, qty}` untuk konsistensi.

---

## [1.2.33] - 2026-06-09

### Added

- **Hutang Piutang Transfer Internal (desentralisasi)** — saat cabang penerima konfirmasi barang diterima, sistem otomatis mencatat hutang ke tabel `inter_branch_payables`: debitur = cabang penerima, kreditur = cabang pengirim, nilai = `sum(qtyShipped × costPriceAtTransfer)`.
- **Halaman Hutang Piutang Internal** (`/purchase-orders/internal/payables`) — list semua hutang piutang antar cabang dengan tab filter (Belum Bayar / Sebagian / Lunas), summary total belum lunas, dan inline form catat pembayaran (jumlah, no. bukti transfer bank, catatan). Hanya role OWNER/GM/MANAGER/FINANCE yang bisa mencatat pembayaran.
- **API `GET /api/bo/inter-branch-payables`** — list semua hutang piutang antar cabang dengan join nama cabang debitur/kreditur dan nomor IBT.
- **API `POST /api/bo/inter-branch-payables/[id]/pay`** — catat pembayaran: validasi sisa hutang, insert ke `inter_branch_payments`, update `paidAmount` dan status (`PARTIAL` / `PAID`) secara atomic dalam satu transaksi.
- **DB migration** — tabel `petshop.inter_branch_payables` dan `petshop.inter_branch_payments` dengan index pada `transfer_id`, `debtor_branch_id`, `creditor_branch_id`, `status`.
- **Sidebar** — tambah link "Hutang Piutang Internal" di grup Pembelian.

---

## [1.2.32] - 2026-06-09

### Fixed

- **Transfer Internal** — tab filter di halaman list tidak lagi menampilkan scrollbar horizontal; hapus `overflow-x-auto` dan sesuaikan struktur container tab dengan pola standar halaman lain.

---

## [1.2.31] - 2026-06-09

### Changed

- **Konfirmasi Pengiriman Transfer Internal** — aksi "Tandai Sudah Dikirim" kini tidak otomatis menggunakan qty permintaan. Admin harus mengisi qty kirim aktual per item melalui inline form (pre-fill dari qty request, bisa dikurangi). Form menampilkan kolom **Stok Sistem** (merah jika di bawah qty permintaan) dan warning per baris: merah ⚠ jika qty kirim melebihi stok sistem, oranye jika qty kirim kurang dari permintaan. Pengiriman tetap bisa diproses meski stok kurang — validasi fisik tanggung jawab admin.
- **API `PATCH /api/bo/internal-transfers/[id]/status` (ship)** — terima body `items: [{itemId, qtyShipped}]`; hapus logika blokir stok tidak cukup; validasi total qty kirim > 0; item dengan qty 0 tidak dideduct.

### Added

- **API `GET /api/bo/internal-transfers/[id]/stock-check`** — return stok sistem per item transfer di cabang asal (`[{itemId, currentQty}]`); dipakai form konfirmasi pengiriman untuk menampilkan warning stok.

---

## [1.2.30] - 2026-06-09

### Added

- **Print Surat Jalan** — halaman detail Transfer Internal kini menyertakan layout cetak surat jalan yang dioptimalkan untuk printer dot-matrix: font monospace (Courier New), border solid sederhana, tabel items (No, Nama Produk, SKU, Qty, Satuan, kolom Terima kosong untuk paraf), kolom catatan, dan tiga blok tanda tangan (Pengirim, Kurir/Pengantar, Penerima). Layout hanya muncul saat `window.print()` — semua elemen UI disembunyikan via `@media print`. Tombol print muncul saat status `IN_TRANSIT`, `PARTIALLY_RECEIVED`, atau `FULLY_RECEIVED`.

---

## [1.2.29] - 2026-06-09

### Added

- **Halaman Transfer Internal** — halaman list di `/purchase-orders/internal` menampilkan semua transfer antar cabang dengan filter tab status (Draft, Menunggu, Disetujui, Disiapkan, Pengiriman, Diterima, Dibatalkan) dan dropdown filter cabang asal/tujuan; badge status berwarna sesuai kondisi.
- **Halaman Detail Transfer Internal** — halaman `/purchase-orders/internal/[id]` menampilkan header transfer (nomor IBT, status, arah cabang pengirim → tujuan, pemohon, catatan), tabel items (qty request/kirim/terima, satuan, est. HPP), dan panel aksi kontekstual sesuai status dan role.
- **Panel aksi Transfer Internal** — tombol Ajukan & Setujui / Setujui / Batalkan untuk role OWNER/GM/MANAGER; tombol Mulai Persiapan untuk semua role; tombol Tandai Sudah Dikirim dan Konfirmasi Diterima; tombol Print Surat Jalan (`window.print()`) saat status IN_TRANSIT, PARTIALLY_RECEIVED, atau FULLY_RECEIVED.
- **Sidebar** — tambah link "Transfer Internal" di grup Pembelian, di bawah "Purchase Orders".

---

## [1.2.28] - 2026-06-09

### Added

- **API PO Internal** — `POST /api/bo/internal-transfers`: buat transfer antar cabang baru dengan generate nomor `IBT-YYYYMMDD-XXXX`, insert header + items dalam satu transaksi DB.
- **API PO Internal** — `GET /api/bo/internal-transfers`: list transfer dengan filter `status`, `sourceBranchId`, `destinationBranchId`, `limit`, `offset`; join nama cabang asal/tujuan dan nama pemohon.
- **API PO Internal** — `GET /api/bo/internal-transfers/[id]`: detail satu transfer beserta semua items (join nama produk, SKU, kode & nama UOM).
- **API PO Internal** — `PATCH /api/bo/internal-transfers/[id]/status`: lifecycle transfer via `action` (`approve`, `prepare`, `ship`, `receive`, `cancel`); aksi `ship` mengurangi stok cabang asal secara atomic dengan cek stok tidak minus; aksi `receive` melakukan upsert stok cabang tujuan; aksi `cancel` dari status `IN_TRANSIT` mengembalikan stok ke cabang asal.

---

## [1.2.27] - 2026-06-09

### Changed

- **PO Internal** — tombol "Kirim Permintaan" kini membuka dialog konfirmasi terlebih dahulu, menampilkan ringkasan lengkap (cabang pengirim & tujuan, daftar produk, qty, satuan, estimasi HPP per item dan total, catatan) sebelum permintaan dikirim.

---

## [1.2.26] - 2026-06-09

### Fixed

- **PO Internal** — Tab dari field Qty kini mengikuti urutan yang benar: Qty → UOM → Harga, bukan langsung ke search box. Tab dari field Harga di baris terakhir akan fokus ke search, dan dari baris non-terakhir akan fokus ke Qty baris berikutnya.

---

## [1.2.25] - 2026-06-09

### Fixed

- **PO Internal** — dropdown hasil pencarian produk kini auto-scroll mengikuti item yang di-highlight saat navigasi dengan Arrow Up/Down, sehingga item yang berada di luar viewport tetap terlihat tanpa perlu scroll manual.

---

## [1.2.24] - 2026-06-09

### Added

- **Form PO Internal** di `/pos/internal-order`: halaman keyboard-first untuk kasir/manager membuat permintaan transfer stok antar cabang.
- Search produk dengan debounce 300ms, navigasi keyboard (Arrow Up/Down, Enter untuk pilih, Escape untuk tutup dropdown).
- Auto-fokus ke input Qty setelah produk dipilih; search box otomatis re-fokus setelah item ditambah atau dihapus.
- Auto-fill HPP estimasi dari `defaultCostPrice` produk; saat UOM diubah, HPP dikalikan ulang dengan rasio konversi.
- Dropdown cabang pengirim hanya bisa diubah oleh role OWNER, GM, dan MANAGER; KASIR otomatis menggunakan cabang sendiri.
- Tab navigasi "PO Internal" ditambahkan di `PosNavTabs` (tampil untuk semua role).
- Submit placeholder menangani endpoint `/api/bo/internal-transfers` yang belum ada (404/405) dengan menampilkan toast "Fitur segera tersedia".

---

## [1.2.23] - 2026-06-09

### Added

- **Schema Inter Branch Transfer**: Tambah tabel `inter_branch_transfers` (header) dan `inter_branch_transfer_items` (detail) di `packages/db/src/schema/inter_branch_transfers.ts` untuk pencatatan transfer stok antar cabang.
- **Migration SQL** `20260609000002_inter_branch_transfers.sql`: DDL lengkap kedua tabel dalam namespace `petshop`.
- Tabel `inter_branch_transfers` mendukung lifecycle status: `DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `PREPARING`, `IN_TRANSIT`, `PARTIALLY_RECEIVED`, `FULLY_RECEIVED`, `CANCELLED`.
- Field `cost_price_at_transfer` di `inter_branch_transfer_items` untuk mencatat HPP FIFO cabang pengirim saat barang dikirim (diisi saat status → `IN_TRANSIT`).

---

## [1.2.22] - 2026-06-09

### Added

- **Schema PO Internal**: Tambah kolom `po_type` (default `'EXTERNAL'`) dan `source_branch_id` (nullable, FK ke `branches`) di tabel `purchase_orders` untuk mendukung Purchase Order antar cabang.
- **Migration SQL** `20260609000001_po_internal_schema.sql`: Migrasi non-breaking — semua PO existing tetap valid dengan `po_type = 'EXTERNAL'`.

### Changed

- Kolom `supplier_id` di tabel `purchase_orders` diubah menjadi nullable untuk mengakomodasi PO internal yang tidak memerlukan supplier eksternal.

---

## [1.2.21] - 2026-06-09

### Changed

- **Sidebar**: Diekstrak dari `layout.tsx` ke komponen terpisah `_components/sidebar.tsx` (client component).
- **Sidebar**: Reorganisasi nav menjadi 9 group — Operasional, Transaksi, Inventori, Pembelian, Laporan, Shift, Master Data, Pengaturan, Lainnya.
- **Sidebar**: Semua emoji diganti dengan icon Lucide React yang sesuai.
- **Sidebar**: Tambah collapsible per group dengan state tersimpan di `localStorage`; group yang berisi halaman aktif otomatis terbuka.
- **Sidebar**: Tambah active link highlight — item aktif tampil dengan `bg-primary/10 text-primary font-semibold` menggunakan `usePathname()`.
- **Sidebar**: Tambah info nama user dan cabang di bagian bawah sidebar.
- **Sidebar**: Tambah item "Supplier" di group Master Data.

---

## [1.2.20] - 2026-06-09

### Fixed

- Hapus import `useSearchParams` dan penggunaan variabel `searchParams` yang tidak terpakai di `transaction-list-client.tsx` — menghilangkan TypeScript error "declared but its value is never read".

---

## [1.2.19] - 2026-06-09

### Added

- **Halaman Riwayat Transaksi** (`/transactions`): Daftar semua transaksi penjualan dengan server-side pagination (20 per halaman).
  - Filter: No. Transaksi (search), Status (COMPLETED/PENDING_VOID/VOIDED), rentang tanggal, dan pilihan cabang (khusus OWNER/GM).
  - Role gate cabang: KASIR otomatis terkunci ke cabang sendiri; OWNER/GM bisa lihat semua cabang.
  - Kolom tabel: No. Transaksi, Tanggal, Cabang, Kasir, Customer, Metode Bayar, Total, Status (badge warna), Aksi.
  - Status badge: Selesai = hijau, Dibatalkan = merah, Menunggu Void = kuning.
  - Tombol "Ajukan Void" muncul hanya untuk transaksi berstatus COMPLETED — membuka modal konfirmasi dengan input alasan.
  - Setelah void request berhasil, status baris di-update ke PENDING_VOID tanpa reload halaman.
  - Filter dan pagination disimpan di URL query params (bookmarkable).
- **API `GET /api/bo/transactions`**: Query dengan pagination, filter multi-kriteria, dan agregasi metode pembayaran per transaksi (dipisah koma).
- **API `POST /api/bo/transactions/[trxNumber]/void-request`**: Insert ke `voidRequests` dengan status PENDING; validasi transaksi harus COMPLETED dan belum ada void request PENDING.
- **Sidebar**: Tambah link "Transaksi" di section Manajemen.

---

## [1.2.18] - 2026-06-09

### Added

- **Hutang/Piutang Customer**: Tambah section "Hutang / Piutang" di halaman detail customer, hanya tampil untuk role OWNER, GM, MANAGER, dan FINANCE.
  - Summary bar total outstanding (hutang UNPAID + PARTIAL yang belum lunas).
  - Tabel hutang dengan kolom No. Transaksi, Tanggal, Total Hutang, Sudah Dibayar, Sisa, Status (badge UNPAID=merah / PARTIAL=kuning / PAID=hijau).
  - Tombol "Catat Pembayaran" per baris hutang yang belum lunas — membuka modal form dengan input nominal (wajib, validasi max = sisa hutang), metode pembayaran (dropdown dari tabel `paymentMethods`), dan keterangan (opsional).
  - API endpoint `POST /api/bo/customers/[id]/debts/[debtId]/pay` — mencatat `debtPayments`, update `paidAmount`, `remainingAmount`, dan status hutang (PARTIAL/PAID) dalam satu transaksi DB.

---

## [1.2.17] - 2026-06-09

### Added

- **Halaman Detail Customer**: Tambah halaman `/master-data/customers/[id]` yang menampilkan info lengkap customer (Kode, Nama, Telepon, Email, Alamat, Status, Tanggal daftar) beserta tabel riwayat transaksi (No. Transaksi, Tanggal, Total, Status) — 50 transaksi terbaru, diurutkan dari yang terbaru.
- **Tabel Customer — tombol Detail**: Tambah link "Detail" di kolom Aksi pada tabel daftar customer, mengarah ke halaman detail masing-masing customer.

---

## [1.2.16] - 2026-06-09

### Added

- **Web POS — Quick-add customer baru dari dialog pencarian**: Ketika hasil pencarian kosong, muncul tombol "+ Tambah '[nama]' sebagai customer baru". Klik tombol tersebut membuka form inline di dalam dialog dengan field Nama (wajib, pre-filled dari query) dan Telepon (opsional). Submit langsung POST ke `/api/bo/customers`, dan jika sukses customer otomatis terpilih di cart tanpa perlu search ulang.

---

## [1.2.15] - 2026-06-09

### Added

- **Halaman Master Data Customer**: Tambah halaman `/master-data/customers` dengan fitur CRUD lengkap — tabel daftar customer (kolom Kode, Nama, Telepon, Email, Status), pencarian client-side by nama/kode/telepon, form tambah/edit via modal dialog, konfirmasi sebelum hapus, dan badge status Aktif/Nonaktif.
- **Sidebar — entry Customer**: Tambah link "Customer" di section Master Data pada sidebar navigasi.

---

## [1.2.14] - 2026-06-09

### Fixed

- **API Customer** — perbaiki TypeScript error: ganti `z.string().email()` (deprecated di Zod v4) ke `z.email()` di `route.ts` dan `[id]/route.ts`; ubah parameter `req` yang tidak dipakai di handler DELETE menjadi `_req`.

---

## [1.2.13] - 2026-06-09

### Added

- **API Customer — CRUD lengkap**: Tambah dua route baru untuk manajemen customer.
  - `GET /api/bo/customers` — list semua customer, support query param `q` (search by name/phone/code) dan `isActive` filter. Semua role boleh akses.
  - `POST /api/bo/customers` — buat customer baru. Auto-generate kode `CST-XXXXXX` jika tidak diisi. Role: Owner, GM, Manager, Finance.
  - `PUT /api/bo/customers/[id]` — edit customer, cek duplikat kode. Role: Owner, GM, Manager.
  - `DELETE /api/bo/customers/[id]` — hapus permanen, ditolak jika customer punya riwayat transaksi. Role: Owner, GM.

---

## [1.2.12] - 2026-06-09

### Added

- **DB Schema — kolom `code` pada tabel `customers`**: Tambah kolom `code VARCHAR(20) UNIQUE` (nullable) untuk menyimpan kode pelanggan, baik yang di-generate otomatis maupun diisi manual.

---

## [1.2.11] - 2026-06-08

### Changed

- **POS — UOM selector hanya tampilkan UOM yang punya harga di branch aktif**: Pilihan satuan (UOM) pada produk kini difilter berdasarkan entry harga yang tersedia di branch tersebut. UOM tanpa harga tidak akan muncul di selector. Efeknya, setiap branch bisa mengontrol UOM mana yang bisa dipilih kasir cukup dengan mengisi atau tidak mengisi harga untuk UOM tersebut.

---

## [1.2.10] - 2026-06-08

### Fixed

- **POS Produk — stok & harga salah untuk Owner di branch non-HQ**: API `/api/pos/products` mengambil `branchId` dari JWT payload (selalu HQ untuk Owner), sehingga stok dan harga produk yang ditampilkan adalah milik HQ bukan cabang yang dipilih. Diperbaiki dengan menggunakan `getPosBranchId()` yang membaca cookie `posBranchId` untuk role multi-branch (OWNER, GM, MANAGER).

---

## [1.2.9] - 2026-06-08

### Fixed

- **POS Open Shift — list kasir kosong untuk Owner di branch non-HQ**: API `/api/pos/users` sebelumnya memfilter semua user berdasarkan `branchId` di record mereka, sehingga Owner (yang hanya punya satu `branchId` = HQ) tidak muncul saat membuka shift di cabang lain. Query diubah agar KASIR dan MANAGER tetap difilter per cabang, sedangkan OWNER ditampilkan untuk semua cabang tanpa filter branch.
- Tambahkan filter `users.isActive = true` pada query yang sama agar user yang sudah dinonaktifkan tidak muncul di daftar kasir shift.

---

## [1.2.8] - 2026-06-08

### Added

- **Navigation Progress Bar**: top loading bar tipis (3px) yang muncul otomatis saat navigasi antar halaman berlangsung
  - Muncul segera saat user mengklik link internal
  - Animasi progres bertahap secara acak hingga 90%, lalu selesai ke 100% saat halaman baru sudah dirender
  - Warna mengikuti `--primary` (amber brand color), dengan efek glow
  - Aksesibel via `role="progressbar"` dan `aria-label`
  - Implementasi tanpa library tambahan menggunakan `usePathname` dari `next/navigation`

---

## [1.2.7] - 2026-06-08

### Added

- **Batalkan Penerimaan PO**: endpoint `POST /api/bo/purchase-orders/[id]/reverse-receiving` untuk membatalkan penerimaan barang yang sudah di-approve
  - Hanya dapat dilakukan oleh role **OWNER** atau **GM** dengan verifikasi PIN Owner
  - Stok yang sebelumnya masuk dari approve-receiving akan dipotong kembali via FIFO
  - Hutang supplier (`supplier_payables`) dihapus jika masih berstatus `UNPAID` dan belum ada pembayaran
  - Diblokir jika hutang supplier sudah dibayar sebagian atau penuh
  - Status PO dikembalikan ke `PARTIALLY_RECEIVED`
  - Seluruh aksi dicatat di `audit_logs` dengan action `PO_RECEIVING_REVERSED`

---

## [1.2.6] - 2026-06-08

### Added

- **Batalkan Retur**: endpoint `POST /api/bo/retur/[returnId]/cancel` untuk membatalkan retur yang sudah diproses
  - Hanya dapat dilakukan oleh role **OWNER** dengan verifikasi PIN
  - Stok yang sebelumnya dikembalikan oleh retur akan dipotong kembali via FIFO
  - Retur ditandai soft-delete (`cancelled_at`, `cancelled_by_id`, `cancel_reason`) — data tetap tersimpan untuk audit trail
  - Qty retur yang sudah dibatalkan tidak dihitung lagi sebagai "sudah diretur" pada transaksi asal
- Migration `20260608000003`: tambah kolom `cancelled_at`, `cancelled_by_id`, `cancel_reason` pada tabel `petshop.returns`

---

## [1.2.5] - 2026-06-08

### Changed

- **Stock Adjustment**: saat penambahan stok, selalu membuat batch FIFO baru (bukan menambah ke batch lama) agar cost tracking tetap akurat
- **Stock Adjustment**: tambah input opsional **Harga Beli per Unit (HPP)** yang muncul saat qty baru lebih besar dari stok saat ini — nilai diteruskan ke batch baru sebagai `costPrice`

---

## [1.2.4] - 2026-06-08

### Added

- **Auto Pricing Multi-UOM**: saat user mengisi harga satu UOM pada tab Harga produk, harga UOM lain dalam tier yang sama otomatis dikalkulasi berdasarkan rasio konversi — berlaku dua arah (mengisi harga UOM besar menghitung UOM kecil, dan sebaliknya)

---

## [1.2.3] - 2026-06-08

### Added

- Field **Harga Modal Default** per produk (master data) — fallback HPP saat data FIFO batch belum tersedia
- Kolom `default_cost_price` di tabel `petshop.products` (migration `20260608000001`)
- Tampilkan **Harga Modal Default** di halaman detail produk — format Rupiah jika diisi, "Belum diatur" jika kosong

### Changed

- **Laporan Laba Rugi**: item transaksi dengan `cogs = NULL` kini diestimasikan menggunakan `defaultCostPrice × qty × ratio_ke_base` dari data produk, bukan dihitung sebagai 0
- **StockService.deductStock**: jika FIFO menghasilkan `totalCogs = 0` (batch tanpa harga modal), otomatis fallback ke `defaultCostPrice × baseQty` dari produk

---

## [1.2.2] - 2026-06-08

### Added

- Filter rentang tanggal cepat di halaman **Laporan Laba Rugi** — tombol shortcut: Hari Ini, Kemarin, Minggu Ini, Bulan Ini

---

## [1.2.1] - 2026-06-08

### Fixed

- Error `ERR_INVALID_ARG_TYPE` di halaman Mutasi Stok — parameter tanggal dikirim sebagai `Date` object ke Drizzle `sql` template, diperbaiki dengan menggunakan ISO string langsung

---

## [1.2.0] - 2026-06-08

### Added

- Halaman **Mutasi Stok** (`/inventory/stock-logs`) — riwayat komprehensif semua pergerakan stok dari 7 sumber: penjualan, void penjualan, penerimaan PO, penyesuaian manual, stock opname, pecah satuan (break), dan retur
- API `GET /api/bo/inventory/stock-logs` dengan filter cabang, jenis mutasi, rentang tanggal, dan pencarian produk
- Kolom tabel: Tanggal, Jenis Mutasi (badge warna), Produk, Cabang, Satuan, Qty (merah/hijau), Harga Satuan, Referensi, Petugas, Keterangan
- Link "Mutasi Stok" di sidebar navigasi backoffice

---

## [1.1.9] - 2026-06-08

### Fixed

- Error `trim is not a function` saat menyimpan harga tier di halaman detail produk — `price` dari API dikembalikan sebagai `number` bukan `string`, diperbaiki dengan konversi `String(entry.price)` saat data harga dimuat

---

## [1.1.8] - 2026-06-08

### Fixed

- Data duplikat di tabel `product_prices` — 3.209 baris duplikat dihapus, menyisakan harga terendah per kombinasi produk/cabang/satuan/tier
- Tambah unique constraint `product_prices_unique_tier` pada kolom `(product_id, branch_id, uom_id, tier_type)` untuk mencegah duplikat harga di masa depan

---

## [1.1.7] - 2026-06-07

### Fixed

- Cetak struk dari checkout menghasilkan 2 lembar — diperbaiki dengan menambahkan `print:hidden` pada success dialog dan menghapus `inset-0` (full-height) dari container receipt agar tinggi container menyesuaikan konten
- Cetak ulang struk dari halaman riwayat transaksi menghasilkan halaman kosong — diperbaiki dengan memindahkan `ReceiptPrint` ke luar wrapper `print:hidden` di `TransactionHistoryClient` agar tidak ter-hide saat print

---

## [1.1.6] - 2026-06-07

### Fixed

- OWNER/GM di Web POS terus diredirect balik ke halaman pilih cabang setelah memilih cabang — diganti dari `router.push` ke `window.location.href` agar Next.js router cache tidak serve redirect lama sebelum cookie `posBranchId` ter-set

---

## [1.1.5] - 2026-06-07

### Added

- Tombol "Dashboard" di header Web POS untuk navigasi kembali ke dashboard backoffice — hanya tampil untuk role OWNER dan GM

---

## [1.1.4] - 2026-06-07

### Fixed

- Stok produk di Web POS tidak berkurang setelah transaksi selesai (stale state) — daftar produk kini di-refresh otomatis dari server setelah tombol "Transaksi Baru" diklik

---

## [1.1.3] - 2026-06-07

### Fixed

- Stok produk di daftar produk POS tidak berkurang setelah transaksi selesai (stale state) — daftar produk kini di-refresh otomatis dari Dexie setelah pengurangan stok lokal berhasil

---

## [1.1.2] - 2026-06-07

### Added

- `CLAUDE.md` di root monorepo — dokumentasi arsitektur, tech stack, konvensi kode, dan aturan wajib untuk mempercepat development dengan Claude Code
- Hook otomatis di `.claude/settings.json` — mengingatkan update `CHANGELOG.md` setiap kali ada perubahan file kode

---

## [1.1.1] - 2026-06-07

### Added

- Tombol **+ Buat satuan baru** di form tambah konversi UOM pada halaman detail produk — pengguna dapat membuat satuan ukur baru langsung dari halaman `/master-data/products/:id` tanpa perlu berpindah ke halaman Master Satuan

---

## [1.1.0] - 2026-06-07

### Added

- Branch isolation untuk Web POS — OWNER, GM, dan MANAGER kini dapat memilih cabang saat membuka POS melalui halaman `/pos/select-branch`
- Tombol **Ganti Cabang** di header POS untuk berpindah cabang tanpa logout
- Endpoint `GET /api/pos/branches` dan `POST /api/pos/set-branch` untuk manajemen sesi cabang aktif
- Helper `lib/pos-branch.ts` dengan fungsi `getPosBranchId()` dan `getPosBranchName()` yang dipakai di seluruh halaman POS
- Filter **Cabang** di halaman Riwayat Shift (hanya tampil untuk OWNER/GM)
- Filter **Cabang** di halaman Riwayat Penyesuaian Stok (hanya tampil untuk OWNER)
- Dropdown **Cabang** di halaman Penyesuaian Stok — OWNER dapat menyesuaikan stok untuk cabang manapun
- Endpoint `GET /api/bo/inventory/stock-adjustment?branchId=` untuk memuat ulang produk saat cabang diganti
- Komponen reusable `ProductSelect` dengan fitur pencarian client-side (filter nama & SKU)
- Halaman Changelog ini

### Fixed

- MANAGER kini hanya dapat melihat Stock Opname pending milik cabang sendiri (sebelumnya dapat melihat semua cabang)
- OWNER/GM/MANAGER yang login via `/pos/login` diarahkan ke halaman pilih cabang, bukan ke `/dashboard`

### Changed

- Seluruh halaman POS (`shift`, `page`, `settlement`, `history`, `receiving`) kini membaca `branchId` dari cookie `posBranchId` untuk OWNER/GM/MANAGER, bukan dari JWT

---

## [1.0.0] - 2026-05-21

### Added

- Rilis pertama sistem backoffice dan Web POS Hammielion
- Manajemen produk, kategori, brand, dan satuan ukur
- Manajemen stok: stock adjustment dan stock opname
- Purchase orders dan penerimaan barang
- Manajemen shift kasir dan settlement
- Laporan laba rugi dan nilai stok
- Sistem retur transaksi
- Audit log aktivitas pengguna
- Manajemen pengguna dan cabang
- Web POS dengan transaksi, open bill, dan void
