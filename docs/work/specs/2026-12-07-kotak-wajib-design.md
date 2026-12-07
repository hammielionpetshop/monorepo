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

## Aturan untuk fitur baru

Dicatat di `AGENTS.md` (bagian "Kotak wajib") lewat branch `docs/aturan-kotak-wajib`.

## Uji owner

Tidak ada Panduan menu yang berubah: Panduan menjelaskan isian, bukan cara peringatan tampil.

## Tahap 5 — Back Office POS Kasir (2026-12-07, `feat/pos-required-fields`)

Berkas di `apps/backoffice/components/pos` dan `apps/backoffice/app/pos`. Kotak diberi `required`/`minLength` sesuai
pemeriksaan layar & server, tombol diberi `data-check-required`, syarat "kotak kosong" dihapus dari `disabled`.
Jendela Bayar memakai variabel baru `payDisabled` untuk tombol (kosong → ditunjuk penjaga), sedangkan `canSubmit` lama
tetap menjaga `handleSubmit` dan Enter. Tombol tetap mati untuk isian terisi-tapi-salah: uang bayar kurang dari tagihan,
bayar gabungan belum cukup, piutang tanpa pelanggan (pelanggan dipilih di luar jendela), total koreksi kurang bayar,
harga/kelas harga belum ada, keranjang/daftar kosong, belum ada shift, belum ada rekening aktif.
Pilihan berupa tombol (metode bayar, cara kirim PO Internal, daftar kasir Buka Shift, shift yang disetor, metode piutang,
metode bayar grooming, umur kucing tahun/bulan) memakai `data-required` + `data-filled`; tombol foto Barang Rusak memakai
`data-filled="false"` selama foto belum diambil untuk barang ber-qty. `data-required-scope` dipasang di jendela tanpa
`role=dialog` (Satuan & Harga, Bayar, layar sukses Bayar), form Pelanggan baru, kotak Laporkan Setoran, Barcode, Hitung
ulang SO per baris, dan bagian Jasa grooming. Grooming: Simpan Kucing memeriksa `#grooming-owner-pet` (pemilik baru +
data kucing), tombol Tahan/Lunas/Tambah belanja/Bayar saat ambil memeriksa `#grooming-delivery` (alamat, pengantar, qty
ongkir) supaya isian Jasa yang setengah jadi tidak menghalangi. Koreksi nota: Ajukan hanya memeriksa `#edit-reason-box`
(tanpa PIN), Simpan Koreksi memeriksa alasan + PIN.
Di luar path klaim ikut tersentuh: `components/ui/required-choice-dialog.tsx` mendapat prop `checkRequired` (tombol
jendela wajib-jawab bisa memeriksa kotak wajib) — tanpa mengubah perilaku pemakai lain.
Sengaja tidak ditandai: Tutup Shift (uang di laci boleh Rp0, kotak 0 tampil kosong), Tahan bill (nama opsional),
qty SO Hitung (kosong saat ini tercatat 0 — temuan sampingan, tanya owner), qty Terima Barang & Edit PO Internal
(minimal satu barang, bukan satu kotak), foto slip setoran (opsional), saringan/pencarian, Retur Internal & pilihan jenis
retur (komponen bersama dengan Back Office → tahap Inventory).
