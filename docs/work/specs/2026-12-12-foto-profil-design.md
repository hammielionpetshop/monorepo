# Foto profil + ganti nama/email login sendiri (HRIS)

Permintaan owner 12 Des 2026. Dikerjakan bertahap, satu tahap per sesi.

## Keputusan owner (12 Des 2026)

1. Ganti foto sendiri: **langsung berlaku**; riwayat foto lama disimpan supaya HR bisa melihat/mengembalikan.
2. Sumber foto: **kamera atau galeri**.
3. Yang boleh melihat foto: **atasan & HR saja** (yang berhak `profile.view` atas orang itu) + orangnya sendiri. Sesama staf tidak.
4. Ganti **nama** dan **email login** (@hammielion.com): **diajukan karyawan, di-ACC HR**.

## Data yang sudah ada

- `hris.employees.photo_file_id` — diisi saat formulir data karyawan/pelamar disetujui. Karyawan yang dimuat dari sistem lama kemungkinan belum punya foto.
- Ganti nama sudah ada lewat pengajuan "Ubah data diri" (`identity_change`, ACC HR).
- Email login ada di `auth.accounts.login_email` (bukan `hris.employees.email`); belum ada fitur ganti.

## Tahap

| Tahap | Isi | Status |
|---|---|---|
| 1 | Tampilkan foto di Karyawan › halaman orang dan Profil Saya; klik diperbesar; tanpa foto → huruf awal nama | dikoding 12 Des (`feat/hris-foto-profil`), tanpa migrasi |
| 2 | Ganti foto sendiri (kamera/galeri), langsung berlaku, riwayat foto + HR bisa kembalikan | dikoding 12 Des (`feat/hris-foto-profil`, branch yang sama), tanpa migrasi |
| 3 | Ganti nama: pengajuan Ubah data diri diperjelas untuk salah ketik; nama di kasir ikut berganti otomatis | dikoding 12 Des (`feat/hris-foto-profil`, branch yang sama), tanpa migrasi |
| 4 | Ganti email login lewat pengajuan + ACC HR (menyentuh auth pusat — paling berisiko) | belum |

## Tahap 1 — rincian

- Route `GET /api/employees/[id]/photo`: 404 bila tidak berhak (`employeePhotoFileId`: `profile.view` atas orang itu; bawaan staf hanya SELF).
- `getEmployeeDetail().hasPhoto` hanya benar untuk yang berhak lihat profil lengkap; `getOwnProfile().hasPhoto`.
- Komponen `modules/employees/ui/profile-photo.tsx`; tanda Baru `fitur/foto-profil`.
- Halaman ini belum punya Panduan; pembuatan Panduan ditawarkan ke owner.

### Uji owner (staging)

1. HRIS › Profil Saya: foto (atau huruf awal) tampil di atas; klik foto → besar; tutup dengan ×/klik di luar.
2. Karyawan › klik nama karyawan yang mendaftar lewat formulir: foto tampil & bisa diperbesar.
3. Masuk sebagai staf biasa: tidak bisa membuka foto orang lain.

## Tahap 2 — rincian

- Profil Saya › tombol **Ganti foto** / **Pasang foto** (hak `contact.update_own`, bukan mantan karyawan) → jendela: **Ambil dari kamera** (`capture="user"`) atau **Pilih dari galeri** → pratinjau → **Simpan foto**. Foto diperkecil di HP (sisi terpanjang 1280 px, JPG) sebelum dikirim; server tetap memeriksa jenis & ukuran (`saveUpload`).
- `POST /api/employees/me/photo` → `changeOwnPhoto`: langsung mengganti `employees.photo_file_id`, jejak `audit_events` (entity `employee`, aksi `photo_change_own`, before/after `photoFileId`).
- Riwayat = baris `audit_events` aksi `photo_change_own`/`photo_restore`; berkas lama tidak dibuang. Tanpa tabel baru/migrasi.
- Halaman orang › kartu **Riwayat foto profil** untuk yang berhak `employee.update` atas orangnya: waktu, pelaku, foto sebelum perubahan (klik diperbesar), tombol **Pakai lagi** + jendela konfirmasi → `POST /api/employees/[id]/photo/restore` (aksi `photo_restore`).
- Foto lama dibuka lewat `GET /api/employees/[id]/photo?v=<id berkas>`: hanya `employee.update` dan hanya berkas yang tercatat di riwayat orang itu.
- Alamat foto memakai penanda versi (`?k=`) supaya browser memuat foto baru sesudah diganti.
- Tanda Baru `fitur/ganti-foto-sendiri`.

### Uji owner (staging) Tahap 2

1. HRIS › Profil Saya › **Ganti foto** › **Ambil dari kamera** (di HP) → foto tampil di jendela → **Simpan foto** → foto di kepala halaman langsung berganti.
2. Ulangi dengan **Pilih dari galeri**.
3. Masuk sebagai HR/Pemilik › Karyawan › klik nama orang tadi › kartu **Riwayat foto profil**: ada 2 baris (diganti sendiri), foto lama bisa diperbesar.
4. Klik **Pakai lagi** pada foto lama → konfirmasi → foto orang itu kembali ke foto lama; riwayat bertambah baris "Foto lama dipakai lagi oleh …".
5. Masuk sebagai staf biasa: kartu Riwayat foto profil tidak ada di halaman orang lain.

## Tahap 3 — rincian (owner 12 Des 2026)

Keputusan owner: nama di kasir **ikut otomatis**; **username login kasir tidak diganti**; dikerjakan di **branch yang sama**, dirilis bersama Tahap 1+2.

Temuan: ganti nama sudah ada lewat pengajuan Ubah data diri (ACC HR) dan HR ubah langsung, tetapi `petshop.users.name` (nama di struk/daftar kasir) hanya disalin saat Akses kasir dibuat/disimpan ulang. Auth pusat tidak menyimpan nama. Tidak ada salinan nama lain di skema HRIS.

- Backoffice: `renameBackofficeUserOfAccount(accountId, name)` (`lib/services/hris-backoffice-access.ts`) mengganti `users.name` pengguna kasir yang bertaut ke akun itu; username/role/cabang tidak disentuh; tanpa tautan → `updated: false`. Pintu `POST /api/internal/hris/backoffice-name` (gerbang `authorizeInternalHrisAccount`: penyetuju HR belum tentu punya akun kasir).
- HRIS: `saveKasirName` (modul accounts) + `lib/kasir-name-sync.ts` `syncKasirName(employeeId)`. Dipanggil SESUDAH perubahan tersimpan (di luar transaksi): rute pengajuan saat ACC (`appliedNameChange(requestId)`), dan rute karyawan saat HR `update` berisi `name`. Gagal tidak membatalkan perubahan HRIS → kalimat peringatan (pesan ACC / toast merah).
- Profil Saya › Data identitas: kalimat ajakan untuk nama salah ketik; formulir pengajuan menampilkan catatan bila nama diubah.
- Sekalian: riwayat foto (Tahap 2) membaca jejak lewat `auditTrail` modul access (pemeriksa batas modul).

### Uji owner (staging) Tahap 3

1. Masuk sebagai karyawan yang punya akses kasir › Profil Saya › Data identitas › **Ajukan perubahan** › ubah Nama → muncul catatan "Nama baru juga dipakai di aplikasi kasir…" › Kirim pengajuan.
2. Masuk sebagai HR › setujui pengajuan itu → pesan sukses tanpa peringatan.
3. Buka kasir (Backoffice) staging › Pengaturan › Pengguna: nama orang itu sudah nama baru; username tetap.
4. HR › Karyawan › klik nama › ubah Nama langsung › simpan → nama di kasir ikut berganti.
