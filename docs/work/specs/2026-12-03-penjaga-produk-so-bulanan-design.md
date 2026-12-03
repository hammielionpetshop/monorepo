# Penjaga Produk + SO Bulanan

Tanggal: 2026-12-03 · Status: **konsep — menunggu persetujuan owner** · Tahap pertama: SO-1 (`feat/hris-product-guards`,
migrasi hris berikutnya, perkiraan `0080`)

Pengganti ide lama "tugas SO per abjad". Seluruh keputusan di bawah adalah keputusan owner 2026-12-03 (analisa lima
putaran). Dokumen ini merangkumnya, memetakan ke kode yang ada, lalu merinci **SO-1** yang dikerjakan lebih dulu.
Tahap SO-2 s.d. SO-6 mendapat rincian teknisnya sendiri saat akan dikerjakan.

## 1. Gambaran (bahasa sederhana)

- Setiap barang di cabang punya **satu penjaga** — karyawan cabang itu. Penjaga tetap sampai kantor mengubah.
- Tiap periode gaji (26 s.d. 25) penjaga **menghitung barangnya sendiri lewat HP (HRIS)** tanpa pernah melihat
  angka stok sistem (**hitung buta**).
- Kantor memeriksa per barang di Back Office: **OK** (stok dikoreksi) atau **Hitung Ulang** (maksimal 2 kali hitung).
- Di akhir periode: **total plus − total minus** per orang (harga modal). Bila hasilnya minus → jadi potongan gaji
  periode itu; bila plus atau nol → Rp0 (plus tidak dibawa ke bulan berikutnya).

## 2. Keputusan owner (final 2026-12-03)

| No | Aturan |
|---|---|
| K1 | Semua barang cabang dibagi ke **semua** karyawan cabang, termasuk kasir dan karyawan training. |
| K2 | Pembagian otomatis adil memakai **pola ular**: barang diurutkan dari bobot terbesar (bobot = nilai laku 30 hari + nilai stok), lalu dibagi A, B, C, D, D, C, B, A, A, B, … Kantor boleh memindah manual. |
| K3 | Barang baru → orang dengan beban teringan di cabang itu. |
| K4 | Karyawan baru: tiap orang lama menyerahkan sebagian barangnya (pola ular), **berlaku periode berikutnya (tgl 26)**. |
| K5 | Karyawan keluar: SO serah terima; minus s.d. hari itu masuk slip terakhirnya; barangnya dibagi ke yang teringan. |
| K6 | SO Bulanan per periode 26–25, dihitung di **HRIS lewat HP**, **hitung buta** (juga saat hitung ulang). Urutan bebas, kirim bertahap. Back Office SO tetap seperti sekarang. |
| K7 | Kantor memutuskan per barang: **OK** (stok langsung dikoreksi) / **Hitung Ulang**. Hitung ulang oleh orang yang sama (kantor boleh pindah orang dengan alasan), tenggat 3 hari dan tidak lewat tgl 25, **maksimal 2 kali hitung**; sesudah hitungan ke-2 kantor hanya bisa Setuju = final. |
| K8 | Lewat tgl 25 belum selesai → **denda** (nominal = pengaturan, belum ditentukan) + masuk penilaian. |
| K9 | Ganti rugi = total plus − total minus per orang **per periode**, harga **modal**, hasil ≥ 0 → Rp0. Selisih yang disetujui s.d. tgl 25 masuk gaji periode itu; yang disetujui sesudahnya → periode berikutnya. |
| K10 | Karyawan **training** ikut menghitung tetapi **tidak menanggung**; minusnya ditanggung kantor. Barang yang disetujui sesudah tanggal lulus = tanggungannya. |
| K11 | Aturan HRIS GAJ-77 (kehilangan dibagi rata se-cabang, `apps/hris/modules/payroll/rules/losses.ts`) direvisi: dua mode pilihan (per penjaga / dibagi rata) + opsi kantor ikut menanggung (persen) atau tidak. |
| K12 | Barang rusak dilapor lewat Laporan Barang Rusak dan disetujui → beban kantor; tidak dilapor / ditolak → penjaga. Alasan **"HILANG" dihapus** dari laporan barang rusak. Laporan yang masih menunggu → barangnya ditahan di SO sampai diputuskan. Form laporan barang rusak dibuat juga di HRIS. |
| K13 | **Gudang**: penjaga = kepala gudang (yang menanggung); ia boleh menugaskan helper/driver "Tugas Hitung Bantuan". Bonus per tugas nominal tetap (pengaturan, bisa diubah per periode), cair saat tugas final disetujui kantor, **tidak pernah hangus**. |
| K14 | SO di POS dipindah ke HRIS bertahap: satu periode berdampingan, lalu menu SO kasir di POS disembunyikan. Celah kasir bisa melihat stok di POS diterima owner. |
| K15 | Pengaman stok wajib: snapshot stok saat menghitung + persetujuan memakai selisih (delta); peringatan kiriman/transfer yang belum diterima dan penjualan saat barang sedang dihitung. |

## 3. Tahapan

| Tahap | Isi | Menyentuh |
|---|---|---|
| **SO-1** | Penjaga Produk: pembagian otomatis, pindah manual, barang baru, karyawan masuk/keluar, layar "Produk Saya" | HRIS (+ view baca kasir) |
| SO-2 | Layar hitung buta di HRIS (salin + sesuaikan layar POS `produk/stock-opname`); otak stok tetap di Back Office lewat pintu internal | HRIS + backoffice |
| SO-3 | Kantor cek per barang OK / Hitung Ulang (riwayat putaran, maks 2) + peringatan K15 | backoffice (+ HRIS) |
| SO-4 | Sambung gaji: netting per periode, mode GAJ-77, porsi kantor, training, denda | HRIS |
| SO-5 | Gudang: Tugas Hitung Bantuan + bonus helper (modul Bonus HRIS) | HRIS |
| SO-6 | Laporan Barang Rusak di HRIS, hapus alasan "HILANG", sembunyikan SO POS | HRIS + backoffice |

Tiap tahap: branch sendiri → staging → uji owner → rilis. SO-1 sendirian **tidak menyentuh uang dan tidak menyentuh
stok**; aman dirilis lebih dulu supaya karyawan sudah tahu barang jagaannya sebelum SO bulanan pertama.

## 4. Kode yang sudah ada (diperiksa di `origin/main` 3c3d8f27)

- `petshop.stock_opnames` sudah punya `assigned_user_ids`, `category_scope`, `recount_of_so_id`; API buat SO menolak
  lebih dari satu SO aktif per cabang (perlu diubah di SO-2/SO-3). Item hitung ulang sebelum persetujuan hanya satu
  kolom `recount*` → perlu riwayat putaran (SO-3).
- Pengaman snapshot: `apps/backoffice/lib/so-count-snapshot.ts`, `applySOStockAdjustment` (dipakai ulang, tidak ditulis ulang).
- Karyawan HRIS: `hris.employees` + `hris.placements` (cabang, jabatan, status TRAINING/EMPLOYEE bertanggal) +
  `hris.employment_events` (nonaktif). Cabang HRIS ↔ cabang kasir lewat `hris.branches.kasir_branch_id`.
- HRIS membaca data kasir lewat view `hris.pos_*` (contoh `hris.pos_products`, `hris.pos_branch_daily_sales`) dan menulis
  ke kasir hanya lewat pintu internal backoffice (`callBackofficeInternal`, contoh `unloading-sync`).
- Pekerjaan terjadwal HRIS: `apps/hris/modules/shared/server/jobs.ts`.
- Barang rusak: `petshop.damaged_goods` (alasan RUSAK/EXPIRED/HILANG), layar POS `produk/barang-rusak`.

## 5. SO-1 Penjaga Produk — rincian

### 5.1 Barang yang dibagi

Barang kasir jenis BARANG yang aktif dan **"hidup" di cabang itu**: stok tercatat ≠ 0, **atau** ada penjualan 90 hari
terakhir (lihat pertanyaan T1). Barang yang berhenti hidup (stok 0 dan tidak laku 90 hari) tetap tercatat pada
penjaganya, hanya tidak ikut dihitung bobot; bila hidup lagi tidak perlu dibagi ulang.

### 5.2 Bobot dan pola ular

- Bobot barang = **nilai laku 30 hari** (rupiah, dari nota kasir selesai dikurangi retur) + **nilai stok** (rupiah,
  sisa batch × harga modal). Keduanya rupiah sehingga bisa dijumlah. Dihitung saat dibutuhkan dari view, tidak disimpan
  kecuali sebagai catatan pada riwayat pembagian.
- Orang diurutkan tetap (kode karyawan) supaya hasil bisa diulang. Barang diurutkan bobot terbesar → terkecil, lalu
  dibagi pola ular. Hasil: jumlah barang hampir sama, dan barang laris/mahal tersebar merata.
- **Beban** seseorang = jumlah bobot barang jagaannya. "Teringan" = beban terkecil (seri → jumlah barang lebih sedikit
  → kode karyawan).

### 5.3 Siapa penjaga

- Semua karyawan dengan **penempatan** di cabang itu pada hari ini dan berstatus aktif, semua jabatan, termasuk kasir dan
  training (K1). Perbantuan ke cabang lain tidak mengubah penjaga — yang dipakai penempatan.
- Cabang tanpa `kasir_branch_id` (mis. cabang Office) tidak punya barang → tidak ikut.
- **Mode cabang** (pengaturan per cabang): `Semua karyawan` (bawaan) atau `Satu penanggung` (untuk gudang, K13: semua
  barang ke satu orang yang dipilih, mis. kepala gudang). Helper/driver di gudang tidak menjadi penjaga; Tugas Hitung
  Bantuan datang di SO-5.

### 5.4 Kejadian dan aturannya

| Kejadian | Yang terjadi |
|---|---|
| Pembagian pertama | Kantor membuka cabang → **Bagi Otomatis** → pratinjau (per orang: jumlah barang, % beban) → Simpan (jendela wajib pilih). Berlaku saat disimpan. |
| Bagi ulang seluruh cabang | Sama dengan di atas; semua penjagaan lama ditutup dengan alasan. Hanya Pemilik/GM. |
| Pindah manual | Pilih satu/beberapa barang → orang tujuan → alasan wajib. Berlaku saat disimpan. |
| Barang baru / hidup lagi tanpa penjaga | Pekerjaan harian HRIS (dan tombol "Bagikan sekarang") memberi ke yang teringan (K3). Kantor melihat daftar "Barang belum berpenjaga" bila ada. |
| Karyawan baru di cabang | Masuk daftar "Menunggu pembagian tgl 26". Pada tgl 26 (pekerjaan harian) tiap orang lama menyerahkan sebagian barang, pola ular, sampai beban orang baru ≈ rata-rata (K4). Kantor boleh menjalankannya lebih awal secara manual. |
| Karyawan keluar / pindah cabang | Pada tanggal berlakunya, barangnya dibagi satu per satu ke yang teringan di cabang lama (K5). SO serah terima dan potongan slip terakhir datang di SO-2/SO-4; di SO-1 kantor mendapat pemberitahuan "lakukan SO serah terima" saja. |
| Cabang tanpa karyawan | Barang tidak berpenjaga; tampil di daftar "Barang belum berpenjaga". |

Tidak ada yang dihapus: setiap penjagaan punya tanggal mulai dan tanggal selesai, sehingga di SO-4 bisa ditanyakan
"siapa penjaga barang X pada tanggal Y".

### 5.5 Layar

- **Kinerja › Penjaga Produk** (kantor): pilih cabang → kartu per orang (jumlah barang, beban %, status training), daftar
  barang dengan penjaganya (cari, saring per orang / belum berpenjaga), tombol Bagi Otomatis, Pindahkan, tab Riwayat.
  Bobot boleh dilihat kantor.
- **Produk Saya** (semua karyawan, HP): daftar barang jagaan — nama, SKU, kategori. **Tanpa angka stok dan tanpa bobot**
  (persiapan hitung buta).
- Buku Panduan (aturan menu Pengaturan) untuk pengaturan Mode cabang; tanda Baru + changelog HRIS.

### 5.6 Hak

- Lihat dan pindah manual: hak baru `product_guard.manage` (diberikan per jabatan; Pemilik/GM otomatis).
- Bagi ulang seluruh cabang dan ubah Mode cabang: Pemilik/GM.
- Produk Saya: semua akun HRIS yang berpenempatan di cabang kasir.

### 5.7 Data (migrasi hris, hanya menambah)

- `hris.product_guards`: `branch_id` (cabang HRIS), `kasir_product_id`, `employee_id`, `started_at`, `ended_at`,
  `start_reason` (`AUTO_SPLIT` / `MANUAL` / `NEW_PRODUCT` / `JOINER` / `LEAVER`), `note`, `batch_id`, pelaku. Unik: satu
  penjaga aktif per cabang+barang. Penjaga trigger: baris hanya boleh ditutup (`ended_at`), tidak diubah lainnya.
- `hris.product_guard_batches`: satu baris per peristiwa pembagian (siapa, kapan, alasan, jumlah barang).
- `hris.product_guard_modes`: mode cabang berupa riwayat (baris terbaru berlaku; tanpa baris = semua karyawan). Dipilih
  tabel sendiri, bukan registry Pengaturan, karena mode menyangkut satu orang penanggung dan langsung memindah barang.
- View baca kasir: `hris.pos_branch_products` (barang hidup per cabang kasir + kategori) dan `hris.pos_product_weights`
  (nilai laku 30 hari + nilai stok per cabang/barang). Hanya dibaca server HRIS; layar karyawan tidak menerima kolom stok.

### 5.8 Uji

- Tes aturan murni: pola ular (urutan, seri, jumlah orang 1/2/5), teringan, penyerahan karyawan baru (beban ≈ rata-rata),
  pembagian karyawan keluar.
- Tes integrasi DB lokal: simpan pembagian, satu penjaga aktif, pindah manual berjejak, pekerjaan harian idempoten.
- UI diuji owner di staging.

## 6. Pertanyaan untuk owner sebelum SO-1 dikoding

- **T1 Barang yang dibagi:** saran = barang aktif dengan stok ≠ 0 atau ada penjualan 90 hari terakhir (barang mati tidak
  membebani pembagian). Setuju, atau semua barang aktif tanpa kecuali?
- **T2 Gudang:** cabang mana saja yang memakai mode "Satu penanggung" dan siapa penanggungnya? (Bisa diisi owner sendiri
  di layar sesudah rilis — cukup jawab "isi sendiri nanti".)
- **T3 Mulai berlaku:** saran = pembagian pertama langsung berlaku saat kantor menyimpan, supaya karyawan sudah melihat
  Produk Saya sebelum SO bulanan pertama. SO bulanan pertama (SO-2) mulai periode mana diputuskan nanti.
- **T4 Siapa "kantor":** saran = Pemilik/GM otomatis + jabatan lain yang diberi hak `product_guard.manage` lewat Hak
  Akses (mis. HR/Admin Stok). Setuju?

## 7. Catatan implementasi SO-1 (2026-12-04, belum diuji owner)

- Dikerjakan malam 3→4 Des saat owner tidur, atas izin "kerjakan tahap 1, lanjut 2 dan 3 satu per satu, jangan push
  ke staging dulu". **T1–T4 memakai saran di §6** (belum dikonfirmasi owner): T1 barang hidup = stok ≠ 0 atau laku 90
  hari; T2 mode gudang diisi owner sendiri di layar; T3 berlaku saat disimpan; T4 Pemilik/GM + hak `product_guard.*`.
- Isi awal hak (migrasi 0080): HR `product_guard.manage` + `.view` semua cabang; Kepala Toko / Kepala Gudang `.view`
  cabang sendiri. `product_guard.split` (bagi ulang + mode) hanya Pemilik/GM.
- Menu: Kantor › Penjaga Produk (`/stock/guards`), Saya › Produk Saya (`/my-products`, tampil untuk semua akun; kosong
  bila belum berpenjaga). Pekerjaan `product-guards-daily` 05.10 WIB (`infra/apps/cron/crontab`).
- Karyawan baru = calon penjaga tanpa barang di cabang yang sudah pernah dibagi; jatuh tempo = tgl 26 sesudah awal
  penempatan terakhirnya di cabang itu (masuk tepat tgl 26 = hari itu). Kantor bisa "Bagikan ke karyawan baru sekarang".
- Belum dibuat di SO-1: pemberitahuan lonceng ke kantor saat penjaga keluar (layar menampilkan peringatan "lakukan SO
  serah terima"); SO serah terima sendiri datang bersama layar hitung (SO-2).
- Tes: aturan 10 + integrasi DB 7 (`modules/stock`) lulus di Postgres lokal; typecheck HRIS dan lint modul lulus.

### 7.1 Perubahan 2026-12-03: bagi otomatis dua putaran (permintaan owner)

Owner: "bagi barang yang keluar dalam 1 bulan terakhir, lalu part 2 bagi lagi barang yang jarang keluar, jadi adil".
`snakeSplit` sekarang dua putaran: putaran 1 barang dengan penjualan 30 hari > 0, putaran 2 sisanya; tiap putaran pola
ular urut bobot. Sisa barang putaran 2 yang tidak habis dibagi jatuh ke orang yang barang lakunya paling sedikit,
sehingga jumlah barang laku, jarang laku, dan total tiap orang masing-masing selisih paling banyak 1 (diuji 1–7 orang).
Serah terima karyawan baru (K4) mengambil dari kedua kelompok. Barang baru dan barang orang keluar tetap ke yang
teringan (K3). Layar menampilkan "x laku · y jarang laku" per orang. Branch `feat/hris-guard-two-rounds`, tanpa migrasi.

## 8. SO-2 Hitung buta — rincian dan catatan implementasi (2026-12-04, belum diuji owner)

Dua branch sesuai aturan (bagian kasir dan HRIS dipisah):

- **Kasir** `feat/so-monthly-count` (migrasi petshop `0075`, hanya menambah kolom): SO Bulanan = SO Besar (`type FULL`)
  dengan `stock_opnames.period_start` (unik per cabang + periode), nomor `SOB-<tahun><bulan akhir>-<cabang>`, `method
  MONTHLY`. Dikecualikan dari aturan "satu SO aktif per cabang", dari Hitung Ulang SO lama, dari layar SO Besar POS, dan
  kasir tidak bisa menambah item lewat POS. Item mencatat penghitung HRIS (`counted_by_hris_employee_id`,
  `counted_by_name`, `counted_at`). Pintu internal: `so-monthly/open` (hak kasir `stock_opname.create`, pelaku kantor),
  `so-monthly/count` dan `so-monthly/progress` (pelaku cukup bersesi HRIS — karyawan tanpa akun kasir; pagar
  `authorizeInternalHrisAccount`). Stok dibaca saat hitungan diterima; stok berubah hanya saat kantor menyetujui per
  barang di Back Office (delta, jalur SO Besar yang ada). Jawaban pintu tidak memuat angka stok/selisih.
- **HRIS** `feat/hris-so-count` (di atas SO-1, migrasi hris `0081`): `stock_count_periods`, `stock_counts`, view
  `pos_product_unit_ratios`. Kantor menekan **Buka SO Bulanan** di Penjaga Produk (periode berjalan). Karyawan membuka
  Saya › **Hitung SO**: barang jagaan per cabang, isi per satuan → satuan dasar, jendela konfirmasi wajib pilih, kirim
  per barang. Hanya penjaga aktif barang itu; terkirim = final (perubahan lewat Hitung Ulang SO-3); gagal kirim tersimpan
  dan bisa dikirim ulang.
- Keputusan Claude yang perlu owner ketahui: SO Bulanan dibuka **manual oleh kantor** tiap periode (bukan otomatis),
  karena dokumen SO di kasir butuh pelaku kantor berakun kasir. Pertanyaan T3 (mulai periode mana) jadi terjawab dengan
  sendirinya: periode pertama = saat kantor pertama kali menekan tombol itu.
- Belum di SO-2: SO serah terima karyawan keluar, peringatan kiriman belum diterima (SO-3), laporan barang rusak
  menunggu (SO-6).
- Tes: kasir integrasi 5 (DB lokal worktree) + HRIS aturan 13 + integrasi 8 (pintu kasir di-mock) lulus; typecheck
  backoffice dan HRIS lulus.

## 9. SO-3 Periksa kantor + Hitung Ulang — catatan implementasi (2026-12-04, belum diuji owner)

- **Kasir** `feat/so-monthly-review` (di atas `feat/so-monthly-count`, migrasi petshop `0076`, hanya tambah kolom): halaman
  Back Office › Stock Opname › tanda "SO Bulanan" → `/inventory/stock-opname/monthly/[id]`. Per barang: angka sistem,
  hitungan 1, hitungan 2, selisih akhir, nilai, penghitung, peringatan (K15: kiriman antar cabang `IN_TRANSIT` ke cabang
  ini; penjualan dalam 2 jam sebelum hitungan dikirim; laporan barang rusak `PENDING`, K12 hanya diperingatkan — belum
  ditahan). Aksi **Setujui** (jendela wajib pilih, stok dikoreksi lewat jalur SO Besar yang ada) atau **Hitung Ulang**
  (alasan wajib, sekali saja, tenggat 3 hari dan tidak lewat tanggal 25). SO Bulanan tidak memakai Tolak, angka fisik
  tidak bisa diubah kantor, dan barang yang menunggu hitung ulang tidak bisa disetujui. Pintu internal baru
  `so-monthly/recount`; `so-monthly/progress` sekarang memuat permintaan hitung ulang (tanpa angka).
- **HRIS** `feat/hris-so-recount` (di atas `feat/hris-so-count`, migrasi hris `0082`, tabel `stock_recounts`): Hitung SO
  menandai barang yang diminta hitung ulang (dibaca dari kasir saat layar dibuka), isian dibuka kosong (tetap buta),
  kirim sekali; terkirim = final.
- Belum di SO-3: notifikasi lonceng ke penjaga saat hitung ulang diminta (penjaga melihatnya saat membuka Hitung SO);
  penutupan SO Bulanan (tombol Selesai SO Besar yang ada dipakai apa adanya); tenggat lewat belum memblokir kirim.
- Tes: kasir integrasi 7 + tes rute SO lama 143 lulus (mock tes rute SO diperbaiki di branch SO-2); HRIS 22 lulus;
  typecheck kedua app lulus.

## 10. SO-4 Sambung gaji — rancangan (2026-12-04; U1–U7 disetujui owner 2026-12-03, lihat §10.5)

Tahap ini menyentuh **uang (slip gaji)** → risiko tinggi. Belum ada kode; owner membaca dan menjawab U1–U7 dulu.

### 10.1 Cara kerja (bahasa sederhana)

1. Setiap barang SO Bulanan yang **disetujui kantor** punya selisih akhir (hitungan terakhir − stok sistem) dan nilai
   selisih harga **modal** (kolom `stock_opname_items.variance_cost_value`, modal FIFO saat disetujui).
2. Selisih itu dicatat atas nama **penjaga barang itu** (U1) pada **periode gaji tanggal disetujui** (26–25). Disetujui
   sesudah tanggal 25 → otomatis ikut periode berikutnya (K9).
3. Per orang per periode: **total plus − total minus**. Hasil ≥ 0 → Rp0 (plus hangus, tidak dibawa). Hasil minus →
   potongan **kelompok (b) "Kehilangan barang dan minus kas"** di slip, satu baris "Selisih SO <periode> — <cabang>".
4. Pembagian mengikuti **mode cabang** (U2): *Per penjaga* = tiap orang menanggung hasilnya sendiri; *Dibagi rata* =
   hasil bersih cabang dibagi dengan rumus GAJ-77 yang sudah ada (bobot jabatan × hari kerja).
5. **Porsi kantor** (U3): persen yang ditanggung kantor dulu, sisanya ke karyawan.
6. **Training** (K10): barang yang disetujui saat penjaganya masih training tidak dihitung untuk orang itu — minusnya
   jadi beban kantor (U4).
7. **Terlambat**: lewat tanggal 25 masih ada barang jagaan yang belum dihitung → **denda** (U5) kelompok (a), ditambah
   catatan penilaian.
8. Potongan memakai mesin slip yang ada: urutan kelompok (a)→(d), bila gaji tidak cukup sisanya dibawa ke slip
   berikutnya (GAJ-75). Gaji bersih tidak pernah di bawah Rp0.

### 10.2 Contoh (angka karangan)

Periode 26 Nov – 25 Des, mode Per penjaga, porsi kantor 0%: barang A minus 2 (modal 15.000) = −30.000; barang B plus 1
(modal 12.000) = +12.000; barang C minus 1 (modal 5.000) = −5.000. Bersih = 12.000 − 35.000 = **−23.000** → potongan
Rp23.000. Bila porsi kantor 20% → potongan Rp18.400, kantor Rp4.600.

### 10.3 Pertanyaan owner (saran Claude dicetak tebal)

- **U1 Siapa yang menanggung satu barang:** **penjaga barang itu pada tanggal disetujui** (walau kantor memindahkan
  hitung ulang ke orang lain), atau orang yang menghitung terakhir?
- **U2 Mode bawaan:** **Per penjaga** untuk semua cabang (bisa diganti per cabang, berlaku mulai periode berikutnya),
  atau Dibagi rata?
- **U3 Porsi kantor:** **pakai angka "persen kantor" cabang yang sudah ada di Pengaturan › Tanggungan Kehilangan** (satu
  angka untuk kehilangan manual dan selisih SO), atau angka terpisah khusus SO?
- **U4 Training lulus di tengah periode:** **barang sebelum tanggal lulus tidak dihitung sama sekali (minus ke kantor,
  plus tidak mengurangi)**; barang sesudahnya dihitung normal.
- **U5 Denda terlambat:** **satu kali per orang per periode, nominal tetap** (pengaturan; bawaan Rp0 = mati sampai owner
  mengisi), atau per barang yang belum dihitung?
- **U6 Karyawan keluar:** selisih yang disetujui s.d. hari terakhirnya masuk slip terakhir; **yang disetujui sesudah
  slip terakhirnya ditutup → beban kantor** (tidak bisa ditagih lagi).
- **U7 Yang dilihat karyawan:** sesudah slip dibuat, karyawan melihat **daftar barang yang selisih (jumlah + nilai
  modal), tanpa angka stok sistem**, supaya potongan bisa diperiksa. Atau hanya total di slip?

### 10.4 Rincian teknis (untuk dikoding sesudah disetujui)

- **Baca data kasir** (migrasi hris, hanya view): `hris.pos_so_monthly_results` = item SO Bulanan (`stock_opnames.period_start
  is not null`) dengan `item_status = 'APPROVED'` dan selisih akhir ≠ 0: cabang kasir, produk, selisih akhir bertanda
  (`recount_variance_qty` bila ada, kalau tidak `variance_qty`), nilai modal (`variance_cost_value`), `decided_at`,
  penghitung HRIS. Penjaga dicari di `hris.product_guards` pada tanggal `decided_at` (WIB).
- **Aturan murni** `apps/hris/modules/payroll/rules/so-variance.ts`: `netSoVariance(rows)` (pola `netShortage`),
  pembagian mode Dibagi rata memakai `splitLoss` yang ada; tes aturan wajib (plus/minus/nol, porsi kantor, pembulatan,
  training, lintas periode).
- **Pengaturan bertanggal** (`modules/settings`, per cabang): `payroll.so_loss_mode` (`PER_GUARD`|`SHARED`),
  `payroll.so_late_fine` (rupiah per orang per periode). Porsi kantor sesuai jawaban U3.
- **Slip** (`server/payslip.ts`): baris kelompok (b) `sourceKey = so:<awal periode>:<cabang>`, `lineKind = SO_VARIANCE`;
  denda kelompok (a) `sourceKey = solate:<awal periode>:<cabang>`. Rincian per barang di `details`. Kunci yang sudah
  masuk slip ditutup tidak dihitung ulang (`slippedSourceKeys`).
- **Layar**: Potongan › Selisih SO (kantor: per cabang per periode, per orang, porsi kantor); Saya › slip menampilkan
  rincian sesuai U7.
- **Tidak berubah**: Kehilangan Barang manual (GAJ-77) tetap ada untuk kehilangan di luar SO; stok tidak disentuh tahap ini.
- **Uji**: tes aturan + integrasi DB lokal; lalu staging dengan data SO percobaan; owner memeriksa satu slip contoh
  sebelum rilis. Cara membatalkan: matikan dengan mode/porsi kantor 100% di pengaturan, atau batalkan baris di slip
  terbuka; rilis tanpa mengubah data lama.

### 10.5 Keputusan owner (2026-12-03, "ok saya setuju" atas semua saran)

- **U1**: penjaga barang itu pada saat kantor menyetujui (`decided_at`, WIB) yang menanggung.
- **U2**: mode bawaan **Per penjaga** semua cabang; bisa diganti per cabang lewat pengaturan bertanggal.
- **U3**: porsi kantor = angka `payroll.loss_office_percent` cabang yang sudah ada (satu angka untuk kehilangan manual dan selisih SO).
- **U4**: barang yang disetujui saat penjaganya berstatus Training tidak dihitung untuk orang itu (minus ke kantor, plus tidak mengurangi).
  Catatan: Training → Karyawan lewat Promosi berlaku awal periode, jadi status dibaca pada tanggal disetujui.
- **U5**: denda terlambat satu kali per orang per periode, nominal tetap `payroll.so_late_fine` (bawaan Rp0 = mati).
- **U6**: selisih yang disetujui sesudah slip terakhir orang yang keluar ditutup = beban kantor.
- **U7**: karyawan melihat daftar barang yang selisih (jumlah + nilai modal) di rincian slip, tanpa angka stok sistem.

### 10.6 Catatan implementasi SO-4 (2026-12-04, belum diuji owner)

- Migrasi hris **0083** (hanya view + isi awal pengaturan): `hris.pos_so_monthly_items` (barang SO Bulanan kasir: selisih akhir,
  nilai modal, waktu disetujui/hitung ulang sebagai timestamptz; tanpa stok sistem). Pengaturan `payroll.so_loss_mode`
  (bawaan `PER_GUARD`) dan `payroll.so_late_fine` (bawaan 0), sasaran ALL/BRANCH, berlaku tanggal 26, wajib diumumkan.
- Aturan murni `modules/payroll/rules/so-variance.ts` (+ 12 tes): `netSo`, `afterOffice`, `settleSo` (Per penjaga / Dibagi
  rata lewat `splitLoss`), `lateProducts`.
- Server `modules/payroll/server/so-variance.ts`: periode barang = tanggal disetujui WIB; penjaga = `product_guards` yang
  aktif pada `decided_at`; Training/Pemilik-GM dibaca dari penempatan pada tanggal disetujui. Dibagi rata: yang ikut
  menanggung = `lossHolders` (GAJ-77) tanpa orang Training. Persen kantor belum diisi → tidak ada potongan (layar memberi
  tanda merah).
- Slip: kelompok (b) `so:<periode>:<cabang>` (susulan sesudah slip ditutup `…@<periode slip>`, seperti minus kas POS);
  kelompok (a) denda `solate:<periode>:<cabang>`. Denda hanya bila periode sudah lewat dan SO Bulanan cabang dibuka:
  barang jagaan pada akhir periode yang belum terkirim sebelum 26 pukul 00.00 WIB, atau hitung ulang yang belum dikirim.
- Layar: Potongan › Selisih SO (`/deductions/so-variance`), tab Selisih SO Bulanan di Tanggungan Kehilangan (ubah semua
  cabang; nilai per cabang belum ada layarnya, mesin sudah membaca bila diisi). Rincian slip menampilkan daftar barang (U7).
- Belum: pemberitahuan ke karyawan saat selisih disetujui; "penilaian" untuk yang terlambat (hanya denda).
- Tes integrasi `so-variance.integration.test.ts` (7): Per penjaga + persen kantor, training, hitung ulang, lintas tanggal
  25 WIB, denda (mati/isi/belum lewat/hitung ulang terbuka), Dibagi rata, layar kantor.

## 11. SO-5 Gudang: Tugas Hitung Bantuan + bonus helper — rancangan (2026-12-03, menunggu persetujuan owner)

Tahap ini menyentuh **uang (bonus di slip gaji)** → rancangan dibaca owner dulu, baru dikoding (pola sama dengan SO-4).
Dasar: K13. Tidak mengubah stok, tidak mengubah cara kantor menyetujui di Back Office (SO-3), tidak mengubah potongan SO-4.

### 11.1 Cara kerja (bahasa sederhana)

1. Cabang gudang memakai mode **Satu penanggung** (SO-1): semua barang dijaga kepala gudang; dialah yang menanggung
   selisih (SO-4).
2. Saat SO Bulanan dibuka, kepala gudang membuka **Hitung SO › Tugas Bantuan**, memilih seorang helper/driver dan
   **memilih barang** yang harus dihitung helper itu → **Tugas Hitung Bantuan**.
3. Helper membuka Saya › Hitung SO di HP-nya: tampil barang tugasnya, dihitung **buta** (sama seperti penjaga), kirim per
   barang. Barang itu hilang dari daftar kepala gudang selama ditugaskan (tidak bisa dihitung dua orang).
4. Kantor memeriksa di Back Office seperti biasa (OK / Hitung Ulang). Hitung Ulang dikerjakan **helper yang sama**.
5. Bila **semua barang di tugas itu sudah disetujui kantor** (final) → tugas **Selesai** → bonus nominal tetap lahir
   di Buku Bonus (jenis baru "Hitung SO"), langsung **Disahkan**, masuk slip periode berjalan.
6. Selisih barang tetap ditanggung **kepala gudang** (penjaga), bukan helper — helper hanya dibayar untuk tenaganya.
7. Bonus **tidak pernah hangus** (K13): bila slip periode itu sudah ditutup → masuk slip berikutnya; bila helper sudah
   keluar → tagihan luar slip (jalur yang sudah ada untuk Bonus Promo).

### 11.2 Contoh (angka karangan)

Pengaturan bonus Rp25.000 per tugas. Kepala gudang membuat 2 tugas untuk Driver A (rak 1: 40 barang, rak 2: 35 barang).
Rak 1 semua disetujui 20 Des → bonus Rp25.000 masuk slip periode 26 Nov–25 Des. Rak 2 ada 1 barang Hitung Ulang dan baru
disetujui 27 Des → bonus Rp25.000 masuk slip periode berikutnya. Barang rak 2 minus 3 → potongan ke kepala gudang (SO-4).

### 11.3 Pertanyaan owner (saran Claude dicetak tebal)

- **G1 Siapa boleh jadi helper:** **karyawan aktif yang penempatannya di cabang gudang itu, selain kepala gudang**
  (termasuk training), atau juga karyawan cabang lain (driver yang ditempatkan di toko)?
- **G2 Cegah bonus dipecah-pecah:** "per tugas" bisa disalahgunakan (1 barang = 1 tugas = 1 bonus). Saran: **tugas wajib
  berisi minimal N barang (pengaturan, bawaan 20) dan paling banyak 1 tugas per helper per periode untuk tiap cabang**;
  kepala gudang tetap boleh menambah barang ke tugas yang belum selesai. Atau batas lain?
- **G3 Nominal mana yang dipakai bila pengaturan diubah:** **nominal yang berlaku pada periode SO-nya** (bukan tanggal
  disetujui), supaya helper tahu bayarannya sejak menerima tugas.
- **G4 Berhenti tanpa pemberitahuan:** aturan gaji yang ada (GAJ-58) membuat semua bonus yang belum masuk slip **Hangus**
  bila orang berhenti tanpa pemberitahuan. Bonus Hitung SO: **dikecualikan (tetap dibayar, sesuai "tidak pernah hangus")**,
  atau ikut aturan GAJ-58?
- **G5 Kepala gudang membatalkan / mengganti helper:** **boleh selama helper belum mengirim satu pun hitungan di tugas itu;
  sesudah ada hitungan, hanya kantor yang bisa memindah (dengan alasan) — bonus tetap ke helper awal bila tugas selesai**,
  atau bonus dibagi?
- **G6 Hanya gudang?** **Ya, Tugas Bantuan hanya untuk cabang bermode Satu penanggung**; toko biasa tidak (semua
  karyawannya sudah penjaga).
- **G7 Penilaian:** helper yang hitungannya banyak diminta Hitung Ulang — dicatat ke penilaian? Saran: **belum di tahap
  ini** (cukup tampil di layar kantor), dibahas bersama "penilaian" denda terlambat.

### 11.4 Rincian teknis (untuk dikoding sesudah disetujui)

- **Migrasi hris** (kunci hris, hanya menambah): `stock_help_tasks` (cabang, periode, kepala gudang, helper, status
  `OPEN|DONE|CANCELLED`, nominal terkunci saat dibuat, alasan batal/pindah), `stock_help_task_items` (tugas, barang; satu
  barang hanya di satu tugas hidup per cabang+periode). Buku Bonus: jenis baru `SO_HELP` + kolom `stock_help_task_id`
  (pola `PROMO`/`promo_report_id`), `origin_key = SO_HELP:<tugas>`. Pengaturan bertanggal `payroll.so_help_bonus` (rupiah per
  tugas, bawaan 0 = mati) dan `payroll.so_help_min_items` (bawaan 20), per cabang, berlaku tgl 26.
- **Hitung SO** (`modules/stock/server/counts.ts`): `submitCount`/`submitRecount` menerima helper bila barangnya ada di tugas
  hidup miliknya; penjaga ditolak untuk barang yang sedang ditugaskan. Pintu kasir `so-monthly/count` tetap — penghitung
  tercatat helper (kolom `counted_by_hris_employee_id` yang ada).
- **Selesai tugas**: pekerjaan berkala + saat layar dibuka membaca status barang dari kasir (view yang ada di SO-4,
  `hris.pos_so_monthly_items`); semua barang tugas `APPROVED` → tugas DONE + baris bonus (satu transaksi, idempoten lewat
  `origin_key`). Penulis tunggal `recordSoHelpBonus` (pola `recordPromoBonus`): GM/Pemilik tanpa baris, di luar daftar gaji →
  Ditahan; slip terkunci → periode berikutnya; mantan karyawan → `syncOffSlipClaimsQuietly`.
- **Slip**: Bonus Hitung SO tampil di kelompok bonus seperti jenis lain; pengecualian GAJ-58 sesuai jawaban G4.
- **Layar**: kepala gudang — Hitung SO › Tugas Bantuan (buat, tambah barang, batal); helper — barang tugas di Hitung SO
  + status bonus; kantor — Penjaga Produk › daftar tugas per periode (pindah helper dengan alasan); Buku Bonus — jenis
  "Hitung SO".
- **Tidak berubah**: potongan selisih SO-4 tetap ke penjaga; stok dan persetujuan Back Office tidak disentuh.
- **Uji**: tes aturan (minimal barang, satu tugas per helper, selesai bila semua disetujui, nominal terkunci, tidak dobel,
  slip terkunci → periode berikutnya, mantan karyawan) + integrasi DB lokal; lalu staging. Cara membatalkan: nominal 0 di
  pengaturan mematikan bonus baru; baris bonus yang salah dibatalkan lewat Buku Bonus sebelum slip ditutup.

### 11.5 Keputusan owner (2026-12-03)

- **G1** setuju: helper = karyawan aktif berpenempatan di cabang gudang itu (termasuk training), selain kepala gudang.
- **G2** setuju minimal barang per tugas (bawaan 20), **tetapi satu helper boleh menerima beberapa tugas per periode**
  ("dibuat bisa beberapa kali") — batas "1 tugas per helper per periode" DIHAPUS.
- **G3** setuju: nominal yang berlaku pada periode SO-nya, dikunci saat tugas dibuat.
- **G4** setuju: Bonus Hitung SO **dikecualikan dari GAJ-58** — tidak hangus walau berhenti tanpa pemberitahuan.
- **G5** owner meminta saran Claude (lihat jawaban di chat; menunggu konfirmasi).
- **G6** setuju: hanya cabang bermode Satu penanggung.
- **G7** setuju: belum masuk penilaian.
- **G5** setuju saran Claude (2026-12-03): sebelum ada hitungan, kepala gudang boleh membatalkan / mengganti helper;
  sesudah ada hitungan, hanya kantor yang bisa memindah sisa barang (alasan wajib). Bonus tugas dibagi **sebanding jumlah
  barang yang dihitung tiap helper** (hitungan terakhir yang disetujui), otomatis; sisa pembulatan ke helper dengan barang
  terbanyak.

### 11.6 Catatan implementasi SO-5 (2026-12-04, belum diuji owner)

- Migrasi hris **0084** (hanya menambah): `stock_help_tasks`, `stock_help_task_items`, `stock_help_task_moves` (riwayat ganti
  helper, hanya bertambah; tugas dan barang tidak bisa dihapus), kolom `bonus_entries.stock_help_task_id` + jenis `SO_HELP`.
  Isi awal pengaturan `payroll.so_help_bonus` = 0 (mati sampai owner mengisi) dan `payroll.so_help_min_items` = 20.
  Pengaturannya di Pengaturan › Tanggungan Kehilangan › tab Selisih SO Bulanan (satu dialog dengan pengaturan SO-4).
- Server `modules/stock/server/help.ts`, aturan `rules/help.ts`; pintu tulis Buku Bonus `modules/payroll/server/so-help-bonus.ts`
  (`recordSoHelpBonus`, satu-satunya penulis `SO_HELP`, `origin_key SO_HELP:<tugas>:<orang>`). Kepala gudang = penanggung
  cabang bermode Satu penanggung; layar di Saya › Hitung SO (bagian Tugas Hitung Bantuan). Kantor: kartu Tugas Hitung
  Bantuan di Penjaga Produk (Pindah helper beralasan). API `/api/stock/counts` jenis `help-*`.
- Barang yang ditugaskan hilang dari daftar hitung penjaga; hitungan / hitung ulang barang tugas hanya oleh helper yang
  **sekarang** memegang tugas. Akibatnya: bila kantor memindah tugas, hitung ulang barang lama dikerjakan helper baru
  (bonus tetap dibagi menurut penghitung terakhir). Barang yang sudah dihitung penjaga tidak bisa ditugaskan.
- Tugas Selesai dicek saat layar Hitung SO (kepala gudang) / Penjaga Produk dibuka dan oleh pekerjaan harian
  `product-guards-daily` 05.10 WIB → bonus bisa muncul paling lambat besok pagi sesudah barang terakhir disetujui.
- Periode bonus = periode tanggal tugas selesai; bila slip orang itu untuk periode itu sudah ditutup → periode berikutnya.
  GM/Pemilik tanpa baris. G4: baris `SO_HELP` dilewati (tidak Hangus) di slip terakhir berhenti tanpa pemberitahuan
  (bulanan dan mingguan), tetap Disahkan → tagihan luar slip sesudah slip terakhir dibayar.
- Tes: aturan 5 + integrasi 5 (`modules/stock`) + tambahan di tes slip terakhir GAJ-58 (`payslip-reopen`) lulus.

## 12. SO-6 Laporan Barang Rusak di HRIS + hapus "HILANG" + sembunyikan SO POS — disetujui owner 2026-12-03

Dasar: K12 dan K14. Tahap ini **tidak menyentuh gaji** dan **tidak mengubah cara stok dipotong**: laporan barang rusak
tetap baru memotong stok saat kantor menyetujui (jalur Back Office yang ada). Yang berubah: tempat melapor bertambah
(HP karyawan lewat HRIS), pilihan alasan "Hilang" hilang, barang yang laporannya masih menunggu benar-benar ditahan di
SO Bulanan, dan menu SO kasir di POS bisa disembunyikan dengan satu saklar.

### 12.1 Cara kerja (bahasa sederhana)

1. Karyawan menemukan barang rusak / kedaluwarsa → buka HRIS › Saya › **Lapor Barang Rusak** di HP: pilih cabang,
   cari barang cabang itu, isi jumlah per satuan, **foto wajib per barang**, alasan **Rusak** atau **Kedaluwarsa**,
   catatan. Kirim → masuk antrean persetujuan Back Office yang sama dengan laporan dari kasir.
2. Karyawan melihat daftar laporannya sendiri + status (Menunggu / Disetujui / Ditolak + alasan tolak).
3. Kantor memutuskan di Back Office seperti sekarang. Disetujui → stok dipotong, kerugian = beban kantor (tidak ada
   minus di SO bagi penjaga). Ditolak → stok tidak dipotong → bila barangnya memang tidak ada, muncul sebagai minus SO →
   ditanggung penjaga (K12; sudah otomatis lewat SO-4, tidak perlu kode gaji baru).
4. **Hilang** tidak lagi bisa dilaporkan (POS maupun HRIS): barang hilang = minus SO = tanggungan penjaga.
5. Selama ada laporan barang rusak **menunggu** untuk suatu barang di cabang itu, kantor **tidak bisa menyetujui** barang
   itu di SO Bulanan (sekarang hanya peringatan). Putuskan laporannya dulu, baru setujui SO-nya.
6. Saat menghitung, penjaga **ikut menghitung barang rusak yang laporannya belum diputuskan** (stok sistem belum
   dipotong). Layar Hitung SO memberi petunjuk itu pada barang yang punya laporan menunggu — tanpa menampilkan angka.
7. Sesudah satu periode berdampingan, owner menyalakan saklar **Sembunyikan SO di POS** → menu Stock Opname hilang dari
   POS kasir. SO Besar oleh kantor di Back Office tidak berubah.

### 12.2 Contoh (angka karangan)

Penjaga A menemukan 2 sak pakan sobek tgl 20 → lapor lewat HP. Tgl 22 ia menghitung SO: rak berisi 10 sak termasuk 2
yang sobek → ia isi 10. Kantor menyetujui laporan rusak tgl 23 (stok sistem 10 → 8), lalu menyetujui SO barang itu:
fisik 10 dikurangi pergerakan sesudah hitungan (2 rusak) = 8 → selisih 0, penjaga tidak menanggung apa pun. Bila laporan
itu ditolak, stok tetap 10, dan bila 2 sak itu memang dibuang, SO berikutnya menunjukkan minus 2 → tanggungan penjaga.

### 12.3 Pertanyaan owner (saran Claude dicetak tebal)

- **B1 Siapa boleh melapor di HRIS:** **semua karyawan aktif yang penempatannya di cabang itu (termasuk training dan
  gudang), untuk barang apa saja di cabang itu** — bukan hanya barang jagaannya — karena kerusakan bisa ditemukan siapa
  saja.
- **B2 Laporan di POS kasir:** **tetap ada berdampingan** (kasir di meja kasir tetap bisa melapor), hanya pilihan Hilang
  yang dihapus. Atau ikut disembunyikan bersama saklar SO?
- **B3 Laporan lama beralasan Hilang:** **tetap tampil apa adanya di riwayat dan laporan kerugian; yang masih menunggu
  tetap bisa diputuskan kantor** (tidak diubah otomatis).
- **B4 Barang ditahan:** **tombol Setujui SO dikunci** selama ada laporan barang rusak menunggu untuk barang itu (bukan
  sekadar peringatan), plus aturan hitung no. 6 di atas. Akibatnya: bila laporan baru diputuskan sesudah tgl 25, selisih
  barang itu masuk gaji periode berikutnya (K9) — **penjaga tidak didenda** karena hitungannya sudah terkirim.
- **B5 Saklar Sembunyikan SO di POS:** **satu saklar untuk semua cabang di Back Office › Pengaturan, bawaan MATI** (menu
  tetap tampil sampai owner menyalakan). Atau per cabang?
- **B6 Pemberitahuan ke pelapor:** **cukup status di daftar "Laporan Saya"** (tanpa lonceng) di tahap ini.

### 12.5 Keputusan owner (2026-12-03)

Owner menyetujui **semua saran B1–B6** ("ok semua tuju"). Satu penyesuaian letak: saklar B5 ditaruh di halaman
**Back Office › Stock Opname** (dekat tempat SO dikelola), bukan di Pengaturan; tetap satu saklar untuk semua cabang,
bawaan MATI, hanya Owner/GM yang bisa mengubah, tercatat di log audit.

### 12.4 Rincian teknis (untuk dikoding sesudah disetujui)

- **Migrasi petshop 0077** (kunci petshop): `damaged_goods.reported_by_id` boleh kosong; kolom baru `reported_via`
  (`POS`|`HRIS`, bawaan `POS`), `hris_employee_id`, `hris_employee_name`, `client_ref` (unik, cegah laporan dobel saat
  kirim ulang); syarat: `reported_by_id` atau `hris_employee_id` terisi. Tidak ada data yang diubah.
- **Back Office**: hitung estimasi kerugian dipindah ke `lib/services/damaged-goods-report.ts` (dipakai POS dan HRIS).
  Pintu internal `POST /api/internal/hris/damaged-goods` (foto disimpan lewat penyimpanan unggahan kasir yang ada, jadi
  layar persetujuan tetap bisa menampilkannya) dan `GET` laporan milik seorang karyawan. Hapus `HILANG` dari isian POS
  (label lama tetap). Layar persetujuan & laporan: nama pelapor HRIS "(lewat HRIS)". SO Bulanan: Setujui ditolak (409)
  bila ada `damaged_goods` PENDING untuk barang+cabang itu; `so-monthly/progress` menandai barang tersebut (tanpa angka).
  Saklar `app_settings` kunci `pos.hide_stock_opname`: menu POS disembunyikan dan halaman/API SO POS menolak kasir.
- **HRIS** (tanpa migrasi bila memungkinkan): `modules/stock` layar Lapor Barang Rusak + Laporan Saya; daftar barang
  dari view kasir yang sudah dipakai Hitung SO; hak = karyawan aktif berpenempatan di cabang (B1). Tanda "ada laporan
  barang rusak menunggu" di Hitung SO.
- **Urutan rilis**: petshop 0077 + pintu internal Back Office lebih dulu, baru HRIS.
- **Uji**: tes rute internal (hak, foto wajib, alasan, dobel), tes kunci Setujui SO, tes saklar, tes layar HRIS; lalu
  staging. **Cara membatalkan**: saklar dimatikan lagi; migrasi hanya melonggarkan/menambah kolom (laporan lama utuh).
