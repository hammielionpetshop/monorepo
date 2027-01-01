# HRIS: alpha untuk Marketing dan Finance, persen kantor kehilangan periode Desember

Permintaan pengguna 1 Jan 2027: Marketing dan Finance adalah karyawan dan harus kena alpha, izin, atau sakit. Yang khusus hanya GM dan Pemilik.

## Sebab

Mesin alpha, Perlu Dijelaskan, dan pengajuan izin mengecualikan semua jabatan `full_access`. Sejak 2 Des 2026 Marketing dan Finance juga `full_access`, jadi ikut dikecualikan.

## Perubahan

1. Pengecualian memakai jabatan Pemilik dan GM (`IS_TOP_POSITION`, `Actor.topPosition`), bukan `full_access`. Hak aksesnya tidak berubah.
2. Mesin harian sekali memeriksa ulang hari sejak 2026-11-26 untuk jabatan `full_access` selain Pemilik/GM. Hanya alpha yang dilahirkan; telat dan pulang cepat lama tidak. Batas penjelasan 3 hari dari hari pemeriksaan.
3. Hari sebelum jam kerja tercatat (3 Des 2026) tidak dinilai, sama dengan karyawan lain.
4. Migrasi hris `0102`: persen kantor periode 2026-11-26.

| Cabang | Persen kantor | Dasar |
|---|---|---|
| Toko Pusat | 87% | 2.998.079 - 0,5% x 440 juta = 798.079, dibagi dua = 399.039 (13%) |
| Toko Raja | 57%, selisih SO dibagi rata | selisih SO 556.635 x 43% / 3 = 79.784 per orang (angka pengguna 240.223 / 3 = 80.074) |
| Toko Depan | 100% | tidak ada karyawan tetap |
| Toko Markas | 100% | pengguna menyatakan barang lebih |

Jatah 0,5% hanya untuk Toko Pusat. Kehilangan Toko Pusat Rp2.998.079 tetap dicatat lewat layar karena foto opname wajib.

## Jatah 4 libur tanpa pengajuan (permintaan pengguna 1 Jan 2027)

Khusus periode 2026-11-26 (`DAY_OFF_GRANT`) setiap orang yang diabsen dan digaji mendapat 4 hari libur walaupun tidak diajukan. Dihitung saat gaji dihitung; catatan absen, izin, dan alpha tidak diubah.

- Jatah terpakai = libur yang dipilih (termasuk yang diganti masuk dan dibayar) + hari kosong yang tidak dinilai (sebelum 3 Des).
- Sisa jatah menutup alpha, izin, izin mendadak, dan sakit; potongan terbesar dulu, lalu tanggal paling awal. Tidak diprorata untuk yang baru masuk.
- Slip menampilkan kotak peringatan: tanggal yang ditutup, dan libur wajib diajukan mulai periode 26 Desember.

## Tidak berubah

Lembur untuk jabatan berhak penuh masih tidak dihitung (`detectOvertime`); belum diminta.

## Koreksi data libur (keputusan pengguna 1 Jan 2027)

Migrasi `0103_days_off_dec_2026` mencatat hari kosong jabatan berhak penuh (selain Pemilik dan GM) sebagai libur, urut tanggal, sampai 4 hari. Hari selebihnya dijelaskan karyawannya sendiri lewat Perlu Dijelaskan, tidak ditulis lewat migrasi.
