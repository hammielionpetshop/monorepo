# HRIS: alasan telat saat absen + foto absen diperbesar

Keputusan owner 2026-12-03. Tanpa migrasi.

## Latar

- Telat di atas toleransi dipotong per menit, tetapi sebelumnya hanya telat di atas ambang
  "Telat yang wajib dijelaskan" yang masuk Perlu Dijelaskan, dan baru keesokan harinya.
- Owner: setiap telat di atas toleransi wajib dijelaskan, sebaiknya hari itu juga. Ambang diubah owner
  lewat Pengaturan (sama dengan toleransi; perubahan menguntungkan, berlaku besok) — tanpa kode.

## Keputusan

1. Sesudah absen Masuk telat yang wajib dijelaskan, layar Absen menampilkan kotak "Ada kendala?":
   alasan wajib, foto bukti **tidak wajib** dan boleh dari galeri (dengan keterangan contoh ban bocor).
   Absen tidak tertahan. Tombol "Tidak ada alasan" hanya menyembunyikan kotak di perangkat itu untuk hari itu.
2. Kirim = pengajuan `clarification` biasa (Mesin Pengajuan) dengan `fields.lateToday = true`.
   Kejadian `LATE` hari ini dibuat di dalam transaksi pengajuan (`save`), jadi tidak ada kejadian yatim
   bila pengiriman gagal; yang tidak mengisi tetap dilahirkan mesin harian besok dengan pemberitahuan biasa
   (indeks unik orang+tanggal+jenis mencegah dobel). Telat dihitung dengan `detectEvents` yang sama.
3. Disetujui → kejadian EXPLAINED → potongan telat hari itu ditiadakan (jalur gaji yang sudah ada).
   Ditolak → kejadian kembali terbuka; kotak muncul lagi dengan alasan penolakan.
4. Foto Absen Hari Ini: klik foto → tampil besar dengan keterangan; ‹ › / panah pindah foto;
   tutup lewat ×, klik di luar, atau Esc. Tetap tanpa unduh/klik kanan.

## Tes

`clarification.integration.test.ts`: kejadian hari ini lahir saat dikirim, tidak dobel, orang tanpa telat
ditolak, disetujui → `lateExplained` memuat tanggal itu. UI diuji owner di staging.
