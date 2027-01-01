// Buku Panduan menu Pengaturan (permintaan owner 3 Des 2026): tiap halaman Pengaturan punya tombol "Buku Panduan"
// berisi cara pakai dalam bahasa paling sederhana, analogi, contoh, langkah, dan kesalahan umum. Angka contoh
// sengaja karangan (repo publik): bukan angka toko yang sebenarnya.

export type SettingsGuide = {
  /** Judul halaman, sama dengan judul di layar. */
  title: string;
  /** Untuk apa menu ini, 1–2 kalimat. */
  purpose: string;
  /** Perumpamaan sehari-hari. */
  analogy: string;
  /** Contoh kejadian dengan angka karangan. */
  example: string;
  /** Langkah pakai, urut. */
  steps: string[];
  /** Kesalahan yang sering terjadi / hal yang perlu diingat. */
  mistakes: string[];
};

const PERIOD_NOTE = 'Perubahan angka gaji hanya bisa berlaku mulai tanggal 26 (awal periode gaji 26 s.d. 25), supaya satu slip memakai satu set angka.';

export const SETTINGS_GUIDES: Record<string, SettingsGuide> = {
  '/settings/work-hours': {
    title: 'Jam Kerja Cabang',
    purpose: 'Mengatur jam masuk, jam pulang, dan jam istirahat tiap cabang (disebut "shift"). Jam ini dipakai untuk menghitung telat dan lembur saat karyawan absen.',
    analogy: 'Seperti papan "Jam Buka" di pintu toko. Kalau papannya bilang buka jam 08.00, yang datang 08.10 dianggap telat.',
    example: 'Toko A punya shift "Pagi" 08.00–17.00 dengan istirahat 60 menit. Budi absen masuk 08.12 → tercatat telat 12 menit. Kalau mulai bulan depan toko buka 07.30, buat jam baru yang berlaku mulai tanggal itu; absen sebelum tanggal itu tetap memakai jam lama.',
    steps: [
      'Pilih cabang yang mau diatur.',
      'Tekan "Tambah shift" untuk shift baru, atau tekan shift yang sudah ada untuk mengubah jamnya.',
      'Isi jam masuk dan jam pulang. Bila jam pulang lebih kecil dari jam masuk, artinya pulang keesokan harinya (shift malam).',
      'Isi lama istirahat dan rentang jam boleh mulai istirahat. Kosongkan semua bila shift itu tanpa istirahat.',
      'Pilih tanggal mulai berlaku (paling cepat besok, kecuali shift baru), tulis alasan, lalu simpan.',
    ],
    mistakes: [
      'Mengubah jam tidak mengubah absen yang sudah lewat. Yang lama tetap memakai jam lama.',
      'Setiap cabang aktif wajib punya paling sedikit satu shift aktif.',
      'Di cabang yang memakai giliran mingguan otomatis (2 shift), jangan menambah shift ke-3.',
    ],
  },
  '/settings/organization': {
    title: 'Cabang & Jabatan',
    purpose: 'Daftar induk perusahaan: cabang (lokasi kerja), departemen (kelompok tim), dan jabatan. Semua menu lain mengambil nama dari sini.',
    analogy: 'Seperti denah dan papan nama kantor: lantai mana (cabang), ruangan apa (departemen), dan kursi siapa (jabatan).',
    example: 'Buka cabang baru "Toko C": tambahkan cabangnya, isi titik lokasi (lintang, bujur) supaya absen GPS mengenali tempatnya, lalu tautkan ke cabang yang sama di aplikasi kasir.',
    steps: [
      'Pilih bagian yang mau diatur: Cabang, Departemen, atau Jabatan.',
      'Tekan "Tambah" untuk membuat baru, atau tekan barisnya untuk mengubah.',
      'Untuk cabang: isi nama, titik lokasi GPS, dan tautan ke cabang kasir bila ada.',
      'Untuk jabatan: pilih departemennya. Jabatan baru otomatis diberi hak dasar diri sendiri (absen, jadwal & kehadiran sendiri, profil, ganti password, Tugas Saya, dll.); hak tambahan diberi di menu "Hak Akses Jabatan".',
      'Simpan.',
    ],
    mistakes: [
      'Data tidak dihapus, hanya dinonaktifkan, supaya riwayat lama tetap terbaca.',
      'Titik lokasi yang salah membuat absen dianggap "di luar lokasi". Salin titik dari Google Maps dengan teliti.',
      'Hak dasar saja = orangnya bisa absen dan melihat data dirinya, tapi menu kerja (kasir, gudang, logistik, dll.) belum ada. Tambahkan hak kerjanya di "Hak Akses Jabatan".',
    ],
  },
  '/settings/access-rights': {
    title: 'Hak Akses Jabatan',
    purpose: 'Menentukan menu dan tombol apa saja yang boleh dipakai oleh tiap jabatan.',
    analogy: 'Seperti membagi kunci ruangan. Kasir dapat kunci laci kasir, tidak dapat kunci brankas. Kepala Toko dapat kunci lebih banyak.',
    example: 'HR perlu melihat gaji tapi tidak boleh mengubahnya: pilih jabatan HR, centang "lihat gaji", biarkan "ubah gaji" tidak dicentang, lalu simpan.',
    steps: [
      'Pilih jabatan di daftar sebelah kiri.',
      'Bila muncul kotak kuning "hak dasar belum diberi", tekan "Isi hak dasar" supaya pemegangnya bisa absen dan melihat data dirinya.',
      'Ketik di kotak "Cari tindakan" untuk menemukan hak yang dicari, misalnya "gaji".',
      'Centang hak yang boleh, hilangkan centang yang tidak boleh.',
      'Tekan "Periksa perubahan", baca ringkasannya, lalu tahan tombol "Simpan".',
    ],
    mistakes: [
      'Jabatan yang sedang Anda pegang tidak bisa Anda ubah sendiri. Minta Pemilik atau GM lain.',
      'Hak terlalu banyak = orang bisa melihat atau mengubah hal sensitif (gaji, uang). Beri secukupnya.',
      'Pemilik dan GM selalu punya hak penuh; tidak perlu diatur.',
      'Jabatan tanpa hak "Absen sendiri" membuat pemegangnya tidak bisa absen sama sekali (contoh: jabatan baru yang dibuat sebelum hak dasar otomatis).',
    ],
  },
  '/settings/positions': {
    title: 'Pengaturan Jabatan',
    purpose: 'Aturan yang menempel pada jabatan, misalnya gaji bulanan atau mingguan, kena telat atau tidak, boleh lembur atau tidak, dan ikut menanggung kehilangan barang atau tidak.',
    analogy: 'Seperti "kontrak kerja" per kursi: semua orang yang duduk di kursi Kasir mengikuti aturan yang sama.',
    example: 'Kepala Gudang diputuskan tidak kena potongan telat: ubah nilai "kena telat" untuk jabatan Kepala Gudang menjadi Tidak. Semua orang berjabatan Kepala Gudang ikut aturan itu.',
    steps: [
      'Cari baris aturan yang mau diubah.',
      'Pilih jabatannya (atau "Semua jabatan (bawaan)" untuk nilai umum).',
      'Isi nilai baru dan tanggal mulai berlaku (alasan hanya diminta bila HR mengusulkan ke Pemilik/GM).',
      'Kirim. Bila Anda bukan Pemilik/GM, usulan masuk kotak Persetujuan; nilai lama tetap berlaku sampai disetujui.',
    ],
    mistakes: [
      'Nilai bawaan berlaku untuk jabatan yang belum punya nilai sendiri. Jabatan dengan nilai sendiri tidak ikut berubah saat bawaan diubah.',
      'Aturan yang menyangkut gaji berlaku mulai tanggal 26.',
    ],
  },
  '/settings/general': {
    title: 'Pengaturan',
    purpose: 'Kumpulan sakelar dan angka yang berlaku untuk semua karyawan, misalnya radius absen GPS, wajib pindai QR atau tidak, dan tanggal gajian.',
    analogy: 'Seperti panel saklar listrik utama di rumah: satu saklar mempengaruhi seluruh rumah.',
    example: 'Radius absen 100 meter artinya karyawan harus berada dalam 100 meter dari titik cabang supaya absennya dianggap "di lokasi". Bila sinyal GPS di toko sering meleset, radius bisa diperbesar, misalnya ke 150 meter.',
    steps: [
      'Ketik di kotak "Cari pengaturan" untuk menemukan yang dicari.',
      'Baca penjelasan di bawah nama pengaturan. Tanda "Menyangkut hitungan" berarti mempengaruhi gaji atau absen.',
      'Tekan pengaturannya, isi nilai baru dan tanggal berlaku.',
      'Simpan. Perubahan tercatat (siapa, kapan, nilai lama dan baru).',
      'Baru (16 Desember 2026): "Cabang yang menanggung biaya bongkaran" dulu tidak ada di layar ini, sekarang bisa diatur Pemilik atau GM. Letaknya di HRIS › Pengaturan, bagian Gaji: tekan "Ubah", pilih cabang, pilih tanggal mulai (paling cepat besok), lalu tahan "Simpan". Laporan Bongkaran dengan tanggal kerja mulai tanggal itu memakai cabang baru; laporan lama tidak berubah.',
    ],
    mistakes: [
      'Ubah satu per satu, supaya bila ada masalah mudah dicari penyebabnya.',
      'Pengaturan bertanda "Berlaku untuk semua" langsung mengenai semua karyawan aktif.',
      'Selama cabang penanggung biaya bongkaran "Belum diatur", sistem memakai cabang bernama "Gudang". Bila cabang itu tidak ada, Laporan Bongkaran ditolak sampai pengaturannya diisi.',
    ],
  },
  '/settings/go-live-readiness': {
    title: 'Siap Pindah',
    purpose: 'Daftar periksa sebelum hari pindah dari sistem lama ke HRIS. Setiap butir harus hijau (siap).',
    analogy: 'Seperti daftar cek sebelum pesawat terbang: pilot tidak boleh berangkat sebelum semua lampu hijau.',
    example: 'Butir "Gaji tiap orang sudah diisi" masih merah karena 3 orang belum punya gaji. Isi gaji ketiga orang itu, lalu buka halaman ini lagi: butirnya menjadi hijau.',
    steps: [
      'Buka halaman ini dan baca butir yang belum siap.',
      'Tekan butirnya untuk menuju menu tempat memperbaikinya.',
      'Perbaiki, lalu kembali ke halaman ini untuk memastikan butirnya hijau.',
    ],
    mistakes: [
      'Halaman ini hanya memeriksa, tidak mengubah apa pun.',
      'Jangan menjalankan hari pindah sebelum semua butir hijau.',
    ],
  },
  '/settings/request-types': {
    title: 'Jenis Pengajuan',
    purpose: 'Daftar jenis pengajuan (cuti, izin, lembur, kasbon, dan lainnya) beserta siapa yang menyetujui dan aturannya.',
    analogy: 'Seperti daftar formulir di meja resepsionis: tiap formulir punya alamat tujuan (siapa yang tanda tangan).',
    example: 'Karyawan mengajukan cuti. Jenis "Cuti" di sini menunjukkan penyetujunya Kepala Toko lalu HR. Maka pengajuannya masuk ke kotak Persetujuan Kepala Toko dulu.',
    steps: [
      'Cari jenis pengajuan di daftar.',
      'Baca penyetuju dan aturannya.',
      'Bila perlu, ubah penyetuju lewat tombol yang tersedia (sesuai hak Anda).',
    ],
    mistakes: [
      'Menambah jenis pengajuan baru adalah pekerjaan pembangunan sistem, tidak bisa dari layar ini.',
      'Penyetuju yang tidak aktif membuat pengajuan menggantung. Periksa setelah ada pergantian jabatan.',
    ],
  },
  '/settings/report-guides': {
    title: 'Pedoman Lapor',
    purpose: 'Tabel "kalau terjadi kasus X, lapor ke siapa". Karyawan membacanya supaya tahu harus menghubungi siapa.',
    analogy: 'Seperti daftar nomor darurat di dinding: kebakaran → pemadam, sakit → ambulans.',
    example: 'Kasus "Mobil mogok di jalan" → lapor ke Kepala Gudang. Kasus "Uang kas kurang" → lapor ke Kepala Toko dan Finance.',
    steps: [
      'Tekan "Tambah" untuk kasus baru, atau tekan barisnya untuk mengubah.',
      'Isi jenis kasus dan siapa yang harus dihubungi.',
      'Simpan. Baris lama tidak dihapus, cukup dinonaktifkan bila tidak dipakai.',
    ],
    mistakes: [
      'Pedoman ini hanya untuk dibaca. Ia tidak mengubah siapa penyetuju pengajuan; itu diatur di "Jenis Pengajuan".',
    ],
  },
  '/settings/task-titles': {
    title: 'Judul Tugas',
    purpose: 'Daftar judul tugas yang bisa dipilih saat memberi tugas, beserta apakah tugas itu wajib disertai foto. Letak: HRIS › Kantor › Tugas Tim › tombol Pengaturan › tab Judul Tugas.',
    analogy: 'Seperti menu tetap di warung: pelayan tinggal memilih, tidak perlu menulis ulang setiap kali.',
    example: 'Judul "Rapikan rak makanan kucing" dengan wajib foto. Saat Kepala Toko memberi tugas ini, karyawan harus mengirim foto rak yang sudah rapi sebagai bukti.',
    steps: [
      'Tekan "Tambah" untuk judul baru.',
      'Tulis judul yang jelas dan pendek.',
      'Pilih apakah tugas ini wajib foto.',
      'Simpan.',
    ],
    mistakes: [
      'Judul yang mirip-mirip membuat laporan tugas berantakan. Pakai satu judul untuk satu jenis pekerjaan.',
    ],
  },
  '/settings/racks': {
    title: 'Daftar Rak',
    purpose: 'Daftar rak di tiap cabang, siapa penanggung jawabnya, dan jadwal pemeriksaan kerapiannya. Letak: HRIS › Kantor › Tugas Tim › tombol Pengaturan › tab Daftar Rak.',
    analogy: 'Seperti jadwal piket kelas: setiap rak punya "petugas piket" yang bertanggung jawab.',
    example: 'Rak "A1 - Pasir kucing" di Toko A, penanggung jawab Sari, dicek kerapiannya tiap Senin.',
    steps: [
      'Pilih cabang.',
      'Tekan "Tambah" untuk rak baru, atau tekan rak untuk mengubah.',
      'Isi nama rak, penanggung jawab, dan jadwalnya.',
      'Simpan.',
    ],
    mistakes: [
      'Saat karyawan pindah cabang atau berhenti, ganti penanggung jawab raknya.',
    ],
  },
  '/settings/performance': {
    title: 'Kriteria Rapor',
    purpose: 'Mengatur nilai rapor tiap jabatan per cabang: ukuran apa yang dinilai dan berapa bobotnya. Jumlah bobot harus 100%. Letak: HRIS › Kantor › Rapor › tombol Pengaturan › tab Kriteria Rapor.',
    analogy: 'Seperti rapor sekolah: Matematika 40%, Bahasa 30%, Olahraga 30%. Nilai akhir dihitung dari bobot itu.',
    example: 'Kasir di Toko A dinilai dari "Ketepatan kas" 50%, "Kehadiran" 30%, "Kerapian rak" 20% = 100%.',
    steps: [
      'Tekan "Kriteria baru" atau "Ubah" pada jabatan yang ada.',
      'Langkah 1: pilih jabatan dan cabang.',
      'Langkah 2: pilih ukuran dan isi bobotnya sampai jumlahnya tepat 100%.',
      'Langkah 3: pilih periode mulai berlaku, lalu simpan.',
      'Bila perlu, umumkan perubahannya lewat draf pengumuman yang disiapkan.',
    ],
    mistakes: [
      'Bobot kurang atau lebih dari 100% tidak bisa disimpan.',
      'Jabatan + cabang yang sudah punya kriteria hanya bisa diubah mulai periode berikutnya.',
      'Daftar ukuran diatur di "Daftar Ukuran"; target omzet di "Target Omzet Cabang".',
    ],
  },
  '/settings/performance/measures': {
    title: 'Daftar Ukuran',
    purpose: 'Daftar "mata pelajaran" rapor: hal-hal yang bisa diukur dan rumus persennya.',
    analogy: 'Seperti daftar mata pelajaran yang tersedia di sekolah, sebelum dipilih untuk masing-masing kelas.',
    example: 'Ukuran "Kehadiran" dihitung dari hari masuk dibagi hari kerja. Masuk 24 dari 25 hari = 96%.',
    steps: [
      'Baca daftar ukuran dan cara hitungnya.',
      'Aktifkan atau nonaktifkan ukuran sesuai kebutuhan (sesuai hak Anda).',
    ],
    mistakes: [
      'Ukuran yang dinonaktifkan tidak bisa dipilih di Kriteria Rapor baru.',
    ],
  },
  '/settings/performance/targets': {
    title: 'Target Omzet Cabang',
    purpose: 'Target penjualan per cabang per periode (26 s.d. 25). Dipakai ukuran rapor "Target omzet".',
    analogy: 'Seperti target tabungan bulanan: kalau target Rp1 juta dan terkumpul Rp900 ribu, pencapaiannya 90%.',
    example: 'Toko A target periode ini Rp100.000.000. Penjualan Rp95.000.000 → pencapaian 95%.',
    steps: [
      'Pilih periode.',
      'Isi target tiap cabang.',
      'Simpan sebelum periode berjalan jauh, supaya nilai rapor terhitung benar.',
    ],
    mistakes: [
      'Target yang lupa diisi membuat ukuran "Target omzet" tidak bisa dinilai.',
    ],
  },
  '/settings/performance/bonus': {
    title: 'Bonus Terukur',
    purpose: 'Aturan bonus yang dinilai otomatis oleh sistem dari data: angka apa yang dilihat, syaratnya, nominalnya, siapa penerimanya, dan sumber dananya.',
    analogy: 'Seperti janji "kalau nilai rapormu di atas 90, ayah kasih hadiah Rp50 ribu". Sistem yang mengecek nilainya, bukan orang.',
    example: 'Aturan: bila pencapaian target omzet cabang ≥ 100%, setiap kasir cabang itu dapat bonus Rp100.000. Bila periode ini Toko A tembus 102%, bonus otomatis muncul untuk kasir Toko A.',
    steps: [
      'Tekan "Aturan Bonus Terukur baru" atau "Ubah" pada aturan yang ada.',
      'Langkah 1: nama aturan dan angka yang dinilai.',
      'Langkah 2: syarat dan rentang (misalnya ≥ 100%).',
      'Lanjutkan isi nominal, penerima, sumber dana, dan tanggal berlaku, lalu simpan.',
      'Umumkan perubahannya bila perlu.',
    ],
    mistakes: [
      'Perubahan yang merugikan karyawan (bonus turun) paling cepat berlaku 7 hari lagi.',
      'Aturan tidak dihapus; gunakan "Hentikan mulai…".',
    ],
  },
  '/settings/salary-components': {
    title: 'Jenis Komponen Gaji',
    purpose: 'Daftar "potongan kue" penyusun gaji tetap, misalnya Gaji Pokok, Tunjangan Jabatan, Tunjangan Makan. Baru (8 Des 2026): dulu menu ini ada di Pengaturan › Jenis Komponen Gaji, sekarang di HRIS › Penggajian › Gajian Staf › tombol Pengaturan › tab Gaji.',
    analogy: 'Seperti daftar bahan kue. Gaji tiap orang = kue yang disusun dari bahan-bahan ini dengan takaran berbeda-beda.',
    example: 'Komponen: Gaji Pokok, Tunjangan Jabatan, Uang Makan. Kepala Toko: Pokok Rp3.000.000 + Jabatan Rp500.000 + Makan Rp300.000. Kasir: Pokok Rp2.500.000 + Makan Rp300.000 (tanpa Tunjangan Jabatan).',
    steps: [
      'Tekan "Tambah" untuk komponen baru, atau tekan komponen untuk mengganti nama / urutan tampil di slip.',
      'Simpan.',
      'Isi angkanya untuk tiap orang di menu Penggajian › Gajian Staf › tab Data Gaji › Gaji per Orang › nama orang › Ubah Gaji.',
    ],
    mistakes: [
      'Semua komponen dijumlah menjadi gaji tetap sebulan, dan ikut dihitung untuk gaji harian dan prorata.',
      'Mengganti nama komponen tidak mengubah slip yang sudah ditutup.',
    ],
  },
  '/settings/standard-pay': {
    title: 'Gaji Standar',
    purpose: 'Contekan angka gaji untuk orang baru (Training) dan untuk Training yang naik menjadi Karyawan. Bisa dibuat berbeda per cabang. Ini BUKAN gaji yang dibayar: gaji yang dibayar tersimpan per orang. Baru (8 Des 2026): dulu menu ini ada di Pengaturan › Gaji Standar, sekarang di HRIS › Penggajian › Gajian Staf › tombol Pengaturan › tab Gaji.',
    analogy: 'Seperti formulir yang sudah diisi pensil. Saat mengisi gaji orang baru, angkanya sudah terisi; Anda tinggal menghapus dan mengganti bila orang itu berbeda.',
    example: 'Bawaan semua cabang: Training Rp1.500.000, Karyawan Rp2.500.000. Toko B lebih ramai, jadi dibuat paket khusus Toko B: Training Rp1.700.000, Karyawan Rp2.800.000. Saat Rina (Training di Toko B) naik menjadi Karyawan, sistem menjadwalkan gajinya memakai Rp2.800.000. Toko A yang tidak punya paket khusus tetap memakai bawaan.',
    steps: [
      'Pilih cabang di deretan tombol atas. "Bawaan semua cabang" = untuk cabang yang tidak punya paket sendiri.',
      'Tekan "Ubah" pada kartu Training atau Karyawan.',
      'Pilih mulai berlaku (selalu tanggal 26), isi angka tiap komponen. Kosongkan komponen yang tidak termasuk.',
      'Tulis alasan, periksa ringkasannya, lalu tahan tombol "Simpan".',
      'Ingin gaji satu orang berbeda dari standar? Atur langsung di Penggajian › Gajian Staf › tab Data Gaji › Gaji per Orang › nama orang › Ubah Gaji.',
    ],
    mistakes: [
      'Mengubah Gaji Standar TIDAK mengubah gaji orang yang sudah ada. Untuk menaikkan gaji orang yang sudah bekerja, pakai Ubah Gaji per orang.',
      'Cabang bertanda • sudah punya paket sendiri; perubahan pada "Bawaan" tidak mengenai cabang itu.',
      PERIOD_NOTE,
    ],
  },
  '/settings/deductions-overtime': {
    title: 'Potongan & Lembur',
    purpose: 'Angka-angka yang dipakai menghitung slip: tarif lembur, potongan telat, potongan izin/sakit/alpha, potongan Training, kompensasi masuk di hari libur, denda lupa absen, dan pembagi gaji harian. Baru (8 Des 2026): dulu menu ini ada di Pengaturan › Potongan & Lembur, sekarang di HRIS › Penggajian › Gajian Staf › tombol Pengaturan › tab Potongan & Lembur.',
    analogy: 'Seperti daftar tarif di tempat parkir: per jam sekian, lewat batas sekian. Kasir parkir tinggal menghitung pakai tabel itu.',
    example: 'Gaji tetap Rp2.600.000, pembagi gaji harian 26 → gaji harian Rp100.000. Alpha hari ke-1 dipotong 1 × gaji harian = Rp100.000. Telat 10 menit dengan tarif Rp1.000/menit = Rp10.000. Lembur 2 jam dengan tarif Rp15.000/jam = Rp30.000.',
    steps: [
      'Tekan "Ubah".',
      'Isi angka yang mau diubah. Kolom "× gaji harian" artinya kelipatan gaji harian (1 = sehari penuh, 0,5 = setengah hari).',
      'Untuk potongan berjenjang: isi hari ke-1, kenaikan tiap hari, dan batas tertinggi.',
      'Pilih tanggal berlaku (tanggal 26), periksa, lalu simpan. Bisa sekalian dibuat pengumuman.',
    ],
    mistakes: [
      'Berlaku untuk semua orang bergaji bulanan sekaligus.',
      'Angka terjadwal bisa dibatalkan sebelum tanggal berlakunya tiba.',
      PERIOD_NOTE,
    ],
  },
  '/settings/loss-liabilities': {
    title: 'Tanggungan Kehilangan',
    purpose: 'Mengatur siapa yang ikut mengganti bila ada barang hilang di cabang (misalnya ketahuan saat stock opname), dan berapa bagiannya. Baru (8 Des 2026): dulu menu ini ada di Pengaturan › Tanggungan Kehilangan, sekarang di HRIS › Penggajian › Gajian Staf › tombol Pengaturan › tab Potongan & Lembur.',
    analogy: 'Seperti gelas kos yang pecah tanpa ada yang mengaku: ibu kos menanggung sebagian, sisanya dibayar patungan oleh penghuni. Penghuni kamar besar membayar lebih banyak.',
    example: 'Barang Rp100.000 hilang di Toko A. Persen kantor Toko A 50% → kantor menanggung Rp50.000. Sisa Rp50.000 dibagi ke jabatan yang ikut menanggung menurut bobot: Kepala Toko bobot 2, dua Kasir masing-masing bobot 1 (jumlah bobot 4). Kepala Toko Rp25.000, tiap Kasir Rp12.500. Kasir yang baru masuk tengah periode membayar lebih sedikit sesuai hari kerjanya; selisihnya ditanggung kantor.',
    steps: [
      'Pemilik atau GM: tab "Persen kantor per cabang", pilih cabang, tekan Ubah (atau Isi), isi persen (0–100) dan tanggal berlaku, lalu Simpan. Langkah berikutnya Pengumuman: isi, atau centang "Tidak perlu diumumkan".',
      'Lupa mengisi atau salah isi untuk bulan gaji yang baru lewat? Di "Berlaku mulai" pilih yang bertanda "periode lalu". Baru (1 Jan 2027): dulu periode yang sudah lewat tidak bisa diisi, sekarang bisa selama belum ada slip periode itu yang ditutup. Kehilangan yang sudah tercatat dibagi ulang dan orangnya diberi tahu.',
      'Tab "Tanda & bobot per jabatan": lihat jabatan mana yang ikut menanggung dan bobotnya.',
      'Untuk mengubah tanda atau bobot jabatan, buka menu "Pengaturan Jabatan" (kolom "Ikut menanggung kehilangan barang" dan "Bobot tanggungan kehilangan").',
      'Kehilangannya sendiri dicatat di menu Penggajian › Gajian Staf › tab Potongan › Kehilangan Barang, bukan di sini.',
      'Satu orang tidak perlu dipotong? Pemilik atau GM membuka menu Tiadakan Potongan, cari baris "Kehilangan barang" orang itu, tekan Tiadakan, tulis alasan. Bagiannya ditanggung kantor; bagian orang lain tidak berubah. Baru (1 Jan 2027): dulu hanya telat dan denda yang bisa ditiadakan.',
    ],
    mistakes: [
      'Persen kantor 100% = karyawan tidak menanggung apa pun. 0% = semua ditanggung karyawan.',
      'Pemilik dan GM tidak pernah ikut menanggung.',
      'Karyawan berstatus Training tidak ikut menanggung. Baru (1 Jan 2027): dulu Training ikut dibagi, sekarang tidak.',
      'Isi persen kantor dulu, baru tutup slip. Sesudah satu slip periode itu ditutup, persennya tidak bisa diubah; yang masih bisa diisi hanya 100%.',
      PERIOD_NOTE,
    ],
  },
  '/settings/other-deduction-types': {
    title: 'Jenis Potongan Lain',
    purpose: 'Daftar NAMA kategori ganti rugi, misalnya "Barang rusak karena lalai", "Seragam hilang", "Kurang setor uang". Menu ini tidak memotong gaji siapa pun; ia hanya menyediakan pilihan. Baru (8 Des 2026): dulu menu ini ada di Pengaturan › Jenis Potongan Lain, sekarang di HRIS › Penggajian › Gajian Staf › tombol Pengaturan › tab Potongan & Lembur.',
    analogy: 'Seperti label pada map arsip. Anda menyiapkan labelnya sekali; nanti setiap kasus tinggal dimasukkan ke map yang sesuai.',
    example: 'Budi tidak sengaja memecahkan botol parfum kucing Rp60.000. HR membuka Potongan Lain, memilih orang Budi, jenis "Barang rusak karena lalai", nilai Rp60.000, dicicil 2 kali. Budi dipotong Rp30.000 di dua slip berikutnya, dan Budi bisa mengajukan keberatan dalam 3 hari.',
    steps: [
      'Tekan "Tambah", tulis nama jenis yang jelas, simpan.',
      'Jenis yang tidak dipakai lagi: nonaktifkan (tidak dihapus).',
      'Untuk benar-benar memotong gaji seseorang: buka menu Penggajian › Gajian Staf › tab Potongan › Potongan Lain, lalu pilih jenis dari daftar ini.',
    ],
    mistakes: [
      'Mengira menu ini memotong gaji. Tidak: menu ini hanya daftar nama.',
      'Nama yang terlalu umum ("Lain-lain") membuat laporan sulit dibaca.',
    ],
  },
  '/settings/bonus-types': {
    title: 'Jenis Bonus',
    purpose: 'Daftar jenis bonus, persennya (untuk bonus grooming / ongkir), jabatan penerimanya, dan sumber dana bawaannya. Baru (8 Des 2026): dulu menu ini ada di Pengaturan › Jenis Bonus, sekarang di HRIS › Penggajian › Gajian Staf › tombol Pengaturan › tab Bonus.',
    analogy: 'Seperti daftar "hadiah" yang disediakan perusahaan, lengkap dengan siapa yang berhak dan dari kantong mana uangnya.',
    example: 'Bonus grooming 10%: groomer yang mengerjakan grooming Rp100.000 mendapat bonus Rp10.000. Bonus Bebas: Pemilik mengetik bonus Rp50.000 untuk Sari karena membantu stock opname, lalu disahkan.',
    steps: [
      'Tekan "Tambah jenis bonus" atau "Ubah" pada jenis yang ada.',
      'Isi nama, sumber dana bawaan, dan apakah aktif.',
      'Untuk persen bonus: isi persen baru dan tanggal berlaku. Penerimanya diberi tahu.',
      'Simpan.',
    ],
    mistakes: [
      'Penerima bonus grooming / ongkir diatur di "Pengaturan Jabatan".',
      'Mencari menu Pasangkan Groomer. Tidak ada lagi: groomer yang dipilih kasir adalah karyawan ber-Izin Groomer (HRIS › Data Karyawan › buka karyawannya › Izin tugas lapangan › Groomer › Beri izin), dan bonus grooming langsung ke karyawan itu. Bonus ongkir untuk karyawan yang memotret Terkirim (Foto 2) di Logistik › Antar Sendiri. Baru (12 Des 2026).',
      'Jadwal perubahan persen bisa dibatalkan sebelum berlaku.',
      PERIOD_NOTE,
    ],
  },
  '/settings/money-sources': {
    title: 'Sumber Uang',
    purpose: 'Pilihan "uang diambil dari mana" saat membayar sesuatu di HRIS (misalnya gaji atau kasbon). Daftarnya diambil dari Back Office › Pengaturan › Tempat Uang.',
    analogy: 'Seperti memilih dompet mana yang dipakai membayar: dompet kantor, rekening bank, atau kas kecil.',
    example: 'Membayar kasbon Rp200.000 ke Budi: pilih sumber "Rekening bank kantor". Tercatat bahwa uang Rp200.000 itu keluar dari rekening tersebut.',
    steps: [
      'Lihat daftar sumber uang yang tersedia.',
      'Untuk menambah atau mengubah, tekan "Atur di Back Office".',
    ],
    mistakes: [
      'Laci kasir tidak bisa dipilih untuk membayar di HRIS, karena isinya dihitung oleh shift kasir.',
    ],
  },
  '/settings/trip-rates': {
    title: 'Tarif Ritase',
    purpose: 'Upah per perjalanan (ritase) untuk driver dan kenek, per pasangan mobil + rute. Juga upah belanja untuk rute belanja. Baru (8 Des 2026): dulu menu ini ada di Pengaturan › Tarif Ritase, sekarang di HRIS › Penggajian › Gajian Driver & Kenek › tombol Pengaturan › tab Tarif Ritase.',
    analogy: 'Seperti tarif ojek per tujuan: ke daerah A sekian, ke daerah B sekian, dan tarifnya beda kalau bawa kenek.',
    example: 'Mobil Box ke Rute Kota: driver (ada kenek) Rp30.000, kenek Rp20.000, driver (tanpa kenek) Rp40.000. Driver yang 3 kali jalan berkenek minggu ini mendapat 3 × Rp30.000 = Rp90.000 di slip mingguannya.',
    steps: [
      'Pilih mobil dan rute.',
      'Isi tiga angka: driver bila berkenek, kenek, driver bila tanpa kenek.',
      'Pilih tanggal berlaku. Angka sama atau naik: paling cepat besok. Ada angka yang turun: paling cepat 7 hari lagi.',
      'Simpan, dan umumkan bila perlu.',
    ],
    mistakes: [
      'Tarif tidak dihapus dan tidak berlaku mundur.',
      'Salah ketik? Pakai "Betulkan salah ketik tarif" dan lihat dulu akibatnya sebelum menyimpan.',
    ],
  },
  '/settings/wage-types': {
    title: 'Jenis Upah',
    purpose: 'Daftar jenis upah di luar gaji bulanan (misalnya ritase, upah belanja, bongkaran), cara menghitungnya, dan jalur bayarnya (slip mingguan atau lainnya). Baru (8 Des 2026): dulu menu ini ada di Pengaturan › Jenis Upah, sekarang di HRIS › Penggajian › Gajian Driver & Kenek › tombol Pengaturan › tab Tarif Ritase (juga HRIS › Penggajian › Gajian Pekerja Lepas & Bongkar Muat › tombol Pengaturan › tab Tarif Bongkar).',
    analogy: 'Seperti daftar jenis "uang jalan" yang ada di perusahaan, beserta keterangan dibayar lewat mana.',
    example: 'Jenis "Ritase driver dan kenek": dihitung per trip dari Tarif Ritase, dicatat di modul Logistik, dibayar lewat slip mingguan.',
    steps: [
      'Halaman ini hanya untuk dibaca: lihat jenis upah, satuannya, sumber angkanya, dan jalur bayarnya.',
      'Untuk mengubah angkanya, buka menu sumbernya (misalnya Tarif Ritase).',
    ],
    mistakes: [
      'Jenis upah baru ditambahkan lewat pembangunan sistem, bukan dari layar ini.',
    ],
  },
  '/settings/fine-types': {
    title: 'Jenis Denda',
    purpose: 'Daftar denda untuk driver dan kenek per kejadian, misalnya terlambat berangkat atau tidak mengisi laporan trip, beserta nominalnya. Baru (8 Des 2026): dulu menu ini ada di Pengaturan › Jenis Denda, sekarang di HRIS › Penggajian › Gajian Driver & Kenek › tombol Pengaturan › tab Jenis Denda.',
    analogy: 'Seperti daftar tilang: melanggar lampu merah dendanya sekian, tidak pakai helm sekian.',
    example: 'Jenis "Tidak mengirim foto bukti kirim", nominal Rp10.000 per kejadian. Kenek lupa 2 kali dalam seminggu → denda Rp20.000 di slip mingguannya.',
    steps: [
      'Tekan "Tambah jenis denda" atau "Ubah" pada jenis yang ada.',
      'Isi nama, contoh perbuatan, nominal per kejadian, dan aktif/tidak.',
      'Pilih tanggal berlaku dan tulis alasan (paling sedikit 15 huruf bila nominal atau status aktif berubah).',
      'Simpan.',
    ],
    mistakes: [
      'Nama dan contoh langsung berganti. Nominal naik / aktif lagi paling cepat 7 hari lagi; turun / nonaktif paling cepat besok.',
      'Jenis denda tidak dihapus, hanya dinonaktifkan.',
    ],
  },
  // Gaji 2 jenis (uang mingguan Selasa + gaji bulanan), tahap 4 (owner 7 Des 2026). Angka karangan.
  '/payroll/weekly-rates': {
    title: 'Gaji & Uang Mingguan',
    purpose: 'Tempat mengisi dua angka tiap orang sekaligus: gaji total sebulan dan tarif harian uang mingguan. Letak: HRIS › Penggajian › Gajian Staf › tab Data Gaji › Gaji & Uang Mingguan. Semua yang berhak melihat gaji bisa membuka; hanya Pemilik atau GM yang bisa menyimpan. Baru (8 Des 2026): dulu menu ini ada di Kantor › Gaji & Uang Mingguan, sekarang di HRIS › Penggajian › Gajian Staf › tab Data Gaji.',
    analogy: 'Seperti gaji yang dicicil: sebagian dibayar tiap minggu supaya karyawan punya pegangan, sisanya dilunasi di awal bulan. Jumlah setahunnya tetap sama.',
    example: 'Budi: gaji total Rp3.000.000, tarif harian Rp60.000. Minggu Selasa–Senin ia Hadir 6 hari → Selasa berikutnya menerima uang mingguan Rp360.000. Satu periode ia Hadir 26 hari → uang mingguan seluruhnya Rp1.560.000, gaji bulanan tanggal 1 = Rp3.000.000 − Rp1.560.000 − potongan.',
    steps: [
      'Pilih "Mulai berlaku" (tanggal 26 awal periode gaji).',
      'Isi kolom "Gaji total sebulan" dan "Tarif harian (mingguan)" orang yang mau diubah. Tarif 0 atau kosong = orang itu hanya bergaji bulanan.',
      'Tekan "Periksa & simpan", periksa daftar perubahannya, tulis Alasan.',
      'Tahan tombol "Simpan". Orang yang gajinya berubah diberi tahu lewat notifikasi.',
      'Sesudah tersimpan, uang mingguan orang itu muncul di menu Penggajian › Gajian Staf › tab Bayar Gaji › Uang Mingguan tiap Selasa.',
    ],
    mistakes: [
      'Tarif harian tidak boleh lebih besar dari gaji harian (gaji total ÷ pembagi), supaya gaji bulanan tidak minus.',
      'Gaji yang terdiri dari beberapa komponen (misalnya Pokok + Tunjangan) diubah lewat Penggajian › Gajian Staf › tab Data Gaji › Gaji per Orang › nama orang › Ubah Gaji, bukan di sini.',
      'Driver dan kenek memakai slip mingguan sendiri (ritase), bukan uang mingguan ini.',
      PERIOD_NOTE,
    ],
  },
  '/payroll/weekly-pay': {
    title: 'Uang Mingguan',
    purpose: 'Membayar uang mingguan staf tiap Selasa. Letak: HRIS › Penggajian › Gajian Staf › tab Bayar Gaji › Uang Mingguan (Selasa). Yang membayar: Finance, Pemilik, atau GM (tidak bisa membayar diri sendiri). Uang yang dibayar tercatat di aplikasi Finance, di Tempat Uang yang dipilih. Baru (8 Des 2026): dulu menu ini ada di Kantor › Uang Mingguan, sekarang di HRIS › Penggajian › Gajian Staf › tab Bayar Gaji.',
    analogy: 'Seperti uang saku mingguan anak kos dari orang tua: tiap Selasa dikirim sesuai jumlah hari ia benar-benar masuk minggu lalu.',
    example: 'Selasa 15: layar menampilkan minggu Selasa 8 – Senin 14. Budi Hadir 5 hari × Rp60.000 = Rp300.000, Sari Hadir 6 hari × Rp55.000 = Rp330.000. Finance mencentang keduanya, memilih Kas Kantor, tanggal uang hari ini, lalu membayar Rp630.000. Budi dan Sari langsung mendapat notifikasi dan bisa melihat slipnya di Pendapatan Saya.',
    steps: [
      'Pilih "Minggu". Bawaannya minggu yang dibayar Selasa ini.',
      'Periksa daftar: hari Hadir × tarif dan uang mingguan tiap orang. Tekan "Lihat slip" untuk rinciannya.',
      'Centang orang yang dibayar (kolom Pilih).',
      'Pilih "Dibayar dari (tempat uang)", isi "Tanggal uang", unggah foto bukti bila ada, lalu tekan "Lanjut".',
      'Periksa ringkasannya, lalu tahan tombol "Bayar … orang".',
      'Salah bayar? Tekan "Batal bayar" pada orangnya, tulis alasan, lalu bayar ulang dengan benar.',
    ],
    mistakes: [
      'Nominal tidak diketik: dihitung dari absen (hari Hadir) saat tombol Bayar ditahan. Betulkan absennya dulu bila salah.',
      'Minggu baru bisa dibayar mulai Selasa sesudah minggu itu selesai.',
      'Hari Hadir yang belum dibayar mingguan saat slip bulanan ditutup ikut gaji bulanan, tidak dibayar lagi lewat uang mingguan.',
      'Absen dibetulkan sesudah minggunya dibayar: jangan beri uang tambahan di luar sistem. Uang hari itu otomatis ikut gaji bulanan. Baru (15 Des 2026): slip orangnya memberi tanda "Dibetulkan" dan keterangannya, dan orangnya mendapat notifikasi.',
      'Orang yang berhenti tanpa pemberitahuan: uang mingguan yang belum dibayar hangus. Yang sudah dibayar tidak ditarik.',
      'Pembatalan tidak bisa lagi bila slip bulanan periodenya sudah ditutup. Buka kembali slip itu dulu.',
    ],
  },
  '/payroll/settle': {
    title: 'Pelunasan Gaji',
    purpose: 'Membayar gaji penuh sampai tanggal tertentu di tengah periode, misalnya saat pertama kali pindah ke gaji mingguan atau saat ada keperluan khusus. Letak: HRIS › Penggajian › Gajian Staf › tab Bayar Gaji › Pelunasan Gaji. Yang membayar: Pemilik atau GM. Uang yang dibayar tercatat di aplikasi Finance, di Tempat Uang yang dipilih.',
    analogy: 'Seperti menutup bon warung di tengah bulan: semua yang sudah jadi hak sampai hari itu dibayar lunas, dikurangi yang sudah dibayar dan utang yang ada. Sisa bulan dibayar seperti biasa.',
    example: 'Periode 26 Nov – 25 Des (30 hari). Pelunasan sampai 7 Des = 12 hari. Gaji Rp2.000.000 → gaji tetap 12 ÷ 30 × Rp2.000.000 = Rp800.000. Ada potongan Rp20.000, uang mingguan belum ada → dibayar Rp780.000. Gaji bulanan 1 Jan nanti = gaji sebulan − Rp800.000 yang sudah dibayar − uang mingguan sesudahnya − potongan baru; potongan Rp20.000 tidak dipotong lagi.',
    steps: [
      'Isi "Gaji dibayar sampai tanggal". Bawaannya kemarin.',
      'Periksa daftar: pendapatan sampai tanggal itu, yang sudah diterima (uang mingguan atau pelunasan sebelumnya), potongan, dan yang dibayar sekarang. Tekan "Rincian" untuk melihat baris-barisnya.',
      'Centang orang yang dibayar (kolom Pilih).',
      'Pilih "Dibayar dari (tempat uang)", isi "Tanggal uang", unggah foto bukti bila ada, lalu tekan "Lanjut".',
      'Periksa ringkasannya, lalu tahan tombol "Bayar … orang".',
      'Tekan "Lihat slip" untuk mencetak slip pelunasan. Salah bayar? Tekan "Batal bayar", tulis alasan, lalu bayar ulang.',
    ],
    mistakes: [
      'Nominal tidak diketik: dihitung dari gaji, absen, bonus, dan potongan saat tombol Bayar ditahan. Betulkan absen atau pilih hari libur dulu bila salah; hari tanpa keterangan dihitung tidak masuk.',
      'Hari kerja sampai tanggal pelunasan tidak dibayar lagi lewat Uang Mingguan.',
      'Gaji bulanan tanggal 1 mengurangkan pelunasan ini, jadi totalnya tetap gaji sebulan.',
      'Tanggal 25 (akhir periode) tidak bisa dipilih: itu dibayar lewat gaji bulanan.',
      'Bila ada beberapa pelunasan di satu periode, hanya yang terakhir yang bisa dibatalkan. Pembatalan tidak bisa lagi bila slip bulanan periodenya sudah ditutup.',
    ],
  },
  '/earnings': {
    title: 'Pendapatan Saya',
    purpose: 'Melihat gaji Anda sendiri: uang mingguan tiap Selasa, gaji bulanan, potongan, dan bonus. Letak: HRIS › Saya › Gaji Saya › tab Pendapatan. Hanya Anda yang bisa melihat angka Anda.',
    analogy: 'Gaji Anda dibayar dua kali jalan: sebagian tiap Selasa (uang mingguan), sisanya di awal bulan (gaji bulanan). Seperti membayar kue: uang muka dulu, pelunasan belakangan. Totalnya tetap gaji Anda sebulan.',
    example: 'Gaji total Rp3.000.000, tarif harian Rp60.000. Minggu ini Anda Hadir 6 hari → Selasa depan menerima Rp360.000 dan tampil "Sudah diterima". Di akhir periode, kalau uang mingguan yang sudah diterima Rp1.500.000 dan potongan Rp20.000, gaji bulanan tanggal 1 = Rp3.000.000 − Rp1.500.000 − Rp20.000 = Rp1.480.000.',
    steps: [
      'Pilih periode (26 s.d. 25), lalu tekan "Tampilkan".',
      'Di tab Ringkasan, kotak hijau "Gaji utama Anda" menampilkan gaji sebulan dan tarif uang mingguan (tarif × hari hadir, tiap Selasa).',
      'Kartu "Yang Anda terima bulan ini": gaji utama, ditambah bonus, dikurangi potongan = "Diterima dalam sebulan". Di bawahnya dua bagian: ① uang mingguan dan ② gaji bulanan (sisanya, tanggal 1).',
      'Kartu "Kapan uangnya diterima": tiap Selasa dengan jumlah hari × tarif (Sudah diterima / Berjalan / nanti), lalu gaji bulanan tanggal 1. "Jumlah sebulan" sama dengan "Diterima dalam sebulan".',
      'Ketuk satu Selasa untuk melihat slip uang mingguannya: hari hadir × tarif, tanggal hadir (yang dicoret = tidak hadir), dan hubungannya dengan gaji sebulan. Slip bisa dicetak atau disimpan sebagai PDF.',
      'Baru (15 Des 2026): absen Anda dibetulkan kantor sesudah uang minggu itu dibayar? Dulu tanggalnya tetap dicoret di slip mingguan, sekarang diberi tanda "Dibetulkan" dan ada keterangan uangnya diterima kapan. Contoh: minggu 8–14 Des dibayar 5 hari, lalu 10 Des dibetulkan menjadi Hadir. Uang 1 hari itu ikut gaji bulanan tanggal 1. Anda juga mendapat notifikasi.',
      'Ketuk baris gaji bulanan untuk melihat slip gaji bulanan berikut potongannya.',
    ],
    mistakes: [
      'Uang mingguan bukan tambahan gaji. Ini bagian dari gaji bulan itu yang dibayar lebih dulu.',
      'Hanya hari berstatus Hadir yang dihitung. Lupa absen atau izin tidak dibayar mingguan.',
      'Semua potongan diambil dari gaji bulanan, tidak dari uang mingguan.',
      'Satu minggu hanya dibayar sekali. Hari yang dibetulkan sesudah dibayar tidak hilang: dihitung di gaji bulanan. Bila slip bulanannya juga sudah ditutup, selisihnya ada di slip bulan berikutnya, di baris "Koreksi" yang menyebut tanggalnya.',
      'Bila kantor membayar pelunasan gaji di tengah periode, jumlahnya tampil sebagai sudah diterima dan gaji bulanan dikurangi jumlah itu.',
      'Angka minggu yang belum dibayar masih bisa berubah bila absen dibetulkan.',
      'Tanda ± berarti perkiraan: minggu yang belum lewat dihitung dari jadwal kerja (dikurangi libur yang sudah dipilih, hari tutup, izin/cuti). Bila libur belum dipilih semua, perkiraan bisa kelebihan.',
      'Belum menerima padahal sudah lewat Selasa? Tanyakan ke Finance.',
    ],
  },
  // Perbaikan Logistik (owner 10 Des 2026): Buku Panduan untuk HP driver/kenek dan layar kantor Logistik.
  '/my-trips': {
    title: 'Trip Saya',
    purpose: 'Layar HP driver dan kenek selama trip: Berangkat, antar ke toko, ambil barang, belanja, pulang ke garasi, dan melihat upah ritase. Letak: HRIS › Saya › Trip Saya. Berangkat = absen masuk, Sampai Garasi = absen pulang.',
    analogy: 'Seperti buku jalan sopir yang diisi di tiap pemberhentian, hanya saja bukti tulisannya diganti foto. Kantor bisa melihat buku jalan itu kapan saja tanpa menelepon.',
    example: 'Trip TR-261210-1, L300 rute Garut, driver Dedi dan kenek Eko. 08.10 Berangkat (foto awak di mobil). 09.50 tekan Menuju ke sini di Toko A (kantor melihat "Sedang menuju Toko A sejak 09.50"). 10.30 Toko A: Foto bongkar 3 foto → Cara bayar Lunas tunai Rp1.250.000 → Ada masalah? Tidak → Simpan. 15.30 Foto bak kosong, 16.20 Sampai Garasi + foto amper bensin. Di kotak Upah minggu ini bertambah 1 ritase.',
    steps: [
      'Tunggu trip muncul di Trip Saya. Trip baru muncul sesudah Kepala Gudang menekan Siap Kirim.',
      'Baru (10 Des 2026): Trip Saya punya dua tab. Tab Berjalan berisi trip Siap Kirim, Berjalan, dan Menuju Garasi; trip yang sedang jalan paling atas. Tab Selesai berisi trip yang sudah Sampai Garasi atau dibatalkan kantor selama 30 hari terakhir, terbaru di atas, dikelompokkan per tanggal. Tekan Lihat rincian untuk melihat toko, foto, dan upah trip itu (hanya dilihat, tidak bisa diubah). Tab yang dipilih tetap diingat, dan sesudah menyimpan satu langkah layar kembali ke tempat semula.',
      'Tekan Berangkat, lalu foto semua awak di dalam mobil. Foto ini jadi absen masuk seluruh awak.',
      'Sebelum jalan ke sebuah tempat (toko, ambil barang di cabang, jemput retur, atau supplier belanja), tekan Menuju ke sini di tempat itu. Kotak di atas kartu trip berubah menjadi "Sedang menuju … sejak jam …" dan kantor melihat tulisan yang sama di Logistik › Trip dan Dashboard. Tombol Terkirim, Barang sudah diambil, Diambil, dan Belanja selesai hanya muncul di tempat yang sedang dituju.',
      'Berubah rencana di jalan: tekan Menuju ke sini di tempat lain, lalu Ya, pindah. Jam pindahnya tercatat di Riwayat tujuan rincian trip; tempat lama tetap di daftar dan bisa dituju lagi.',
      'Di tiap toko tekan Terkirim, lalu ikuti tulisan "Langkah x dari y": foto barang yang diturunkan (1–10 foto) → pilih cara bayar (Lunas transfer wajib foto bukti) → jawab "Ada masalah?" → bila ada, pilih jenisnya dan barang di nota → Periksa → Simpan.',
      'Baru (12 Des 2026): di "Ada masalah?" dan Lapor masalah, barang yang dipilih adalah isi nota toko itu, namanya persis sama dengan nota, dikelompokkan per nomor nota. Tekan + sebanyak barang yang bermasalah; nota yang panjang punya kotak Cari barang di nota. Barang yang tidak ada di nota (misalnya barang yang salah termuat): tekan + Barang tidak ada di nota, ketik 2 huruf nama atau kode, lalu tekan satuannya di daftar produk; nama dan satuan terisi sendiri, tinggal isi jumlah. Barang yang tidak ada di daftar produk tetap boleh ditulis apa adanya.',
      'Toko tutup atau barang ditolak: tekan Kirim Besok atau Gagal, pilih alasan, lalu foto keadaan di tempat.',
      'Ambil barang di cabang: foto barang tiap nota satu per satu. Belanja di supplier: foto nota supplier, lalu 1–5 foto barang belanjaan.',
      'Baru (14 Des 2026): pesanan internal antar cabang (nomor IBT) berubah menjadi Dalam Pengiriman di kasir begitu Anda menyelesaikan Ambil barang, atau menekan Berangkat untuk barang dari Gudang. Jadi tekan Ambil barang saat barang benar-benar sudah naik mobil, jangan ditunda. Dulu kasir yang menekan Kirim. Di toko tujuan tetap tekan Terkirim seperti biasa; karyawan toko yang menghitung dan menekan Terima.',
      'Baru (11 Des 2026): di "Ambil barang di Toko Pusat" tampil keterangan dari Siapkan Kiriman toko, misalnya "2 dari 3 nota sudah siap · 1 sedang disiapkan". Di langkah foto, tiap nota diberi tulisan Toko: Belum disiapkan / Sedang disiapkan · nama / Sudah siap. Hanya keterangan: barang yang belum siap tetap boleh diambil; tanyakan ke karyawan toko yang namanya tertulis.',
      'Baru (11 Des 2026): foto langsung tersimpan di HP begitu dijepret. Bila tidak sengaja keluar aplikasi, HP mati layar, atau sinyal hilang, buka lagi Trip Saya dan tekan tombol langkah yang sama: foto tadi muncul lagi dengan tulisan "… foto yang sudah dijepret tadi dipulihkan dari HP". Periksa, lalu lanjutkan tanpa memotret ulang. Foto di HP dihapus sendiri sesudah langkahnya tersimpan, sesudah Batal, atau sesudah 3 hari.',
      'Baru (11 Des 2026): selama sebuah langkah terbuka, tombol Kembali HP tidak langsung menutupnya. Muncul pertanyaan "Keluar dari langkah ini?": tekan Tetap di sini untuk melanjutkan, atau Keluar (foto tetap tersimpan di HP). Hal yang sama berlaku di Antar Sendiri, Lapor masalah, dan Jemput retur.',
      'Ada pesan dari kantor: layar penuh pesan muncul. Baca sampai habis, lalu tahan tombol Sudah saya baca. Selama belum dibaca, langkah trip terkunci. Balasan ke kantor ditulis di kotak Pesan kartu trip.',
      'Baru (10 Des 2026): Kepala Gudang bisa menambah toko yang lupa dimasukkan selagi trip berjalan. Pesan kantor "Kantor menambah tujuan antar: …" muncul dan wajib dibaca, lalu toko itu ada di daftar tujuan; antar seperti toko lain. Bila notanya dari cabang lain, langkah Ambil barang di cabang itu ikut muncul.',
      'Semua sudah beres: tekan Foto bak kosong. Masih ada yang belum beres tetapi harus pulang: tekan Selesai lebih awal dan tulis alasannya.',
      'Mobil sudah diparkir (di toko, garasi, atau gudang): tekan Sampai Garasi, lalu foto amper bensin. Lokasi HP tidak diperiksa. Trip selesai dan absen pulang tercatat.',
      'Driver lalu mengisi Laporan Pulang: keadaan mobil, perlu isi bensin besok atau tidak, masalah lain. Bisa diisi hari itu atau besoknya.',
      'Kotak Upah minggu ini menampilkan jumlah ritase, belanja, dan Rupiahnya. Tekan Lihat rincian per trip untuk tiap trip.',
    ],
    mistakes: [
      'Simpan gagal dan tidak bisa lanjut? Coba sekali lagi. Masih gagal, tekan "Tidak bisa lanjut? Lanjut tanpa sistem", tulis apa yang terjadi dan apa yang sudah dikerjakan, lalu lanjutkan pekerjaan. Kepala Gudang yang membetulkan di sistem.',
      'Bila mencatat pun gagal (sistem mati), kirim WA ke Kepala Gudang: nomor trip, langkahnya, dan kejadiannya. Jangan menunggu.',
      'Foto harus dari kamera langsung. Hanya saat pengumuman kuning "Mode uji coba Logistik menyala" tampil, kamera yang gagal boleh diganti foto dari galeri.',
      'Lupa menekan Sampai Garasi? Upah ritase belum tercatat dan mobil belum bisa dipakai trip berikutnya. Tekan saat itu juga, atau minta Kepala Gudang menutup trip atas nama driver.',
      'Lupa menekan Ambil barang atau HP mati, padahal barang sudah dibawa? Tekan Ambil barang begitu HP menyala. Bila tidak bisa, kabari Kepala Toko cabang pengirim; ia menandai PO itu sudah dibawa dari kasir dengan alasan.',
      'Upah yang belum bertarif atau masih dihitung diberi tanda. Rupiah pasti tampil sesudah Sampai Garasi.',
      'Tombol Terkirim tidak ada, yang ada hanya Menuju ke sini? Tempat itu belum dipilih sebagai tujuan. Tekan Menuju ke sini dulu. Pesan "Tekan Menuju ke sini di tujuan ini dulu" artinya sama.',
    ],
  },
  // Siapkan Kiriman (owner 11 Des 2026): dulu Laporan Muat Toko; nota Truk masuk daftar otomatis.
  '/logistics/load-reports': {
    title: 'Siapkan Kiriman',
    purpose: 'Daftar nota Truk dan nota Diantar kurir cabang yang barangnya harus disiapkan di toko sebelum diambil, beserta foto nota dan foto barang sebagai bukti. Letak: Logistik › Pengiriman Toko › tab Siapkan Kiriman. Kepala Gudang melihat statusnya di Logistik › Pengiriman › Surat Jalan; driver melihatnya di Trip Saya.',
    analogy: 'Seperti papan tugas di dinding toko: nota yang harus disiapkan ditempel di sana, yang sedang mengerjakan menulis namanya, dan sesudah barang siap ditempel foto buktinya. Gudang cukup melihat papan, tidak perlu menelepon.',
    example: 'Kasir Toko Pusat membuat nota TRX-20261212-0031 untuk Toko Sinar dengan cara kirim Truk. Nota langsung muncul di tab Belum disiapkan. Rina (Groomer) menekan Mulai siapkan, memfoto nota, lalu tanpa menutup kamera menjepret 3 tumpukan barang, dan menekan Sudah siap. Di Surat Jalan, Kepala Gudang melihat "Sudah siap · 4 foto".',
    steps: [
      'Siapa: semua karyawan yang ditempatkan di cabang yang memakai Siapkan Kiriman (sekarang Toko Pusat), apa pun jabatannya. Karyawan cabang lain ikut membantu lewat tombol Perbantuan.',
      'Kasir membuat nota dengan cara kirim Truk seperti biasa. Nota itu otomatis masuk tab Belum disiapkan; tidak perlu dipilih sendiri.',
      'Baru (14 Des 2026): pesanan internal ikut masuk. Toko membuat PO Internal, kasir cabang pengirim memprosesnya jadi nota dan memilih Dikirim truk Gudang; begitu notanya jadi, pesanan itu muncul di Belum disiapkan bertanda "Pesanan internal" dengan nomor PO-nya. Cara menyiapkannya sama seperti nota toko lain. Dulu pesanan internal tidak pernah muncul di sini.',
      'Baru (14 Des 2026): untuk pesanan internal yang dikirim truk, status PO mengikuti barangnya. Begitu notanya jadi, pesanan langsung masuk Logistik › Pengiriman › Surat Jalan dan bisa dimasukkan Kepala Gudang ke trip. Status PO berubah menjadi Dalam Pengiriman sendiri saat driver menyelesaikan Ambil barang di toko, atau saat trip Berangkat untuk barang dari Gudang. Dulu kasir harus menekan Kirim lebih dulu.',
      'Sesudah driver menekan Terkirim, PO belum dianggap diterima. Toko tujuan tetap menghitung barang lalu menekan Terima di POS Kasir › Transfer Masuk; saat itulah stoknya bertambah.',
      'Barang sudah dibawa tetapi driver lupa atau HP-nya mati: Kepala Toko, GM, atau Owner membuka POS Kasir › PO Internal › Menunggu Pengiriman, memilih PO-nya, menekan Barang sudah dibawa, driver lupa, menulis alasan, lalu Tandai sudah dibawa. Nama dan alasannya tercatat di Audit Log.',
      'Pengingat di Beranda: selama ada nota yang belum disiapkan, karyawan cabang itu (dan yang sedang Perbantuan) melihat kartu "… nota belum disiapkan". Tekan kartunya untuk membuka daftar. Kartu "… kiriman sedang Anda siapkan" muncul bila kiriman yang Anda pegang belum Sudah siap. Kartu hilang sendiri sesudah semuanya beres.',
      'Nota Diantar kurir cabang (bertanda "Diantar kurir cabang"): tampil di daftar semua karyawan cabang itu, sama seperti nota Truk; siapa saja boleh menyiapkannya: Mulai siapkan, foto nota, foto barang, Sudah siap. Karyawan cabang lain ikut lewat Perbantuan. Nota Truk dan nota kurir tidak bisa digabung di satu kiriman.',
      'Buka tab Belum disiapkan, tekan Mulai siapkan pada nota yang mau dikerjakan. Nama Anda tercatat sebagai penanggung jawab dan nota pindah ke tab Sedang disiapkan.',
      'Tekan Foto nota. Kamera tetap terbuka: tekan Ambil foto nota berkali-kali sampai semua lembar nota terfoto (1–5 foto). Lalu tekan Foto barang dan jepret berkali-kali tumpukan barang yang disiapkan (1–20 foto). Tekan Tutup kamera bila sudah.',
      'Tiap foto langsung dikirim satu per satu; kotak biru "Mengirim … foto" tampil selama masih ada yang dikirim, dan kamera boleh terus dipakai. Foto yang belum terkirim tersimpan di HP: keluar aplikasi atau sinyal hilang tidak menghilangkannya, foto dikirim lagi saat kiriman ini dibuka. Kiriman boleh ditinggal dan dilanjutkan.',
      'Foto gagal terkirim: kotak merah "… foto belum terkirim" tampil. Tekan Coba kirim lagi; bila fotonya memang tidak dipakai, tekan Buang foto belum terkirim. Foto salah yang sudah terkirim dibuang dengan tombol Buang di bawah fotonya.',
      'Nota lain untuk toko yang sama: tekan Tambah nota toko ini, centang notanya, Tambah.',
      'Barang sudah siap diambil driver: tekan Sudah siap. Foto terkunci; sesudah itu hanya bisa menambah foto susulan.',
      'Teman boleh membantu memfoto kiriman yang sedang Anda siapkan. Bila Anda tidak bisa melanjutkan (pulang, istirahat), teman membuka kirimannya dan menekan Ambil alih; nama penanggung jawab berganti dan tercatat di Riwayat.',
      'Salah pilih atau barang tidak jadi disiapkan: tekan Batal siapkan dan tulis alasannya. Nota kembali ke Belum disiapkan; foto tetap tersimpan sebagai riwayat.',
      'Perbantuan (karyawan cabang lain): absen Masuk dulu, buka Siapkan Kiriman (atau Antar Sendiri), tekan Perbantuan, pilih cabang yang dibantu, OK. Daftar Siapkan Kiriman dan nota kurir Antar Sendiri cabang itu muncul di HP Anda sampai absen Pulang atau pukul 23.59. Selesai lebih cepat: tekan Selesai bantu. Nama Anda tampil "bantuan dari" cabang Anda. Tanpa persetujuan; tunai dari nota cabang itu diserahkan ke laci cabang itu.',
      'Baru (14 Des 2026): nota keluar sendiri dari Belum disiapkan begitu barangnya dibawa, yaitu sesudah driver menyelesaikan Ambil barang di toko, atau sesudah trip Berangkat untuk barang dari Gudang. Pesanan internal juga keluar sesudah toko tujuan menekan Terima. Dulu nota yang sudah terkirim tetap tertinggal di daftar.',
      'Kepala Toko (cabangnya), Kepala Gudang, dan Pemilik/GM: bila barang sudah dikirim tanpa disiapkan di sistem, tekan Tutup tanpa foto dan tulis alasannya. Nota langsung Sudah siap tanpa foto.',
      'Kepala Gudang di Logistik › Pengiriman › Surat Jalan melihat tanda di tiap nota: Belum disiapkan / Sedang disiapkan · nama / Sudah siap · jumlah foto. Tekan tandanya untuk melihat foto. Tanda ini hanya keterangan: trip dan driver tidak ditahan.',
    ],
    mistakes: [
      'Driver lupa menekan Ambil barang? Nota tetap di Belum disiapkan sampai driver menekannya atau sampai kirimannya selesai. Driver memang tidak bisa menekan Terkirim sebelum Ambil barang selesai. Bila barang dikirim di luar sistem, Kepala Toko, Kepala Gudang, atau Pemilik menekan Tutup tanpa foto.',
      'Di Surat Jalan ada tulisan "Status di kasir menyusul"? Driver sudah membawa barangnya, tetapi kabar ke kasir belum sampai. Sistem mencoba lagi sendiri tiap 10 menit. Bila lebih dari 30 menit belum hilang, laporkan ke kantor.',
      'Pesanan internal yang diambil sendiri oleh toko (bukan truk) tetap dikirim dengan tombol Konfirmasi Pengiriman di POS Kasir › PO Internal.',
      'Nota tidak muncul? Hanya nota cara kirim Truk atau Diantar kurir cabang, berpelanggan, tidak batal, dan bertanggal sejak tanggal mulai di Pengaturan (Siapkan Kiriman mulai tanggal) yang masuk daftar. Nota cabang lain hanya tampil sesudah Anda menekan Perbantuan ke cabang itu.',
      'Dua orang menekan Mulai siapkan pada nota yang sama: yang lebih dulu tercatat; yang lain mendapat pesan "Nota … sudah diambil oleh (nama)". Muat ulang daftar dan pilih nota lain.',
      'Nota dibatalkan atau cara kirimnya diubah di kasir: nota keluar dari Belum disiapkan sendiri. Bila sudah sedang disiapkan, rinciannya memberi tanda; tekan Batal siapkan atau Lepas nota itu.',
      'Tombol Perbantuan mati? Absen Masuk dulu hari ini. Sesudah absen Pulang, Perbantuan berakhir sendiri.',
      'Sudah siap butuh paling sedikit 1 foto nota dan 1 foto barang yang sudah terkirim. Tombolnya mati selama masih ada foto yang sedang dikirim. Tanpa foto hanya lewat Tutup tanpa foto oleh Kepala Toko, Kepala Gudang, atau Pemilik.',
      'Tombol Kembali HP ditekan saat kamera terbuka atau foto masih dikirim: muncul pertanyaan Keluar dari langkah ini?. Keluar aman, foto yang belum terkirim tetap di HP.',
      'Saklar cabang ada di Pengaturan (Siapkan Kiriman di cabang). Bila dimatikan, daftar, tombol, dan tanda di Surat Jalan cabang itu hilang; data lama tetap tersimpan.',
    ],
  },
  '/logistics/vehicles-routes': {
    title: 'Mobil & Rute',
    purpose: 'Daftar mobil, rute kirim, dan supplier belanja, beserta titik garasi, mode uji coba Logistik, dan kepemilikan/sewa mobil. Letak: HRIS › Logistik › Mobil › tombol Pengaturan › Mobil & Rute.',
    analogy: 'Seperti papan di dinding gudang yang mencatat mobil apa saja yang ada, ke mana saja biasa mengirim, dan di mana mobil harus diparkir saat pulang.',
    example: 'Gudang menambah mobil "Grand Max 2" plat Z 1234 AB, lalu rute baru "Cirebon". Tarif ritase pasangan Grand Max 2 → Cirebon diisi di Pengaturan › Tarif Ritase; tanpa tarif, trip tidak bisa Siap Kirim.',
    steps: [
      'Pemegang hak Kelola Mobil & Rute (biasanya Kepala Gudang) menekan Tambah mobil atau Tambah rute, mengisi nama (dan plat untuk mobil), lalu Simpan.',
      'Supplier baru untuk belanja cukup ditambah sebagai rute berjenis "Belanja supplier".',
      'Mobil atau rute yang tidak dipakai lagi ditekan Nonaktifkan. Tidak ada yang dihapus; tekan Aktifkan untuk memakainya lagi.',
      'Pemilik/GM memilih cabang Titik garasi. Sampai Garasi boleh di mana saja (mobil bisa diparkir di toko, garasi, atau gudang); jarak HP dari titik cabang itu hanya dicatat di Rincian trip.',
      'Pemilik/GM menyalakan Mode uji coba Logistik: pilih tanggal akhir (paling lama 60 hari), tulis alasan, Simpan. Selama menyala, HP awak boleh foto dari galeri bila kamera gagal. Tekan Matikan sekarang untuk mengakhiri lebih cepat.',
      'Kartu Kepemilikan & tarif sewa: tandai mobil milik sendiri atau sewa, dan isi tarif sewanya.',
    ],
    mistakes: [
      'Jenis rute (Kirim / Belanja supplier) tidak bisa diubah sesudah rute pernah dipakai trip.',
      'Bila titik cabang garasi belum diisi di Lokasi & QR Cabang, jarak Sampai Garasi tidak tercatat (Sampai Garasi tetap bisa).',
      'Mode uji coba melonggarkan aturan. Semua pemakaiannya tercatat di Jalan keluar driver; cek rutin dan matikan bila sudah tidak perlu.',
    ],
  },
  '/logistics/fuel': {
    title: 'Bensin & Mobil',
    purpose: 'Satu-satunya tempat mencatat bensin mobil, dari permintaan driver sampai uangnya keluar, dan menindaklanjuti mobil yang perlu perhatian. Letak: HRIS › Logistik › Mobil › tab Bensin & Mobil.',
    analogy: 'Seperti buku bon di kantor: sopir menulis minta bensin, kantor membayar, lalu struknya ditempel dan ditulis uangnya diambil dari dompet mana.',
    example: 'Driver Dedi menulis di Laporan Pulang: Engkel Box perlu bensin besok, perkiraan Rp300.000. Besoknya bensin diisi Rp285.000 dan dibayar dari Rekening Kantor. Finance menekan Isi nominal, mengetik 285000, tanggal bayar hari itu, memilih Dibayar dari "Rekening Kantor", memasang foto struk, lalu Simpan. Otomatis: biaya Bensin Rp285.000 muncul di Finance › Untung / Rugi, dan saldo Rekening Kantor berkurang Rp285.000.',
    steps: [
      'Driver: sesudah Sampai Garasi, buka Laporan Pulang, pilih perlu isi bensin besok, lalu isi perkiraannya. Ini baru permintaan, belum uang keluar.',
      'Finance, GM, atau Pemilik: buka halaman ini. Permintaan driver ada di kartu Perlu isi bensin. Tekan Isi nominal.',
      'Isi Nominal sesuai struk, bukan perkiraan driver.',
      'Isi Tanggal bayar, yaitu hari uangnya keluar. Baru (14 Des 2026): dulu selalu tanggal hari mencatat, sekarang bisa dipilih, paling jauh 7 hari ke belakang (Pemilik/GM boleh lebih jauh).',
      'Pilih Dibayar dari, yaitu rekening atau kas tunai yang dipakai. Baru (14 Des 2026): dulu pilihan ini tidak ada sehingga saldo tidak berkurang, sekarang saldo tempat uang itu berkurang otomatis di Finance.',
      'Pasang foto struk, lalu tekan Simpan. Kotak wajib yang masih kosong ditandai merah.',
      'Driver lupa minta? Tekan Catat bensin (tanpa permintaan), pilih mobil dan driver, pilih alasannya, lalu isi seperti di atas. Driver diberi tahu.',
      'Salah ketik? Di Riwayat bensin tekan Ubah, betulkan, tulis alasan, lalu Simpan. Tercatat dua kali? Tekan Batal dan tulis alasan. Saldo dan biaya di Finance ikut berubah sendiri. Yang boleh hanya pencatatnya, GM, atau Pemilik.',
      'Kepala Gudang: di bagian keadaan mobil, kerjakan mobil yang perlu perhatian lalu tandai selesai dengan catatan.',
    ],
    mistakes: [
      'Jangan mengetik bensin mobil lagi di Back Office › Keuangan › Pendapatan & Pengeluaran; biayanya jadi dobel. Baru (14 Des 2026): dulu bensin mobil diketik di sana, sekarang kategori Bensin di sana ditutup. Bensin yang sudah terlanjur dicatat di sana jangan dicatat ulang di sini.',
      'Bensin motor yang dibayar dari laci kasir tetap dicatat kasir di Pengeluaran Kasir, kategori Bensin Motor.',
      'Laci kasir tidak bisa dipilih di Dibayar dari.',
      'Tanda "Belum diisi" di kolom Dibayar dari berarti catatan lama yang belum mengurangi saldo. Tekan Ubah lalu pilih tempat uangnya.',
      'Bulan yang sudah dikunci di Finance (Kunci Bulan) tidak bisa ditambah, diubah, atau dibatalkan lagi.',
    ],
  },
  '/logistics/money-checks': {
    title: 'Kurang Serah Uang Driver',
    purpose: 'Tempat menindaklanjuti tunai trip truk dan titipan toko untuk nota lama yang kurang saat diterima Finance. Uangnya sendiri diterima di Back Office › Shift › Setoran › tab Uang Driver; bila Finance mengetik jumlah diterima lebih kecil dari bagian toko, selisihnya tercatat di sini atas nama pembawa uang (driver). Letak: HRIS › Logistik › Uang Toko › Kurang Serah Uang Driver.',
    analogy: 'Seperti buku kas bon di warung: kekurangan uang dicatat atas nama orangnya, lalu diputuskan bersama apakah dicicil dari gaji, diganti tunai, atau dimaafkan. Tidak ada yang dipotong diam-diam.',
    example: 'Trip TR-1 membawa tunai Toko A Rp1.000.000. Di BO › Setoran › Uang Driver, Finance menghitung uangnya hanya Rp950.000 lalu menekan Terima dengan angka itu. Di halaman ini muncul kartu "Kurang serah Rp50.000 · Toko A · atas nama Dedi". Besoknya Dedi mengganti Rp50.000 tunai; Finance menekan Sudah diganti tunai, mengisi Rp50.000 dan catatan, lalu Simpan. Kartunya berubah menjadi Selesai.',
    steps: [
      'Buka halaman ini. Kartu yang belum diurus bertanda ⚠️; lebih dari 3 hari ditandai merah. Kartu yang sama juga muncul di Beranda bagi yang berhak.',
      'Baca kartunya: toko, nota, jumlah yang dilaporkan driver, jumlah yang diterima Finance, nomor penerimaan BO, dan nama pembawa uang.',
      'Pilih satu tindak lanjut. Jadikan Potongan Lain: HR mengajukan (boleh dibagi dengan kenek), lalu Pemilik/GM mengesahkan di Potongan Lain; potongan masuk slip gaji sesudah disahkan.',
      'Sudah diganti tunai (Finance): isi nominal yang diterima, foto bukti bila ada, catatan, lalu Simpan. Bila nominalnya kurang dari selisih, sisanya tetap tampil.',
      'Tidak dipotong (Pemilik/GM): tulis alasan, lalu Simpan. Sisa selisih dianggap selesai.',
      'Salah pilih? Tekan Batalkan pada catatan itu dan tulis alasan. Catatan tetap tersimpan bertanda Dibatalkan, dan selisihnya kembali bersisa.',
      'Bagian Selisih lain 60 hari terakhir hanya untuk dibaca: lebih serah diputuskan Finance, transfer yang kurang tetap menjadi piutang toko (bukan tanggungan driver).',
    ],
    mistakes: [
      'Gaji tidak pernah dipotong otomatis. Selama belum ada tindak lanjut, kartunya tetap tampil.',
      'Angka kurang serah berasal dari penerimaan di BO. Bila Finance salah mengetik jumlah diterima, betulkan dengan Batalkan penerimaan di BO › Setoran › Uang Driver lalu Terima ulang, bukan dengan Tidak dipotong.',
      'Penerimaan BO tidak bisa dibatalkan bila kurang serahnya sudah ditindaklanjuti di sini (Potongan Lain yang menunggu / berjalan, atau catatan ganti tunai / tidak dipotong). Batalkan atau tolak tindak lanjutnya dulu.',
      'Transfer yang masuk kurang tidak muncul di sini: sisanya tetap piutang toko dan ditagih ke toko.',
    ],
  },
  '/logistics/store-deposits': {
    title: 'Titipan Toko',
    purpose: 'Tempat melihat uang tunai yang dititip toko ke driver untuk membayar nota lama. Baru (16 Des 2026): dulu titipan diperiksa di halaman ini lalu dicatat lagi sebagai Isi Deposit di kasir, sekarang Finance menerimanya satu kali di Back Office › Shift › Setoran › tab Uang Driver. Letak: HRIS › Logistik › Uang Toko › Titipan Toko.',
    analogy: 'Seperti menitip uang kepada kurir untuk melunasi bon bulan lalu: uangnya dicatat terpisah dari bayaran barang yang diantar hari ini, supaya bon mana yang lunas tetap jelas.',
    example: 'Driver mengantar nota baru Toko A yang dibayar tempo. Toko A juga menitip Rp500.000 untuk nota lama. Di HP, driver memilih Tempo, lalu menjawab Ada titipan dan mengetik 500.000. Di Back Office, Finance menerima Rp500.000 itu: nota lama Rp300.000 lunas, nota lama berikutnya terbayar Rp200.000. Di halaman ini baris titipannya berubah menjadi Diterima Finance dengan nomor UD.',
    steps: [
      'Driver: di HRIS › Trip Saya › Terkirim, sesudah cara bayar, jawab pertanyaan Toko titip bayar nota lama? Tekan Tidak ada titipan atau Ada titipan. Titipan boleh dicatat pada cara bayar apa pun.',
      'Driver: bila ada, hitung uangnya di depan toko, ketik jumlahnya, centang Benar, lalu Lanjut. Jangan masukkan uang untuk nota yang diantar sekarang.',
      'Driver: sesudah trip selesai, serahkan semua uang tunai ke Finance.',
      'Finance: terima titipan di Back Office › Shift › Setoran › tab Uang Driver, bagian Titipan toko untuk nota lama. Langkahnya ada di tombol Panduan halaman itu.',
      'Di halaman ini, lihat keadaannya per toko: Belum diterima Finance, Diterima Finance (nomor UD), atau Ditutup Finance: titipan salah catat.',
    ],
    mistakes: [
      'Salah ketik jumlah titipan tidak bisa diubah driver. Beri tahu Finance saat menyerahkan uang; Finance mengetik jumlah yang benar dengan alasan.',
      'Uang titipan yang kurang saat dihitung tercatat atas nama driver di Kurang Serah Uang Driver.',
      'Titipan yang sudah diperiksa sebelum 16 Des 2026 tetap diselesaikan di Perlu dicatat di kasir, bukan diterima lagi di Back Office.',
    ],
  },
  '/logistics/way-outs': {
    title: 'Jalan keluar driver',
    purpose: 'Daftar langkah awak trip yang diselesaikan di luar aturan biasa, supaya kantor membetulkan datanya: foto dari galeri dan Lanjut tanpa sistem (Sampai Garasi tanpa GPS hanya ada di catatan lama, sebelum 10 Des 2026). Letak: HRIS › Logistik › Dashboard › baris "Jalan keluar driver belum dicek" › Buka, atau Logistik › Mobil › Pengaturan › Mobil & Rute › Buka Jalan keluar driver.',
    analogy: 'Seperti buku catatan di pos satpam: kalau gerbang otomatis rusak, satpam tetap membuka gerbang secara manual, tetapi menulisnya di buku supaya atasan tahu dan memeriksanya.',
    example: 'Pukul 11.05 driver Dedi menulis "Barang sudah turun di Toko A, tunai Rp500.000 diterima, Simpan gagal terus" lewat Lanjut tanpa sistem. Kepala Gudang menerima notifikasi, membuka Rincian trip, mencatat kunjungan Toko A sesuai keterangan, lalu menekan Sudah dicek dengan catatan "Kunjungan dibetulkan".',
    steps: [
      'Buka tab Belum dicek. Yang paling lama ada di atas.',
      'Baca jenisnya: Foto dari galeri, Lanjut tanpa sistem, atau (catatan lama) Sampai Garasi tanpa GPS / di luar titik. Di tiap baris ada nama awak, langkah, pesan yang muncul di HP, dan catatan awak.',
      'Tekan Trip … untuk membuka Rincian trip dan melihat foto atau keadaan trip.',
      'Lanjut tanpa sistem: betulkan langkahnya di sistem lebih dulu (mis. Tutup atas nama driver, Lepas kunjungan, atau catat di layar terkait).',
      'Foto galeri: lihat apakah fotonya wajar.',
      'Kepala Gudang (hak Kelola Trip) menekan Sudah dicek, menulis catatan bila perlu, lalu Sudah dicek lagi di jendela. Baris pindah ke tab Sudah dicek.',
      'Kartu Mode uji coba Logistik di atas daftar: Pemilik/GM bisa Nyalakan, Ubah tanggal akhir, atau Matikan sekarang.',
    ],
    mistakes: [
      'Sudah dicek tidak membetulkan data apa pun. Betulkan dulu langkahnya, baru tandai.',
      'Catatan tidak bisa dihapus. Yang sudah dicek tetap tersimpan di tab Sudah dicek.',
      'Banyak foto galeri dari orang yang sama bisa berarti HP-nya bermasalah. Tanyakan, dan jangan biarkan mode uji coba menyala terus.',
    ],
  },
};

/** Panduan untuk satu halaman, atau null bila belum ditulis. */
export function settingsGuide(key: string): SettingsGuide | null {
  return SETTINGS_GUIDES[key] ?? null;
}
