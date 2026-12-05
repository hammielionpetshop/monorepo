### Added
- **Kembalikan Deposit (Owner/GM).** Di layar Pelunasan Piutang, kotak Saldo Deposit kini punya tombol **Kembalikan Deposit**: isi nominal (boleh sebagian, paling banyak sebesar saldo cabang itu), pilih dikembalikan **tunai** (mengurangi uang laci shift yang berjalan) atau **transfer/non-tunai** (dengan foto bukti opsional), dan alasan wajib. Riwayat deposit menampilkan baris "Dikembalikan ke pelanggan".
- **Batalkan pengembalian deposit** (Owner/GM, beralasan) bila uangnya ternyata tidak jadi dikembalikan atau salah catat. Saldo bertambah lagi dan langsung melunasi nota piutang terbuka pelanggan di cabang itu bila ada.

### Changed
- Uang pengembalian deposit ikut dihitung di laci kasir (baris "Kembali deposit" bernilai minus di rincian pelunasan shift, struk settlement, dan Riwayat Shift), perkiraan kas dashboard, verifikasi non-tunai, dan Finance (Setoran bebas vs laba: "Pengembalian deposit pelanggan").
