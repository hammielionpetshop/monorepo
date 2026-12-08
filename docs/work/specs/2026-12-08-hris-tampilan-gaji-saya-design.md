# Tampilan Gaji Saya — Opsi A + C (HRIS)

Tanggal: 2026-12-08 · Branch: `feat/hris-tampilan-gaji-saya` · Tanpa migrasi.

## Latar

Owner ingin karyawan bergaji 2 jenis (uang mingguan tiap Selasa + gaji bulanan tanggal 1) melihat **gaji sebulan total**
dan **uang mingguan dengan pengalinya**. Owner memilih artboard "★ Opsi A + C" dari kanvas desain (privat).

## Keputusan owner (8 Des 2026)

1. Ringkasan Pendapatan Saya dibuat seperti Opsi A + C: kotak "Gaji utama Anda" → "Yang Anda terima bulan ini" (gaji utama
   + bonus − potongan = diterima dalam sebulan, dibagi ① uang mingguan dan ② gaji bulanan) → "Kapan uangnya diterima"
   (tiap Selasa + gaji bulanan tanggal 1, "Jumlah sebulan" = diterima dalam sebulan) → catatan ±.
2. "± hari" minggu yang belum lewat **dihitung dari jadwal**: hari di minggu itu dikurangi libur terpilih, hari tutup cabang,
   izin/sakit/cuti berlaku. Bila jatah libur belum dipilih semua, tampil kalimat bahwa perkiraan bisa kelebihan.
3. Slip Uang Mingguan versi baru **dikerjakan sekalian**: rumus "N hari hadir × tarif", kotak tanggal (dicoret = tidak hadir),
   dan — hanya di slip milik sendiri — "Hubungan dengan gaji sebulan" (gaji utama, uang mingguan sejauh ini, tanggal sisa dibayar).
4. Rahasia: batas telat tidak ditampilkan; potongan telat cukup jumlahnya (sudah begitu di baris potongan per kelompok).

## Hitungan

- "Diterima dalam sebulan" = pendapatan − potongan dari slip bulanan **penuh** (seperti layar kantor), bukan versi "s.d. hari ini".
- Gaji bulanan = diterima dalam sebulan − semua uang mingguan periode itu (sudah dibayar, belum dibayar, dan perkiraan) − pelunasan gaji.
- Minggu yang terbelah tanggal 25/26 hanya dihitung bagian periode ini.
- Orang tanpa tarif uang mingguan tetap melihat tampilan lama.

## Berkas

- `apps/hris/modules/payroll/rules/my-pay-plan.ts` (+ tes): penyusun jadwal murni.
- `apps/hris/modules/payroll/server/my-pay.ts` (`monthPlan`), `server/weekly-pay.ts` (baris minggu membawa tanggal Hadir + tarif; slip: kotak tanggal, rumus, hubungan gaji sebulan).
- `apps/hris/modules/attendance/server/days-off.ts` (`plannedWorkDays`, diekspor lewat `modules/attendance/index.ts`).
- UI: `ui/my-pay-screen.tsx` (`PlanSummary`), `ui/weekly-pay-slip.tsx`. Panduan `/earnings` diperbarui. Tanda Baru `fitur/gaji-saya-sebulan`.
