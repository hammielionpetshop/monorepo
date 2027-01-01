# Pratinjau dan unduh PDF slip gaji, semua rincian terbuka

Permintaan owner 2027-01-01. Branch `feat/hris-slip-pdf`, tanpa migrasi.

## Keadaan sebelumnya

- Halaman cetak slip sudah ada, tetapi hanya untuk slip Ditutup, dan Rincian disembunyikan saat dicetak.
- Rincian bonus hanya menulis jumlah baris ("9 baris Buku Bonus"), bukan isinya.

## Perilaku baru

1. HRIS › Gaji › Slip: tombol **Pratinjau & unduh PDF** membuka bentuk slip di tab baru; tombol **Unduh PDF / Cetak** di sana membuka jendela cetak browser (pilih Simpan sebagai PDF). Nama berkas: "Slip Gaji <nama> <periode>".
2. Kantor bisa membuka pratinjau slip Perkiraan; kertasnya bertanda PERKIRAAN, BELUM FINAL. Slip tanpa gaji atau di luar hak lihat ditolak.
3. Semua Rincian terbuka di pratinjau dan PDF (pendapatan, potongan, uang mingguan); tautan ke layar kantor tidak ikut.
4. Baris bonus memuat tiap kejadian: tanggal, jasa, nota, persen × dasar, rupiah. Dibaca dari Buku Bonus lewat `bonusIds` saat ditampilkan, jadi berlaku juga untuk slip yang sudah ditutup; baris tersimpan dan nominal tidak berubah.
5. Potongan kehilangan barang menjelaskan nilai barang hilang di cabang dan catatannya.
6. Karyawan (Slip Saya) memakai bentuk yang sama, tetap hanya untuk slip Ditutup.

Tiap pembukaan cetakan tetap dicatat di riwayat slip (`PRINT`, ditandai bila perkiraan).

## Panduan

Halaman Slip belum punya Panduan; pembuatannya ditawarkan ke owner.

## Langkah uji owner (staging)

1. HRIS › Gaji › periode 26 Nov – 25 Des › satu slip yang punya bonus › **Pratinjau & unduh PDF**.
2. Semua rincian terbuka dan bonus tertulis satu per satu; jumlahnya sama dengan nominal barisnya.
3. **Unduh PDF / Cetak** › Simpan sebagai PDF › buka berkasnya: isi sama dengan pratinjau dan ada tanda PERKIRAAN.
