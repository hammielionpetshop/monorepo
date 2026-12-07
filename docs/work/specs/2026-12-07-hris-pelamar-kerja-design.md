# Pelamar Kerja (HRIS) — rancangan

Tanggal: 7 Desember 2026 · Permintaan owner · Branch `feat/hris-job-applicants` · Migrasi hris `0088`

Menggantikan sebagian alur rekrutmen yang ditangguhkan
(`docs/hris_planning/reference_docs/docs/work/backlog/2026-10-12-rekrutmen-ditangguhkan.md`):
QR lowongan, masa terima, isi data diri, sampai wawancara. Pertanyaan tambahan dan tes belum dibuat.

## Keputusan owner (7 Des 2026)

1. Semua pelamar masuk lewat satu link/QR umum, **tanpa akun dan tanpa masuk**.
2. Formulir mirip formulir data karyawan, tanpa yang tidak perlu: **NIK, tanggungan, kontak darurat, rekening,
   email login, tanggal mulai bekerja, dan cabang tidak diminta**. NIK diisi nanti bila diterima.
3. Pelamar memilih **posisi** saja. Posisi awal: Kasir, Pramuniaga, Helper Gudang.
4. **Foto diri wajib**, **tanggal lahir wajib**, **nomor WhatsApp wajib** (untuk undangan interview).
5. Tambahan: **pengalaman kerja** (paling banyak 5): tempat, posisi, **lama bekerja** (tahun + bulan),
   **alasan keluar**. Ada centang "Saya belum pernah bekerja".
6. Sebelum formulir ada **halaman penjelasan**: posisi yang dibutuhkan, jam operasional toko, lama training,
   gaji tiap bulan training, bonus lulus training, keterangan lain. **Semua diatur Owner/GM, tidak ada angka di kode.**
   Gaji training sama untuk semua posisi; jam operasional sama untuk semua toko.
7. Lowongan punya **rentang tanggal** (mulai–akhir).
8. Layar awal QR: dua pilihan, **Baru melamar** atau **Cek status lamaran**. Cek status cukup
   **nomor WhatsApp lengkap + tanggal lahir** (bukan lewat WA, karena WA lama dibalas).
9. Daftar pelamar hanya **Owner/GM**. Pelamar di sistem lama diabaikan.
10. Kalimat untuk yang ditolak: "Mohon maaf, Anda belum lolos untuk saat ini."
11. Pelamar salah ketik nama tidak dibetulkan (owner: tanda tidak teliti).

## Data

- `hris.job_posting` (satu baris, id 1): `opens_on`, `closes_on`, `positions text[]`, `operating_hours`,
  `training_months`, `training_wages integer[]` (panjang = lama training), `training_bonus`, `notes`.
  Migrasi mengisi baris awal dengan tiga posisi saja; tanggal kosong = lowongan tutup sampai Owner/GM mengisi.
- `hris.job_applications`: data diri, `phone` (bentuk baku `08…`), `position`, `photo_file_id`, `no_experience`,
  `experiences jsonb` (≤ 5), `posting_snapshot` (salinan penjelasan yang dibaca pelamar), status
  `NEW | INTERVIEW | ACCEPTED | REJECTED`, `interview_at`, `interview_place`, `applicant_note` (tampil ke pelamar),
  `internal_note` (Owner/GM saja). Tidak ada hapus.
- Tindakan baru `recruitment.manage` (ownerOnly → hanya jabatan berhak penuh).

## Layar

| Alamat | Siapa | Isi |
|---|---|---|
| `/apply` | Umum (QR) | Dua pilihan → penjelasan → formulir → "Lamaran terkirim"; atau Cek status (nomor WA + tgl lahir) |
| HRIS › Karyawan › Pelamar Kerja (`/recruitment`) | Owner/GM | Daftar per status/posisi, foto, rincian, pengalaman, salinan penjelasan, Chat WA, ubah status + jadwal interview + catatan |
| HRIS › Karyawan › Pengaturan Lowongan (`/recruitment/posting`) | Owner/GM | Rentang tanggal, posisi, jam operasional, training & gaji per bulan, bonus, keterangan; pratinjau; link + QR + Cetak QR |

## Aturan server

- Lamaran ditolak di luar rentang tanggal atau bila tidak ada posisi.
- Nomor WA yang masih punya lamaran Baru/Dipanggil interview tidak bisa melamar lagi (diarahkan ke Cek status).
  Sesudah Diterima/Ditolak boleh melamar lagi; daftar menandai "nomor ini sudah melamar N× sebelumnya".
- Batas: 5 kiriman lolos isian per perangkat per jam; 10 cek status per perangkat per jam; antrean lamaran Baru ≤ 500.
- Cek status: pesan gagal sama untuk nomor tidak ada dan tanggal lahir salah; hanya status, jadwal interview,
  dan catatan untuk pelamar yang dikirim (alamat, foto, pengalaman, catatan internal tidak).
- Dipanggil interview wajib tanggal, jam (WIB), dan tempat. Semua perubahan tercatat di `hris.audit_events`;
  lamaran publik dicatat sebagai proses `lamaran-publik`.
- Angka gaji/bonus hanya tampilan untuk pelamar; tidak menyambung ke modul Gaji.

## Belum dibuat (tahap berikutnya)

- Pelamar Diterima → data dirinya otomatis mengisi formulir data karyawan (NIK, rekening, dll. diisi saat itu).
- Pertanyaan tambahan dan tes pelamar.
- Panduan menu untuk dua halaman Owner/GM (ditawarkan ke owner).

## Uji

- Tes aturan `modules/recruitment/rules/applications.test.ts` (16) dan tes database
  `modules/recruitment/server/recruitment.integration.test.ts` (5, butuh `ROLES_TEST_ADMIN_URL`).
- Uji owner di staging: atur lowongan → scan QR → lamar → cek status → panggil interview → cek status lagi.
