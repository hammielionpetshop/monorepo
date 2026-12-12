# Kurir = semua karyawan cabang (owner 12 Des 2026)

Permintaan owner: semua karyawan di cabang bisa dijadikan kurir dan semua bisa memproses Siapkan Kiriman, tanpa aturan khusus.
Dikerjakan bertahap (urutan disepakati owner 12 Des 2026):

1. Blokir settle POS bila grooming belum selesai + jam tutup dari HRIS — `feat/bo-blokir-settle-grooming`
   (`2026-12-12-blokir-settle-grooming-design.md`).
2. **HRIS longgar + Perbantuan di Antar Sendiri + pesan klik bersamaan** — `feat/hris-kurir-semua-karyawan` (dokumen ini).
3. Kasir tanpa pilih pengantar + bonus ongkir ke yang Foto 1 + buang daftar pengantar. Rilis produksi bersama Tahap 2.
4. Izin Groomer di HRIS + daftar groomer kasir dari HRIS + buang Pasangkan.

## Keputusan owner yang berlaku untuk Tahap 2

- Tidak ada daftar pengantar khusus; siapa pun karyawan cabang boleh mengantar.
- Terima tunai ke laci tetap dibatasi (hak `logistics.self_delivery.cash_receive`, tidak diubah).
- Cabang A minta tolong cabang B mengantar: pakai Perbantuan (yang sudah ada di Siapkan Kiriman). Tunai nota A yang
  diantar karyawan B diserahkan ke laci A.
- Klik bersamaan harus aman: kunci unik `self_trip_stops_live` dan `load_report_notes_once` sudah ada; cukup pesan yang
  menyebut siapa yang sudah mengambil nota.

## Perubahan (tanpa migrasi)

- Antar Sendiri (`modules/logistics/server/self-delivery.ts`): boleh mengantar = hak `logistics.self_delivery.run` di cabang
  itu ATAU punya `attendance.self.check` (semua karyawan yang bisa absen). Cabang kerja = cabang Perbantuan yang berlaku
  (hari ini, belum diakhiri, masih absen Masuk; tabel `logistics.load_helps`) atau penempatan (`deliveryBranch`). Perjalanan
  dicatat dengan `branch_id` cabang itu, sehingga Foto 3, notifikasi tunai, dan penerimaan laci memakai cabang itu.
  Laci dan layar kantor tetap cabang penempatan. Menu & halaman ikut dibuka untuk `attendance.self.check`.
- Antar Sendiri › kantor (`self-delivery-office.ts`): calon PJ pengganti dan Alihkan PJ = jabatan berhak antar atau absen,
  ditempatkan di cabang itu atau Perbantuan di sana hari ini.
- Siapkan Kiriman (`load-reports.ts`, `rules/load-reports.ts`): nota kurir cabang diperlakukan sama dengan nota Truk
  (karyawan penempatan/Perbantuan). Jalur "pengantar pilihan kasir dari cabang mana pun" dihapus; nama pengantar kasir
  tidak lagi ditampilkan (Tahap 3 menghapus pilihan pengantar di kasir). Nota Truk dan kurir tetap tidak digabung.
- Perbantuan: daftar cabang yang bisa dibantu = semua cabang aktif yang punya kasir (bukan hanya yang menyalakan Siapkan
  Kiriman), karena dipakai juga oleh Antar Sendiri. Satu Perbantuan berlaku untuk keduanya. Kotak Perbantuan menjadi
  komponen bersama `ui/help-card.tsx`, tampil juga di Antar Sendiri (tanda Baru `fitur/perbantuan-antar-sendiri`).
- Pesan klik bersamaan: "Nota … sudah diambil oleh (nama)" (Siapkan Kiriman) dan "Nota … sudah dibawa (nama) (Foto 1
  pukul …)" (Antar Sendiri).

## Belum di Tahap 2 (Tahap 3)

- Tanda "pengantar beda dengan kasir" (`courier_mismatch`) dan pemisahan "Untuk Anda / Nota kurir lain" di Antar Sendiri
  masih mengikuti pilihan kasir; bonus ongkir masih dari pilihan kasir. Diubah di Tahap 3 bersama kasir tanpa pilih pengantar.

## Panduan

- Siapkan Kiriman: langkah nota kurir cabang, Perbantuan, dan kesalahan umum (klik bersamaan) diperbarui.
- Antar Sendiri belum punya Panduan — ditawarkan ke owner.

## Tes

- `rules/load-reports.test.ts` (noteProblem tanpa pengantar).
- Integrasi (`ROLES_TEST_ADMIN_URL`): `load-reports.integration.test.ts` (nota kurir semua karyawan, Perbantuan, pesan klik
  bersamaan), `self-delivery.integration.test.ts` (Groomer tanpa hak boleh antar; Perbantuan mengantar nota cabang lain,
  trip tercatat di cabang itu; pesan "sudah dibawa"), `self-delivery-office.integration.test.ts`.

## Uji owner (staging)

1. Akun Groomer/Pramuniaga Toko Pusat: buka Logistik › Antar Sendiri — nota kurir cabang tampil dan bisa Mulai antar.
2. Akun kasir cabang lain: absen Masuk, Antar Sendiri › Perbantuan › pilih Toko Pusat — nota kurir Toko Pusat tampil;
   antar sampai Foto 3; tunai diterima kasir Toko Pusat.
3. Siapkan Kiriman Toko Pusat: nota Diantar kurir cabang tampil untuk semua karyawan, bisa Mulai siapkan.
4. Dua HP menekan Mulai siapkan / Mulai antar pada nota yang sama: HP kedua mendapat pesan bernama.

## Tahap 3 — kasir tanpa pilih pengantar, bonus ongkir ke yang mengantar (branch yang sama, rilis bersama Tahap 2)

Keputusan owner 12 Des 2026: kasir tidak memilih pengantar, cukup tulisan "pengantar klaim bonus di HRIS"; bonus ongkir ke
yang benar-benar mengantar; daftar pengantar dibuang; antar-jemput grooming ikut (bonus ke pengantar pulang).

- Migrasi petshop `0092`: `service_deliveries.courier_id` boleh kosong. Nota baru kosong; nota lama tetap.
- Migrasi logistics `0032`: view `logistics.bo_courier_deliverers` (transaction_id, employee_id, delivered_at) = tujuan
  Antar Sendiri berstatus Terkirim dan karyawan yang memotretnya (`done_by_employee_id`, Foto 2). `roles.sql`: bo_app SELECT
  view itu saja (nama lewat izin kolom `hris.employees` yang sudah ada).
- Kasir (POS): langkah Pengiriman, layar Bayar, tab Grooming (Terima & Tahan) tanpa pilihan pengantar. Baris ongkir tetap
  membawa penanda `delivery` (tanpa `courierId`); server mengabaikan `courierId` dari kasir/daftar tunggu lama. Karcis
  grooming menulis "antar-jemput". Tahanan lama yang menyimpan `courierId` tetap bisa dibuatkan nota.
- Back Office: Pengaturan › Groomer (dulu Groomer & Pengantar) hanya groomer; Laporan Ongkir & POS › Ongkir mengelompokkan
  pengantar per `courierKey`: `pos:<id>` (nota lama), `hris:<id>` (yang mengantar), `none` (belum diantar).
- HRIS bonus (`payroll/server/bonus.ts`): ongkir tanpa `courier_id` → penerima = `done_by_employee_id` tujuan Terkirim
  terbaru nota itu; belum Terkirim = menunggu (hitungan `undelivered`, tidak masuk "Belum dipasangkan"). Nota lama tetap
  lewat pasangan. Dipilih Foto 2 (bukan Foto 1) karena sesudah Alihkan PJ yang sampai di pelanggan adalah PJ baru; tanpa
  Alihkan PJ orangnya sama.
- HRIS Antar Sendiri: satu daftar tugas (tanpa "Untuk Anda / Nota kurir lain", tanpa nama pengantar kasir), tanda
  `courier_mismatch` tidak diisi lagi (kolom tetap untuk data lama), Alihkan PJ tidak lagi menandai, peringatan
  "Pengantar di kasir belum dipasangkan" di layar kantor dihapus.

Tes: HRIS `bonus.integration` (ongkir menunggu Terkirim, Kirim Besok tidak menentukan, bonus ke pemotret Foto 2),
`self-delivery(-office).integration`; BO `grooming-delivery`, `grooming-report` (pengantar dari view), unit ongkir/karcis/
langkah Pengiriman.

Uji owner Tahap 3 (staging):
1. POS Kasir: jual barang + Diantar kurir cabang → tidak ada pilihan pengantar, tertulis "pengantar klaim bonus di HRIS".
2. POS › Grooming: Delivery tanpa pilihan pengantar; karcis menulis antar-jemput.
3. HRIS › Antar Sendiri: nota tampil satu daftar; antar sampai Foto 2 Terkirim.
4. HRIS › Bonus (tarik data): bonus ongkir nota itu atas nama yang memotret Foto 2.
5. Back Office › Laporan › Ongkir: kolom Pengantar = nama karyawan tadi.
