<!-- markdownlint-disable MD013 -->

# Laporan Piutang per pelanggan + layar kerja pelunasan (Tahap 2 temuan piutang)

- Tanggal: 2026-12-04
- Branch: `feat/piutang-per-pelanggan` (dari `origin/main`)
- Migrasi: **tidak ada**
- Domain: reports/customers (backoffice)

## Latar

Owner (4 Des) menemukan tiga kebutuhan pelunasan piutang pelanggan: membayar sebagian
(cicil/gantung), memutihkan sisa kecil, dan menyimpan lebih bayar sebagai deposit. Semua
diputuskan berada di **Laporan Piutang** (tanpa menu baru). Urutan tahap yang disetujui:

1. PG-4 barter di verifikasi non-tunai (terpisah, sudah staging).
2. **Laporan Piutang per pelanggan + layar kerja (dokumen ini).**
3. Putihkan sisa jadi beban (Owner/GM, batas = sisa nota) — migrasi + Finance.
4. Deposit pelanggan per cabang (lebih bayar, isi deposit murni, potong otomatis).
5. Pengembalian deposit.
6. Panduan Pendapatan & Pengeluaran bergambar.

## Keputusan owner (4 Des)

| No | Keputusan |
|---|---|
| 1 | Daftar Laporan Piutang = **1 baris per pelanggan per cabang**. |
| 2 | Tampilan lama per nota **tetap ada** sebagai tombol "Per nota" (bawaannya per pelanggan). Filter tanggal transaksi hanya di tampilan per nota. |
| 3 | Kolom Deposit & Akumulasi Diputihkan **belum** ditampilkan; ditambah di Tahap 3/4. |
| 4 | Klik baris pelanggan → layar kerja. Saat dibuka **tidak ada nota tercentang**; karyawan memilih sendiri. |
| 5 | Uang yang diterima dibagi ke nota tercentang mulai dari yang **paling lama**. |
| 6 | Bila uang < total nota tercentang → **jendela wajib pilih** yang menyebut sisa yang tetap menjadi piutang ("menggantung"). Tahap 3 menambah pilihan Putihkan di jendela ini. |
| 7 | Bila uang > total nota tercentang → ditolak (deposit baru ada di Tahap 4). |

## Desain

### Daftar per pelanggan (`/reports/receivables`)

Data server tetap satu baris per nota (query lama, tidak berubah). Klien mengelompokkan per
`(customerId, branchId)`; hutang lama tanpa cabang menjadi kelompok "Tanpa Cabang".

Kolom: Pelanggan (nama + kode), Cabang, Nota belum lunas (jumlah), Nota tertua (tanggal),
Lewat jatuh tempo (rupiah, merah bila > 0), Total sisa piutang, tombol **Buka**.
Saringan: cari nama/kode pelanggan atau no. nota, cabang (Owner/GM), "Ada yang lewat jatuh tempo".
Kartu ringkasan mengikuti hasil saringan; kartu ketiga menjadi "Jumlah pelanggan".

### Layar kerja (`/reports/receivables/customer/[customerId]?branch=<id|NONE>`)

- User non-Owner/GM dikunci ke cabangnya di server (parameter `branch` diabaikan).
- Kotak bayar **di atas** (aturan owner: aksi penting tidak di bawah): Uang diterima, Metode,
  Foto bukti (non-tunai), Keterangan, tombol "Isi = total dicentang", ringkasan pembagian
  (nota mana lunas, nota mana tersisa berapa), tombol **Simpan Pembayaran**.
- Di bawahnya tabel nota belum lunas dengan kotak centang (awal kosong) + "centang semua".
  No. nota bisa diklik untuk melihat isi nota (modal detail transaksi yang sudah ada).
- Pratinjau pembagian memakai fungsi murni yang sama dengan server (`alokasiPembayaranHutang`),
  jadi angka di layar = angka yang disimpan.
- Sesudah simpan: data dimuat ulang; bila semua lunas tampil pesan + tautan kembali.

### API

`POST /api/bo/customers/:id/debts/pay-bulk` mendapat isian opsional `debtIds: number[]`.

- Tanpa `debtIds`: perilaku lama persis (FIFO semua hutang aktif pelanggan; dipakai tombol
  "Bayar Semua Hutang" di detail pelanggan).
- Dengan `debtIds`: hanya nota itu yang dibayar (FIFO di antaranya). Semua id harus milik
  pelanggan itu dan masih aktif — bila ada yang sudah lunas/batal/berubah → 409 "muat ulang".
  User non-Owner/GM hanya boleh nota cabangnya sendiri (403). Nominal > total sisa nota
  terpilih → 400. Pemeriksaan diulang di dalam transaksi dengan `FOR UPDATE`.
- Pencatatan uang tidak berubah: satu baris `debt_payments` per nota, menempel ke shift cabang
  nota seperti sebelumnya.

Fungsi murni baru `pickSelectedDebts` di `lib/debt-payment-alloc.ts` (+ uji unit).

## Yang tidak berubah

Kasir POS menu Piutang, detail pelanggan "Bayar Semua Hutang", pembayaran satu nota
(`.../debts/:debtId/pay`), Riwayat Pelunasan, angka lencana menu (jumlah nota).

## Risiko & pembatalan

Menyentuh uang piutang (risiko tinggi) tetapi tanpa migrasi; jalur lama tetap. Pembatalan:
revert commit fitur. Pembayaran yang salah dibatalkan lewat tombol batal pembayaran yang sudah
ada (void per `debt_payments`).

## Uji

- Unit: `pickSelectedDebts` + `groupReceivablesByCustomer` (id asing, id ganda, nota lunas, urutan).
- Integrasi pay-bulk dengan `debtIds` (bila DB uji tersedia).
- Uji layar oleh owner di staging: bayar pas, bayar kurang (jendela wajib), bayar lebih (ditolak),
  user cabang tidak bisa membuka cabang lain.
