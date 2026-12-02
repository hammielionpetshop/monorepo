<!-- tayang: 2026-11-29 20:41 -->
### Added

- **Bonus Terukur resmi**: saat rapor **Ditetapkan**, mesin menilai semua aturan Bonus Terukur yang berlaku bagi orang itu dan menyimpan hasilnya (angka bukti dan rincian hari). Bonus yang terpenuhi langsung tercatat di **Buku Bonus** sebagai **Menunggu**, satu baris per aturan per orang per periode — menetapkan ulang tidak membuat baris dobel.
- **Gaji › Persetujuan Bonus › tab Bonus Terukur**: HR memeriksa bonus per aturan (angka bukti, rincian hari, sumber dana) lalu **Sahkan semua di aturan ini** atau sahkan / tolak satu per satu. Bonus bersumber **Dana Disiplin** ditolak seluruhnya bila saldo tersedia tidak cukup. Yang disahkan masuk slip periode itu (atau berikutnya bila slipnya sudah ditutup), dan orangnya diberi tahu.
- **Rapor › Hasil Penilaian Bonus Terukur**: per aturan — berapa orang dinilai, terpenuhi, bonus lahir, jumlah rupiah, dan status di Buku Bonus; buka untuk rincian orang dan hari.
- **Kinerja Saya** dan **Rapor Seseorang** sesudah rapor ditetapkan menampilkan **Bonus Terukur — ditetapkan** beserta statusnya (Menunggu pengesahan / Disahkan / Masuk slip). Hitungan **berturut-turut** kini memakai hasil resmi periode-periode sebelumnya.

### Changed

- **Catatan Koreksi** rapor ikut menilai ulang Bonus Terukur periode itu: bonus yang belum disahkan diganti (Ditolak + baris baru), yang sudah disahkan dibatalkan, dan yang sudah masuk slip tertutup disusul (bonus susulan) atau dikoreksi minus di slip berikutnya. Periode sesudahnya tidak dinilai ulang otomatis.
