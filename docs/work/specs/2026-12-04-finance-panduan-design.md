# Finance Tahap 3 — Panduan Dana Perusahaan + Riwayat masuk-keluar

Status: dikoding di branch `feat/finance-guide` (dasar `feat/finance-summary`, Tahap 2b), tanpa migrasi.
Rilis produksi bersama Tahap 1 (`feat/finance-start-december`, migrasi 0080) dan Tahap 2b.

## Permintaan owner (2026-12-04)

Ganti "Cara membaca" (kotak teks per angka) dengan **Panduan per halaman**: tabel contoh yang sama persis dengan
tampilan asli, diberi panah/nomor, lalu penjelasan. Bahasa sangat sederhana untuk orang awam dan owner yang membaca
sebulan sekali. Panduan wajib menyebut sumber angka (menu Back Office/HRIS mana). Urutan tahap: 3 = Dana Perusahaan +
Riwayat masuk-keluar; 4 = halaman lain + Setoran vs Untung + Utang Antar Toko bulanan.

## Perubahan

- `apps/finance/components/guide.tsx` (baru, client): tombol **Panduan** → jendela langkah 1/n. Atas: tabel contoh
  (angka karangan, ditandai "CONTOH"); bagian yang sedang dijelaskan diberi bingkai kuning + nomor langkah, bagian
  lain diredupkan. Bawah: judul + penjelasan + menu asal. Navigasi Sebelumnya/Berikutnya/nomor langkah. Jendela hanya
  tertutup lewat tombol Tutup/Selesai (preferensi owner: tidak hilang karena salah klik).
- `app/balances/guide.tsx`: 11 langkah — total, per tanggal, Tempat Uang, uang awal 5 Des, masuk, keluar, pindah dana,
  uang yang ada (rumus dengan angka contoh), dana belum cair, cek fisik terakhir, belum jelas masuk ke uang mana
  (+ catatan baku dari COMMON_NOTES).
- `app/movements/[id]/guide.tsx`: 11 langkah — Dari–Sampai, uang di awal, tanggal uang, keterangan, sumber (Finance
  hanya membaca; koreksi di layar asal), masuk/keluar, saldo berjalan, pindah dana, baris biru Cek Uang Fisik,
  baris (koreksi)/(batal), uang di akhir.
- Tabel Dana Perusahaan: tambah kolom **Uang awal 5 Des** dan **Pindah dana** supaya satu baris terbaca
  awal + masuk − keluar ± pindah = uang yang ada; "Hitung terakhir" → **Cek fisik terakhir**, pindah ke kanan.
- "Cara membaca" dihapus dari kedua halaman. Kotak total memberi kalimat singkat; Riwayat masuk-keluar menampilkan
  hitungan akhir (awal + masuk − keluar) langsung di bawah tabel. Halaman lain masih memakai "Cara membaca" (Tahap 4).

Tabel contoh adalah tiruan: bila kolom tabel asli berubah, contoh di `guide.tsx` halaman itu ikut diubah
(komentar di berkas menyebut ini).

## Uji owner (staging)

1. Finance › Dana Perusahaan: kolom baru Uang awal 5 Des & Pindah dana tampil; angka satu baris cocok dengan uang
   yang ada.
2. Tekan **Panduan**: langkah 1–11 bisa maju/mundur, bingkai bernomor pindah sesuai langkah, bahasanya mudah dipahami.
3. Klik nama Tempat Uang → Riwayat masuk-keluar → tekan **Panduan** (11 langkah); hitungan di bawah tabel tampil.
4. Laporkan kalimat yang masih membingungkan per nomor langkah.
