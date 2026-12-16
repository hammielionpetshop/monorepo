# Uang Driver per nota dan serah ke cabang

Permintaan owner 2026-12-16. Branch `feat/bo-uang-driver-per-nota`, migrasi `petshop` 0096.

## Aturan

1. Finance menerima tunai truk **per nota**; beberapa nota boleh dicentang bila tujuannya sama. Tujuan: Tempat Uang Finance, atau laci kasir **cabang pemilik nota**.
2. Klik Terima/Serahkan langsung membayar piutang nota. Nota yang belum terbayar penuh menjadi cicilan (status PARTIAL yang sudah ada).
3. Titipan satu uang untuk beberapa nota: bagian bawaan mengisi nota teratas, Finance boleh mengubahnya. Titipan harus habis di nota terakhir yang diterima.
4. Serahan ke cabang tidak menulis `money_movements` maupun `deposit_settlements`. `debt_payments.shift_id` diisi saat kasir menerima, sehingga kas yang harus ada naik tepat sebesar uang fisik. Utang antar cabang dibayar saat setoran shift itu diverifikasi.
5. Kurang serah dipisah menjadi pelunasan sendiri (`short_debt_payment_id`) tanpa shift, jadi tidak pernah ditagihkan ke laci.
6. Tutup shift (settlement) ditolak 409 selama ada serahan ke cabang itu yang belum diterima dan belum dilaporkan **di shift itu**. Laporan (NOT_RECEIVED / AMOUNT_MISMATCH) wajib bercatatan; laci tidak berubah dan shift berikutnya harus menjawab lagi.
7. Uang yang diterima dihitung atas nama kasir penerima (selisih kasir).
8. Batal: boleh selama belum diterima kasir atau shift penerima masih OPEN; sesudah shift ditutup ditolak.
9. Finance › Setoran vs Untung: serahan yang belum diterima sampai akhir bulan menjadi uang belum disetor; yang diterima bulan berikutnya menjadi uang bulan lalu.

## Panduan yang diubah

- Tab Uang Driver: langkah Terima satu nota, Beberapa nota, Isi jendela, Serahkan ke toko, Menunggu diterima kasir, Titipan beberapa nota, Kurang serah, Ditahan, Sudah diterima, Batalkan, Kaitan.
- Panduan baru di kotak "Uang driver dari Finance" (POS Kasir › Shift dan Settlement).

## Batas yang diketahui

Tutup otomatis malam hari (`forceCloseShift`) tidak melewati gerbang ini; serahan tetap menunggu shift berikutnya. Jalur itu juga sudah lama tidak menghitung pelunasan piutang tunai ke kas yang harus ada (di luar lingkup, dilaporkan ke owner).

## Uji owner

1. Baca Panduan di tab Uang Driver dan di POS Kasir › Shift.
2. Terima satu nota ke Brankas: nota lunas, nota lain trip itu tetap menunggu.
3. Serahkan satu nota ke cabang: nota lunas, muncul di POS cabang itu.
4. Coba tutup shift: tertahan. Kirim laporan Belum terima: shift bisa lanjut dan laporan tampil di Finance.
5. Terima di POS, hitung uang, tutup shift: selisih 0.
