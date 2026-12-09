# A1 Titipan Toko (HRIS Logistik)

Butir A1 antrean [`2026-11-08-perbaikan-logistik-hris.md`](../backlog/2026-11-08-perbaikan-logistik-hris.md).
Disetujui owner 2026-11-08 lewat jawaban sesi malam (bagian **Sesi malam** backlog itu). Pengganti LOG-49/114 v3.

## Keputusan owner

- POS tidak punya saldo/deposit pelanggan (yang ada: Saldo Internal antar cabang, saldo supplier, poin). Saldo
  titipan disimpan di HRIS sebagai buku tanpa hapus; **kasir tidak diubah**. Pemakaian titipan untuk nota dicatat
  Finance di kasir sebagai **Pelunasan Piutang** nota itu, lewat daftar "Perlu dicatat di kasir".
- **Lunas + titip** = toko membayar tunai lebih dari tagihan; kelebihannya titipan. **Titip saja** = kunjungan tanpa
  tagihan (lunas di kasir) tetapi toko menyerahkan uang. Lebih bayar wajib dikonfirmasi lagi di HP awak.
- Titipan boleh **dikembalikan tunai** ke toko, alasan wajib.

## Alur

| Langkah | Oleh | Isi |
|---|---|---|
| Terkirim | awak trip truk | Cara bayar **Lunas + titip** (uang tunai diterima > tagihan; tercatat Lunas cash + titipan = selisih) atau, bila tagihan 0, **Titip saja** (nominal). Ringkasan menampilkan "Titipan toko Rp…" dan wajib dicentang "Benar, toko menitipkan kelebihannya". |
| Diperiksa | Finance (`logistics.money_check.do`) di **Terima Uang** (bagian Titipan toko) atau Titipan Toko | Uang titipan yang diterima: **Cocok** (= dilaporkan) atau angka lain + catatan. Hanya yang diperiksa masuk saldo; trip harus sudah Menuju Garasi. |
| Pakai untuk nota | Finance | Pilih nota berpiutang toko itu (dibaca dari kasir), nominal ≤ saldo dan ≤ sisa piutang → masuk **Perlu dicatat di kasir** (Pakai titipan): Finance input Pelunasan Piutang di kasir lalu **Sudah dicatat** (nomor/keterangan). Selama belum dicatat boleh **Batalkan** (alasan). |
| Kembalikan tunai | Finance | Nominal ≤ saldo + alasan. |

- Saldo = titipan diperiksa − pemakaian (tidak batal) − pengembalian. Server mengunci per toko agar saldo tidak minus.
- Halaman **Logistik › Titipan Toko**: toko bersaldo / menunggu diperiksa, riwayat per toko; kartu Beranda Finance
  "titipan menunggu diperiksa".
- Di luar: antar sendiri (tetap tanpa titipan), titipan lewat transfer, potongan kurang serah atas titipan (dicatat
  sebagai catatan pemeriksaan saja).

## Data

Migrasi `logistics` 0018: tabel `store_deposits` (jenis IN / USE / REFUND; sumber kunjungan untuk IN; nota kasir untuk
USE; pemeriksaan, catat di kasir, batal; tanpa hapus) dan view `logistics.pos_open_debts` (piutang kasir terbuka + nomor
nota, baca saja).

## 11. Tahap 3b — titipan jadi Deposit Pelanggan kasir (owner 2026-12-09)

Keputusan owner 2026-12-09 (pilihan atas usul Claude, sesi "lanjut catat kasir otomatis 3b"), mengikuti AGENTS.md
"Tanpa data ganda HRIS–POS": Deposit Pelanggan kasir (spec 2026-12-05-deposit-pelanggan) sudah menjadi buku titipan.

- `logistics.store_deposits` hanya menyimpan titipan **IN** yang dibawa awak dan pemeriksaannya di Terima Uang. USE / REFUND
  tidak dibuat lagi (`applyDeposit` / `refundDeposit` dihapus); baris lama tetap tampil, bisa dicatat atau dibatalkan.
- Titipan yang sudah diperiksa dengan uang diterima > 0 masuk **Perlu dicatat di kasir** sebagai "Isi Deposit di kasir".
  Pemeriksa `logistics-kasir-check` (10 menit) mencentang sendiri bila ada satu "uang masuk" kasir toko itu sesudah diperiksa
  yang nominalnya sama dan berupa Isi Deposit. Satu uang masuk = baris `debt_payments` + `customer_deposit_entries` TOPUP
  oleh orang dan jam transaksi DB yang sama (Isi Deposit melunasi nota terbuka cabang itu dulu). Isi Deposit = ada TOPUP
  atau pelunasan bercatatan bawaan "Dari isi deposit". Pelunasan biasa bernominal sama / Isi Deposit bernominal lain =
  tanda Cocokkan. `recorded_kasir_key` = `DEPIN:<pelanggan>:<pencatat>:<jam>`. Tombol Sudah dicatat tetap ada.
- Saldo di halaman Titipan Toko dibaca dari view `logistics.pos_customer_deposits` (migrasi logistics 0023), per cabang.
- Ikut Tahap 3b di halaman yang sama (tanpa tabel salinan): **Uang toko belum masuk kasir** (pemeriksaan Terima Uang 60
  hari terakhir berstatus POS Belum / Baru sebagian) dan **Batal kirim: batalkan nota di kasir** (surat jalan truk CANCELLED
  dengan kejadian DROPPED terakhir, atau tujuan antar sendiri berkeputusan DROP tanpa tujuan sesudahnya, nota kasir belum
  VOIDED). Jalan keluar Batal kirim: "Tidak perlu dibatalkan" beralasan → `logistics.drop_kasir_keeps` (unik per kejadian;
  Batal kirim baru sesudah dibuka lagi muncul lagi). Kartu Beranda untuk Batal kirim; uang toko memakai kartu Terima Uang.
- Migrasi logistics 0023: tabel `drop_kasir_keeps`, cek `store_deposits_recorded` membolehkan IN, view `pos_customer_deposits`,
  view `pos_debt_payments` ditambah kolom `created_by`, `note` di akhir.
- Uji owner (staging, butuh trip uji dengan Lunas + titip): (1) periksa titipan di Terima Uang → muncul di Perlu dicatat di
  kasir; (2) Isi Deposit nominal sama di BO › Pelanggan → ≤ 10 menit dicentang otomatis, saldo tampil di Titipan Toko;
  (3) putuskan Batal kirim satu surat jalan → muncul "Batalkan nota di kasir" → batalkan nota di BO (hilang) atau Tidak perlu
  dibatalkan (alasan); (4) uang trip diperiksa tapi belum dilunasi di BO → muncul di "Uang toko belum masuk kasir".
