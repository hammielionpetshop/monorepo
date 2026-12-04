### Changed

- Toko 2 laci: pelunasan piutang dan penjualan grosir (Bulk Sale) dari Backoffice masuk ke laci sesuai pengaturan **Uang dari Backoffice masuk laci** (Pengaturan › Cabang › Laci Kasir). Bila laci itu belum dibuka kasir, Backoffice membuka shift sendiri di laci itu. Dua laci terbuka bersamaan tidak lagi membuat pelunasan/Bulk Sale gagal dengan pesan "lebih dari satu shift aktif".
- Setoran tunai (Setor Tunai di kasir dan Terima Setoran di Backoffice): satu setoran hanya untuk satu laci. Toko 2 laci memilih laci dulu; uang tercatat keluar dari laci itu.
- Riwayat Shift menampilkan nama laci di kolom Cabang, di detail shift, dan di struk settlement yang dicetak ulang; shift estafet dikelompokkan per laci.
- Dashboard menampilkan status shift per laci untuk toko 2 laci, dan "Kas di tangan" menjumlah semua laci yang masih terbuka. Ringkasan Kepala Toko menampilkan shift Buka bila salah satu laci masih terbuka.
- Toko dengan 1 laci tidak mengalami perubahan.

### Fixed

- Halaman Piutang di kasir memeriksa shift laci kasir yang login (sebelumnya bisa menganggap tidak ada shift saat dua laci terbuka).
