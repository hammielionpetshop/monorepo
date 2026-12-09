# HRIS: rampingkan menu — Tahap 1 (Saya | Kantor + kelompok Saya)

Permintaan owner 2026-12-08: menu HRIS terlalu banyak; pisahkan menu karyawan dari menu kantor dan gabungkan
menu yang fungsinya sama. Contoh tampilan yang disetujui owner: https://claude.ai/artifact/GYVFw4SpXwP5Zy6ExH1AK5
(analisa lengkap, termasuk usulan kelompok Kantor). Penggajian sudah dirampingkan lebih dulu (HRIS 1.20.0,
`docs/work/specs/2026-12-08-hris-penggajian-menu-design.md`); tahap ini memakai mesin menu bertab yang sama.

## Tahap 1 (branch `feat/hris-rampingkan-menu`, tanpa migrasi)

- Mesin menu bertab umum: `MENU_HUBS = [...SELF_HUBS, ...PAYROLL_HUBS]` (`apps/hris/lib/menu-hubs.ts`); nama kelompok
  Cari menu dari `crumb` (`hubSearchLabel`), kalimat halaman Pengaturan per menu (`settingsNote`), ikon dan angka
  penanda per menu bertab (`icon`, `count`). Halaman pengalih `/saya/[hub]` dan `/penggajian/[hub]` memakai `hubByHref`.
- Kelompok menu punya `side` (`self` | `office` | `both`); tombol **Saya | Kantor** di atas menu (layar lebar dan
  Menu HP). Tombol hanya tampil bila orang itu punya menu Kantor. Pilihan diingat per perangkat; membuka halaman
  milik satu bagian memindahkan menu ke bagian itu. Saat mencari, semua bagian ikut dicari.
- Saya: Beranda, Absen, Tugas Saya, Trip Saya, Pemberitahuan (tampil di kedua bagian); Kerja Saya (Jadwal & Libur
  Saya, Kehadiran Saya, Pengajuan Saya, Stok Saya, Laporan Promo, Gaji Saya); Info (Info & Aturan, Lapor Masalah,
  Profil Saya). Kelompok Panduan dihapus (isinya ke Info & Aturan); Apa yang baru pindah dari Sistem.
- Hak: tiap halaman tetap memeriksa haknya; menu samping menyaring halaman tab dengan aturan yang sama dengan menu
  lama (Absen-dicatat untuk `attendance.self.check`, Lembur, Pendapatan, Trip Saya).
- Penyimpangan dari contoh: Gaji Saya masuk kelompok Kerja Saya (bukan kelompok sendiri berisi satu menu);
  Antar Sendiri tetap di Logistik (tahap Kantor); Profil Saya belum bertab (belum ada halaman Riwayat Masuk Saya).
- Komponen (Pengembang) kini butuh `account.manage` (dulu tampil untuk semua).
- Panduan: atas perintah owner 2026-12-08 ("sistem belum dipakai penuh"), letak menu ditulis langsung ke letak baru
  TANPA keterangan "Baru: dulu …, sekarang …" (menyimpang dari AGENTS.md › Panduan menu › Yang baru, atas izin owner).
  Diubah: Panduan Pendapatan Saya (letak), teks Pengaturan Pedoman Lapor. Isi Panduan Karyawan di basis data (ditulis
  HR) masih bisa menyebut "menu Saya › Pilih Libur" dsb.; dibetulkan HR lewat Kelola Panduan bila perlu.

## Uji owner

1. Masuk sebagai karyawan toko biasa: tidak ada tombol Kantor; menu Saya berisi menu bertab di atas.
2. Buka Kehadiran Saya → tab Rekap / Perlu Dijelaskan / Lembur / Serah Terima; angka merah tetap di samping menu.
3. Masuk sebagai GM/HR: tombol Saya | Kantor; Kantor berisi Persetujuan, Penggajian, Logistik, dst.
4. Ketik "sisa cuti" di Cari menu → Saya › Pengajuan Saya › Sisa Cuti Saya.
5. Di HP: bilah bawah Beranda / Absen / Tugas Saya / Menu; Menu memuat tombol Saya | Kantor.

## Tahap 2 — Kantor bagian HR (branch `feat/hris-rampingkan-kantor`, tanpa migrasi)

Owner 2026-12-08 "lanjut rampingkan menu kantor". Kelompok Kantor terlalu besar untuk satu tahap (±66 menu), jadi
dibagi: tahap 2 bagian HR, tahap 3 Pengaturan & Akun, tahap 4 Logistik (punya web sendiri bila dipisah).

- `OFFICE_HUBS` di `apps/hris/lib/menu-hubs.ts`, halaman pengalih `/kantor/[hub]`. `APPROVAL_ACTIONS` pindah ke
  `menu-hubs.ts` (diekspor ulang dari `nav.ts`) supaya tidak ada impor melingkar.
- Kelompok menu Kantor: Persetujuan (tanpa judul kelompok, selalu terbuka) · Karyawan (Karyawan, Pelamar Kerja) ·
  Kehadiran (Jadwal Cabang, Periksa Absen, Rekap Kehadiran, Pantau Tim, Laporan Masalah, Lokasi & QR Cabang) ·
  Toko & Kinerja (Tugas Tim, Rapor, Penjaga Produk, Catatan Rapat, Pengumuman) · Penggajian · Logistik ·
  Pengaturan · Sistem. 32 menu → 14.
- Hak: tiap halaman memakai tindakan yang sama dengan menu lamanya. Kantor › Tugas lama kini dipecah per halaman
  (Daftar Tugas `task.manage`/`task.progress.view`, Kemajuan Tim `task.progress.view`, Kerapian Display `rack.view`,
  Periksa Laporan Akhir `task.final.review`/`task.manage`, Laporan Bertanda `task.flag.review`/`task.invalid.set`),
  sama dengan penjaga di server tiap halaman. Akibatnya pemegang `task.final.review` saja kini melihat menu Tugas Tim
  (dulu menunya tersembunyi walau halamannya boleh dibuka).
- Penyimpangan dari contoh: Isikan atas Nama jadi tab Persetujuan (contoh: tombol Pengaturan) karena itu pekerjaan,
  bukan pengaturan; Lokasi & QR Cabang tetap di Kehadiran sampai tahap Pengaturan (contoh: Pengaturan › Cabang);
  Penjaga Produk, Catatan Rapat, Pengumuman belum bertab (tiap menu satu halaman); urutan Penggajian tetap sebelum
  Logistik.
- Panduan: Buku Panduan Judul Tugas, Daftar Rak, Kriteria Rapor menulis letak baru; teks kosong Rapor dan editor
  Catatan Rapat menunjuk letak baru; isi awal Panduan Karyawan (`scripts/guide-seed/pages.ts`) ikut diperbarui,
  tetapi isi Panduan Karyawan yang sudah di basis data tidak berubah (dibetulkan HR lewat Kelola Panduan bila perlu).

### Uji owner tahap 2

1. Masuk sebagai GM/HR, pilih Kantor: Persetujuan paling atas, lalu Karyawan, Kehadiran, Toko & Kinerja.
2. Kehadiran › Periksa Absen → tab Tinjau Absen / Foto Hari Ini / Absen Trip / Koreksi Absen.
3. Toko & Kinerja › Tugas Tim → tombol Pengaturan → tab Judul Tugas, Daftar Rak.
4. Masuk sebagai Kepala Toko: hanya tab yang boleh dibuka yang tampil.
5. Ketik "lembur tim" di Cari menu → Kehadiran › Pantau Tim › Lembur Tim.

## Tahap berikutnya

Tahap 3 Pengaturan & Akun (Cabang + Jam Kerja + Lokasi & QR, Jabatan & Hak Akses, Pengaturan Umum, Akun), tahap 4 Logistik; hak Finance & Marketing
"Tanpa Gajian Staf" (tahap tersendiri, klaim sendiri); tampilan HP (bilah bawah kantor, Menu layar penuh).

## Tahap 4 (rangkaian Logistik tahap 5) — menu Logistik kantor (owner 2026-12-09)

Owner memilih usulan 8 menu. `LOGISTICS_HUBS` di `apps/hris/lib/menu-hubs.ts`, alamat menu `/logistics/<menu>`
(tetap di web Logistik bila web dipisah; `app/(app)/logistics/[hub]/page.tsx` meneruskan ke tab pertama yang boleh dibuka).
Bila web dipisah, web Logistik memuat hanya menu bertab Logistik dan web HRIS tanpa menu bertab Logistik.

| Menu | Isi (tab) | Pengaturan |
|---|---|---|
| Dashboard Logistik | (menu tunggal) | |
| Pengiriman | Trip, Surat Jalan, Jemput Retur, Barang Kembali | |
| Antar Cabang | Laporan Muat Toko, Antar Sendiri, Antar Sendiri · Kantor | |
| Uang Toko | Uang dari Toko, Terima Uang, Titipan Toko, Perlu dicatat di kasir | |
| Toko | Data Toko, Laporan Toko, Di Luar Titik | |
| Mobil | Bensin & Mobil, Sewa Mobil | Mobil & Rute |
| Ritase | (menu tunggal) | |
| Laporan Logistik | (menu tunggal) | |

Hak tiap halaman sama dengan menu lamanya; alamat halaman tidak berubah. Tanpa migrasi. Halaman Logistik belum punya
tombol Panduan; teks letak menu di halaman (Jemput Retur, Sewa Mobil, Mobil & Rute, Titipan Toko) ditulis letak baru.
Tampilan driver/kenek "satu tombol besar" ditunda ke pekerjaan terpisah (owner 9 Des).

Uji owner (staging, akun GM/Pemilik): (1) menu Logistik berisi 8 menu; (2) klik Pengiriman → terbuka Trip dengan
tab Surat Jalan, Jemput Retur, Barang Kembali; (3) Mobil → tombol Pengaturan membuka Mobil & Rute; (4) buka tautan
lama mis. pemberitahuan Jemput Retur → halaman terbuka dengan bilah tab Pengiriman; (5) Cari menu "titipan" menemukan
Uang Toko › Titipan Toko; (6) "lihat sebagai" Kepala Toko: hanya tab yang menjadi haknya yang tampil.
