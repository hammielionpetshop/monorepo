# Finance mulai Desember — geser tanggal mulai saldo & Laba Rugi

Status: tayang staging — menunggu uji owner. Branch `feat/finance-start-december`, migrasi petshop `0080`.

## Keputusan owner (2026-12-04)

- Data uang November **tidak valid** (catatan manual "Pemasukan lain" dobel dengan setoran, non-tunai belum
  diverifikasi, bayar supplier salah "Dibayar dari"). Finance mulai jalan dari Desember.
- Tim Finance menghitung uang fisik semua kas tunai & membaca saldo semua rekening pada **4 Des 2026 jam 17.00 WIB**.
  Hasilnya menjadi **saldo awal per awal hari 5 Des 2026**.
- Aturan potong: uang masuk/keluar sebelum jam 17.00 tanggal 4 Des dicatat bertanggal ≤ 4 Des; sesudahnya bertanggal
  ≥ 5 Des. Uang yang masuk rekening sesudah 17.00 dari transaksi bertanggal ≤ 4 Des (QRIS/EDC cair, transfer pelunasan
  piutang yang dicatat kasir 4 Des) **ditambahkan ke saldo awal**, karena non-tunai dicatat per tanggal shift.

## Perubahan

| Tempat | Dulu | Sekarang |
|---|---|---|
| `apps/finance/modules/money` `START_DATE` (Saldo, Mutasi, Arus Uang, Hitung Kas, Belum masuk saldo) | 2026-11-01 | 2026-12-05 |
| `apps/finance/modules/profit-loss` `FIRST_MONTH` (Laba Rugi, Setoran vs Laba, Tutup Bulan) | 2026-11 | 2026-12 |
| `apps/finance/modules/pending-funds` `NONCASH_START` (cermin `deposit_settings.startDate`) | 2026-11-08 | 2026-12-01 |
| BO `OPENING_BALANCE_DATE` (Pengaturan › Tempat Uang › Saldo awal) | 2026-11-01 | 2026-12-05 |
| BO `CASH_COUNT_START` (Keuangan › Hitung Kas) | 2026-11-01 | 2026-12-05 |
| DB `money_place_opening_balances.as_of` (default + CHECK) | = 2026-11-01 | = 2026-12-05 (migrasi 0080) |
| DB `month_closings` (CHECK + trigger urutan) | mulai 2026-11 | mulai 2026-12 (migrasi 0080) |

Tidak diubah, sengaja:

- `AUTO_SETTLEMENT_START` / `LEGACY_DEPOSIT_FROM` (2026-11-01) — urusan utang antar cabang & setoran tunai shift lama,
  bukan saldo. Halaman Utang Antar Cabang di Finance tetap bisa dibuka sejak November.
- `ASSET_START_DATE` (2026-11-01) — aset yang dibeli November tetap boleh dicatat; uang belinya bertanggal November
  sehingga tidak ikut saldo, penyusutannya tetap jalan mulai Desember di Laba Rugi.
- Arus Uang bulan Desember mulai dari saldo awal 5 Des (bukan 1 Des); `flowReport` sudah menangani awal di tengah bulan.

Migrasi 0080 memakai `NOT VALID` supaya baris lama (mis. sisa tes di DB lokal) tidak menggagalkan migrasi; di produksi
dan staging kedua tabel masih kosong (diperiksa 2026-12-04). **Urutan rilis:** 0080 hanya boleh masuk `main` sesudah
atau bersama migrasi 0078 (`feat/shift-late-expense`) dan 0079 (`feat/multi-laci-pengaturan`) — migrator menolak
menjalankan migrasi bertanggal lebih tua dari yang terakhir diterapkan.

## Langkah data (owner/Finance, bukan kode)

1. Sesudah tayang produksi: BO › Setoran › Pengaturan, **Mulai Setoran** ubah ke **2026-12-01** (non-tunai November
   tidak lagi diantrekan; tunai shift sejak 1 Nov tetap muncul karena aturan shift lama).
2. Isi Saldo awal 5 Des 2026 semua Tunai/Rekening di Pengaturan › Tempat Uang (hasil hitung 17.00 + tambahan di atas).
3. Catatan uang sesudah 17.00 tanggal 4 Des dicatat bertanggal 5 Des.

## Uji owner (staging)

1. Pengaturan › Tempat Uang: kolom "Saldo awal 5 Des 2026"; isi satu rekening → tersimpan.
2. Web Finance › Saldo: kalimat "dihitung sejak saldo awal 5 Desember 2026"; tanggal tidak bisa dipilih sebelum 5 Des.
3. Web Finance › Laba Rugi / Setoran vs Laba / Tutup Bulan: pilihan bulan mulai Desember 2026 (November hilang).
4. Web Finance › Arus Uang: bulan Desember tampil, saldo awal = saldo awal 5 Des.
5. Keuangan › Hitung Kas: tanggal hitung paling awal 5 Des.
