# Kotak wajib: digulir & ditandai merah (semua aplikasi)

Permintaan owner 2026-12-07: bila ada kotak wajib yang belum diisi, sistem otomatis menggulir
ke kotak itu dan menandainya merah — bukan hanya pesan di bawah layar atau tombol yang mati.
Keputusan owner (7 Des): (1) berlaku di **semua aplikasi**; di tabel, **baris**nya ikut merah;
(2) tombol yang dimatikan karena kotak kosong diganti tombol hidup yang menunjuk kotak kosong;
(3) **satu aturan yang sama untuk semua layar**, dan fitur baru wajib memakai aturan yang sama;
(4) layar Pengaturan HRIS dikerjakan sesudah `fix/hris-pengaturan-tanpa-alasan` dirilis.

## Mekanisme (Tahap 1)

- `packages/shared/src/utils/required-guard.ts` — kode DOM murni, dipasang sekali di akar tiap
  aplikasi lewat komponen `RequiredGuard` (backoffice termasuk POS, HRIS, Finance, Portal Pesan).
  Gateway (halaman masuk dua kotak, Dockerfile terpisah) tidak dipasang; kotaknya sudah `required`
  dengan peringatan bawaan browser.
- Kotak wajib ditandai `required` (boleh `minLength`, atau `data-min-length`); pilihan buatan
  sendiri memakai `data-required` + `data-filled="true|false"`. Pesan khusus: `data-required-message`.
- Pemicu: tombol `type="submit"` di dalam `<form>`, atau tombol berisi `data-check-required`.
  Tombol lain (Batal/Kembali/tab) tidak pernah dihentikan; `data-skip-required` menonaktifkan.
- Cakupan: `[data-required-scope]` terdekat → `<form>` → `<dialog>`/`[role=dialog]` → seluruh halaman.
- Bila ada kotak kosong: klik dihentikan sebelum sampai ke `onClick` layar, semua kotak kosong
  diberi bingkai merah (`data-missing`, `aria-invalid`), baris `<tr>`-nya merah, layar digulir ke
  kotak pertama, kursor masuk, kotak bergetar singkat, pesan merah muncul di bawah kotak (di dalam
  `<dialog>` bila kotak ada di jendela). Tanda hilang saat kotak diisi.
- Simpan lewat tombol Enter memakai peristiwa `invalid` browser dengan tampilan yang sama.
- Pemeriksaan server tidak berubah; pesan `setError(...)` lama tetap ada sebagai cadangan.
- Tanpa migrasi, tanpa perubahan API.

## Percontohan Tahap 1 (HRIS)

Tambah Karyawan, Kirim Pengumuman Darurat (langkah 1), Batalkan minus kas, Lepas pasangan groomer.
`Field` HRIS mendapat prop `required` (tanda * merah di label).
Isian yang sudah `required` di semua aplikasi langsung ikut aturan baru.

## Tahap berikutnya (satu kelompok per sesi)

Inventaris awal (7 Des): HRIS ±135 layar dengan pesan `... wajib diisi` dan ±96 tombol `disabled`
karena kotak kosong; Back Office ±97 layar berpesan wajib; Finance ±8; Portal Pesan sedikit.
Urutan usulan: HRIS Pengaturan (sesudah rilis tanpa-alasan) → HRIS Gaji/Kasbon/Potongan →
HRIS Absen/Izin/Karyawan → HRIS Logistik/Rapat/Kinerja/Promo/Stok → Back Office POS Kasir →
Back Office Inventory/PO/Master Data → Back Office Keuangan/Laporan → Finance & Portal.
Tiap layar: tambah `required`/`minLength` di kotak, `data-check-required` di tombol simpan,
hapus syarat "kotak kosong" dari `disabled` (syarat lain seperti `busy` tetap).

## Tahap 2 — HRIS Gaji & Kasbon (2026-12-07, `feat/hris-required-payroll`)

27 berkas di `apps/hris/modules/payroll/ui` dan `apps/hris/modules/advances/ui` dipindahkan: kotak diberi
`required`/`minLength` sesuai pemeriksaan layar & server, tombol Lanjut/Simpan diberi `data-check-required`,
dan syarat "kotak kosong" dihapus dari `disabled` (syarat lain seperti `busy`, hitungan tahan, tarif belum ada,
belum memilih orang di tabel Uang Mingguan tetap). Pemeriksaan `setError` lama dipertahankan sebagai cadangan.
Sengaja tidak ditandai: kotak foto (berkas hilang saat kembali ke langkah sebelumnya), "Sebab selisih" di
Banding Gaji (boleh "Belum dijelaskan"), tombol "Tambah komponen" (bukan tombol simpan).
Dilewati karena dipegang `fix/hris-pengaturan-tanpa-alasan`: `bonus-approval-screen`, `bonus-types-screen`,
`loss-settings-screen`, `pay-rules-screen` — ikut tahap Pengaturan.

## Tahap 3 — HRIS Absen, Pengajuan & Karyawan (2026-12-07, `feat/hris-required-attendance`)

26 berkas di `apps/hris/modules/attendance/ui`, `requests/ui`, `employees/ui`. Sama dengan Tahap 2: kotak diberi
`required`/`minLength` sesuai pemeriksaan layar & server, tombol Lanjut/Simpan/Kirim diberi `data-check-required`, syarat
"kotak kosong" dihapus dari `disabled`. Pilihan berupa tombol (shift lain, cabang perbantuan, teman tukar, penerima
Laporan Pulang) dan foto wajib (surat dokter, kertas lembur) memakai `data-required` + `data-filled` dari state layar,
supaya foto yang sudah dipilih tidak dianggap kosong saat kembali ke langkah sebelumnya. Kotak yang berdampingan dengan
isian lain di halaman yang sama diberi `data-required-scope` (langkah Absen, Laporan Pulang, alasan telat, Lapor
Masalah, tambah keterangan, catatan pola absen, libur pengganti). Pemeriksaan `setError` lama tetap sebagai cadangan
(mis. jumlah huruf setelah spasi ganda dirapikan).
Sengaja tidak ditandai: saringan/pencarian, kotak opsional ("tidak wajib", jam pulang yang boleh kosong, Keterangan
singkat koreksi, tanggapan laporan masalah), Ubah data karyawan & Ubah kontak (nilai lama boleh kosong).
Dilewati karena layar Pengaturan: `location-screen` (dipegang `fix/hris-pengaturan-tanpa-alasan`) dan
`work-hours-screen` (Jam Kerja, menu Pengaturan) — ikut tahap Pengaturan.
## Tahap 4 — HRIS Logistik, Rapat, Kinerja, Promo & Stok (2026-12-07, `feat/hris-required-ops`)

37 berkas di `apps/hris/modules/{logistics,meetings,performance,promo,stock}/ui`. Sama dengan Tahap 2–3: kotak diberi
`required`/`minLength` sesuai pemeriksaan layar & server (alasan logistik 5 huruf, Promo 10, Bonus Terukur & koreksi rapor 15),
tombol Simpan/Lanjut/Kirim diberi `data-check-required`, syarat "kotak kosong" dihapus dari `disabled`. Syarat lain tetap
mematikan tombol bila kotaknya sudah terisi tapi salah (jumlah per nota belum pas, uang titip ≤ tagihan, bobot belum 100,
tanggal terlalu cepat, jumlah bukan angka bulat, belum ada calon PJ, belum absen masuk). Pilihan berupa tombol (cara bayar,
alasan kunjungan/selisih, keadaan mobil, Ya/Tidak bensin, Sesuai/Tidak sesuai, keputusan potong nota, nota, cabang pemilik,
jenis laporan, toko/produk hasil cari, nota di Laporan Muat & Antar Sendiri, jabatan penerima, barang Hitung Bantuan, satuan
hitung SO) memakai `data-required` + `data-filled`; foto kamera langsung yang wajib (Barang Kembali, Tutup trip atas nama
driver) memakai kotak `data-filled="false"` yang hanya tampil selama foto belum diambil. `data-required-scope` dipasang di
baris/kartu yang berbagi halaman (Titipan per baris, Perlu dicatat per baris, Jemput Retur buat tugas & tiap baris Menunggu,
titik garasi & pagar uji, Mulai antar, hentikan tugas rapat, langkah 1 koreksi rapor); tarik catatan rapat memakai
`data-check-required="#withdraw-reason-box"`.
Sengaja tidak ditandai: saringan/pencarian, kotak opsional ("boleh kosong", foto struk tidak wajib, catatan pengiriman toko,
perkiraan barang), angka tarif ritase (kosong = Rp0), bobot kriteria (diperiksa jumlahnya), "Simpan draf" catatan rapat
(boleh setengah jadi), tombol Selesai Laporan Muat (menunggu foto, ada keterangan), tombol pilih baris tabel (Pindahkan N barang),
tombol bantu (Tambah sasaran, + Barang), dan langkah Pengumuman wajib di tarif (`must-announce-step`, dipegang
`fix/hris-pengaturan-tanpa-alasan`).

## Aturan untuk fitur baru

Dicatat di `AGENTS.md` (bagian "Kotak wajib") lewat branch `docs/aturan-kotak-wajib`.

## Uji owner

Tidak ada Panduan menu yang berubah: Panduan menjelaskan isian, bukan cara peringatan tampil.
