### Added

- Setoran › tab Uang Driver: kotak **Ringkasan uang driver** menunjukkan total uang driver yang sudah diterima pada periode Filter, ke mana uangnya (tunai ke Finance, diserahkan ke kasir cabang, transfer), dan berapa yang **otomatis melunasi utang antar cabang** beserta setoran bebasnya. Ada juga rincian per driver dan per cabang.
- Daftar Sudah diterima punya kolom **Pelunasan otomatis utang antar cabang**: tiap nomor UD menunjukkan tagihan internal mana yang dibayar (cabang → pemasok, nomor IBT, jumlah). Pelunasan yang dibatalkan tampil dicoret (dibalik).

### Changed

- Hutang Piutang Internal: pelunasan otomatis yang berasal dari Uang Driver tercatat sebagai **SETORAN DRIVER** (pembatalannya BATAL SETORAN DRIVER) di Riwayat pembayaran, supaya bisa dibedakan dari setoran shift kasir.
- Panduan tab Uang Driver ikut diperbarui: langkah Ringkasan, Rincian per driver/cabang, dan kolom Pelunasan otomatis.
