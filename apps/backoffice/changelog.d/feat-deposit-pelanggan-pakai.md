### Added
- **Deposit dipakai otomatis untuk nota Hutang.** Bila pelanggan punya saldo deposit di cabang itu, nota yang dibayar dengan metode **Hutang** langsung dibayar dari deposit lebih dulu; hanya kekurangannya yang jadi piutang. Berlaku juga untuk koreksi nota dan hutang manual di Master Data. Bila pelanggan bayar penuh tunai/non-tunai, deposit tidak tersentuh.
- **Tanda deposit di layar bayar kasir.** Saat pelanggan dipilih dan punya deposit, layar bayar menampilkan "Deposit pelanggan Rp …" beserta perkiraan yang akan terpakai dan sisanya.
- **Struk kasir** mencetak "Dibayar dari deposit" dan "Sisa deposit" (bila masih ada) di bawah Kembalian.
- **Isi Deposit dari kasir.** Menu Piutang kasir kini bernama "Piutang & Deposit Pelanggan": menampilkan saldo deposit, pencarian menemukan semua pelanggan (bukan hanya yang berpiutang), dan uang yang melebihi piutang otomatis masuk deposit. Hanya kasir yang bergabung di shift aktif.

### Changed
- **Retur, pembatalan (void), dan koreksi nota** yang dibayar dari deposit mengembalikan bagian itu ke saldo deposit (bukan uang tunai). Saldo yang kembali langsung melunasi nota terbuka lain pelanggan di cabang itu, sehingga deposit dan piutang tidak pernah ada bersamaan. Membatalkan retur menarik lagi saldo itu sebatas saldo yang masih ada; kekurangannya kembali jadi tagihan.
- Riwayat deposit di layar Pelunasan Piutang menampilkan pemakaian (merah) dan pengembalian deposit; tabel nota menampilkan bagian "+ deposit".
