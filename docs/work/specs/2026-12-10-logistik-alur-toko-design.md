# Perbaikan Logistik Tahap 4 — alur kunjungan toko berurutan + Salah nota + "Langkah x dari y"

Permintaan owner 2026-12-09 malam sesudah uji alur driver di staging (rencana P6 + P9). Bertumpuk di atas
`feat/hris-logistik-banyak-foto` atas izin owner; rilis produksi sekaligus sesudah Tahap 7.
Owner 2026-12-10: kode Tahap 4 **belum digabung ke staging** sampai semua tahap tuntas (klaim + kunci tetap diumumkan).

## Keputusan owner

- Urutan di toko: Foto bongkar → Cara bayar → "Ada masalah?" → jenis → barang + jumlah dari nota.
- Jenis masalah lama dibiarkan; tambah yang belum ada: **Salah nota** (toko pesan barang A, nota tertulis B, muat sesuai nota B).
  Bedanya dengan Salah muat: Salah muat = nota benar, barang yang dimuat salah varian/jumlah.
- Tiap langkah driver: tulisan jelas + jalan keluar (driver tidak boleh macet/menunggu).

## Pilihan Claude (disebut ke owner)

- Salah nota: barang yang dipilih = barang **di nota yang tidak dipesan toko** (B), wajib; catatan = barang yang sebenarnya dipesan (A), wajib ≥ 5 huruf.
  Tidak menandai barang dibawa pulang (bila B dibawa pulang, lapor juga Retur). Alasan potongan bawaan di Laporan Toko = "Barang salah".
- Simpan Terkirim lalu laporan masalah (dua panggilan). Laporan gagal → Terkirim tetap tersimpan; tombol **Kirim ulang laporan** / **Lewati**
  (lapor nanti lewat tombol Lapor masalah di kartu toko, yang tetap ada untuk masalah yang ketahuan belakangan).
- Foto masalah di alur Terkirim boleh dilewati; bila dilewati, foto bongkar pertama dipakai sebagai foto laporan.
- Satu masalah per Terkirim; masalah kedua lewat Lapor masalah.
- Antar Sendiri: alurnya tidak diubah (bukan bagian P6), tetapi Lapor masalah di sana ikut mendapat jenis Salah nota.

## Data (migrasi logistics `0026_lt10_salah_nota`)

Check `visit_reports_kind`: jenis `WRONG_NOTE` ditambah; catatan wajib untuk `OTHER`, `PRICE`, `WRONG_NOTE`. Tanpa tabel baru.

## Layar

- `ui/report-form.tsx`: `useReportDraft` + `ReportFields` (jenis + barang + catatan) dipakai ReportForm dan alur Terkirim.
- `ui/step-header.tsx`: `StepHeader` — tempat · "Langkah x dari y" · judul · kotak "Yang difoto: …".
- `ui/my-trips-screen.tsx` DeliverFlow: halaman PHOTO → PAY (bila ada tagihan) → PROOF (transfer) → ASK → PROBLEM (bila ada) → SUMMARY.
  Kotak wajib: pilihan cara bayar `data-required`, tombol Lanjut `data-check-required`.
- StepHeader dipasang di Berangkat, Kirim Besok/Gagal, Menuju Garasi, Sampai Garasi, Belanja, Ambil barang, Pasang titik toko,
  Jemput retur, Lapor masalah, Laporan Pulang.
- Halaman Logistik belum punya Panduan (tawaran ke owner tetap terbuka).

## Tes

- Unit: `rules/report-items.test.ts` (Salah nota wajib catatan + barang; `cutReasonOf`).
- Integrasi: `server/store-payments.integration.test.ts` (Salah nota tersimpan; DB menolak Salah nota tanpa catatan).

## Uji owner (sesudah digabung ke staging bersama tahap lain)

1. Login driver uji (ujidriver) di HP → Logistik › Trip Saya → trip Berjalan → kartu toko → **Terkirim**.
   Layar menulis "Terkirim · <toko> · Langkah 1 dari N" dan kotak "Yang difoto".
2. Ambil 1–3 foto → Lanjut → pilih cara bayar (mis. Tempo, isi janji) → Lanjut.
3. "Ada masalah dengan barangnya?" → **Ada masalah** → pilih **Salah nota** → tekan + pada satu barang → tulis "toko pesan …" → Lanjut.
   Coba juga Lanjut tanpa catatan → kotak merah.
4. Periksa: baris "Masalah: Salah nota: …" → Simpan Terkirim → pesan hijau.
5. Kantor: Logistik › Laporan › Laporan Toko → laporan "Salah nota" muncul dengan barangnya; alasan potongan bawaan "Barang salah".
6. Toko lain: Terkirim → **Tidak ada masalah** → langsung Periksa → Simpan (jumlah langkah berkurang).
7. Belanja / Ambil barang / Laporan Pulang / Sampai Garasi: cek tulisan "Langkah x dari y" dan "Yang difoto".
