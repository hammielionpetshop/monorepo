# HRIS — Absen tanpa QR (GPS + foto diri)

Tanggal: 2026-12-02 · Branch: `feat/hris-absen-tanpa-qr` · Disetujui owner 2026-12-02 ("ok", lalu "lanjutkan").

## Latar

Absen L3b memakai tiga bukti: pindai QR cabang, lokasi GPS, dan foto diri. Owner ingin absen cukup
foto + GPS. QR tidak dihapus; menjadi sakelar per cabang.

## Keputusan owner

1. Sakelar per cabang **"Wajib pindai QR"** (`attendance.qr_required`, sasaran ALL/BRANCH), bawaan **Tidak**.
   Isi awal ditanam migrasi hris `0078_attendance_qr_optional` (satu baris `setting_values`, tidak mengubah tabel).
2. Alur baru: Absen → GPS → cabang dalam radius (`attendance.radius_m`) → foto diri wajib → tercatat.
3. Di luar radius semua cabang: tetap boleh absen di cabang asal, bertanda diperiksa (sama dengan sebelumnya).
4. Perbantuan: GPS hanya di radius cabang lain → tanya "Anda di Toko X, sedang perbantuan?". Ya → shift cabang itu
   (otomatis bila nama shift sama, selain itu pilih) → tercatat perbantuan (`branch_assists` ASSIST).
5. Dekat dua cabang: bila salah satunya cabang asal → cabang asal tanpa tanya; bila bukan → karyawan memilih.
6. Masuk Kembali dan Pulang dicek terhadap cabang tempat masuk (aturan lama).
7. "Bukan perbantuan" padahal GPS di cabang lain → dicatat di cabang asal dengan jarak sebenarnya, jadi otomatis
   bertanda diperiksa. (Usulan Claude; owner menjawab "lanjutkan" tanpa menolak.)
8. Istirahat sudah tanpa QR — tidak berubah.

## Pagar

- Server yang menghitung jarak; perbantuan tanpa QR hanya sah bila lokasi benar di radius cabang tujuan.
  Percobaan yang gagal dicatat `WRONG_BRANCH` sehingga tidak bisa dibawa ke Kirim.
- Cabang yang wajib QR menolak jalur tanpa QR di langkah lokasi dan di Kirim.
- Fake GPS tidak terdeteksi browser; penangkalnya foto diri + atasan memeriksa foto + sakelar QR per cabang
  (risiko sudah dijelaskan ke owner).

## Kode

- `apps/hris/modules/attendance/server/check.ts`: `findBranch` (langkah 1), `checkLocationAtBranch` (langkah 2),
  `recordLocation` dipakai bersama jalur QR; `submitAttendance` menerima percobaan tanpa QR.
- `apps/hris/app/api/attendance/check/route.ts`: aksi `find` dan `locate_branch`.
- `apps/hris/modules/attendance/ui/attendance-screen.tsx`: langkah "Mencari cabang" dan pertanyaan perbantuan; QR
  dipakai bila cabang wajib QR atau halaman dibuka dari QR cetakan.
- Tes: `check-gps.integration.test.ts` (9 kasus).

## Lanjutan: empat langkah + peringatan (owner 2 Des 2026)

Permintaan owner: layar Absen menampilkan pilihan Masuk, Istirahat, Selesai Istirahat, Pulang supaya karyawan
tidak bingung dan langsung tahu bila ada yang terlupa. Keputusan (jawaban per nomor):

1. Jabatan yang tidak wajib absen istirahat: dua baris istirahat **disembunyikan**.
2. Lupa Selesai Istirahat lalu mau Pulang: **boleh Pulang**; jendela peringatan "Anda berpotensi terkena teguran"
   sebelum lanjut. Penandanya memakai mekanisme lama Perlu Dijelaskan (`FORGOT_RETURN`, denda lupa absen bila
   penjelasan disetujui), bukan tanda tinjau lokasi.
3. Pita "Kemarin belum absen pulang" + peringatan teguran, tautan ke Perlu Dijelaskan.
4. Digabung satu rilis dengan absen tanpa QR.
5. Istirahat lewat batas: **cukup peringatan** (tidak memblokir). `break_over_minutes` tetap dicatat seperti dulu;
   tidak ada potongan otomatis dari angka itu.

Urutan tetap dijaga server (`screenState`); yang berubah: saat istirahat tombolnya `RETURN` + `OUT`.
Label `RETURN` "Masuk Kembali" diganti "Selesai Istirahat" di semua teks HRIS.
