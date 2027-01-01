# Kehilangan Barang dan Gaji Periode Lalu (HRIS)

Tanggal: 2027-01-01 · Rencana A–G disetujui owner 2027-01-01 · Branch `feat/hris-kehilangan-periode-lalu` · Migrasi hris `0101`

## Masalah
Sesudah ganti periode, persen kantor, gaji, dan promosi tidak bisa diisi mundur. Kehilangan barang periode 26 Nov – 25 Des ditolak dan beberapa slip tertahan.

## Aturan
1. **A. Berhenti di periode lalu**: orangnya tetap tampil di Data Gaji dan Tiadakan Potongan sampai slip terakhirnya ditutup. Hanya gaji periode terakhirnya yang bisa diisi.
2. **B–C. Persen kantor**: Pemilik/GM mengisi atau membetulkan periode berjalan dan satu periode lalu. Angka berlaku sampai ada angka berikutnya, jadi semua periode yang ikut berubah diperiksa. Sudah ada slip periode itu yang ditutup: angka yang ada terkunci, isi pertama hanya 100% (selain itu menjadi potongan susulan). Nilai lama ditandai batal, tidak ditimpa; trigger `guard_setting_value` dilonggarkan hanya untuk kunci ini.
3. **D. Gaji periode lalu** yang tertulis tepat di awal periode itu bisa dibetulkan selama slip orang itu belum ditutup. Tidak boleh lebih kecil dari gaji sebelum periode itu.
4. **E. Training tidak menanggung** kehilangan barang (dihitung per hari penempatan). Jumlah bagian orang tidak pernah melebihi nilai kehilangan.
5. **F. Promosi Training** boleh mulai periode berjalan atau satu periode lalu (Pemilik/GM, slip belum ditutup). Gaji Standar Karyawan ikut mulai tanggal itu, kecuali lebih kecil dari gaji sekarang (HR diberi tahu).
6. **G. Tiadakan bagian kehilangan** per orang (Pemilik/GM, alasan wajib, bukan atas diri sendiri), ditanggung kantor, bagian orang lain tetap. Tabel `inventory_loss_waivers`. Ditolak bila potongannya sudah masuk slip yang ditutup; pembatalan ditolak sesudah slip periode itu ditutup.

## Panduan
Tanggungan Kehilangan: langkah periode lalu, langkah Tiadakan Potongan, Training tidak menanggung, urutan isi persen lalu tutup slip. Ubah Gaji, Tiadakan Potongan, dan Promosi Training belum punya Panduan: ditawarkan ke owner.

## Uji owner (staging)
1. Gajian Staf › Pengaturan › Potongan & Lembur › Tanggungan Kehilangan: isi satu cabang dengan "periode lalu", lalu ganti angkanya.
2. Potongan › Kehilangan Barang: catat satu kehilangan periode lalu; Training tidak muncul di pembagian.
3. Tiadakan Potongan: tiadakan bagian satu orang, lalu batalkan.
4. Data Gaji: buka orang yang berhenti di periode lalu dan isi gajinya; betulkan gaji periode lalu orang lain.
5. Promosi Training: tekan Setujui dan periksa pilihan "Mulai berlaku".
6. Baca Panduan Tanggungan Kehilangan.
