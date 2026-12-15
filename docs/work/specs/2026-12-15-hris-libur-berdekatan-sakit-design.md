# HRIS — Libur berdekatan berdenda, sakit tidak bisa diganti libur

Permintaan owner 15 Des 2026: karyawan sakit mengganti izin sakitnya menjadi libur supaya tidak dipotong ("harus di atasi");
libur berturut-turut "boleh boleh saja, dengan denda saja"; "buat se simple mungkin agar bisa di pahami semua karyawan".
Usul yang disetujui ("ok, sekalian perbaikan tadi"): tabel di bawah. Branch `feat/hris-libur-denda-sakit`, migrasi hris `0099_day_off_close_fine`.

| Aturan | Isi |
|---|---|
| Libur berdekatan | Jarak kurang dari `attendance.day_off_min_gap_days` (5) dari libur biasa lain tidak lagi ditolak; ditandai `close_fine`. Denda `payroll.fine_day_off_close` Rp5.000, satu per kejadian, untuk libur sejak `CLOSE_FINE_FROM` 26 Des 2026 yang sudah terjadi, tidak dipakai masuk kerja, dan pasangannya masih berlaku (`closeFines`). Dijumlah dengan denda dadakan. |
| 3 hari berturut-turut | Ditolak di Pilih Libur, libur pengganti, dan tukar (kedua orang). Ubah langsung kantor tidak ditolak, hanya peringatan dan catatan. |
| Tidak didenda | Ubah langsung kantor, libur pengganti, teman yang diajak tukar. |
| Libur dadakan | Wajib alasan; `needs_approval` = belum berlaku sampai di-ACC (jadwal, absen, alpha, gaji). Libur dadakan sebelum migrasi tetap berlaku. ACC/Tolak sampai 3 hari sesudah tanggalnya (`SUDDEN_APPROVAL_DAYS`), tanda alpha dibereskan saat ACC; lewat itu ditolak otomatis oleh `days-off-daily`. Tidak bisa di-ACC bila orangnya absen masuk atau punya izin/sakit hari itu. Tanpa kepala cabang lain → pemegang lingkup semua cabang diberi tahu. Menggantikan keputusan 8 Des "langsung berlaku". |
| Tanggal sakit dikunci | Tanggal pada pengajuan Sakit/Sakit dengan surat yang dibatalkan, ditolak, atau dicabut tidak bisa dijadikan libur sendiri, libur pengganti, atau hasil tukar. Kantor bisa lewat Ubah langsung. |
| Ubah jadi sakit | Hak `attendance.dayoff.revoke` (HR, Pemilik, GM), bukan diri sendiri, libur biasa yang sudah tiba sampai periode gaji sebelumnya, tanpa absen masuk. Libur Dicabut, pengajuan Sakit tanpa surat langsung Disetujui. Slip yang sudah ditutup lewat Koreksi Periode Lalu. |
| Surat dokter | Formulir Sakit mengingatkan pilihan dengan surat. |
| Sakit menyambung libur | Keterangan "Menyambung libur" untuk penyetuju; tidak menolak. |

Layar: jendela peringatan dadakan dan monopoli digabung ke satu langkah "Periksa dulu" (denda per tanggal + jumlah).
Halaman ini tidak punya tombol Panduan; kotak "Aturan libur" menggantikannya. Seed Panduan Karyawan diperbarui; isi Panduan
Karyawan di DB produksi diperbarui terpisah dengan izin owner.

Denda libur dadakan Rp5.000 mulai 26 Des (keputusan 8 Des) adalah nilai bertanggal yang diisi di Pengaturan, bukan migrasi ini.
