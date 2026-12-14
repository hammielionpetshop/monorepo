<!-- markdownlint-disable MD013 -->

# Kunci absen 7 hari tidak masuk — HRIS (Tahap 1) + akun kasir (Tahap 2)

Permintaan owner 12 Des 2026, dipicu karyawan yang hampir seminggu tidak masuk. Sebelumnya tanda tidak masuk
berturut-turut (`attendance.absence_streak_days` = 7 hari kerja) hanya memberi tahu HR/Pemilik/GM.

## Keputusan owner (final 12 Des 2026)

1. Izin dan sakit (dengan/tanpa surat) paling lama **3 hari kerja per pengajuan**; lebih dari itu diajukan lagi.
2. Sakit tanpa surat paling lama 3 hari kerja berturut-turut (pengaturan 2 → 3, diubah lewat Pengaturan sesudah rilis).
3. Cuti tahunan tidak ikut batas 3 hari dan tetap memutus hitungan; izin duka tetap 2 hari dan memutus.
4. Hari kerja ke-7 tidak masuk berturut-turut: pengajuan izin/sakit yang mencakup hari itu ditolak. Datang dan absen Masuk di hari itu memutus hitungan.
5. Sesudah 7 hari kerja tidak masuk (tanda lahir) → terkunci: tidak bisa absen Masuk, tidak bisa mengajukan, akun POS Kasir ikut dikunci (Tahap 2).
6. Tulisan kunci (layar HRIS saja, tanpa notifikasi/chat ke karyawan): "Absen Anda dikunci sementara. Anda tercatat tidak masuk kerja 7 hari kerja berturut-turut (sejak …). Untuk sementara Anda belum bisa bekerja. Silakan hubungi Pemilik untuk memperjelas status kepegawaian Anda. Setelah dibuka oleh Pemilik, Anda bisa absen lagi seperti biasa."
7. Dibuka dari HRIS › Data Karyawan (halaman orangnya) oleh Pemilik & GM, catatan wajib; sekaligus membuka akun kasir (Tahap 2).
8. Hanya tanda yang lahir sesudah rilis yang mengunci.
9. Surat dokter menyusul yang disetujui tidak membuka kunci.

## Tahap 1 — HRIS (`feat/hris-kunci-absen-7-hari`)

- Migrasi hris `0098_attendance_locks` (di staging sempat bernomor 0097): `hris.attendance_locks` (lahir bersama tanda, satu per tanda) dan
  `hris.attendance_lock_openings` (pembukaan, catatan wajib, satu per kunci). Keduanya hanya tambah (trigger tolak ubah/hapus).
  Tidak ada isian mundur → tanda lama tidak mengunci (butir 8). Isi awal pengaturan baru
  `attendance.absence_request_max_workdays` = 3.
- Job harian (`clarification.ts` langkah 5, 04.20 WIB): saat tanda baru lahir, kunci ikut dibuat di transaksi yang sama;
  notifikasi HR/Pemilik/GM menautkan ke halaman orangnya.
- Pintu absen (`check.ts`): layar Absen, pindai QR, cari cabang tanpa QR, periksa lokasi (QR & tanpa QR), dan Kirim menolak
  bila terkunci dan hari ini belum Masuk (juga Pulang tanpa Masuk). Hari yang sudah Masuk tetap bisa Pulang.
- Pengajuan (`absence.ts`): terkunci → layar Ajukan dan Kirim menolak (diri sendiri: tulisan kunci; Isikan atas Nama: kalimat
  "Absen X sedang dikunci…"). Izin/sakit/sakit surat > 3 hari kerja ditolak dengan saran mengajukan lagi. Hari kerja ke-7 dihitung
  seperti job (alpha, izin, sakit tanpa surat menghitung; hadir, cuti, sakit surat, duka memutus; libur/tutup dilewati); pengajuan
  yang menunggu keputusan ikut dihitung; hari ini/sesudahnya tanpa isi dianggap hadir. Penjelasan alpha (Perlu Dijelaskan) tidak diubah.
- Data Karyawan › halaman orang: kartu **Absen dikunci** (sejak, tanggal kunci) + tombol **Buka kunci** untuk Pemilik/GM
  (jabatan full_access, bukan untuk diri sendiri), catatan wajib (kotak wajib merah).
- Tanda Baru `fitur/kunci-absen`; fragment `apps/hris/changelog.d/feat-hris-kunci-absen-7-hari.md`.

### Panduan

Halaman Absen, Ajukan Tidak Masuk, dan Data Karyawan di HRIS tidak memakai komponen Panduan di kode; panduannya ada di
Buku Panduan HRIS (isi database, disunting dari aplikasi). Usulan teks untuk HR/Pemilik (ditawarkan ke owner):

- **Absen**: "Bila Anda tidak masuk 7 hari kerja berturut-turut (alpha, izin, atau sakit tanpa surat), absen dikunci. Tombol absen
  hilang dan muncul tulisan merah. Hubungi Pemilik; setelah dibuka Anda bisa absen lagi."
- **Ajukan izin/sakit**: "Izin dan sakit paling lama 3 hari kerja per pengajuan. Perlu lebih lama? Ajukan lagi. Sakit tanpa surat
  paling lama 3 hari kerja berturut-turut. Di hari kerja ke-7 tidak masuk, izin dan sakit tidak bisa diajukan."
- **Data Karyawan (Pemilik/GM)**: "HRIS › Data Karyawan › buka nama orangnya › kartu merah Absen dikunci › Buka kunci › isi catatan › Buka kunci."

## Tahap 2 — akun kasir (belum dikoding)

Back Office membaca kunci yang berlaku: `auth.account_links` (hris, `local_user_id` = `hris.employees.id`) →
`hris.attendance_locks` tanpa `attendance_lock_openings`. Perlu grant baca kolom terbatas untuk `bo_app` di
`packages/db-roles/src/roles.sql`, penolakan di login sandi/PIN (central & legacy) dan pemeriksaan sesi berjalan, tulisan
"Akun kasir dikunci karena absen dikunci…". Rilis produksi Tahap 1 dan 2 bersamaan.

## Langkah uji owner (staging)

1. Pengaturan HRIS › Absen: ubah "Sakit tanpa surat paling lama" menjadi 3 (butir 2).
2. Ajukan izin 4 hari kerja → ditolak "paling lama 3 hari kerja per pengajuan"; 3 hari → lolos.
3. Akun uji dengan 6 hari alpha/izin berturut-turut → ajukan izin hari ke-7 → ditolak.
4. Sesudah tanda lahir (job pagi) → layar Absen merah, tombol hilang; Ajukan tidak bisa.
5. Pemilik/GM: Data Karyawan › orang itu › Buka kunci + catatan → orang itu bisa absen lagi.
