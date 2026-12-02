<!-- markdownlint-disable MD013 -->

# Formulir data karyawan wajib + email login @hammielion.com

Branch `feat/hris-onboarding-email` (dasar `origin/main`). Keputusan owner 2026-12-02.
Repo publik: dokumen ini tidak memuat nama akun atau data karyawan asli.

## Latar

Login pusat aktif di produksi sejak 2026-12-02. Akun hasil salinan akun kasir lama: username/email
tidak baku, sebagian orang punya dua akun, dan data karyawan HRIS masih kosong. Owner ingin
(1) karyawan mengisi datanya sendiri dan (2) semua memakai email login baku berdasarkan nama asli.

## Keputusan owner

| No | Keputusan |
|---|---|
| 1 | Email login: dua kata pertama nama lengkap, huruf kecil, tanpa titik/tanda baca, `@hammielion.com`. Duplikat → angka (`…2@`). Hanya nama login; tidak pernah ada email dikirim. |
| 2 | Nama dirapikan otomatis (Huruf Besar Di Awal Kata). |
| 3 | Formulir wajib sebelum memakai HRIS; semua isian wajib: 14 butir data + cabang penempatan (butir 15) + foto wajah (galeri boleh). TANPA foto rekening. |
| 4 | Selama menunggu persetujuan HRIS tertutup; kasir tetap jalan dengan login lama. |
| 5 | Penyetuju: jabatan berhak penuh (Pemilik, GM; sementara juga Finance & Marketing yang disetarakan GM). Salah → HR memperbaiki lalu memberi tahu karyawannya. |
| 6 | Pop-up email login saat kirim (usulan) dan sesudah disetujui (berlaku); tombol tutup aktif setelah 10 detik. |
| 7 | Sakelar "matikan login lama" hanya Pemilik/GM; bawaan mati; sebelum menyalakan tampil daftar akun yang akan tertolak; bisa dimatikan lagi. |
| 8 | Login PIN kasir tidak terpengaruh sakelar. Akun yang dikecualikan owner tetap boleh login lama. |
| 9 | Kode karyawan, tanggal masuk, jabatan, status kerja diisi penyetuju; cabang dari formulir (penyetuju boleh mengganti; sesudahnya lewat pindah cabang biasa). |

## Rancangan

- **Auth (migrasi `auth` 0005):** `accounts.login_email` (unik, format `^[a-z]{2,40}[0-9]*@hammielion.com$`),
  `accounts.legacy_login_exempt`, tabel satu baris `auth.login_policy`. `passwordLogin` menerima `login_email`;
  bila sakelar nyala, identifier selain `login_email` ditolak `LEGACY_LOGIN_DISABLED` (sesudah password benar,
  tanpa menambah hitungan salah) kecuali akun dikecualikan. `startVerifiedPinSession` tidak disentuh.
  `approveLoginEmail` memasang tautan HRIS + email baru dalam satu transaksi auth, menolak email yang sudah
  dipakai akun lain (username/email/login_email). Menyalakan sakelar ditolak bila pelaku sendiri akan terkunci.
- **Sesi formulir:** login HRIS dengan `hrisOnboarding` memberi sesi tanpa akses HRIS bagi akun aktif yang
  bertaut kasir, belum bertaut HRIS, dan tidak dikecualikan (`mayOnboardHris`). Kerangka HRIS menampilkan
  formulir/status untuk sesi ini. Sesudah disetujui, sesi yang sama dibuka aksesnya (`openAppAccess`) tanpa login ulang.
- **HRIS (migrasi `hris` 0076):** `hris.onboarding_submissions` (satu per akun; NIK, HP, email usulan unik;
  status PENDING/NEEDS_FIX/APPROVED), `employees.photo_file_id`, hak `onboarding.correct` untuk HR/Admin HR.
  Tindakan baru: `onboarding.decide` (ownerOnly), `onboarding.correct`, `login_policy.manage` (ownerOnly + nama jabatan Pemilik/GM).
- **Persetujuan:** satu transaksi HRIS membuat karyawan + penempatan awal + status APPROVED, lalu memanggil
  `approveLoginEmail`; gagal di auth → transaksi HRIS dibatalkan. Bila auth sudah tersimpan tetapi commit HRIS
  gagal (sangat jarang), tombol "Selesaikan tautan akun" mengulang langkah auth (aman diulang).
- **Backoffice:** login password dengan email baru mencari user kasir lewat tautan backoffice akun pusat supaya
  peran/TTL benar. Mode `BO_AUTH_MODE=legacy` tidak mengenal email baru maupun sakelar (fallback rollback).

## Lanjutan 2026-12-02: link pendaftaran + tanggal mulai bekerja (branch `feat/hris-pendaftaran`)

Keputusan owner: karyawan yang tidak memakai POS mendaftar sendiri lewat link (tidak dibuatkan akun oleh owner); semua
tetap disetujui Owner/GM. Tanggal mulai bekerja diisi karyawan di formulir, penyetuju boleh membetulkan.

- **Migrasi `hris` 0077:** `hris.registration_link` (satu baris: menyala/mati + kode 12 huruf), `onboarding_submissions`
  `account_id` boleh kosong + `via_registration` + `registration_password_hash` (argon2, dihapus saat disetujui) + `joined_on`;
  `files.uploaded_by_account_id` boleh kosong (foto pendaftar tanpa akun).
- **Alur:** `/register?code=…` (tanpa masuk) → formulir sama + password → antrean yang sama bertanda pendaftar baru.
  Setuju: `createRegistrantAccount` membuat akun pusat tanpa username/email/tautan (belum bisa dipakai masuk), id disimpan,
  lalu alur persetujuan biasa memasang email login + tautan HRIS. Tolak: baris dihapus, isi di riwayat (rekening disamarkan).
- **Pengaman:** kode acak 12 huruf (ganti kode = link lama mati), pembanding waktu-tetap, batas 10 kiriman/jam per
  alamat jaringan + perangkat (di memori), antrean pendaftar terbuka maks. 40. Hak `registration_link.manage` (ownerOnly).

## Dampak ke aturan lama

- KAR-80 (foto buku tabungan/ATM saat ganti rekening) tetap berlaku untuk pengajuan ubah data; formulir pertama
  ini tidak meminta foto rekening, jadi nomor rekening pertama diperiksa penyetuju tanpa bukti foto.

## Langkah rilis (data produksi, izin owner terpisah)

1. Backup DB. Migrasi berjalan lewat migrator saat PR ke `main` di-merge.
2. Tandai akun yang dikecualikan (`legacy_login_exempt = true`) sesuai daftar owner — SQL di luar repo.
3. Sakelar tetap MATI sampai owner menyalakannya sendiri dari HRIS.

## Uji

- Unit: `apps/hris/modules/employees/rules/onboarding.test.ts` (perapian nama, email, duplikat).
- Integrasi (ROLES_TEST_ADMIN_URL): `packages/db-roles/tests/auth-login-email.integration.test.mjs` (login email baru,
  sakelar, pengecualian, PIN, sesi formulir), `apps/hris/modules/employees/server/onboarding.integration.test.ts`
  (kirim, NIK ganda, tandai salah → perbaiki HR, setuju, batal utuh bila email bentrok), kunci jawaban hak akses.
- UI: diuji owner di staging.
