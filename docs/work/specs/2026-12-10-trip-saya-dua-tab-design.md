# Trip Saya: tab Berjalan dan Selesai, posisi layar tetap

Permintaan owner 10 Des 2026, sesudah uji Logistik produksi (HRIS 1.29.0). Branch `feat/hris-trip-saya-dua-tab`
dari `origin/main`, tanpa migrasi. Tahap A sebelum "Tujuan berikutnya" (Tahap B, perlu migrasi logistics).

## Masalah

- Trip Saya mengurutkan trip dari yang terlama (`order by trips.id`), jadi trip terbaru ada di bawah.
- Trip Siap Kirim, Berjalan, dan Selesai hari ini tercampur dalam satu daftar; trip selesai hari sebelumnya tidak tampil.
- Tiap langkah (Terkirim, Belanja selesai, dan lain-lain) mengganti seluruh layar; sesudah simpan daftar dimuat ulang
  dan posisi kembali ke paling atas.

## Keputusan

- Dua tab di atas daftar: **Berjalan** dan **Selesai**, dengan jumlah trip.
- Berjalan: trip Siap Kirim (DRAFT + `ready_at`) dan RUNNING (termasuk Menuju Garasi). RUNNING paling atas, lalu terbaru.
- Selesai: trip DONE dan CANCELLED milik awak itu, 30 hari terakhir (`coalesce(trip_date, tanggal batal)`),
  urut jam pulang/batal terbaru, dikelompokkan per tanggal. Kartu ringkas: jam berangkat/pulang, jumlah Terkirim /
  Kirim besok / Gagal, belanja, awak; trip batal menampilkan alasan batal. Usul Claude, belum dijawab owner:
  30 hari dan trip dibatalkan ikut tampil (pertanyaan 5 dan 6 analisa).
- Rincian trip selesai dimuat hanya untuk satu trip yang dibuka (`?tab=done&trip=<id>`), hanya dibaca:
  daftar tujuan + foto, ambil barang, jemput retur, pesan, upah trip (bila ada di data upah minggu ini).
- Tab tersimpan di alamat (`?tab=running|done`) dan di `sessionStorage` HP (pola POS/Back Office). Tanpa alamat:
  Berjalan bila ada trip berjalan/siap kirim, selain itu tab terakhir yang dipilih.
- Posisi layar: saat langkah dimulai posisi gulir disimpan dan layar langkah dibuka dari atas; sesudah langkah
  selesai/batal posisi dikembalikan. Pindah tab dan buka rincian memakai `router.replace(..., { scroll: false })`.
- Laporan Pulang yang menunggu tetap tampil di atas tab.

## Berkas

- `apps/hris/modules/logistics/server/screens.ts` — `myTripsScreen(actor, openTripId)`: `trips` (Berjalan),
  `history` (`MyTripHistoryCard`), `openTrip`, `historyDays`; tajuk "Pulang tercatat" memakai trip selesai terbaru.
- `apps/hris/modules/logistics/ui/my-trips-screen.tsx` — tab, `DoneTrips`, simpan/pulihkan posisi gulir.
- `apps/hris/app/(app)/my-trips/page.tsx` — baca `tab` dan `trip` dari alamat.
- Panduan `/my-trips` di `apps/hris/modules/guides/rules/settings-guides.ts` — langkah "Baru (10 Des 2026)".
- `apps/hris/lib/new-features.ts` — `fitur/trip-saya-tab-selesai` (tanggal tayang staging; diganti saat rilis).

## Uji owner (staging, akun ujidriver)

1. Buka HRIS › Saya › Trip Saya. Dua tab tampil di bawah kotak Hari ini; trip Siap Kirim/Berjalan ada di Berjalan.
2. Selesaikan satu trip sampai Sampai Garasi: trip pindah ke tab Selesai, paling atas, di bawah tanggal hari ini.
3. Di tab Selesai tekan Lihat rincian: daftar toko, foto, dan upah tampil tanpa tombol ubah; Tutup rincian menutupnya.
4. Gulir ke toko di bawah, tekan Terkirim lalu selesaikan langkahnya: layar kembali ke toko tadi, tidak ke atas.
5. Pilih tab Selesai, buka menu lain, kembali ke Trip Saya (tanpa trip berjalan): tab Selesai tetap terpilih.
6. Baca Panduan Trip Saya: ada langkah "Baru (10 Des 2026)" tentang dua tab.
