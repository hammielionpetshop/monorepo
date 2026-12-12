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

## Tahap 4 — Izin Groomer di HRIS, daftar groomer kasir dari HRIS, buang Pasangkan (branch yang sama, rilis bersama)

Keputusan owner 12 Des 2026: groomer diatur di HRIS seperti izin menyetir/kenek; kasir memilih dari karyawan ber-izin,
cabang mana pun; menu Pasangkan dibuang; groomer yang sekarang otomatis dapat izin; Elan Suherlan diabaikan (tidak
diurus khusus).

- Enum `hris.field_permit_kind` + `GROOM`. Ditambah di migrasi logistics `0033` (aliran logistics di-commit sebelum hris
  pada `pnpm db:migrate`; nilai enum baru tidak boleh dipakai di transaksi yang sama). Di DB baru hris `0097` menambahnya.
- Migrasi petshop `0093`: `groomers.employee_id` (unik bila terisi).
- Migrasi hris `0097`: view `hris.bo_groomers` (karyawan aktif ber-Izin Groomer: employee_id, nama, cabang);
  `hris.pos_groomers` + kolom `employee_id`; isi otomatis: pasangan aktif (Pasangkan) groomer kasir aktif → Izin Groomer
  (diberikan atas nama akun yang dulu memasangkan) dan `groomers.employee_id`. `roles.sql`: bo_app SELECT `hris.bo_groomers`.
- Back Office: `listGroomers({role:'groomer'})` menyamakan dulu `petshop.groomers` dengan HRIS (satu baris per karyawan,
  nama ikut HRIS; izin dicabut/berhenti → nonaktif; kunci advisory, jejak `GROOMER_SYNC_HRIS`), lalu hanya baris ber-
  `employee_id`. `groomer_id` riwayat tetap. POST/PATCH `/api/bo/groomers` → 410 + petunjuk ke HRIS. Pengaturan › Groomer =
  daftar baca-saja dari HRIS + gratis ongkir.
- HRIS: Data Karyawan › Izin tugas lapangan › Groomer (Beri izin/Cabut beralasan), tanda "Groomer" di daftar. Bonus:
  penerima per nama kasir = `groomers.employee_id`, lalu pasangan lama. Halaman/API Pasangkan dibuang (`linkGroomer`,
  `unlinkGroomer`, `/bonuses/pairings`); tab Persetujuan Bonus "Tanpa karyawan" tinggal untuk nama lama.
- Panduan: Jenis Bonus (HRIS) diberi catatan letak Izin Groomer. Antar Sendiri belum punya Panduan (ditawarkan).

Tes: HRIS `bonus.integration` (nama terhubung lewat `employee_id`); BO `grooming-delivery.integration` (pilihan kasir dari
Izin Groomer, tanpa ganda, izin dicabut → nonaktif); isi otomatis 0097 dicoba pada data tiruan (izin + employee_id, ulang
tidak ganda); migrasi DB baru dan DB lama lolos.

Uji owner Tahap 4 (staging):
1. HRIS › Data Karyawan › buka Rahmat (groomer sekarang) → Izin tugas lapangan: Groomer sudah "sejak …".
2. Beri Izin Groomer ke karyawan lain (cabang lain boleh) → POS › Grooming: namanya muncul sebagai pilihan groomer.
3. Cabut izinnya (isi alasan) → nama hilang dari pilihan kasir; riwayat groomingnya tetap.
4. Back Office › Pengaturan › Groomer: daftar sama dengan HRIS; tidak ada tombol tambah.
5. HRIS › Pengaturan › Bonus: menu Pasangkan Groomer sudah tidak ada.

## Rilis

Backoffice 1.107.166 + HRIS 1.36.0, branch `release/kurir-semua-karyawan` (main ca86072e + Tahap 1 89b24334 + Tahap 2–4
a0d20173), 2026-12-12. Tayang staging ff6f6374. Owner 2026-12-12: "lanjut rilis di sini saja" — dirilis tanpa uji staging
atas perintah owner. Migrasi hris Izin Groomer di main `0097_groomer_permit` (`when` 1797150000000); di staging `0098`
(sesudah `0097_attendance_locks`). Rilis kunci absen nanti: nomori ulang `attendance_locks` ke `0098`, `when` tetap
1797200000000 (lebih besar, jadi dijalankan migrator produksi).
