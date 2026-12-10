# Perbaikan Logistik Tahap 6 — ritase + Rupiah di Trip Saya dan Gaji Saya (P8)

Permintaan owner 9 Des 2026 sesudah uji alur driver: driver/kenek melihat ritase dan Rupiah upahnya per trip dan total
minggu, tanpa harus membuka slip. Branch `feat/hris-logistik-ritase-rupiah`, bertumpuk di atas
`feat/hris-logistik-pesan-trip` (izin owner, tercatat di papan klaim). Tanpa migrasi.

## Sumber angka

Satu sumber: Buku Upah (`payroll.trip_wage_values`), yang juga dipakai slip mingguan. Trip Saya tidak menghitung sendiri.
- `payroll/server/my-trip-wages.ts` `myTripWages(actor)`: minggu upah berjalan (hari awal dari `payroll.weekly_start_day`),
  baris ritase sendiri yang tidak batal; Rupiah dari Buku Upah. Ritase yang belum dinilai = "Sedang dihitung"; status
  UNRATED = "Belum bertarif". Tautan slip hanya bila slip mingguan minggu itu sudah ada.
- Halaman `my-trips/page.tsx` menyusun data Logistik + Gaji (modul Logistik tetap tidak mengimpor modul Gaji; bentuk data
  ditulis di `logistics/ui/my-trip-wages.tsx`).

## Tampilan

- Trip Saya, kotak atas: "Upah minggu ini (Kamis 4 Des – Rabu 10 Des)", "3 ritase, 1 belanja = Rp…", tanda belum
  bertarif/sedang dihitung, "Lihat rincian per trip" (tanggal, nomor trip, jenis + peran + rute, Rupiah), tautan slip.
  Dulu: "Minggu ini (mulai Jumat …): N ritase, N belanja" — kata "Jumat" tertulis mati meski pengaturan berbeda (dibetulkan).
- Kartu trip: "Upah Anda di trip ini" sesudah Selesai; sebelumnya "dihitung sesudah Sampai Garasi".
- Gaji Saya › tab Upah: ringkasan ritase/belanja + nomor trip di tiap baris upah ritase + keterangan Rp0/belum bertarif
  (dulu keterangan ini hilang di tab Upah). Tulisan lama "akan tampil setelah fitur gaji driver tersedia" diganti.

Panduan: Trip Saya dan Gaji Saya belum punya tombol Panduan (ditawarkan ke owner).

## Uji owner (staging, sesudah tahap 4–7 digabung)

1. Login `ujidriver` → Logistik › Trip Saya. Kotak atas menulis minggu upah sesuai pengaturan (Penggajian › Pengaturan ›
   Hari awal minggu upah), bukan selalu Jumat.
2. Selesaikan satu trip (Sampai Garasi). Tunggu ±1 menit, muat ulang: kartu trip menampilkan "Upah Anda di trip ini: Ritase
   Driver · rute  RpX"; kotak atas bertambah 1 ritase dan totalnya naik RpX. Cocokkan X dengan Tarif Ritase.
3. Pasangan mobil + rute tanpa tarif (mis. L300 → Cirebon): baris bertanda "Belum bertarif".
4. Buka "Buka slip minggu ini di Gaji Saya" → tab Upah: ringkasan "N ritase … = Rp…" sama dengan Trip Saya, tiap baris
   menyebut "Trip TRP-…".
