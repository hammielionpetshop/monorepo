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

## Tahap 6 — Back Office Inventory, PO, Retur & Master Data (2026-12-07, `feat/bo-required-inventory`)

Berkas di `app/(dashboard)/{inventory,purchase-orders,retur,master-data}` dan `components/{internal-returns,supplier-returns,delivery}`.
Pola sama dengan Tahap 5. Banyak kotak di Back Office sudah `required` sejak Tahap 1 (Bayar Supplier, Utang Internal,
pembayaran piutang pelanggan, alasan retur penjualan); di sana hanya pesan khusus / `minLength` yang ditambahkan.
Tombol tetap mati untuk isian terisi-tapi-salah: total ketik ulang pelunasan utang lama belum sama, nama barang Ganti Satuan
Dasar belum cocok, rasio < 2, PO dibatalkan terhalang syarat, belum ada barang/baris dipilih. Pilihan buatan sendiri memakai
`data-required` + `data-filled`: produk Penyesuaian Stok & Ganti Satuan Dasar, cara kirim PO Internal & Ubah cara kirim,
pemilik kucing hasil cari, umur kucing, produk sumber Salin Harga. Handler yang sebelumnya hanya mengandalkan tombol mati
diberi pemeriksaan cadangan (Penyesuaian Stok, minta hitung ulang SO Bulanan, pelunasan utang lama, catatan bongkaran,
Ganti Satuan Dasar `execute`, Ubah cara kirim).
`components/ui/required-choice-dialog.tsx` mendapat prop `checkRequired` yang sama persis dengan Tahap 5 (perubahan identik
di dua branch supaya rilis mana pun lebih dulu tidak bentrok).
Sengaja tidak ditandai: saringan/pencarian, qty baris PO/IBT/retur (diperiksa jumlahnya, bukan kotak kosong), pilih baris
tabel (Terapkan kategori/brand massal, Simpan Koreksi SO, cetak barcode), foto bukti opsional, catatan opsional, Edit PO
Internal & editor barang PO (minimal satu barang), alasan batal pembayaran piutang pelanggan (opsional).

## Tahap 7 — Back Office Keuangan, Transaksi & Laporan (2026-12-07, `feat/bo-required-finance`)

Berkas di `app/(dashboard)/{assets,cash-counts,cash-flow,deposits,expenses,recurring-costs,reports,shift-history,transactions,void-requests}`.
Pola sama dengan Tahap 5–6. Jendela di dalam Riwayat Shift (Verifikasi Setoran, Pengeluaran Susulan) dan jendela Ajukan
Void memakai `data-required-scope` supaya tombol satu bagian tidak memeriksa kotak bagian lain. Pilihan buatan sendiri dengan
`data-required` + `data-filled`: customer Bulk Sale (teks diketik tapi belum dipilih dari daftar = kosong), minimal satu
produk Bulk Sale, centang shift di Terima Setoran. Setoran BO: helper `varianceDraftsHaveEmpty` memisahkan "kotak kosong"
(ditunjuk penjaga) dari "terisi tapi belum cocok" (rincian sebab belum sama dengan selisih — tombol tetap mati).
Pengeluaran Susulan diberi pemeriksaan cadangan di handler (sebelumnya hanya tombol mati).
`components/ui/required-choice-dialog.tsx` mendapat prop `checkRequired` yang sama persis dengan Tahap 5–6.
Sengaja tidak ditandai: saringan/laporan, harga per barang saat menyetujui retur supplier (boleh 0, yang dicek totalnya),
kasir pada selisih non-tunai Salah input (kosong = dibagi porsi kas), catatan opsional, alasan tolak void (opsional),
foto bukti, tombol Dana belum cair, Tahan/Preview Bulk Sale, Pengaturan Setoran, Selisih Kasir (pengaturan).
Cara kirim di jendela tinjau Bulk Sale memakai `components/delivery` yang sudah ditangani Tahap 6.

## Tahap 8 — Back Office Pengaturan, Order Masuk & Promo + Finance + Portal Pesan (2026-12-07, `feat/bo-required-settings`)

Inventaris: Finance hanya punya satu formulir isian (Tutup Bulan, sudah `required` sejak Tahap 1; ditambah pesan khusus),
sisanya saringan laporan. Portal Pesan: kotak nomor HP & OTP sudah `required`; OTP ditambah `minLength` 6 (server menolak
selain 6 digit). Keranjang/checkout Portal tidak punya isian wajib (catatan opsional; satuan barang selalu terpilih).
Back Office: `settings/{branches,groomers,money-places,pin,users}`, `orders/[id]` (alasan Tolak Order, `data-required-scope`),
`promos` (formulir promo, Ubah tanggal, slot). Pilihan buatan sendiri dengan `data-required` + `data-filled`: tugas groomer
(minimal satu centang), cabang promo, barang di slot promo. Nilai Gratis Ongkir diberi `data-required-scope` (berbagi
halaman dengan formulir Tambah groomer) dan tombolnya hanya mati bila isiannya terisi tapi bukan angka > 0.
`components/ui/required-choice-dialog.tsx` mendapat prop `checkRequired` yang sama persis dengan Tahap 5–7.
Sengaja tidak ditandai: saringan, kotak opsional (alamat/telepon cabang, email/nomor staf, password/PIN awal — kosong =
bawaan, nama laci, catatan), tombol yang mati karena belum ada perubahan (Roles, Penanggung jawab, Cara kirim), validasi
"terisi tapi salah" pada promo (urutan tanggal, MULAI_N ≥ 2) yang tetap memakai pesan lama.
Sisa sesudah Tahap 8: layar Pengaturan HRIS (dilewati Tahap 2–4).
