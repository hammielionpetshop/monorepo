# Perbaikan Logistik Tahap 7 — jalan keluar driver (P10)

Permintaan owner 9 Des 2026 sesudah uji alur driver: sistem Logistik masih uji coba, driver/kenek tidak boleh menunggu
(kamera gagal, GPS gagal, sistem error). Branch `feat/hris-logistik-jalan-keluar`, bertumpuk di atas
`feat/hris-logistik-ritase-rupiah` (izin owner, tercatat di papan klaim). Migrasi logistics 0028.

## Data

- `logistics.config`: `trial_until` (tanggal WIB, termasuk), `trial_reason`, `trial_by_account_id`, `trial_at`.
  Kosong / lewat tanggal = mode uji coba mati. Paling lama 60 hari dari hari diatur.
- `logistics.way_outs` (tidak bisa dihapus): `kind` GALLERY / NO_GPS / OFFLINE, trip, awak, langkah, pesan yang dilihat
  awak, catatan awak (5–500 huruf), tanda Sudah dicek (siapa, kapan, catatan).

## Aturan

| Masalah di HP awak | Mode uji coba MATI | Mode uji coba MENYALA |
|---|---|---|
| Kamera tidak bisa dibuka | pesan salah + Lanjut tanpa sistem | + tombol **Pilih foto dari galeri** (diperkecil seperti foto kamera; tercatat GALLERY) |
| Sampai Garasi: GPS mati / di luar titik / titik garasi belum diatur | ditolak seperti biasa (kantor: Tutup atas nama driver) | kotak **Alasan** + **Sampai Garasi dengan alasan**; trip selesai bertanda `fence_off`, tercatat NO_GPS |
| Simpan gagal (penolakan apa pun / sistem error) | **Lanjut tanpa sistem**: tulis apa yang terjadi → tercatat OFFLINE, notifikasi ke Kepala Gudang, kembali ke Trip Saya | sama |
| Mencatat pun gagal (sistem mati) | petunjuk: WA ke Kepala Gudang (nomor trip, langkah, kejadian), foto pakai kamera HP, lanjut kerja | sama |

- Pilihan Claude (disebut ke owner): foto galeri HANYA saat mode uji coba, karena aturan lama "kamera langsung, bukan galeri"
  (KEH-97/LOG-100) adalah keputusan owner untuk mencegah foto lama dipakai ulang.
- "Lanjut tanpa sistem" tidak menandai langkah selesai di sistem; kantor membetulkan datanya (mis. Tutup atas nama driver,
  Lepas kunjungan) lalu menekan Sudah dicek.
- Tarif belum diisi saat Berangkat TIDAK dibuka (sudah dicek kantor saat Siap Kirim; upah tanpa tarif berisiko di gaji).
- Antar Sendiri dan layar toko tidak ikut (bukan trip truk); kamera di sana tetap kamera langsung.

## Layar

- Trip Saya: pengumuman kuning selama mode uji coba; tombol Lanjut tanpa sistem di bawah tiap pesan salah langkah
  (Berangkat, Kunjungan, Terkirim, Lapor masalah, Titik toko, Belanja, Ambil barang, Jemput retur, Menuju Garasi,
  Sampai Garasi, Laporan Pulang).
- Logistik › Mobil › Pengaturan (Mobil & Rute) + halaman baru `/logistics/way-outs` **Jalan keluar driver**: kartu Mode uji
  coba (Nyalakan / Ubah tanggal akhir / Matikan sekarang — Pemilik/GM), daftar Belum dicek / Sudah dicek, tombol Sudah dicek
  (pemegang `logistics.trip.manage`). Dashboard Logistik › Pengiriman: baris "Jalan keluar driver belum dicek".
- Halaman baru belum dimasukkan ke menu hub (`lib/menu-hubs.ts` di luar klaim); dibuka dari Dashboard, Mobil & Rute, notifikasi.

Panduan (owner 10 Des: "ya buatkan panduan"): tombol 📖 Buku Panduan di Trip Saya, Mobil & Rute, dan Jalan keluar driver (registry `modules/guides/rules/settings-guides.ts`, pola HRIS: 5 halaman Untuk apa / Perumpamaan / Contoh / Langkah / Hati-hati; pola HRIS tanpa gambar layar tiruan). Uji owner: baca Panduan di ketiga halaman.

## Uji owner (staging, sesudah tahap 4–7 digabung)

1. Login GM (fauzan) › Logistik › Mobil › Pengaturan › kartu **Mode uji coba Logistik** › Nyalakan, tanggal ±7 hari lagi,
   alasan → kartu jadi kuning "Menyala sampai …".
2. Login ujidriver di HP › Trip Saya → ada pengumuman kuning mode uji coba.
3. Di HP, tolak izin kamera untuk situs HRIS › buka langkah berfoto (mis. Berangkat) → muncul "Kamera tidak bisa dibuka" +
   **Pilih foto dari galeri** → pilih foto → pratinjau muncul → simpan.
4. Matikan lokasi HP › Menuju Garasi › Sampai Garasi → ditolak, muncul kotak Alasan → tulis alasan › **Sampai Garasi dengan
   alasan** → trip Selesai.
5. Di langkah mana pun yang ditolak, tekan **Tidak bisa lanjut? Lanjut tanpa sistem** › tulis kejadian › Catat dan lanjut →
   "Tercatat untuk kantor" › Kembali ke Trip Saya.
6. Login GM › Dashboard Logistik → baris "Jalan keluar driver belum dicek" › Buka → ketiga catatan tampil › Sudah dicek.
7. Matikan mode uji coba › ulangi langkah 3 → tombol galeri tidak muncul; langkah 4 → kotak Alasan tidak muncul.

## Tes

Unit `rules/way-outs.test.ts` (3), integrasi `server/trips.integration.test.ts` (tes baru jalan keluar; 8 lolos lokal).
