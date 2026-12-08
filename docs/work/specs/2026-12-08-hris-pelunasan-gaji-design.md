# Pelunasan gaji s.d. tanggal (Penggajian tahap 2) — rancangan

Tanggal: 2026-12-08 · Branch: `feat/hris-pelunasan-gaji` · Migrasi: hris `0092_salary_settlements`

## Keputusan owner (7–8 Des 2026)

- Gaji hari 26 Nov–7 Des dibayar **penuh** pada 8 Des (gaji × hari kalender ÷ hari periode, "sesuai aturan 1 bulan"),
  potongan yang ada dipotong di situ, dikurangi uang mingguan yang sudah dibayar. "Bisa jadi ada lagi" → fitur umum.
- Tidak dibayar manual: nominal dihitung sistem, tercatat Finance, ada slip, gaji bulanan 1 Jan dikurangi.
- Bayar pelunasan = Pemilik/GM saja (hak `payslip.pay`); Finance tidak membayar Gajian Staf.
- Tabel bayar menampilkan status Karyawan/Training dan lama bekerja.

## Rancangan

- **Hitungan** = `computeSlip(orang, periode, now, upTo)` — hitungan yang sama dengan tampilan karyawan "gaji sampai
  hari ini": gaji tetap prorata hari kalender, kehadiran s.d. tanggal, bonus Disahkan, semua potongan periode yang ada,
  uang mingguan & pelunasan sebelumnya sebagai "sudah diterima" (kelompok `w`). Bersih = yang dibayar.
- **Slip bulanan**: `weeklyPaidForSlip` ikut mengembalikan pelunasan aktif periode itu (`settle:<id>`), diambil paling
  dulu dari pendapatan seperti uang mingguan. Karena pelunasan = pendapatan₁ − sudah diterima₁ − potongan₁, gaji
  bulanan = (pendapatan − pendapatan₁) − (diterima − diterima₁) − (potongan − potongan₁): potongan hanya sekali.
  Laba Rugi tidak berubah (pendapatan slip tetap penuh).
- **Uang mingguan**: hari ≤ tanggal pelunasan di periode itu tidak dibayar lagi (`computeFor`), dengan keterangan.
  Catatan "belum dibayar lewat uang mingguan" di slip bulanan melewati hari yang sudah dilunasi.
- **Pagar**: tanggal harus sudah lewat dan bukan tanggal 25; tidak untuk orang berhenti tanpa pemberitahuan; tidak bila
  slip bulanan periode itu pernah ditutup; satu pelunasan aktif per orang+periode+tanggal; pelunasan baru harus sesudah
  tanggal pelunasan terakhir; kunci advisory + kunci baris slip (sejalan dengan Tutup slip).
- **Batal bayar** beralasan, hanya pelunasan aktif terakhir orang itu di periodenya, dan selama slip bulanan belum ditutup.
- **Finance**: `apps/finance/modules/money/sources.ts` baris "Pelunasan gaji — N orang" (ref `sb:<batch>`), hak baca
  `finance_app` di `packages/db-roles/src/roles.sql`.
- **Layar**: `/payroll/settle` (tab Bayar Gaji Gajian Staf), slip `/payroll/settle/slip?id=` (Pemilik/GM atau orangnya),
  Buku Panduan `/payroll/settle`.

## Tidak termasuk

- Pelunasan melewati batas periode (26–25) — pilih tanggal di dalam satu periode.
- Kasbon/Dana Disiplin/Piutang Lain dibahas di tahap penyatuan tab (tahap 3).
