# HRIS: Buku Panduan menu Pengaturan + Gaji Standar per cabang

Tanggal: 2026-12-03 · Branch: `feat/hris-panduan-gaji-cabang` · Migrasi hris `0079`

## Permintaan owner (3 Des 2026)

1. Gaji tiap cabang berbeda, saat Training maupun Karyawan tetap. Keputusan: **Gaji Standar dibedakan per cabang**;
   gaji yang berbeda per orang tetap diatur di Gaji › orang › Ubah Gaji (gaji yang dibayar memang tersimpan per orang).
2. Gaji mingguan untuk karyawan: **ditunda** (dicatat di bawah).
3. Setiap menu Pengaturan punya **Buku Panduan** berbahasa paling sederhana, dengan analogi dan contoh; pertama kali
   membuka menu muncul pop-up yang menunjukkan letak panduan. **Langsung semua menu.**

## 1. Gaji Standar per cabang

- `hris.salary_standards.branch_id` (boleh kosong). Kosong = bawaan semua cabang (semua baris lama). Terisi = khusus
  cabang itu. Indeks unik dipisah: satu paket aktif per jenis+tanggal untuk bawaan, dan per jenis+cabang+tanggal.
- Pilihan paket (`branchPackageOn`, rules/salary.ts): paket khusus cabang yang berlaku pada tanggal itu bila ada,
  selain itu bawaan. Dipakai isian awal Ubah Gaji (cabang orang itu) dan promosi Training → Karyawan.
- Layar: deretan tombol cabang; cabang tanpa paket sendiri menampilkan "Memakai bawaan semua cabang"; "Ubah" pada
  cabang itu memulai dari angka bawaan. Tanda • = cabang punya paket sendiri.
- Tetap: mengubah Gaji Standar tidak mengubah gaji siapa pun; berlaku mulai tanggal 26; hanya Pemilik/GM.

## 2. Buku Panduan Pengaturan

- Isi di `apps/hris/modules/guides/rules/settings-guides.ts` (24 halaman: 21 menu Pengaturan + 3 sub-halaman Kriteria
  Rapor). Tiap panduan: untuk apa, perumpamaan, contoh (angka karangan, repo publik), langkah, hati-hati.
- Tombol "📖 Buku Panduan" di kepala halaman; dibaca 5 langkah seperti tutorial (bisa lompat lewat titik kemajuan).
- Pop-up pertama kali (jendela wajib pilih, aturan owner): Baca panduan sekarang / Nanti saja (muncul lagi) /
  Sudah paham (tidak muncul lagi). Tanda per akun di `hris.guide_views` (berlaku di semua perangkat); API
  `/api/settings-guides` hanya menerima kunci panduan yang terdaftar.
- Halaman Pengaturan baru wajib menambah panduannya di berkas isi di atas dan memasang `SettingsGuideButton`.

## Ditunda: gaji mingguan karyawan

Saat ini slip mingguan hanya untuk upah ritase driver/kenek; gaji pokok, potongan, kasbon, kuota libur, dan Dana
Disiplin dihitung per bulan. Sebelum dikerjakan owner perlu memutuskan: semua atau sebagian karyawan; dasar hitung
(upah harian × hari masuk atau bulanan ÷ 4); cicilan/potongan tiap minggu atau tetap bulanan.

## Uji

- Unit `branchPackageOn` (5 kasus) dan integrasi `payroll.integration.test.ts` (simpan per cabang, tolak cabang tak
  dikenal, ganti di tanggal sama, bawaan tak tersentuh) lulus di DB lokal.
- UI diuji owner di staging: lihat langkah uji di laporan rilis.
