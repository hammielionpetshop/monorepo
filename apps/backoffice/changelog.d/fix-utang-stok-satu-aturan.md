### Fixed

- **Utang Stok (Oversell) kini dilunasi dengan satu aturan untuk semua barang masuk.** Sebelumnya hanya terima PO, terima kiriman IBT, void, dan Stock Opname yang melunasi utang stok; barang dari retur pelanggan, koreksi nota (jumlah dikurangi), batal Retur Internal, batal Retur Supplier, dan selisih kirim IBT yang kembali ke pengirim masuk utuh ke stok sementara utang lamanya tetap terbuka, sehingga Nilai Stok bisa membengkak saat PO berikutnya datang. Angka stok di layar tidak berubah oleh perbaikan ini.
- **Void, retur pelanggan, dan koreksi nota melunasi utang nota itu sendiri dulu**, baru utang lain yang tertua. Sebelumnya void melunasi utang nota lain yang lebih tua, sehingga nota yang sudah dibatalkan masih tercatat berutang.
- Pembatalan retur yang ditolak karena stok sistem tidak cukup kini menampilkan pesan yang mudah dipahami ("Hitung barangnya di rak, lalu hubungi kantor"), bukan galat teknis.
