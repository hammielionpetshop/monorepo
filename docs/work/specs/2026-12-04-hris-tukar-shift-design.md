# HRIS: masuk shift lain dari jadwal, wajib beralasan (tukar shift)

Tanggal: 2026-12-04 · Status: rilis darurat produksi atas perintah owner ("wajib langsung push ke produksi, mengganggu operasional")

## Masalah
Toko Raja punya dua shift (Pagi 08.00–17.00, Siang 12.00–21.00) dengan giliran mingguan otomatis. Di lapangan
giliran tidak selalu diikuti. Akibatnya:
- jadwal Siang datang pagi → absen Masuk ditolak ("Absen baru bisa dibuka mulai 10.00");
- jadwal Pagi datang siang → tercatat telat ±4 jam (potongan telat per menit).

## Keputusan owner (4 Des 2026)
Sistem dilonggarkan: orang boleh absen di shift lain dari jadwalnya, **tetapi harus menjelaskan kenapa**.

## Perilaku
- Hanya berlaku di cabang asal yang punya ≥2 shift aktif dan bila orang itu punya shift terjadwal hari itu
  (orang tanpa shift, mis. groomer, tidak berubah; perbantuan ke cabang lain tetap aturan lama KEH-109).
- Layar Absen: tombol Masuk tidak dikunci "terlalu awal" bila ada shift lain di cabang yang sudah buka.
  Menekan Masuk → langkah 1 "Hari ini Anda masuk shift apa?" (jadwal sendiri terpilih bila sudah buka;
  shift yang belum buka abu-abu). Memilih shift lain → alasan wajib (pengaturan `shared.reason_min_length`).
- Kirim: hari kerja memakai shift pilihan (`shift_source = 'SWAP_CHOSEN'`); telat, cepat pulang, jendela
  istirahat dihitung dari shift itu. Batas "paling awal masuk" tetap berlaku untuk shift pilihan.
- Jejak: `hris.audit_events` (entity `attendance_day`, action `shift_swap`, before/after nama shift, reason).
- Pemberitahuan `attendance.shift_swap` ke kepala cabang (hak `attendance.assist.view` BRANCH/DEPARTMENT di
  cabang itu) dan pemegang hak itu bercakupan ALL, berisi alasan.
- Tanpa migrasi (kolom `shift_source` teks bebas).

## Tidak termasuk (bisa menyusul)
- Tampilan khusus "tukar shift" di Rekap/Catatan Hari Kerja (sekarang lewat pemberitahuan + riwayat audit).
- Persetujuan/penolakan alasan oleh kepala cabang.

## Uji
`modules/attendance/server/check-swap.integration.test.ts` (3 tes) + tes absen/klarifikasi lama lulus.
