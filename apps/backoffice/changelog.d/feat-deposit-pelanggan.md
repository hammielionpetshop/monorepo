### Added
- **Deposit Pelanggan (uang titipan per cabang).** Di layar Pelunasan Piutang pelanggan (Laporan Piutang › Buka) ada kotak **Saldo Deposit** dan tombol **"Isi Deposit"**. Uang yang diterima melunasi nota piutang pelanggan di cabang itu lebih dulu (nota tertua), sisanya masuk deposit. Keterangan tidak wajib.
- **Uang lebih jadi deposit.** Bila uang diterima lebih besar dari nota yang dicentang, muncul jendela konfirmasi: nota dicentang lunas, kelebihannya melunasi nota lain yang belum dicentang (tertua dulu), lalu sisanya masuk deposit.
- **Riwayat Deposit + Batalkan.** Layar pelunasan menampilkan riwayat isi deposit; Owner/GM bisa membatalkan isi deposit dengan alasan selama saldonya belum terpakai.
- **Kolom "Deposit"** di Laporan Piutang per pelanggan. Pelanggan yang punya deposit tetap muncul di daftar walau tidak punya piutang.

### Changed
- Uang Isi Deposit dihitung seperti pelunasan piutang: tunai masuk hitungan laci shift (tutup shift, struk settlement "Isi deposit", Riwayat Shift, selisih kasir, perkiraan kas di Dashboard), non-tunai masuk angka sistem Verifikasi Non-Tunai, dan web Finance (Setoran bebas vs laba, Dana belum cair).
