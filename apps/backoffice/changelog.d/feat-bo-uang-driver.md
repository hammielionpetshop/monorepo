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
