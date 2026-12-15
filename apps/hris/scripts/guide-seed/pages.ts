import type { GuideBlock } from '../../modules/guides/rules/guide-pages';

/*
 * Isi awal Panduan Karyawan (spec F3-5 §4, PRD Fase 3 04 §2). Disusun dari aturan v3 + layar HRIS baru
 * (tidak dari HRIS lama). Dimuat TERSEMBUNYI oleh `guide-seed.ts`; owner/HR membaca, menyunting, lalu
 * menekan Tampilkan per halaman di Kantor › Pengumuman › Panduan Karyawan.
 *
 * Nominal rupiah sengaja tidak ditulis: angkanya hidup di Pengaturan dan tampil otomatis di halaman
 * "Aturan Potongan dan Bonus". Batas hari/jam yang disebut = angka awal Pengaturan saat ditulis.
 *
 * `audience`: 'all' = semua jabatan; 'trip' = jabatan bernama Driver/Kenek; 'head' = jabatan bernama Kepala…
 * (dicocokkan ke nama jabatan saat dimuat; bila tidak ada yang cocok, halaman jadi untuk semua).
 */
export type SeedAudience = 'all' | 'trip' | 'head';
export type SeedPage = { title: string; audience: SeedAudience; blocks: GuideBlock[] };

const NUMBERS_NOTE: GuideBlock = {
  type: 'paragraph',
  text: 'Batas hari dan jam di halaman ini mengikuti Pengaturan saat panduan ditulis. Kalau ada yang berubah, pengumumannya ada di Panduan › Papan Perubahan Aturan.',
};
const MONEY_NOTE: GuideBlock = {
  type: 'paragraph',
  text: 'Besar potongan, denda, dan bonus tidak ditulis di sini supaya tidak basi. Lihat halaman "Aturan Potongan dan Bonus" di daftar Panduan Karyawan: angkanya otomatis dari Pengaturan.',
};

export const SEED_PAGES: SeedPage[] = [
  // ---- Semua yang diabsen ----
  {
    title: 'Cara absen (QR, lokasi, foto)',
    audience: 'all',
    blocks: [
      { type: 'paragraph', text: 'Semua orang absen dengan cara yang sama: scan QR cabang, lokasi HP diperiksa, lalu foto diri. Driver dan kenek yang dibayar per ritase tidak absen dengan QR; lihat halaman "Absen lewat trip".' },
      { type: 'heading', text: 'Absen masuk' },
      { type: 'bullets', items: [
        'Buka menu Absen, tekan Masuk.',
        'Scan QR yang tertempel di cabang tempat Anda bekerja hari ini.',
        'Izinkan lokasi HP. Sistem memeriksa apakah Anda berada di titik cabang.',
        'Kamera terbuka: ambil foto diri langsung (tidak bisa dari galeri), lalu kirim.',
        'Jam absen adalah jam server, bukan jam HP.',
      ] },
      { type: 'heading', text: 'Yang perlu diketahui' },
      { type: 'bullets', items: [
        'Tombol yang tampil hanya yang berlaku saat itu: Masuk, Istirahat, Selesai Istirahat, atau Pulang.',
        'Tombol Masuk baru muncul paling cepat 2 jam sebelum jam masuk shift Anda.',
        'Pada hari cabang tutup, tombol Masuk tidak aktif.',
        'Pada hari libur Anda, tombol Masuk tidak aktif. Kalau ternyata Anda tetap masuk, tekan "Saya tetap masuk hari ini", isi alasannya, lalu absen Masuk seperti biasa. Libur hari itu hangus dan masuk hari itu dihitung Kompensasi libur di slip. Kalau kepala cabang atau HR yang meminta Anda masuk, lihat bagian "Diminta masuk di hari libur" di halaman Memilih libur dan tukar libur.',
        'Scan QR cabang lain: sistem bertanya "sedang perbantuan atau salah scan?". Pilih salah scan untuk membatalkan.',
        'Selesai Istirahat dan Pulang harus memakai QR cabang tempat Anda Masuk hari itu.',
        'Absen pulang paling cepat 15 menit sesudah masuk. Pulang sampai pukul 04.00 masih dihitung hari kerja sebelumnya.',
        'Sesudah absen masuk, serah terima dari teman untuk Anda muncul satu per satu. Baca, lalu tekan "Sudah saya baca".',
      ] },
      { type: 'heading', text: 'Kalau tidak bisa absen' },
      { type: 'paragraph', text: 'HP rusak, kamera tidak jalan, atau QR tidak terbaca: kabari kepala cabang dan HR hari itu juga. Absen Anda dibetulkan HR lewat Koreksi Absen. Kalau lupa absen, jelaskan lewat menu Perlu Dijelaskan (lihat halaman "Perlu Dijelaskan").' },
      NUMBERS_NOTE,
    ],
  },
  {
    title: 'Istirahat dan Selesai Istirahat',
    audience: 'all',
    blocks: [
      { type: 'paragraph', text: 'Istirahat hanya berlaku di shift yang sudah diisi lama dan jam istirahatnya oleh pemilik. Kalau tombol Istirahat tidak muncul, berarti istirahat belum berlaku untuk shift Anda.' },
      { type: 'heading', text: 'Cara istirahat' },
      { type: 'bullets', items: [
        'Buka menu Absen, tekan Istirahat. Cukup tekan; Anda boleh keluar cabang untuk makan.',
        'Tombol Istirahat hanya aktif di rentang jam mulai istirahat shift Anda.',
        'Satu kali istirahat per hari kerja.',
        'Selesai istirahat, tekan Selesai Istirahat: scan QR cabang yang sama, lokasi diperiksa, lalu foto diri, sama seperti absen masuk.',
      ] },
      { type: 'heading', text: 'Cabang tidak boleh kosong penjaga' },
      { type: 'paragraph', text: 'Kalau jabatan Anda penjaga cabang (misalnya Kasir), Istirahat ditolak bila sesudahnya tidak tersisa penjaga lain yang bertugas. Pesannya menyebut siapa yang sedang istirahat dan sampai jam berapa. Tunggu teman itu Selesai Istirahat. Kalau hari itu Anda satu-satunya penjaga, Anda tidak istirahat; sistem mencatatnya dan tidak ada akibat apa pun bagi Anda.' },
      { type: 'heading', text: 'Kalau lupa menekan' },
      { type: 'bullets', items: [
        'Lupa menekan Istirahat: dianggap tidak istirahat, tanpa akibat.',
        'Lupa menekan Selesai Istirahat (termasuk langsung menekan Pulang saat masih istirahat): dihitung satu kejadian lupa absen dan harus dijelaskan di Perlu Dijelaskan. Ada dendanya.',
        'Lewat dari lama istirahat dicatat sistem.',
      ] },
      MONEY_NOTE,
    ],
  },
  {
    title: 'Laporan Pulang',
    audience: 'all',
    blocks: [
      { type: 'paragraph', text: 'Setiap absen pulang diikuti Laporan Pulang. Absen pulang baru tercatat sesudah laporan terkirim, tetapi jam pulangnya tetap jam saat foto pulang dikirim, jadi waktu menulis laporan tidak dihitung.' },
      { type: 'heading', text: 'Langkahnya' },
      { type: 'bullets', items: [
        '1. Serah terima (wajib): tulis tugas yang selesai dan apa yang perlu dilanjutkan besok. Paling sedikit 20 huruf; jangan diisi "-".',
        'Pilih penerima: "Tim saya" (semua orang di cabang tempat Anda absen hari ini) atau orang tertentu. Foto boleh dilampirkan.',
        '2. Ada masalah? (boleh dilewati): laporan rahasia, lihat di bawah.',
        'Driver mengisi juga Keadaan mobil dan Bensin.',
        'Tekan Kirim.',
      ] },
      { type: 'paragraph', text: 'Contoh serah terima: "Stok pasir kucing 10 kg tinggal 2 karung, sudah dicatat di buku. Pelanggan Bu Rina akan ambil pesanan jam 10, barang di rak belakang."' },
      { type: 'heading', text: 'Laporan masalah rahasia' },
      { type: 'paragraph', text: 'Hal yang tidak enak disampaikan langsung boleh ditulis di bagian "Ada masalah?" atau kapan saja lewat menu Saya › Lapor Masalah. Hanya GM dan pemilik yang membacanya; kalau masalahnya menyangkut GM, centang pilihan itu dan hanya pemilik yang membaca. Anda bisa melihat statusnya (Diterima, Sedang ditindaklanjuti, Selesai). Laporan masalah tidak membawa akibat apa pun bagi pelapor.' },
      { type: 'heading', text: 'Penting' },
      { type: 'bullets', items: [
        'Laporan yang tidak terkirim sampai pukul 04.00 membuat absen pulang tidak tercatat: dihitung lupa absen pulang dan kena denda.',
        'Isian yang sedang ditulis tidak hilang kalau sinyal putus; kirim lagi begitu sinyal ada.',
        'Laporan yang sudah terkirim tidak bisa diubah atau dihapus.',
        'Serah terima lama bisa dibaca lagi di menu Saya › Serah Terima Saya.',
        'Sesudah laporan terkirim, kalau Anda pulang melewati jam kerja, muncul pertanyaan "Ini lembur?" (lihat halaman "Lembur").',
      ] },
    ],
  },
  {
    title: 'Kalau GPS meleset',
    audience: 'all',
    blocks: [
      { type: 'paragraph', text: 'Setiap cabang punya titik lokasi dan radius. Kalau saat absen HP Anda terbaca di luar radius, absen Anda TETAP dihitung, hanya diberi tanda "perlu ditinjau".' },
      { type: 'heading', text: 'Supaya lokasi tepat' },
      { type: 'bullets', items: [
        'Nyalakan lokasi (GPS) dan pilih mode akurasi tinggi.',
        'Tunggu beberapa detik di dalam cabang sebelum menekan absen, terutama sesudah HP baru dinyalakan.',
        'Matikan aplikasi pemalsu lokasi bila ada. Pola lokasi yang mencurigakan ditandai untuk HR dan pemilik.',
      ] },
      { type: 'heading', text: 'Sesudah absen di luar titik' },
      { type: 'bullets', items: [
        'HR, pemilik, atau GM meninjau absen itu: Wajar (tanda dicabut) atau Perlu dikoreksi.',
        'Slip gaji Anda tidak bisa ditutup selama masih ada absen luar titik yang belum ditinjau. Kalau sering meleset, kabari kepala cabang supaya HR bisa memeriksa titik cabang.',
        'Absen yang benar-benar salah tempat dibetulkan HR lewat Koreksi Absen. Anda tidak bisa mengubah absen sendiri.',
      ] },
    ],
  },
  // ---- Semua ----
  {
    title: 'Memilih libur dan tukar libur',
    audience: 'all',
    blocks: [
      { type: 'paragraph', text: 'Setiap periode (tanggal 26 sampai 25) Anda punya jatah libur yang Anda pilih sendiri di menu Saya › Pilih Libur. Driver dan kenek yang dibayar per ritase tidak memilih libur.' },
      { type: 'heading', text: 'Memilih libur' },
      { type: 'bullets', items: [
        'Pilihan dibuka tanggal 10 dan ditutup tanggal 25 pukul 23.59, untuk periode yang mulai tanggal 26.',
        'Pilihan langsung berlaku begitu tersimpan, dengan status Menunggu ACC kantor.',
        'Selama belum di-ACC kantor dan tanggalnya belum tiba, Anda bebas menggeser atau melepas pilihan, juga sesudah jendela ditutup. Libur yang sudah di-ACC terkunci: geser lewat Tukar dengan teman atau minta kepala cabang.',
        'Sistem menolak bila: sudah 2 orang libur di cabang Anda pada hari itu (cabang berisi 2 orang: 1), lebih dari 1 libur di hari Sabtu atau lebih dari 1 libur di hari Minggu dalam satu periode, libur 3 hari berturut-turut, atau tanggal itu pernah Anda ajukan sakit.',
        'Libur 2 hari berturut-turut boleh. Bila jaraknya kurang dari 5 hari dari libur lain, ada denda kecil di slip gaji (mulai 26 Desember 2026). Contoh: libur Senin dan Selasa = satu denda. Dendanya tampil sebelum Anda menyimpan.',
        'Kalau sakit, ajukan Sakit, jangan diganti libur. Sakit dengan surat dokter potongannya lebih ringan.',
        'Bila pilihan Anda berpola memonopoli libur (hari yang sama dua minggu berturut-turut, atau Sabtu/Minggu yang sama dua periode berturut-turut), muncul peringatan. Pilihan tetap bisa disimpan, tetapi Anda bisa saja terkena denda karena memonopoli libur.',
        'Kepala cabang bisa menolak libur yang belum di-ACC (dengan alasan). Anda diberi tahu dan memilih tanggal lain.',
        'Anda diingatkan H-7, H-3, dan H-1 sebelum jendela ditutup bila jatah belum lengkap.',
      ] },
      { type: 'heading', text: 'Kalau terlambat memilih' },
      { type: 'paragraph', text: 'Sesudah jendela ditutup, Anda masih bisa memilih untuk hari yang paling cepat 2 hari dari hari ini, tetapi tercatat satu kali "tidak memilih libur" dan kena denda. Sampai Anda memilih, hari tidak masuk tanpa izin dicatat alpha. Orang baru yang mulai sesudah jendela ditutup diberi 3 hari kerja pertama untuk memilih tanpa denda.' },
      { type: 'heading', text: 'Libur dadakan (hari ini atau besok)' },
      { type: 'bullets', items: [
        'Sesudah jendela ditutup, tanggal yang lebih dekat dari 2 hari (hari ini dan besok) bertanda kuning "Perlu ACC" di kalender Saya › Pilih Libur. Hari ini hanya bisa bila Anda belum absen masuk.',
        'Ketuk tanggal kuning, Lanjut periksa, isi alasannya, lalu tekan "Kirim, minta ACC".',
        'Libur dadakan BELUM berlaku sebelum di-ACC kepala cabang atau HR. Belum di-ACC = Anda tetap masuk kerja; kalau tidak masuk, dicatat alpha. Libur dadakan yang benar-benar terjadi kena denda per libur, dipotong di slip gaji (mulai periode 26 Desember 2026). Denda batal bila kantor menolak atau mencabutnya sebelum tanggalnya.',
        'Bila jatah libur sudah penuh, lepas dulu satu libur lain (ketuk tanggalnya), lalu pilih tanggal dadakan. Libur yang sudah di-ACC kantor juga boleh dilepas dengan cara ini; dendanya tetap berlaku.',
        'Semua aturan lain tetap: batas orang libur per hari di cabang, paling banyak 2 hari berturut-turut, serta Sabtu dan Minggu.',
      ] },
      { type: 'heading', text: 'Tukar libur atau tukar shift' },
      { type: 'bullets', items: [
        'Buka menu Saya › Tukar Libur & Shift, pilih teman satu cabang dan tanggalnya.',
        'Kalau teman menerima, jadwal kalian berdua langsung berubah. Bila libur baru Anda berdekatan dengan libur Anda yang lain, dendanya untuk yang mengajak.',
        'Ajakan harus sudah diterima paling lambat H-2. Lewat itu, atau ditolak, ajakan batal otomatis.',
        'Tukar shift berlaku untuk satu tanggal.',
        'Jadwal teman satu cabang bisa dilihat di Jadwal Saya untuk memilih teman tukar.',
      ] },
      { type: 'heading', text: 'Diminta masuk di hari libur' },
      { type: 'paragraph', text: 'Kalau kepala cabang atau HR meminta Anda masuk di hari libur, permintaannya muncul di Pilih Libur. Tekan "Siap masuk". Kalau tidak bisa, hubungi yang meminta. Sesudah Anda benar-benar masuk, pilih libur pengganti paling lambat 14 hari sesudahnya.' },
      { type: 'heading', text: 'Masuk di hari libur tanpa diminta' },
      { type: 'paragraph', text: 'Kalau Anda sendiri ingin masuk di hari libur Anda, buka Absen lalu tekan "Saya tetap masuk hari ini" dan isi alasannya. Absen Masuk langsung bisa dipakai, tanpa menunggu atasan. Libur hari itu hangus (tidak bisa dipindah), masuk hari itu dihitung Kompensasi libur di slip gaji, dan tidak dihitung telat atau pulang cepat. Kepala cabang dan HR menerima alasan Anda.' },
      NUMBERS_NOTE,
    ],
  },
  {
    title: 'Izin, sakit, cuti',
    audience: 'all',
    blocks: [
      { type: 'paragraph', text: 'Semua diajukan dari menu Saya › Ajukan Izin, Sakit, Cuti (atau Pengajuan Saya). Yang memutuskan HR atau pemilik. Sebelum mengajukan, baca Panduan › Pedoman Lapor: siapa yang perlu dikabari lebih dulu.' },
      { type: 'heading', text: 'Batas waktu mengajukan' },
      { type: 'bullets', items: [
        'Izin keperluan: paling lambat H-2. Kalau kurang dari H-2, sistem melabelinya izin mendadak dan potongannya lebih besar; labelnya tampil sebelum Anda menekan Kirim.',
        'Cuti tahunan: paling lambat H-7.',
        'Sakit, izin duka, dan izin mendadak: boleh diajukan sampai 3 hari sesudah hari pertamanya.',
        'Lewat batas itu hari tersebut tetap alpha. Yang keberatan memakai Perlu Dijelaskan.',
      ] },
      { type: 'heading', text: 'Sakit' },
      { type: 'bullets', items: [
        'Sakit tanpa surat paling lama 2 hari berturut-turut. Lebih dari itu pilih sakit dengan surat dokter.',
        'Surat belum ada? Pilih "Surat menyusul", lalu kirim fotonya lewat menu Saya › Susulkan Surat Dokter paling lambat 3 hari sesudah masuk kerja kembali. Sesudah surat masuk, hari itu dihitung ulang sebagai sakit dengan surat.',
        'Surat dokter hanya dibuka HR, pemilik, dan GM. Teman dan kepala cabang hanya melihat "tidak masuk".',
      ] },
      { type: 'heading', text: 'Cuti tahunan' },
      { type: 'bullets', items: [
        'Jatahnya 10 hari setahun, baru ada sesudah masa kerja 1 tahun penuh, dihitung dari tanggal bergabung.',
        'Hari cuti tetap dibayar. Sisa cuti hangus di akhir tahun cuti dan tidak bisa diuangkan.',
        'Sisa cuti bisa dilihat di menu Saya › Sisa Cuti Saya. Tidak ada cuti setengah hari.',
      ] },
      { type: 'heading', text: 'Izin duka' },
      { type: 'paragraph', text: 'Untuk ayah, ibu, suami, istri, atau anak yang meninggal: 2 hari bebas dan tetap dibayar. Pilih hubungannya saat mengajukan. Hari ke-3 dan seterusnya diajukan terpisah sebagai izin keperluan atau cuti.' },
      { type: 'heading', text: 'Membatalkan' },
      { type: 'paragraph', text: 'Pengajuan yang sudah disetujui bisa diminta batal selama tanggalnya belum lewat. Pengajuan tidak pernah dihapus; statusnya menjadi "dibatalkan".' },
      MONEY_NOTE,
      NUMBERS_NOTE,
    ],
  },
  {
    title: 'Perlu Dijelaskan',
    audience: 'all',
    blocks: [
      { type: 'paragraph', text: 'Menu Saya › Perlu Dijelaskan berisi kejadian yang harus Anda jelaskan: alpha, lupa absen pulang, lupa Selesai Istirahat, telat di atas 30 menit, dan pulang cepat di atas 30 menit. Anda diberi tahu saat kejadian muncul, sisa 1 hari, dan hari terakhir.' },
      { type: 'heading', text: 'Batasnya 3 hari' },
      { type: 'paragraph', text: 'Jelaskan paling lambat 3 hari sesudah tanggal kejadian, pukul 23.59. Lewat itu: alpha tetap alpha dan potongan telat tetap berlaku.' },
      { type: 'heading', text: 'Cara menjelaskan alpha' },
      { type: 'bullets', items: [
        'Pilih sebabnya: sakit tanpa surat, sakit dengan surat, lupa absen (sebenarnya hadir), atau izin mendadak.',
        'Lupa absen: isi jam masuk/pulang yang sebenarnya dan alasannya. Jam itu bertanda "diisi lewat klarifikasi".',
        'Alpha beberapa hari berturut-turut bisa dijelaskan sekaligus dengan tombol "Jelaskan sama untuk hari berturut-turut".',
      ] },
      { type: 'heading', text: 'Sesudah dikirim' },
      { type: 'bullets', items: [
        'Diputuskan HR, pemilik, atau GM.',
        'Kalau ditolak, Anda boleh Ajukan ulang selama masih dalam batas 3 hari. Penyetuju tidak mengubah jam yang Anda isi; kalau jamnya salah, penjelasan ditolak dan Anda mengajukan ulang.',
        'Lupa absen yang lewat 3 hari masih bisa diajukan lewat pengajuan terlambat (alasan wajib).',
        'Lupa absen kena denda per kejadian; mulai kejadian ke-5 dalam satu periode dendanya bertambah. Lupa masuk, lupa pulang, dan lupa Selesai Istirahat dihitung terpisah.',
        'Selama penjelasan Anda masih menunggu, slip gaji Anda belum bisa ditutup.',
      ] },
      MONEY_NOTE,
    ],
  },
  {
    title: 'Lembur',
    audience: 'all',
    blocks: [
      { type: 'paragraph', text: 'Lembur hanya untuk jabatan yang "dapat lembur". Lembur dihitung sistem dari jam pulang dikurangi jam pulang jadwal: jam penuh saja, paling sedikit 1 jam, paling banyak 3 jam sehari, dan berhenti di jam tutup cabang. Shift terakhir cabang tidak pernah dapat lembur.' },
      { type: 'heading', text: 'Cara klaim' },
      { type: 'bullets', items: [
        'Sesudah Laporan Pulang terkirim, muncul pertanyaan "Ini lembur?": Ya, klaim sekarang · Nanti · Bukan lembur.',
        'Klaim wajib melampirkan foto kertas lembur dan memilih siapa yang menyuruh (bukan diri sendiri).',
        'Semua jawaban bisa diubah dari menu Saya › Lembur Saya sampai batas klaim.',
      ] },
      { type: 'heading', text: 'Batas klaim' },
      { type: 'paragraph', text: 'Paling lambat 3 hari sesudah tanggal lembur, pukul 23.59. Lewat batas, jamnya hangus tanpa pengajuan terlambat. Anda diingatkan H-1 dan hari terakhir.' },
      { type: 'heading', text: 'Sesudah diklaim' },
      { type: 'bullets', items: [
        'Disahkan satu kali oleh HR, pemilik, atau GM. Pengesah boleh menurunkan jam dengan alasan; alasannya Anda lihat di Lembur Saya.',
        'Klaim yang ditolak boleh Ajukan ulang selama belum lewat batas.',
        'Yang dibayar di slip hanya jam yang disahkan.',
      ] },
      MONEY_NOTE,
    ],
  },
  {
    title: 'Membaca slip gaji',
    audience: 'all',
    blocks: [
      { type: 'paragraph', text: 'Slip dan perkiraan gaji ada di menu Saya › Pendapatan Saya. Periode gaji tanggal 26 sampai 25; slip dinamai bulan akhirnya.' },
      { type: 'heading', text: 'Tiga tahap slip' },
      { type: 'bullets', items: [
        'Perkiraan: sepanjang periode, terus diperbarui, bertanda "belum final".',
        'Ditutup: angka dikunci kantor sesudah periode berakhir. Slip resmi bisa diunduh (PDF) dan bisa dikeberati.',
        'Dibayar: tampil tanggal uang dan caranya (tunai, atau transfer ke rekening berakhiran empat angka).',
      ] },
      { type: 'heading', text: 'Isi slip' },
      { type: 'bullets', items: [
        'Pendapatan: gaji tetap, lembur yang disahkan, kompensasi libur, bonus.',
        'Potongan menurut urutan: (a) telat, tidak hadir, denda; (b) kehilangan barang dan minus kas; (c) potongan lain; (d) kasbon.',
        'Gaji bersih tidak pernah minus. Potongan yang tidak tertampung dibawa ke slip berikutnya sebagai "sisa potongan".',
        'Setiap baris bisa dibuka untuk melihat rinciannya.',
      ] },
      { type: 'heading', text: 'Peringatan "gaji bisa mundur"' },
      { type: 'paragraph', text: 'Kalau masih ada urusan Anda yang belum beres (misalnya Perlu Dijelaskan yang belum diisi), Pendapatan Saya dan Beranda menampilkan daftarnya. Baris bertuliskan "Anda" punya tombol untuk diselesaikan; baris "Kantor" sedang menunggu HR atau pemilik.' },
      MONEY_NOTE,
    ],
  },
  {
    title: 'Keberatan slip',
    audience: 'all',
    blocks: [
      { type: 'paragraph', text: 'Kalau ada yang salah di slip Anda, ajukan keberatan dari halaman slip di Pendapatan Saya. Tidak perlu mengetik nominal; jelaskan apa yang salah, foto boleh dilampirkan.' },
      { type: 'heading', text: 'Dua macam keberatan' },
      { type: 'bullets', items: [
        '"Ada yang salah di slip": sejak periode berakhir sampai pukul 23.59 hari ke-3 sesudah slip ditutup. Diputuskan HR, pemilik, atau GM.',
        '"Uang belum saya terima": sampai pukul 23.59 hari ke-7 sesudah slip ditandai Dibayar. Diputuskan pemilik atau GM.',
      ] },
      { type: 'heading', text: 'Sebelum periode berakhir' },
      { type: 'paragraph', text: 'Belum ada tombol keberatan slip. Betulkan di sumbernya: absen lewat Perlu Dijelaskan atau minta koreksi ke kepala cabang; potongan lewat Keberatan potongan di tab Potongan.' },
      { type: 'heading', text: 'Sesudah dikirim' },
      { type: 'bullets', items: [
        'Ditolak selalu dengan alasan.',
        'Disetujui: kantor membetulkan, biasanya sebagai baris "koreksi periode lalu" di slip berikutnya. Anda bisa melihat sampai "Sudah dibetulkan".',
        'Keberatan tidak menahan slip; gaji tetap dibayar sesuai jadwal.',
      ] },
    ],
  },
  {
    title: 'Kasbon',
    audience: 'all',
    blocks: [
      { type: 'paragraph', text: 'Kasbon diajukan dari menu Saya › Kasbon Saya. Satu aturan untuk semua orang.' },
      { type: 'heading', text: 'Syarat' },
      { type: 'bullets', items: [
        'Masa kerja paling sedikit 6 bulan sejak tanggal bergabung.',
        'Ada batas sisa kasbon per orang dan dana kasbon bersama. Kalau ditolak karena kasbon lama masih banyak, lunasi dulu; kalau dana sedang penuh, coba lagi sesudah gajian.',
        'Satu pengajuan menunggu per orang.',
      ] },
      { type: 'heading', text: 'Cara mengajukan' },
      { type: 'bullets', items: [
        'Isi nominal (kelipatan Rp10.000, paling sedikit Rp50.000), berapa kali potong (1 sampai 3), dan alasan (paling sedikit 15 huruf).',
        'Kasbon diproses paling cepat 2 hari, tidak bisa langsung cair.',
        'Finance memeriksa, lalu pemilik atau GM memutuskan. Nominal dan kali potong bisa diturunkan; catatannya Anda lihat.',
        'Selama belum diputuskan, Anda bisa menarik pengajuan.',
      ] },
      { type: 'heading', text: 'Sesudah disetujui' },
      { type: 'bullets', items: [
        'Status "disetujui, belum diberikan" berubah menjadi "sudah diberikan" saat uang diserahkan.',
        'Kalau tertulis sudah diberikan padahal uang belum Anda terima, tekan "Uang belum saya terima" dalam 3 hari.',
        'Cicilan dipotong otomatis di slip. Jadwal, yang sudah terpotong, dan sisa kasbon terlihat di Kasbon Saya.',
        'Butuh menunda cicilan? Tekan Minta tunda dengan alasan; paling banyak sekali per kasbon, diputuskan pemilik atau GM.',
        'Melunasi tunai lebih cepat boleh, diterima Finance.',
      ] },
      { type: 'paragraph', text: 'Keadaan mendesak (kecelakaan, sakit, duka) di luar syarat di atas: hubungi GM.' },
    ],
  },
  // ---- Driver dan kenek ----
  {
    title: 'Absen lewat trip',
    audience: 'trip',
    blocks: [
      { type: 'paragraph', text: 'Driver dan kenek yang dibayar per ritase tidak absen dengan QR. Absennya lahir dari trip di menu Trip Saya.' },
      { type: 'heading', text: 'Absen masuk = Berangkat' },
      { type: 'bullets', items: [
        'Driver menekan Berangkat di trip pertama hari itu dengan satu foto awak di dalam mobil (semua awak terlihat, kamera langsung).',
        'Semua awak di trip itu, driver dan kenek, tercatat absen masuk pada jam yang sama. Kenek yang tidak membawa HP tetap tercatat.',
        'Lokasi saat Berangkat dicatat, tidak diperiksa.',
      ] },
      { type: 'heading', text: 'Absen pulang = Sampai Garasi' },
      { type: 'bullets', items: [
        'Setiap trip ditutup dengan Menuju Garasi lalu Sampai Garasi (foto bensin di dasbor; boleh di toko, garasi, atau gudang tempat mobil diparkir), lalu Laporan Pulang trip itu.',
        'Kalau hari itu berangkat lagi di trip lain, trip kedua juga ditutup dengan laporannya sendiri; absen pulang pindah ke trip terakhir.',
        'Laporan Pulang trip diisi driver: serah terima, keadaan mobil (Baik atau Perlu perhatian), dan bensin. Kenek boleh mengirim serah terima sendiri.',
      ] },
      { type: 'heading', text: 'Yang tidak berlaku' },
      { type: 'bullets', items: [
        'Telat, pulang cepat, istirahat, dan lembur tidak dihitung untuk absen lewat trip.',
        'Hari tanpa trip tercatat "Tidak jalan", tanpa akibat apa pun.',
        'Tidak ada denda lupa absen untuk absen lewat trip. Kalau HP atau GPS bermasalah, kantor yang menutup trip; isi Laporan Pulang begitu HP bisa dipakai.',
      ] },
    ],
  },
  {
    title: 'Slip mingguan',
    audience: 'trip',
    blocks: [
      { type: 'paragraph', text: 'Driver dan kenek dibayar per ritase lewat slip mingguan. Minggu upah Jumat sampai Kamis; slip ditutup Jumat dan dibayar Sabtu.' },
      { type: 'heading', text: 'Isi slip mingguan' },
      { type: 'bullets', items: [
        'Pendapatan: semua ritase minggu itu (sebagai driver maupun kenek), upah belanja, bonus.',
        'Potongan: denda, potongan lain, cicilan kasbon.',
        'Upah bersih tidak pernah minus; potongan yang tidak tertampung dibawa ke minggu berikutnya sebagai "sisa potongan".',
        'Ritase yang tercatat sesudah slip minggunya ditutup masuk slip minggu berikutnya dengan keterangan tanggal asalnya.',
      ] },
      { type: 'heading', text: 'Melihat slip' },
      { type: 'bullets', items: [
        'Buka menu Saya › Pendapatan Saya. Sebelum ditutup slip tampil sebagai "perkiraan".',
        'Kartu upah minggu ini di Beranda menampilkan perkiraan minggu berjalan dan status slip minggu lalu.',
        'Ada yang salah? Ajukan keberatan dari halaman slip (lihat halaman "Keberatan slip").',
      ] },
      MONEY_NOTE,
    ],
  },
  {
    title: 'Denda driver dan kenek',
    audience: 'trip',
    blocks: [
      { type: 'paragraph', text: 'Denda driver dan kenek hanya dari daftar jenis denda yang nominalnya tetap; tidak ada denda bernominal bebas. Jenis pertama: tidak taat administrasi.' },
      { type: 'heading', text: 'Alurnya' },
      { type: 'bullets', items: [
        'Kepala Gudang mengusulkan denda dengan uraian kejadian dan trip terkait.',
        'Pemilik atau GM mengesahkan atau menolak. Usulan yang belum disahkan tidak tampil ke Anda.',
        'Sesudah disahkan Anda diberi tahu, dan denda dipotong di slip utama Anda.',
        'Kurang setoran, kembalian bensin, dan barang rusak bukan denda; itu lewat Potongan Lain.',
      ] },
      { type: 'heading', text: 'Kalau tidak setuju' },
      { type: 'paragraph', text: 'Ajukan Keberatan potongan dalam 3 hari sejak diberi tahu. Diputuskan pemilik atau GM. Selama menunggu, denda tetap berjalan; kalau keberatan diterima, dendanya ditiadakan dan uangnya kembali di slip berikutnya.' },
      MONEY_NOTE,
    ],
  },
  // ---- Kepala Toko / Gudang ----
  {
    title: 'Jadwal & shift (untuk kepala cabang)',
    audience: 'head',
    blocks: [
      { type: 'paragraph', text: 'Menu Kantor › Jadwal Cabang › tab Jadwal & Shift menampilkan jadwal orang di cabang Anda. Jam kerja milik cabang dan diubah pemilik atau HR.' },
      { type: 'heading', text: 'Giliran shift' },
      { type: 'bullets', items: [
        'Di cabang dengan dua shift, isi giliran awal sekali: siapa di kelompok pagi dan siapa di kelompok siang.',
        'Sesudah terisi, sistem menggilir sendiri tiap Senin. Anda tidak perlu mengisi lagi.',
        'Orang baru atau pindahan dipilihkan shift dan kelompoknya saat ditempatkan. Sampai terisi, harinya bertanda "shift belum ditentukan" dan tidak dihitung telat.',
      ] },
      { type: 'heading', text: 'Perubahan mendadak' },
      { type: 'bullets', items: [
        'Anda boleh mengubah shift atau libur seseorang langsung saat keadaan mendadak, dengan alasan. Orangnya diberi tahu dan perubahannya tercatat.',
        'Butuh orang masuk di hari liburnya: buat permintaan di Kantor › Jadwal Cabang › tab Minta Masuk di Hari Libur dengan alasan. Orangnya menekan "Siap masuk" dan memilih libur pengganti.',
        'Absen yang salah tidak Anda betulkan sendiri: minta HR lewat Koreksi Absen.',
      ] },
      { type: 'heading', text: 'Yang Anda lihat' },
      { type: 'paragraph', text: 'Anda melihat tanggal dan status libur, tukar, izin, sakit, dan cuti orang di cabang Anda supaya bisa mengatur shift. Alasan dan lampiran (misalnya surat dokter) tidak tampil, dan keputusannya tetap di HR atau pemilik.' },
    ],
  },
  {
    title: 'Foto Absen Hari Ini',
    audience: 'head',
    blocks: [
      { type: 'paragraph', text: 'Menu Kantor › Periksa Absen › tab Foto Hari Ini menampilkan deretan foto absen orang di cabang Anda hari ini. HR dan pemilik melihat semua cabang.' },
      { type: 'bullets', items: [
        'Pakai untuk memeriksa: apakah yang absen benar orangnya dan benar di cabang.',
        'Menu ini hanya untuk melihat. Foto tidak bisa diunduh, dan setiap pembukaan dicatat.',
        'Ada yang janggal (orang lain yang difoto, foto layar, bukan di cabang): laporkan ke HR. Peninjauan absen di luar titik dilakukan HR, pemilik, atau GM.',
        'Foto absen disimpan 60 hari, lalu dihapus. Jam dan catatan absennya tetap.',
      ] },
    ],
  },
  {
    title: 'Libur cabang',
    audience: 'head',
    blocks: [
      { type: 'paragraph', text: 'Menu Kantor › Jadwal Cabang › tab Libur Cabang menampilkan siapa libur dan tidak masuk di cabang Anda.' },
      { type: 'heading', text: 'Isi layar' },
      { type: 'bullets', items: [
        'Kalender: libur yang dipilih tiap orang per tanggal.',
        'Tukar: tukar libur dan tukar shift beserta jumlahnya per orang per periode.',
        'Tidak masuk: izin, sakit, dan cuti (tanggal dan status saja).',
      ] },
      { type: 'heading', text: 'Yang perlu Anda lakukan' },
      { type: 'bullets', items: [
        'Menjelang tanggal 25, ingatkan orang yang jatah liburnya belum lengkap; yang tidak memilih kena denda dan liburnya tidak diisikan HR.',
        'Libur pilihan karyawan langsung berlaku dengan status Menunggu ACC; selama belum di-ACC orangnya masih bisa menggeser sendiri. Tekan nama di Kalender lalu ACC, atau ACC semua. Sesudah ACC libur terkunci.',
        'Nama bertanda ⚠️ = ada catatan yang perlu dibaca dulu (libur dadakan beserta alasannya, pernah mengajukan sakit lalu batal, atau pola memonopoli libur). ACC semua bisa memilih ACC yang tanpa catatan saja.',
        'Libur yang belum di-ACC bisa Anda Tolak dengan alasan; orangnya diberi tahu dan memilih tanggal lain. Libur yang sudah di-ACC dipindah lewat Ubah langsung.',
        'Libur dadakan (dipilih untuk hari ini atau besok) belum berlaku sebelum Anda ACC. Anda diberi tahu lewat notifikasi dan kartu di Beranda. Di Kalender tertulis "dadakan, belum libur". ACC paling lambat 3 hari sesudah tanggalnya; lewat itu ditolak otomatis. Bila tetap terjadi, orangnya kena denda di slip; bila Anda Tolak, Ubah langsung, atau HR/pemilik mencabutnya sebelum tanggalnya, dendanya batal.',
        'Sistem sudah menjaga batas orang libur per hari, maks 1 Sabtu dan 1 Minggu per orang per periode, dan paling banyak 2 hari berturut-turut.',
        'Libur yang ternyata sakit: HR, GM, atau pemilik menekan nama orangnya di Kalender lalu "Ubah jadi sakit" dengan alasan, juga untuk tanggal yang sudah lewat. Jatah liburnya kembali dan harinya dihitung sakit.',
        'Kalau libur seseorang perlu dicabut, minta HR atau pemilik (dengan alasan).',
        'Hari tutup cabang (misalnya hari raya) dipasang pemilik atau HR. Pada hari tutup tidak ada yang alpha dan jatah libur tidak berkurang.',
      ] },
    ],
  },
];
