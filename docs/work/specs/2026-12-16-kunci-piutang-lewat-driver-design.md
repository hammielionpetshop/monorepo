# Cegah pelunasan dobel uang driver: tanya + tandai (tanpa kunci)

Permintaan owner 2026-12-16; rancangan disetujui owner 2026-12-16 ("ok kerjakan tahap 1 di sesi chat baru, push nya nanti bersamaan").
Lanjutan [Uang Driver per nota](2026-12-16-uang-driver-per-nota-design.md). Status: **belum dikerjakan**. Owner 2026-12-16 menolak kunci keras (mengganggu operasional) dan menyetujui "tanya + tandai".

## Titik mulai

- Branch kerja: `feat/bo-kunci-piutang-driver`, dasar `feat/bo-uang-driver-per-nota` (19d81b70), karena bergantung pada penerimaan per nota
  yang sudah di staging tetapi belum di `main`.
- "Push bersamaan" = Uang Driver per nota dan Tahap 1 ini dirilis ke `main` dalam satu rilis. Izin rilis belum diberikan; tetap perlu
  uji owner + persetujuan eksplisit.
- Klaim ada di branch lokal `docs/claim-bo-kunci-piutang-driver` (belum di-push). Publikasikan ke `origin/staging` sebelum menulis kode.
- Nomor migrasi berikut saat ditulis: petshop `0097`, logistics `0037` (cek ulang).
- DB staging disalin dari produksi 2026-12-16 12.21 WIB; contoh uji TR-261215-3.

## Masalah

1. Nota yang uangnya dibawa driver bisa dilunasi langsung di kasir/BO. Contoh 14 Des: TRX-20261213-7205 (transfer Rp 1.240.000,
   TR-261213-1) dan TRX-20261213-0576 (tunai Rp 336.000, TR-261213-2) dilunasi langsung padahal driver mencatat uangnya.
2. Toko bilang transfer tanpa bukti, driver salah pilih cara bayar: Finance tidak punya jalan keluar di Uang Driver.
3. Tunai yang dibawa driver kadang untuk nota lama, bukan nota yang dikirim.

Owner: fokus penerimaan ini adalah **tunai**.

## Tahap 1 (dikerjakan sekarang; Back Office + POS)

### A. Tanya + tandai (pelunasan TIDAK PERNAH ditolak karena driver)

Yang sudah ada: nota yang lunas di kasir membuat Uang Driver Ditahan (sisa piutang < bagian driver), dan nota lunas tidak bisa dibayar lagi.
Celahnya: nota cicilan yang sisanya masih cukup untuk uang yang sama dicatat dua kali.

1. Pemicu: nota yang akan dibayar punya catatan uang driver (tunai, bayar sebagian, atau transfer) yang masih berlaku dan belum diterima
   Finance. Trip berjalan tanpa hasil, tempo, tanpa tagihan, dan catatan sebelum tanggal mulai Uang Driver tidak memicu apa pun.
2. Kasir (POS) dan Back Office menjawab satu pertanyaan wajib: "Driver mencatat menerima Rp … untuk nota ini. Uang yang Anda terima
   sekarang dari siapa?"
   - **Dari konsumen langsung**: pelunasan disimpan seperti biasa; nota ditandai di Uang Driver.
   - **Dari driver**: pelunasan disimpan seperti biasa (tunai masuk laci shift), dan catatan driver ditutup sebesar itu. Bila lebih kecil
     dari catatan driver, sisanya tetap terbuka di Uang Driver.
   Pelunasan banyak nota: satu pertanyaan berisi daftar nota yang terkena.
3. Server menentukan pemicunya di dalam transaksi. Bila jawaban belum ada (layar lama / driver baru mencatat), balas 409 khusus supaya
   layar menampilkan pertanyaan, lalu simpan ulang. Ini bukan penolakan pembayaran.
4. Uang Driver menampilkan "Sudah ada pembayaran Rp … di kasir/BO (tanggal, nama, jawaban)". Sebelum menerima nota itu Finance wajib
   memilih **Uang yang sama** (catatan driver ditutup, tidak dihitung lagi) atau **Uang lain** (diterima biasa). Server menolak penerimaan
   tanpa pilihan ini.
5. Yang dihitung sebagai pembayaran langsung: pelunasan yang berlaku, bukan dari Uang Driver, dibuat sesudah driver mencatat. Potongan deposit
   otomatis dan Isi Deposit tidak bertanya di tengah proses, cukup ditandai untuk Finance.
6. Pelunasan kasir dibatalkan → penutupan catatan driver yang bersandar padanya ikut terbuka lagi. Pilihan Finance bisa dibatalkan.
   Nama dan waktu penjawab tercatat di Log Aktivitas.
7. Antar sendiri: tunainya memang lewat laci cabang, jadi tunai tidak bertanya. Transfernya mengikuti aturan di atas.

Pintu: `payCustomerDebtsAtPos`, BO `debts/[debtId]/pay`, `debts/pay-bulk`, `topUpCustomerDepositInTx`, `applyDepositToOpenDebtsInTx`.
`bo_app` sudah boleh membaca `logistics.bo_driver_money` (nota + catatan uang), jadi view baru kemungkinan tidak perlu; cek dulu sebelum
memakai kunci migrasi logistics `0037`.

### B. Tombol "Catatan driver salah" (per nota, tab Uang Driver)

1. Transfer dan uangnya ada di mutasi → pilih rekening + jumlah; lunas lewat alur Terima transfer. Foto bukti tidak wajib.
2. Katanya transfer, uangnya belum ada → catatan driver ditutup, nota jadi piutang biasa.
3. Driver pilih transfer, ternyata tunai → masuk Terima tunai (hitung fisik, pilih tujuan).

Alasan wajib. Tidak menjadi kurang serah. Catatan asli driver tidak diubah/dihapus; koreksi Finance disimpan terpisah, bisa dibatalkan,
tercatat di Log Aktivitas, dan nama driver tampil (tunai bisa diakui sebagai transfer). Panduan menyarankan konfirmasi ke toko untuk butir 2.
Periksa dampaknya di HRIS: Laporan Logistik (belum/sudah diterima), Kurang Serah, dan `paymentLock` koreksi cara bayar.

### C. "Uang ini untuk nota lama"

Finance mengalihkan tunai yang tercatat untuk nota baru ke nota lama toko itu: bawaan nota tertua, bisa dibagi ke beberapa nota, sisanya
jadi Deposit Pelanggan. Nota baru kembali jadi piutang. Tujuan uang tetap Tempat Uang Finance atau cabang pemilik nota yang dibayar.

### Wajib ikut

Panduan (Uang Driver, pelunasan POS/BO yang berpanduan), changelog, `NewBadge`, tes uang di DB lokal (tiap aturan A, cicilan dengan nominal sama, semua pintu,
dobel bersamaan, butir B dan C beserta pembatalannya), kotak wajib.

### Pelaksanaan Tahap 1 (2026-12-16, `feat/bo-kunci-piutang-driver`)

- Jawaban, pilihan Finance, dan koreksi disimpan di `petshop.driver_money_marks` (migrasi `0097`). Yang masih berlaku dibaca dari view
  `petshop.driver_money_active_marks`: penutupan gugur sendiri bila pelunasan, potongan deposit, atau penerimaan UD yang disandarinya batal.
- View `logistics.pos_driver_money_closures` dan kolom `first_recorded_at` di `logistics.bo_driver_money` (migrasi `0037`) untuk HRIS dan untuk
  menentukan pembayaran kasir mana yang dibuat sesudah driver pertama kali mencatat.
- B1 dan B3 boleh sebagian: hanya jumlah yang dibereskan yang ditutup, sisanya tetap menunggu sesuai catatan driver.
- B3: bila uang tunai yang dihitung kurang dari yang dibayar toko, selisihnya kurang serah driver, sama dengan Terima tunai biasa.
- C: sisa ke Deposit Pelanggan hanya bila pelanggan tidak punya nota terbuka lain di cabang yang sama (aturan deposit 5 Des) dan uangnya tidak
  kurang. Nota lama yang uangnya sendiri masih dibawa driver tidak bisa dipilih.
- Pelunasan kasir / penutupan tidak bisa dibatalkan selama sisa uang nota itu sudah diterima; penerimaan UD-nya dibatalkan dulu.
- Panduan tab Uang Driver: langkah baru question, decide, wrong, wrongForm, oldNote, oldNoteForm, marks; diubah hold, transfer, links.
  Layar pelunasan POS/BO: Panduan baru `components/debt-payment-guide.tsx` (find, notes, amount, method, save, question, history).

## Tahap 2 (sesudah Tahap 1; aplikasi driver + BO)

- Driver mengisi "Titip bayar nota lama" terpisah dari nota baru, apa pun cara bayarnya. Sekarang `cleanDeposit` hanya mengizinkan titipan
  untuk Lunas cash atau tanpa tagihan.
- Titipan tampil sebagai baris sendiri di Uang Driver (view `bo_driver_money` sekarang hanya membaca `visit_payments`).
- Kasir melihat peringatan bila toko punya titipan yang belum diterima.

### Pelaksanaan Tahap 2 (2026-12-16, `feat/logistics-old-note-deposit`)

- HP driver (Terkirim): halaman "Toko titip bayar nota lama?" sesudah cara bayar, untuk semua cara bayar dan nota tanpa tagihan. Tombol
  Lunas + titip dan Titip saja dihapus.
- Titipan diterima satu kali di BO › Setoran › Uang Driver (`source` `DEPOSIT` di `driver_money_receipts`, migrasi petshop `0098`, view
  `logistics.bo_store_deposits` migrasi `0038`): nota tertua dulu, sisa Deposit Pelanggan bila cabang itu tidak punya nota terbuka lagi.
  Semua titipan yang belum diperiksa tampil, tanpa batas tanggal mulai Uang Driver.
- Pintu Periksa titipan di HRIS dihapus. Titipan yang sudah diperiksa sebelumnya tetap selesai lewat Perlu dicatat di kasir.
- Uang dari toko yang berbeda dengan catatan driver wajib beralasan. Uang dihitung yang kurang = kurang serah driver (HRIS, `DEPOSIT`, migrasi
  hris `0100`). Titipan yang tidak pernah ada ditutup dengan "Titipan salah catat" dan bisa dibatalkan.
- Peringatan di layar pelunasan hanya memberi tahu, tidak menahan. Bayar & Ambil grooming tidak diberi peringatan.
- Panduan: langkah baru storeDeposit, depositForm, depositWrong (Uang Driver), deposit (layar pelunasan), dan Panduan HRIS Titipan Toko.
