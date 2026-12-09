# Perbaikan Logistik Tahap 3 — banyak foto + foto ambil barang per nota

Permintaan owner 2026-12-09 malam sesudah uji alur driver di staging (rencana P4 + P5). Bertumpuk di atas
`feat/hris-hak-dasar-jabatan` atas izin owner; rilis produksi sekaligus sesudah Tahap 7.

## Keputusan owner

- Foto bongkar (kunjungan Terkirim / Kirim Besok / Gagal): **1–10 foto** (sebelumnya 1).
- Belanja: **foto nota supplier (tetap) + 1–5 foto barang** belanjaan (sebelumnya hanya foto nota).
- Ambil barang di toko/cabang asal: **satu foto per nota / surat jalan** (sebelumnya satu foto per cabang).
- Berangkat tetap foto awak (tidak diubah).

## Data (migrasi logistics `0025_lt9_banyak_foto`)

Tabel baru `logistics.trip_photos` (tidak dihapus, trigger `forbid_delete`):
`trip_id`, `kind` (`VISIT` | `SHOPPING_GOODS` | `PICKUP_NOTE`), `visit_id` / `shopping_id` / `pickup_id` + `note_id`,
`position` (1–10), `file_id` (unik), `taken_by_employee_id`, `taken_at`.

- Foto pertama kunjungan tetap di `trip_visits.photo_file_id`; foto ke-2 s.d. ke-10 di `trip_photos` (`VISIT`, posisi 2..).
- Foto nota supplier tetap di `trip_shopping.receipt_photo_file_id`; foto barang di `trip_photos` (`SHOPPING_GOODS`).
- Ambil barang: semua foto per nota di `trip_photos` (`PICKUP_NOTE`, unik per langkah + nota); foto nota pertama juga
  ditulis ke `trip_pickups.photo_file_id` agar syarat Selesai dan layar lama tetap berlaku.
- Masa simpan: sama dengan foto asalnya (foto bongkar/nota/ambil barang tidak dibuang mesin harian; hanya foto awak dan
  tutup kantor). Pintu foto trip (`openTripPhoto`) mengenali berkas `trip_photos`.

## Aturan server

- `processVisit`: 0 foto → pesan baku "Pilih foto"; > 10 → ditolak.
- `finishShopping(…, nota, barang[])`: barang < 1 atau > 5 → ditolak; pesan menyebut foto nota / foto barang.
- `finishPickup`: foto wajib untuk setiap surat jalan aktif trip itu dari cabang asal tersebut. Daftar berubah (kantor
  mengubah trip di sela foto) → 409 "Daftar nota di cabang ini sudah berubah. Muat ulang halaman, lalu foto lagi."
  (diperiksa lagi di dalam transaksi). Satu foto saja diterima bila cabang itu tinggal satu nota.

## Layar

- Trip Saya (HP driver): komponen `PhotoSet` — foto berurutan bernomor, tombol Hapus per foto, kamera tetap terbuka untuk
  Tambah foto sampai batas, tulisan hitungan ("2 foto diambil. Boleh tambah sampai 10 foto."). Kotak wajib: kurang dari
  batas minimum → ditandai merah lewat `data-required`.
- Belanja selesai: langkah 1 dari 2 foto nota → langkah 2 dari 2 foto barang (Kembali tersedia).
- Barang sudah diambil: daftar nota cabang itu, foto satu per satu ("1 dari 3 nota"), Ulangi per nota; daftar kosong →
  tombol Muat ulang (jalan keluar, driver tidak menunggu).
- Kantor: rincian trip menampilkan semua foto kunjungan (Foto 1, Foto 2, …), foto per nota ambil barang (label nomor
  nota), dan foto barang belanja.
- Ikut dibetulkan: kotak uang tunai "Lunas + titip" dan "Titip saja" di Terkirim sebelumnya tidak membuang huruf
  (salah pola `/D/g`).

## Panduan

Trip Saya, Belanja, dan rincian trip Logistik belum punya tombol Panduan → ditawarkan ke owner (bukan bagian tahap ini).

## Uji owner (staging, akun uji ujidriver / ujikenek)

1. Trip dengan nota dari cabang lain (bukan Gudang): Barang sudah diambil → foto tiap nota → Simpan.
2. Kunjungan toko Terkirim: ambil 3 foto, hapus 1, Lanjut → cara bayar → Simpan.
3. Kirim Besok / Gagal: alasan + 2 foto.
4. Belanja selesai: foto nota → Lanjut → 2 foto barang → Simpan; coba Simpan tanpa foto barang → kotak merah.
5. Kantor (fauzan): rincian trip menampilkan semua foto di atas, klik → jendela foto.
