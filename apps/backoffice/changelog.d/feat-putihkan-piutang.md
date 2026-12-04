### Added
- **Putihkan sisa piutang (khusus Owner/GM).** Di layar Pelunasan Piutang pelanggan (Laporan Piutang › Buka), sisa nota yang tidak akan ditagih lagi bisa diputihkan jadi beban, dengan alasan wajib:
  - pilihan **"Simpan & putihkan sisanya"** di jendela "uang kurang" — uang dicatat sebagai pembayaran, sisa nota yang dicentang diputihkan;
  - tombol **"Putihkan nota dicentang"** tanpa uang masuk (mis. pelanggan pindah).
  - Nota yang diputihkan tertutup (tidak muncul lagi sebagai piutang, tidak ditagih kasir/driver).
- **Riwayat Pemutihan + Batalkan.** Layar pelunasan menampilkan riwayat pemutihan pelanggan di cabang itu; Owner/GM bisa membatalkan pemutihan dengan alasan, dan sisanya kembali menjadi piutang.
- **Kolom "Akumulasi Diputihkan"** di Laporan Piutang per pelanggan. Pelanggan yang semua notanya sudah diputihkan tetap bisa ditemukan lewat kotak Cari.
- **Web Finance › Laba Rugi: baris beban "Piutang diputihkan"** per cabang, menurut tanggal pemutihan. Pembatalan pemutihan mengurangi beban di bulan pembatalannya.

### Changed
- Retur barang atas nota yang sisanya sudah diputihkan memotong bagian yang diputihkan lebih dulu (beban berkurang); uang tunai hanya dikembalikan sebesar yang benar-benar pernah dibayar pelanggan. Membatalkan retur itu mengembalikan pemutihannya.
- Nota yang sisanya sudah diputihkan tidak bisa dibatalkan (void) atau dikoreksi sebelum pemutihannya dibatalkan Owner/GM.
