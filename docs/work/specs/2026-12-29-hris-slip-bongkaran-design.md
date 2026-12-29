# Slip Upah Bongkaran di HRIS

Permintaan owner 2026-12-29; bentuk slip dan Panduan disetujui hari yang sama. Branch `feat/hris-slip-bongkaran`, tanpa migrasi.

## Tidak berubah

Pengisian harga PO, langkah Bayar, hak akses, hitungan upah, dan data. Menahan uang bongkar sampai PO beres serta map surat jalan adalah kebiasaan kerja, bukan kunci sistem.

## Slip

1. Letak: HRIS › Laporan Bongkaran › klik nomor laporan, paling atas. Rincian lama tetap di bawahnya.
2. Isi: nomor, tanggal, supplier, No. PO, pembuat, barang (jumlah × berat), total kg, tarif, bagian tiap orang, total upah, status.
3. Potongan lebih bayar ditulis di bawah nama orangnya. Belum dibayar: dari `planFor`, hitungan yang sama dengan layar Bayar. Sudah dibayar: dari catatan pembayaran.
4. Sudah dibayar: tanggal uang, pembayar, sumber uang. Sumber hanya terlihat oleh yang berhak membayar, Pemilik, dan GM (aturan lama).
5. Status khusus: menunggu persetujuan, ditolak, ditarik, dibatalkan (angka dicoret), susulan, dan sisa lebih bayar sesudah koreksi.
6. Tombol Bayar pindah dari kotak Pembayaran ke slip. Finance yang membuat atau ikut laporan itu melihat sebabnya, bukan tombol yang pasti ditolak.
7. Cetak: `/payroll/unloading/[id]/slip`, A4 tegak, hak lihat sama dengan rincian.

## Panduan

Tombol Panduan di daftar dan rincian, 9 langkah: laporan baru, barang dan peserta, foto dan simpan, isi harga PO, setujui PO, periksa slip, Bayar, Cetak, membetulkan kesalahan. HRIS belum punya komponen Panduan bergambar, jadi `apps/hris/components/guide.tsx` dibuat mengikuti pola `Spot` Back Office.

Letak menu ditulis lengkap (HRIS › Kantor › Penggajian › Gajian Pekerja Lepas & Bongkar Muat › tab Bongkaran) sesudah owner sulit menemukannya saat uji 2026-12-29.

## Foto kamera atau galeri (tambahan owner 2026-12-29)

Langkah 4 Laporan Bongkaran Baru dan Koreksi: tombol **Ambil dari kamera** dan **Pilih dari galeri** (`apps/hris/components/photo-picker.tsx`). HP memakai kamera bawaan, PC kamera langsung di layar. Foto diperkecil ke 1920 piksel JPG sebelum dikirim. Batas 1 sampai 5 foto dan pemeriksaan server tidak berubah. Panduan langkah 3 diperbarui.

Saat rilis, samakan tanggal "Baru" di Panduan (4 tempat), `fitur/slip-bongkaran`, dan `fitur/bongkaran-foto-galeri` dengan tanggal rilis produksi.

## Uji owner

1. Buka laporan yang belum dibayar: jumlah bagian semua orang sama dengan TOTAL UPAH.
2. Tekan Bayar, selesaikan seperti biasa, lalu buka lagi: status SUDAH DIBAYAR beserta tanggal, pembayar, dan sumber uang.
3. Tekan Cetak / Simpan PDF: satu halaman, tanpa menu dan tombol.
4. Baca Panduan di daftar dan rincian: langkahnya sama dengan layar.
5. Buka slip di HP: tidak ada tulisan yang terpotong.
6. Laporan baru langkah 4: foto dari kamera dan dari galeri (HP dan PC), buang satu foto, tekan Lanjut tanpa foto (ditandai merah), lalu simpan dan buka fotonya di rincian.
