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

## Tahap berikutnya

Kelompok Kantor (Kehadiran, Logistik, Karyawan, Pengaturan, Sistem) per usulan; hak Finance & Marketing
"Tanpa Gajian Staf" (tahap tersendiri, klaim sendiri); tampilan HP (bilah bawah kantor, Menu layar penuh).
