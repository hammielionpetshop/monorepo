# Blokir tutup shift bila grooming belum selesai (Kurir semua karyawan — Tahap 1)

Tanggal: 2026-12-12 · Branch: `feat/bo-blokir-settle-grooming` · Tanpa migrasi

## Latar

Permintaan owner 2026-12-12 (rangkaian "kurir = semua karyawan cabang"): POS tidak boleh settle
selama di toko itu masih ada grooming yang belum selesai, sampai grooming itu diselesaikan atau
dijelaskan, dengan pesan yang jelas. Urutan tahap yang disepakati: **1 blokir settle grooming + jam
tutup** (dokumen ini) → 2 HRIS longgar + Perbantuan di Antar Sendiri → 3 kasir tanpa pilih pengantar +
bonus ke yang Foto 1 → 4 Izin Groomer HRIS + daftar groomer kasir dari HRIS.

## Keputusan owner

- "Belum selesai" = `grooming_orders` DIKERJAKAN, `grooming_holds` DITAHAN, `service_deliveries` DIPROSES.
- Berlaku untuk **seluruh cabang shift itu**, berapa pun umurnya. Grooming lama yang menggantung
  **dibiarkan** dan langsung menahan begitu rilis (tanpa tanggal mulai, tanpa pengecualian) → kasir
  toko yang masih punya grooming menggantung diberi tahu sebelum rilis.
- Estafet mengikuti **jam tutup toko HRIS** = jam pulang shift terakhir cabang (sama dengan
  `closingTime` HRIS, tidak disimpan). Settle sebelum (tutup − 1 jam) boleh memilih
  **"Diteruskan ke shift berikutnya"**; mulai (tutup − 1 jam) tidak ada estafet → wajib diselesaikan
  atau **alasan lain** (ditulis).
- Cabang tanpa jadwal shift di HRIS (atau HRIS tidak terbaca): dianggap **tanpa estafet** (pilihan
  Claude; pertanyaan owner belum dijawab — hanya menghilangkan satu pilihan, alasan lain tetap bisa).

## Perilaku

- POS › Shift: pita kuning "N grooming belum selesai di toko ini" + tautan ke menu Grooming.
- POS › Settlement langkah 1: kotak kuning berisi tiap grooming (nota = satu baris walau beberapa
  kucing; TAHAN-<id> untuk grooming ditahan; antar-jemput DIPROSES hanya bila kucingnya sudah tidak
  ada yang dikerjakan). Tiap baris wajib dipilih: "Diteruskan ke shift berikutnya" (hanya sebelum
  batas) atau "Alasan lain (tulis)" 5–200 huruf. Tombol Lanjut memakai penjaga kotak wajib.
- Server (`POST /api/pos/shifts/:id/settle`) memeriksa ulang di dalam transaksi settle; penolakan 409
  menyebut nota/karcis, nama kucing, dan cara menyelesaikannya. Bila daftar berubah sejak layar
  dibuka, kasir dikembalikan ke langkah 1 (Coba Lagi memuat ulang).
- Penjelasan ditulis ke **catatan settlement** shift (blok "[Grooming belum selesai saat tutup shift]")
  sehingga terbaca di Riwayat Shift tanpa tabel baru.
- Tutup paksa shift (force-close) tidak diubah: sudah wajib alasan dan dipakai atasan.

## Teknis

- Aturan murni: `apps/backoffice/lib/services/settle-grooming-check-rules.ts` (+ tes unit).
- Query: `settle-grooming-check.ts` — daftar grooming per cabang; jam tutup dibaca dari
  `hris.branches.kasir_branch_id` → `hris.work_shifts` → `hris.work_shift_versions` versi berlaku hari ini
  (WIB), di luar transaksi settle (kegagalan baca = tanpa estafet, settle tidak gagal).
- `packages/db-roles/src/roles.sql`: `bo_app` diberi SELECT kolom jadwal saja (cabang: id,
  kasir_branch_id, merged_into_branch_id, active; shift: id, branch_id, position, active; versi:
  shift_id, end_time, effective_from, effective_until, cancelled_at) — tanpa nama/alasan/pembuat. Tes
  integrasi db-roles ditambah.
- Rute baru `GET /api/pos/shifts/:id/grooming-check`.

## Panduan

POS Kasir belum punya tombol Panduan (Shift/Settlement) → tidak ada Panduan yang diperbarui; pembuatan
Panduan POS ditawarkan ke owner (rencana Panduan Alur Tahap B).

## Uji owner (staging)

1. Toko dengan grooming DIKERJAKAN: buka POS › Shift → pita kuning muncul.
2. Settlement → kotak kuning; tekan Lanjut tanpa memilih → baris ditandai merah.
3. Sebelum (jam tutup − 1 jam): pilih Diteruskan → shift bisa ditutup; catatan settlement memuat blok grooming.
4. Mulai (jam tutup − 1 jam): pilihan Diteruskan hilang; Alasan lain kosong/pendek ditolak.
5. Tandai kucing diambil di menu Grooming → Settlement tanpa kotak kuning.

## Sebelum rilis produksi

Beri tahu kasir toko yang masih punya grooming menggantung (cek 12 Des: Toko Depan, Toko Markas,
Toko Raja) supaya membereskan di menu Grooming atau siap menulis penjelasan.
