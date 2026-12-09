### Added
- **Cocokkan Hutang Supplier dengan rekap dari supplier.** Di layar kerja Hutang Supplier (satu supplier × satu cabang), Owner/GM bisa mengisi tanggal rekap dan sisa hutang menurut supplier; sistem menghitung sisa hutang pada tanggal itu dan menampilkan selisihnya. Hasil disimpan sebagai **Cocok** atau **Selisih Rp …** (catatan wajib bila selisih), lengkap dengan riwayat dan tombol **Batalkan** beralasan.
  - Tidak wajib: centang nota yang ada di rekap supplier, dan isi No. Faktur supplier yang masih kosong (tersimpan ke PO; yang sudah ada tidak ditimpa).
  - Daftar Hutang Supplier menampilkan tanda Cocok / Selisih / Belum dicocokkan per cabang.
  - Fitur ini tidak mengubah hutang maupun pembayaran. Saklar **Matikan/Nyalakan** (Owner/GM) menyembunyikan fitur tanpa menghapus catatan.
  - Panduan Hutang Supplier (daftar & layar kerja) ikut diperbarui.
  - Hak baru `payable.reconcile` (Owner, GM) — perlu keluar lalu masuk lagi sesudah rilis agar tombol muncul.
