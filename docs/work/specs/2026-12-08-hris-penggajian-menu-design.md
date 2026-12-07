# HRIS — Menu Penggajian 3 entitas (rancangan)

Permintaan owner 2026-12-08: "slip terlalu tersebar". 20 menu gaji di Kantor + 11 di Pengaturan
dirampingkan jadi **Kantor › Penggajian** dengan 3 menu bertab; admin HR tidak perlu mencari.
Owner menyetujui contoh tampilan ("naaah seperti itu yang saya maksud") dan meminta kolom Status
karyawan (Karyawan/Training) + Lama bekerja di tab Bayar Gaji Gajian Staf.

## Susunan

| Menu | Tab (halaman lama di dalamnya) | Pengaturan (tombol kanan atas) |
|---|---|---|
| Gajian Staf | Bayar Gaji (Uang Mingguan, Jadwal Bayar) · Slip (Periode Slip) · Data Gaji (Gaji & Uang Mingguan, Gaji per Orang) · Potongan (Kehilangan Barang, Selisih SO, Minus Kas, Potongan Lain, Piutang Lain, Tiadakan Potongan, Kasbon) · Bonus (Persetujuan Bonus, Buku Bonus) · Laporan (Total Diterima per Orang, Dana Disiplin & Tidak Hadir) | Gaji (Jenis Komponen Gaji, Gaji Standar) · Potongan & Lembur (Potongan & Lembur, Tanggungan Kehilangan, Jenis Potongan Lain) · Bonus (Jenis Bonus, Pasangkan Groomer) |
| Gajian Driver & Kenek | Bayar Gaji (Periode Slip, Jadwal Bayar) · Upah Ritase · Denda | Tarif Ritase (Tarif Ritase, Jenis Upah) · Jenis Denda |
| Gajian Pekerja Lepas & Bongkar Muat | Bongkaran · Pekerja Lepas | Tarif Bongkar (Jenis Upah) |

Tetap di tempat lain: Sumber Uang (Pengaturan, dipakai juga Finance), Uji Banding (pindah ke Sistem),
Ritase (Logistik), Pendapatan Saya & Kasbon Saya (Saya).

## Tahap

1. **Kerangka menu (tahap ini, tanpa migrasi).** `apps/hris/lib/menu-hubs.ts` (daftar menu bertab, pencocokan
   alamat → menu/tab), `components/menu-hub.tsx` (bilah: jejak, nama menu, tombol Pengaturan, tab, pilihan
   dalam tab), kelompok menu samping `Penggajian`, halaman `/penggajian/[hub]` meneruskan ke tab pertama yang
   boleh dibuka. Alamat halaman lama TIDAK berubah (tautan pemberitahuan, Buku Panduan, penjaga hak di tiap
   halaman tetap). Tab/halaman disaring menurut hak orangnya. Halaman yang dipakai dua menu (Periode Slip,
   Jadwal Bayar, Jenis Upah) mengikuti menu yang terakhir dibuka (sessionStorage per tab browser). Cari menu
   tetap menemukan nama menu lama. Teks letak menu di Buku Panduan dan pesan galat diperbarui; 11 Buku Panduan
   diberi keterangan "Baru (8 Des 2026): dulu … sekarang …" (ganti tanggal rilis di branch rilis).
2. **Bayar Gaji sampai tanggal (pelunasan)** — kata kunci "lanjut pelunasan gaji": tab Bayar Gaji Gajian Staf
   dengan pilihan jenis (pelunasan s.d. tanggal / uang mingguan / gaji bulanan), tabel semua orang + Status
   karyawan + Lama bekerja + centang + Bayar, tercatat Finance, slip pelunasan, gaji bulanan 1 Jan dikurangi.
   Butuh tabel baru → kunci migrasi hris. Keputusan owner di memori `project-kasir-gaji-mingguan`.
3. **Penyatuan isi tab** (satu tabel Data Gaji, satu daftar Potongan bersaring jenis, satu daftar Bonus
   bersaring status, Bayar Gaji driver satu daftar) — dibahas per tab sesudah tahap 2.

Kasbon, Dana Disiplin, Piutang Lain: "dikesampingkan dulu tapi bagian penggajian" (owner).
