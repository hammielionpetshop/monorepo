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

## Tes kecepatan matematika (keputusan owner 7 Des 2026, lanjutan)

- Langsung sesudah lamaran terkirim. Diukur: berapa soal terjawab dalam waktu. Total **3 menit**, diatur sistem
  (bukan pengaturan): **Penambahan 70 detik, Pengurangan 70 detik, Perkalian 40 detik**. Tanpa pembagian dan soal cerita.
- Bertingkat menurut waktu (tambah & kurang): detik 0–20 satu angka ± satu angka; 20–45 dua angka ± satu angka;
  45–70 dua angka ± dua angka. Pengurangan tidak pernah minus/nol. Perkalian: angka 2–9 × 5/6/7/8/9.
- Tiap bagian: penjelasan → 1 contoh soal tidak dinilai → hitung mundur 3-2-1 → soal + tombol angka besar + OK.
  Tanpa tanda benar/salah; pelamar tidak melihat nilai; tidak ada gugur otomatis.
- Satu kesempatan, urut. Soal satu bagian dibuat server (acak kriptografis) dan dikirim sekaligus; jawaban dinilai
  server. Dibuang: lewat waktu bagian, ganda, soal tak ada, soal tingkat lebih tinggi sebelum waktunya. Kiriman yang
  tiba > 20 detik lewat waktu bagian tidak dinilai. Halaman ditutup = bagian "tidak selesai".
- Pelamar tanpa akun: lamaran terkirim mendapat kunci tes acak (hash di `job_applications.test_token_hash`), berlaku 2 jam.
- Owner/GM melihat per bagian: dijawab, benar, salah, dan rincian tiap soal (detik ke berapa).
- Tabel `hris.job_application_tests` (satu baris per bagian; unik per lamaran+bagian).

## Jenis kelamin lowongan & tes terputus (keputusan owner 7 Des 2026, lanjutan kedua; migrasi hris `0089`)

- Pengaturan Lowongan: **Dibuka untuk** Laki-laki & perempuan / Perempuan saja / Laki-laki saja (`job_posting.gender_preference`).
  Bila satu saja, pelamar lain tetap boleh melamar; di akhir diberi tahu: "Lowongan ini hanya untuk …. Karena Anda …,
  lamaran Anda tetap diterima, tetapi kemungkinan akan ditolak." Daftar pelamar memberi tanda "Jenis kelamin tidak sesuai lowongan".
- Tes terputus (owner memilih "lanjut otomatis"): jawaban disimpan ke server tiap 10 detik; kunci tes disimpan di HP
  (memuat ulang = langsung ditawari "Lanjutkan tes"); dari HP lain lewat **Cek status lamaran** (nomor WA + tanggal lahir)
  selama lamaran masih Baru dan tes belum lengkap — kunci baru diberikan (`test_token_issued_at`, berlaku 2 jam), kunci lama gugur.
  Bagian yang masih dalam waktu dilanjutkan dengan sisa waktunya; yang waktunya sudah habis ditutup sistem
  (`job_application_tests.interrupted`), dinilai dari jawaban tersimpan, lalu lanjut ke bagian berikutnya.
  Kiriman yang terlambat tidak menimpa jawaban tersimpan. Pengiriman akhir dicoba ulang 3 kali bila sinyal putus.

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

## Kotak centang + undangan WA + nilai tes (owner 2026-12-07, branch `feat/hris-pelamar-centang`)

- Tab Baru & Dipanggil interview: kotak centang per pelamar + "Centang semua". Tombol **Panggil interview** (hanya bila
  semua yang dicentang berstatus Baru) dan **Tolak** (Baru/Dipanggil interview, jendela konfirmasi tanpa tutup Esc).
- Panggil interview sekaligus: satu jadwal untuk semua — bawaan tanggal **besok** dan jam **10.00 WIB**; tempat bawaan =
  tempat interview terakhir yang dipakai (tanpa migrasi; owner boleh menulis "kantor kami" + link Google Maps).
- Server `bulkUpdateApplications`: semua atau tidak sama sekali (satu status sudah berubah → 409, tidak ada yang disimpan);
  catatan tiap lamaran tidak diubah; tiap lamaran satu baris `audit_events` (`bulk: true`); paling banyak 200 sekaligus.
- Pesan WA undangan: "Selamat {pagi 04–10 | siang 11–14 | sore 15–17 | malam 18–03} {nama}, Anda diundang interview untuk
  posisi {posisi} pada {hari, tanggal} pukul {jam} WIB di {tempat}. ..." — sapaan dihitung saat tombol ditekan. Sesudah
  simpan, tombol WA per pelamar (browser tidak mengizinkan membuka banyak WA sekaligus); tombol WA di kartu pelamar
  Dipanggil interview juga berisi undangan.
- **Nilai tes** = total jawaban benar dari bagian tes yang sudah selesai (keputusan owner). Tampil di kartu & rincian;
  urutan "Nilai tes tertinggi" (yang belum tes di bawah). Pelamar tetap tidak melihat nilai.
- Tes: `rules/applications.test.ts` (+4) dan `server/recruitment.integration.test.ts` (+1).

