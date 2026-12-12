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
