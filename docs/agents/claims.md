<!-- markdownlint-disable MD013 -->

# Klaim Pekerjaan Paralel

Papan tulis bersama untuk beberapa orang/agent yang mengerjakan repo ini sekaligus.
Isinya tiga hal: **kunci migrasi**, **siapa sedang pegang apa**, dan **peta domain**
untuk membagi pekerjaan supaya tidak saling menabrak.

## Cara menggunakan papan ini

Alur klaim, kunci, branch, dan pelepasannya mengikuti [AGENTS.md](../../AGENTS.md#klaim-migrasi-dan-worktree).
Baca versi `origin/staging` setelah fetch. `pnpm merge:local staging` menolak branch `feat/`/`fix/` yang belum tercantum di sini.
File ini menyimpan pemegang dan path; aturan development tidak disalin ulang di sini.

Pekerjaan `docs/staging-development-rules` adalah transisi atas instruksi owner;
klaimnya mengikuti integrasi aturan ke `staging`, tanpa update langsung ke `main`.

---

## Kunci migrasi

| Aliran | Pemegang |
|---|---|
| `petshop` | — |
| `auth` | — |
| `logistics` | — |
| `hris` | — |

Satu pemegang per aliran; semua branch terintegrasi ke `staging` (`dev_hris` pensiun 2026-12-08).
Pembaruan pemegang dilakukan melalui batch koordinasi lokal ke `staging`.

---

## Klaim aktif

Kolom **Siapa** dan **Mulai** diisi saat pekerjaannya benar-benar diambil. Baris tanpa
pengambil = sudah dipetakan, belum dikerjakan.

| Branch | Siapa | Domain | Path utama | Mulai |
|---|---|---|---|---|
| `fix/hris-team-waiting-tab` | Claude | HRIS Kehadiran: tab Menunggu keputusan di Perlu Dijelaskan Tim dan Lembur Tim gagal dibuka (tanpa migrasi) | `apps/hris/modules/attendance/server/{clarification,overtime}.ts` beserta tes integrasinya | 2027-01-02 |


Alpha Marketing/Finance dan persen kantor kehilangan HRIS (`fix/hris-alpha-kantor`; migrasi hris `0102`) terintegrasi ke staging (2027-01-01), menunggu uji; klaim dan kunci `hris` dilepas.

Letak tonase di nota (`feat/bo-nota-tonase-kiri`, tanpa migrasi) terintegrasi ke staging (2027-01-01), menunggu uji cetak; klaim dilepas.

Pratinjau dan unduh PDF slip gaji HRIS (`feat/hris-slip-pdf`, tanpa migrasi) terintegrasi ke staging (2027-01-01), menunggu uji owner; klaim dilepas.

Kehilangan barang dan gaji periode lalu HRIS (`feat/hris-kehilangan-periode-lalu`; migrasi hris `0101`) terintegrasi ke staging (2027-01-01), menunggu uji owner; klaim dan kunci `hris` dilepas.

Batalkan pembayaran Hutang Supplier (`feat/bo-batal-bayar-supplier`; migrasi petshop `0101`) terintegrasi ke staging (2026-12-30), menunggu uji owner; klaim dan kunci `petshop` dilepas.

HRIS gaji pertama untuk periode lalu (`fix/hris-gaji-periode-lalu`; tanpa migrasi) terintegrasi ke staging (2026-12-30), menunggu uji owner; klaimnya dilepas.

Batas persetujuan Owner untuk PO harga menyusul (`fix/po-owner-limit-unpriced`; tanpa migrasi) terintegrasi ke staging (2026-12-29), menunggu uji owner; klaimnya dilepas.

Lima perbaikan bongkaran → PO (`feat/bo-po-bongkaran` dan `feat/hris-perbaikan-bongkaran`, yang kedua bertumpuk di atas `feat/hris-slip-bongkaran`; tanpa migrasi) terintegrasi ke staging (2026-12-29), tayang produksi 2026-12-29 (PR #194); klaimnya dilepas.

Slip Upah Bongkaran HRIS (`feat/hris-slip-bongkaran`: slip ringkas, cetak, Panduan Laporan Bongkaran, foto dari kamera atau galeri; tanpa migrasi) terintegrasi ke staging (2026-12-29), tayang produksi 2026-12-29 (PR #194); klaimnya dilepas.

Cegah pelunasan dobel uang driver Tahap 1 (`feat/bo-kunci-piutang-driver`: tanya + tandai saat pelunasan, uang yang sama/lain, catatan driver salah, uang untuk nota lama; migrasi petshop `0097` + logistics `0037`) terintegrasi ke staging (2026-12-16), menunggu uji owner; klaim dan kunci `petshop` + `logistics` dilepas.

Fondasi akun pusat L1a dan layanan sesi/kredensial L1b sudah terintegrasi ke dev_hris dan staging lewat merge lokal. Adapter backoffice L1c (mode legacy/central, bawaan legacy) dan HRIS L1d (login HRIS, pintu provisioning, migrasi auth 0003) terintegrasi ke dev_hris; klaim dan kunci `auth` dilepas. HRIS L1e (env staging, check-env, runbook auth pusat) dan L1f (jembatan token lama bertenggat) juga terintegrasi ke dev_hris dan klaimnya dilepas. HRIS L2b (`feat/hris-l2b-access`: hak akses, cabang, jabatan, migrasi hris `0001`) terintegrasi ke dev_hris dan staging (2026-11-01); klaim dan kunci `hris` dilepas. HRIS L2c (`feat/hris-l2c-employees`: data induk karyawan, migrasi hris `0002`, fungsi akun dari HRIS di `packages/auth`, job `employee-status-apply`) terintegrasi ke dev_hris dan staging (2026-11-01); klaim dan kunci `hris` dilepas. Poles ikon menu HRIS (`feat/hris-nav-icons`) terintegrasi ke dev_hris dan staging (2026-11-01); klaimnya dilepas. Pematenan tampilan HRIS tahap 1 (`feat/hris-ui-shell`, `feat/hris-access-compact`) terintegrasi ke dev_hris dan staging (2026-11-01); klaimnya dilepas. Perbaikan gulir menu samping (`fix/hris-shell-scroll`) terintegrasi ke dev_hris dan staging (2026-11-01); klaimnya dilepas. HRIS L2d (`feat/hris-l2d-accounts`: Akun & Tautan, fungsi akun HRIS di `packages/auth`, pintu internal backoffice `backoffice-access`, tanpa migrasi) terintegrasi ke dev_hris dan staging (2026-11-01); klaimnya dilepas. HRIS L2e (`feat/hris-l2e-settings`: Pengaturan bertanggal + jejak perubahan, migrasi hris `0003`) terintegrasi ke dev_hris dan staging (2026-11-01); klaim dan kunci `hris` dilepas. HRIS Apa yang baru + tanda Baru (`feat/hris-changelog`, migrasi hris `0004`) terintegrasi ke dev_hris dan staging, aturannya (`docs/hris-changelog-rule`) terintegrasi ke staging (2026-11-01); klaim dan kunci `hris` dilepas. HRIS L2f-1 (`feat/hris-l2f1-requests`: Mesin Pengajuan, Ubah data diri, Pemberitahuan, Beranda dasar, migrasi hris `0005`) terintegrasi ke dev_hris dan staging (2026-11-01); klaim dan kunci `hris` dilepas. HRIS L2f-2 (`feat/hris-l2f2`: usulan Pengaturan Jabatan, pemilik lain diberi tahu, lupa password + kode GM, migrasi hris `0006` dan auth `0004`) terintegrasi ke dev_hris dan staging (2026-11-01); klaim dan kunci `hris` serta `auth` dilepas. Urutan Apa yang baru HRIS (`fix/hris-changelog-urutan`) terintegrasi ke dev_hris dan staging (2026-11-01); klaimnya dilepas. HRIS L2g kode (`feat/hris-l2g-load`: jabatan Belum ditentukan, skrip muat, migrasi hris `0007`) terintegrasi ke dev_hris dan staging (2026-11-01); klaim dan kunci `hris` dilepas. HRIS L3b (`feat/hris-l3b-attendance`: absen, perbantuan, foto absen, migrasi hris `0009`) terintegrasi ke dev_hris dan staging (2026-11-01); klaim dan kunci `hris` dilepas. HRIS L3c (`feat/hris-l3c-review`: tinjau absen, koreksi absen, catatan hari, rekap, Kehadiran Saya, mesin `attendance-pattern-scan`, migrasi hris `0010`) terintegrasi ke dev_hris dan staging (2026-11-02); klaim dan kunci `hris` dilepas. Perbaikan tes L3b agar tidak bergantung jam (`fix/hris-l3b-test-clock`, hanya tes) terintegrasi ke dev_hris dan staging (2026-11-02); klaimnya dilepas. HRIS L3e (`feat/hris-l3e-days-off`: libur dan tukar, mesin `days-off-daily`, migrasi hris `0012`) terintegrasi ke dev_hris dan staging (2026-11-02); klaim dan kunci `hris` dilepas. HRIS L3d (`feat/hris-l3d-end-of-day`: Laporan Pulang, Serah Terima, Lapor Masalah, Sudah Pindah Cabang, migrasi hris `0011`) terintegrasi ke dev_hris dan staging (2026-11-02); klaim dan kunci `hris` dilepas. HRIS L3g (`feat/hris-l3g-clarification`: Perlu Dijelaskan dan alpha, mesin `clarification-daily`, migrasi hris `0014`) terintegrasi ke dev_hris dan staging (2026-11-02); klaim dan kunci `hris` dilepas. HRIS L3f (`feat/hris-l3f-absence`: izin, sakit, cuti, Cabut persetujuan, mesin `absence-daily`, migrasi hris `0013`) terintegrasi ke dev_hris dan staging (2026-11-02); klaim dan kunci `hris` dilepas. HRIS L3h (`feat/hris-l3h-overtime`: Lembur, mesin `overtime-daily`, migrasi hris `0015`) terintegrasi ke dev_hris dan staging (2026-11-02); klaim dan kunci `hris` dilepas. Mutasi Stok kolom Pelanggan / Tujuan + referensi diklik (`feat/stock-logs-counterparty`, tanpa migrasi; ikut menambah satu baris `apps/backoffice/lib/new-features.ts`) terintegrasi ke staging (2026-11-02); klaimnya dilepas. Laporan Minus Kasir (`feat/cashier-variance`, tanpa migrasi; pengaturan di `app_settings`) terintegrasi ke staging (2026-11-02); klaimnya dilepas. Minus Kasir gabung per nama (`feat/cashier-variance-by-name`, tanpa migrasi) terintegrasi ke staging (2026-11-02); klaimnya dilepas. Rincian per cabang Minus Kasir (lanjutan `feat/cashier-variance-by-name`, tanpa migrasi) terintegrasi ke staging (2026-11-02); klaimnya dilepas. Ganti Satuan Dasar 1 klik di Migrasi Satuan Stok (`feat/base-uom-change`, tanpa migrasi; ikut menyentuh satu pesan di `apps/backoffice/app/api/bo/master-data/products/[id]/route.ts` dan satu baris `apps/backoffice/vitest.stock-integration.config.ts`) terintegrasi ke staging (2026-11-02); klaimnya dilepas. HRIS L4a (`feat/hris-l4a-salary`: Komponen Gaji, mesin `salary-proposal-expire`, migrasi hris `0016`) terintegrasi ke dev_hris dan staging (2026-11-02); klaim dan kunci `hris` dilepas. HRIS L4b (`feat/hris-l4b-attendance-pay`: Potongan & Lembur, Hitungan Kehadiran, Tiadakan Potongan, Aturan Potongan, migrasi hris `0017`) terintegrasi ke dev_hris dan staging (2026-11-04); klaim dan kunci `hris` dilepas. HRIS L4c-1 (`feat/hris-l4c1-losses`: Kehilangan Barang, Minus Kas, Tautan Akun Kasir, migrasi hris `0018`) dan L4c-2 (`feat/hris-l4c2-other-deductions`: Potongan Lain, Keberatan Potongan, tab Potongan, migrasi hris `0019`) terintegrasi ke dev_hris dan staging (2026-11-03); klaim dan kunci `hris` dilepas. HRIS L4d-1 (`feat/hris-l4d1-bonus`: Buku Bonus grooming & ongkir, Pasangkan Groomer, mesin `bonus-sync`, migrasi hris `0020`) dan L4d-2 (`feat/hris-l4d2-funds`: Bonus Bebas, Dana Disiplin & Dana Tidak Hadir, migrasi hris `0021`) terintegrasi ke dev_hris dan staging (2026-11-03); klaim dan kunci `hris` dilepas. Di luar klaim tertulis: satu baris penyiapan tes di `apps/hris/modules/accounts/server/recovery.integration.test.ts` dan berkas baru `packages/hris-db/test-stubs/petshop-pos.sql`, `packages/shared/src/utils/cashier-variance*`. HRIS L4e-1 (`feat/hris-l4e1-payslip`: Periode Slip, Tutup Slip, Cetak, migrasi hris `0022`) dan L4e-2 (`feat/hris-l4e2-reopen`: Buka kembali, slip terakhir + Piutang Lain, Koreksi Periode Lalu, migrasi hris `0023`) terintegrasi ke dev_hris dan staging (2026-11-03); klaim dan kunci `hris` dilepas. HRIS L4f-1 (`feat/hris-l4f1-pay`: Bayar Slip, Jadwal Bayar, Daftar Transfer, Sumber Uang, migrasi hris `0024`) dan L4f-2 (`feat/hris-l4f2-off-slip`: Bayar di luar slip, Ringkasan Gaji, migrasi hris `0025`) terintegrasi ke dev_hris dan staging (2026-11-03); klaim dan kunci `hris` dilepas. HRIS L4g-1 (`feat/hris-l4g1-self-pay`: Pendapatan Saya, Slip Saya, migrasi hris `0026`), L4g-2 (`feat/hris-l4g2-objection`: Keberatan slip, migrasi hris `0027`), dan L4g-3 (`feat/hris-l4g3-former-totals`: akses terbatas mantan karyawan, Total Diterima per Orang, migrasi hris `0028`, opsi `hrisOnly` di `packages/auth` tanpa migrasi auth) terintegrasi ke dev_hris dan staging (2026-11-03); klaim dan kunci `hris` dilepas. Di luar klaim tertulis L4g-3: `apps/hris/middleware.ts`, `apps/hris/app/(app)/template.tsx`, `apps/hris/lib/former-access.ts`, `apps/hris/app/(app)/profil/page.tsx`. HRIS L5a (`feat/hris-l5a-advances`: Kasbon ajukan sampai uang diberikan + cicilan di slip, migrasi hris `0029`) dan L5b (`feat/hris-l5b-advances`: tunda, pelunasan, hapus utang, ubah jadwal, Kasbon Khusus, ganti slip utama, Uang Kasbon, migrasi hris `0030`) terintegrasi ke dev_hris dan staging (2026-11-03); klaim dan kunci `hris` dilepas. HRIS L6 (`feat/hris-l6-logistics`: Logistik Minimal — Mobil & Rute, Trip, Trip Saya, Ritase, Absen Trip, mesin `logistics-daily`, migrasi logistics `0001` dan hris `0031`) terintegrasi ke dev_hris dan staging (2026-11-03); klaim dan kunci `logistics` serta `hris` dilepas. HRIS L7a (`feat/hris-l7a-trip-rates`: Tarif Ritase, Upah Ritase, Jenis Upah, syarat bertarif di Logistik, mesin `trip-wage-daily`, migrasi logistics `0002` dan hris `0032`) terintegrasi ke dev_hris dan staging (2026-11-03); klaim dan kunci `logistics` serta `hris` dilepas. Di luar klaim tertulis L7a: `apps/hris/lib/trip-wage-sync.ts` dan catatan implementasi di `docs/work/specs/2026-11-03-hris-l7-gaji-driver-design.md`. HRIS L7b-1 (`feat/hris-l7b-weekly-slip`: Slip Mingguan, hari awal minggu bertanggal, kalender minggu di modul logistics, mesin `payslip-weekly-skeleton`/`payslip-weekly-reminder`, migrasi hris `0033`) terintegrasi ke dev_hris dan staging (2026-11-03); klaim dan kunci `hris` dilepas. HRIS L7b-2 (`feat/hris-l7b2-weekly-advances`: kasbon driver dan kenek per minggu upah, ganti slip utama DRV-140, migrasi hris `0034`) terintegrasi ke dev_hris dan staging (2026-11-03); klaim dan kunci `hris` dilepas. Di luar klaim tertulis L7b-2: catatan implementasi di `docs/work/specs/2026-11-03-hris-l7-gaji-driver-design.md`. HRIS L7c (`feat/hris-l7c-fines`: Denda driver & kenek, Jenis Denda bertanggal, migrasi hris `0035`) terintegrasi ke dev_hris dan staging (2026-11-04); klaim dan kunci `hris` dilepas. HRIS L8a (`feat/hris-l8a-unloading`: Laporan Bongkaran, Pekerja Lepas, view produk/satuan/supplier kasir, migrasi hris `0036`) dan L8b (`feat/hris-l8b-unloading-pay`: Bayar Bongkaran, koreksi, susulan, lebih bayar, mesin `unloading-daily`, migrasi hris `0037`) terintegrasi ke dev_hris dan staging (2026-11-04); klaim dan kunci `hris` dilepas. Di luar klaim tertulis L7c: `apps/hris/modules/logistics/{index.ts,server/data.ts}` (fungsi baca `crewTripsBetween`). HRIS L9a (`feat/hris-l9a-data-awal`: Sisa Kasbon Bawaan, Siap Pindah, pengaturan Hari pindah, migrasi hris `0038`) terintegrasi ke dev_hris dan staging (2026-11-04); klaim dan kunci `hris` dilepas. Di luar klaim tertulis L9a: `apps/hris/modules/{requests/rules/types.ts,settings/ui/shared.tsx}` dan `apps/hris/lib/readiness.ts`. HRIS L9c (`feat/hris-l9c-kode-lama`: Kode lama, NIK, hubungan kontak darurat, Uji Banding cocok lewat Kode lama, migrasi hris `0040`) terintegrasi ke dev_hris dan staging (2026-11-04); klaim dan kunci `hris` dilepas. Perbaikan dialog HRIS tidak tertutup saat klik di luar (`fix/hris-dialog-outside-click`, tanpa migrasi) terintegrasi ke dev_hris dan staging (2026-11-04); klaimnya dilepas. Helper Team Gudang dimuat sebagai Kenek (`fix/hris-helper-kenek`, tanpa migrasi) terintegrasi ke dev_hris dan staging (2026-11-04); klaimnya dilepas. Tombol Kembali HRIS (`fix/hris-back-button`, tanpa migrasi) terintegrasi ke dev_hris dan staging (2026-11-04); klaimnya dilepas. HRIS Logistik LT1a (`feat/hris-lt1a-delivery-notes`: Surat Jalan + Data Toko dibaca dari kasir, migrasi logistics `0003` dan hris `0041`) terintegrasi ke dev_hris dan staging (2026-11-04); klaim dan kunci `logistics` serta `hris` dilepas. Di luar klaim tertulis LT1a: `apps/hris/app/api/logistics/stores/route.ts` (berkas baru). HRIS Logistik LT1b-1 (`feat/hris-lt1b1-trip-notes`: surat jalan masuk trip, ambil barang, tab Dalam perjalanan, tabel Lewat trip di Rekap Kehadiran, migrasi logistics `0004`, tanpa migrasi hris) terintegrasi ke dev_hris dan staging (2026-11-04); klaim dan kunci `logistics` serta `hris` dilepas. Di luar klaim tertulis LT1b-1: tidak ada; `apps/hris/modules/attendance/{server/review.ts,ui/recap-screen.tsx}` tercakup klaim. HRIS Logistik LT1b-2b (`feat/hris-lt1b2b-store-points`: titik toko, migrasi logistics `0006` dan hris `0043`) terintegrasi ke dev_hris dan staging (2026-11-05); klaim dilepas, kunci `logistics` dan `hris` berpindah ke `feat/hris-lt1b3-store-payments`. Di luar klaim tertulis LT1b-2b: tidak ada. HRIS Logistik LT1b-3 (`feat/hris-lt1b3-store-payments`: cara bayar di toko, laporan toko, Uang dari Toko, view `logistics.pos_customer_debts`, migrasi logistics `0007` dan hris `0044`) terintegrasi ke dev_hris dan staging (2026-11-05); klaim dan kunci `logistics` serta `hris` dilepas. Di luar klaim tertulis LT1b-3: tidak ada. HRIS Logistik LT1b-2a (`feat/hris-lt1b2a-driver-trip`: alur trip HP driver — Siap Kirim, kunjungan Terkirim/Kirim Besok/Gagal, Menuju Garasi, Sampai Garasi + foto amper, Laporan Pulang driver, Bensin & Mobil, Perlu keputusan; migrasi logistics `0005` dan hris `0042`) terintegrasi ke dev_hris dan staging (2026-11-04); klaim dan kunci `logistics` serta `hris` dilepas. Di luar klaim tertulis LT1b-2a: `apps/hris/app/(app)/page.tsx` (kartu Beranda tindak lanjut Logistik). HRIS Logistik LT2a (`feat/hris-lt2a-returned-goods`: Barang Kembali, rincian retur, tab Tertunda; migrasi logistics `0008` dan hris `0045`) terintegrasi ke dev_hris dan staging (2026-11-05); klaimnya dilepas, kunci `logistics` dan `hris` tetap untuk LT2b. Di luar klaim tertulis LT2a: `apps/hris/modules/logistics/ui/visit-reports-screen.tsx` tercakup klaim; tidak ada berkas di luar klaim. HRIS Logistik LT2b (`feat/hris-lt2b-note-cuts`: keputusan potong nota, Perlu dicatat di kasir, koreksi cara bayar, janji bayar sisa, Harga beda; migrasi logistics `0009` dan hris `0046`) terintegrasi ke dev_hris dan staging (2026-11-05); klaim dan kunci `logistics` serta `hris` dilepas. Di luar klaim tertulis LT2b: tidak ada. HRIS Logistik LT2c (`feat/hris-lt2c-kasir-changes`: pemeriksa berkala nota berubah/batal di kasir sesudah masuk trip, Tetap antar, kartu Beranda, mesin `logistics-kasir-check` tiap 10 menit; migrasi logistics `0010`, tanpa migrasi hris) terintegrasi ke dev_hris dan staging (2026-11-05); klaim dan kunci `logistics` serta `hris` dilepas. Di luar klaim tertulis LT2c: tidak ada. HRIS Logistik LT3b (`feat/hris-lt3b-self-delivery`: Antar Sendiri di HP pengantar, absen Pulang ditolak selama antar berjalan, tanda foto antar di bonus ongkir; migrasi logistics `0012` dan hris `0048`) terintegrasi ke dev_hris dan staging (2026-11-05); klaim dan kunci `logistics` serta `hris` dilepas. Di luar klaim tertulis LT3b: tidak ada. HRIS Logistik LT3a (`feat/hris-lt3a-load-reports`: Laporan Muat — bukti foto nota + barang dimuat dari nota kasir cabang, saklar per cabang (Toko Pusat), view `logistics.pos_branch_sales`; migrasi logistics `0011` dan hris `0047`) terintegrasi ke dev_hris dan staging (2026-11-05); klaim dan kunci `logistics` serta `hris` dilepas. Di luar klaim tertulis LT3a: tidak ada. HRIS Logistik LT3d (`feat/hris-lt3d-self-delivery-money`: Uang dari Toko memuat antar sendiri, koreksi cara bayar antar sendiri dengan terima ulang tunai, Lapor masalah / retur dari tujuan antar sendiri ke Laporan Toko; migrasi logistics `0014`, tanpa migrasi hris) terintegrasi ke dev_hris dan staging (2026-11-05); klaim dan kunci `logistics` dilepas. Di luar klaim tertulis LT3d: tidak ada. HRIS Logistik LT3c (`feat/hris-lt3c-self-delivery-office`: Antar Sendiri · Kantor — tutup perjalanan, alihkan PJ, keputusan Gagal, tanda 23.59, kartu Beranda, pengantar kasir belum dipasangkan; migrasi logistics `0013` dan hris `0049`) terintegrasi ke dev_hris dan staging (2026-11-05); klaim dan kunci `logistics` serta `hris` dilepas. Di luar klaim tertulis LT3c: tidak ada. HRIS Logistik LT4a (`feat/hris-lt4a-money-check`: Terima Uang — periksa uang trip per nota, selisih kurang/lebih serah, tanda pelunasan POS dari `logistics.pos_customer_debts`, kunci koreksi cara bayar yang sudah diperiksa; migrasi logistics `0015` dan hris `0050`) terintegrasi ke dev_hris dan staging (2026-11-05); klaim dan kunci `logistics` serta `hris` dilepas. Di luar klaim tertulis LT4a: tidak ada. Batalkan PO Supplier (`feat/po-cancel`: tombol Batalkan PO + panduan di detail PO, batal PO Selesai menarik stok batch PO sendiri, tanpa migrasi) terintegrasi ke staging (2026-11-05); klaimnya dilepas. Di luar klaim tertulis: `apps/backoffice/lib/services/stock-ledger.ts` (baris Batal PO di Mutasi Stok), satu baris `apps/backoffice/app/(dashboard)/audit-log/_components/audit-actions.ts`, satu baris `apps/backoffice/vitest.stock-integration.config.ts`; route `cancel-remaining` dan `reverse-receiving` tidak jadi diubah. Kiriman cabang melunasi utang stok + bersihkan utang s.d. 31 Okt (`feat/shortfall-transfer-settle`, migrasi petshop `0051` koreksi data) terintegrasi ke staging (2026-11-05); klaim dan kunci `petshop` dilepas. Di luar klaim tertulis: `apps/backoffice/lib/services/stock-fifo.integration.test.ts` (tes + pembersih data tes cabang tujuan), satu baris `apps/backoffice/vitest.stock-integration.config.ts`. Kelompok campur syarat promo (`feat/promo-condition-group`, migrasi petshop `0052`, di atas `feat/shortfall-transfer-settle`) terintegrasi ke staging (2026-11-05); klaim dan kunci `petshop` dilepas. Di luar klaim tertulis: satu baris `apps/backoffice/lib/new-features.ts`, satu baris `apps/backoffice/vitest.stock-integration.config.ts`. Bongkaran → Draft PO: backoffice `feat/po-unloading-draft` (Draft PO dari bongkaran, lampiran PO, pintu internal `unloading-sync`/`product-weights`, migrasi petshop `0054`) terintegrasi ke staging dan HRIS `feat/hris-unloading-po` (asal barang, kirim ke kasir, berat dari POS, migrasi hris `0053`) terintegrasi ke dev_hris dan staging (2026-11-06); klaim dan kunci `petshop` serta `hris` dilepas. Di luar klaim tertulis: satu baris `apps/backoffice/lib/services/po-cancel-service.ts` (Draft bisa dibatalkan), `apps/backoffice/app/(dashboard)/purchase-orders/[id]/receive/**` (isi jumlah dari bongkaran), `apps/backoffice/lib/internal-gate.test.ts`, `packages/db/src/seed/permissions.ts`, satu baris `apps/backoffice/vitest.stock-integration.config.ts`, satu baris ekspor `apps/hris/modules/accounts/index.ts`, `apps/hris/modules/payroll/index.ts`. Ubah Isi PO Supplier sesudah disimpan + PO Tambahan (`feat/po-edit-items`, tanpa migrasi) terintegrasi ke staging (2026-11-06); klaimnya dilepas. Di luar klaim tertulis: `apps/backoffice/app/(dashboard)/audit-log/_components/audit-actions.ts` (label Isi PO diubah), satu baris `apps/backoffice/lib/new-features.ts`, satu baris `apps/backoffice/vitest.stock-integration.config.ts`, berkas baru `apps/backoffice/lib/services/po-item-edit.integration.test.ts`. Daftar Tunggu Bulk Sale dibagi ke semua admin secabang (`feat/bulk-sale-shared-drafts`, tanpa migrasi) terintegrasi ke staging (2026-11-08); klaimnya dilepas. Di luar klaim tertulis: berkas baru `apps/backoffice/app/api/bo/bulk-sale-drafts/scope.ts` (tercakup `bulk-sale-drafts/**`). Cara kirim tercetak di struk & surat jalan (`feat/print-delivery-method`, tanpa migrasi) terintegrasi ke staging (2026-11-08); klaimnya dilepas. Di luar klaim tertulis: `apps/backoffice/app/pos/(authenticated)/history/page.tsx` (cara kirim untuk cetak ulang struk POS). HRIS B3 kurang serah → Potongan Lain (`feat/hris-b3-short-handover`: tindak lanjut kurang serah Terima Uang, bagi driver/kenek, ganti tunai, tidak dipotong, Potongan Lain memuat karyawan mingguan; migrasi hris `0054`, tanpa migrasi logistics) terintegrasi ke dev_hris dan staging (2026-11-08); klaim dan kunci `hris` dilepas. Di luar klaim tertulis: `apps/hris/lib/nav.ts` (Terima Uang untuk HR), `apps/hris/modules/logistics/{index.ts,server/short-handovers.ts,rules/short-handovers.ts,rules/short-handovers.test.ts,ui/short-handover-actions.tsx,server/money-checks.integration.test.ts}`, `apps/hris/modules/payroll/{index.ts,server/data.ts}`, `packages/hris-db/src/migrations/meta/**`. F2-1a Tempat Uang (`feat/money-places`: Pengaturan › Tempat Uang, Laci kasir otomatis per cabang lewat trigger `petshop.branches`, tautan metode bayar per cabang, hak `money_place.read/manage`, migrasi petshop `0055`) terintegrasi ke staging (2026-11-08); klaim dan kunci `petshop` dilepas. Di luar klaim tertulis: tidak ada; `apps/backoffice/app/api/bo/settings/branches/route.ts` tidak jadi diubah (Laci dibuat trigger DB). F2-3 Pelunasan Otomatis (`feat/auto-settlement`: `deposit_settlements`, pelunasan berantai dari Setoran, Umur di Utang Internal, data sejak 1 Nov 2026, migrasi petshop `0057`) terintegrasi ke staging (2026-11-08); klaim dan kunci `petshop` dilepas. Di luar klaim tertulis: berkas baru `apps/backoffice/lib/services/deposit-error.ts` (tercakup `deposit*`), `docs/work/specs/2026-11-08-f2-3-pelunasan-otomatis-design.md` (catatan keputusan November). F2-2 Setoran (`feat/deposits`: POS › Setor Tunai, BO › Setoran 4 tab + Terima Setoran, verifikasi non-tunai per shift per metode, `money_movements`, kolom Tunai di Tempat Uang, Minus Kasir membaca sebab Setoran, hak `deposit.report`, migrasi petshop `0056`) terintegrasi ke staging (2026-11-08); klaim dan kunci `petshop` dilepas. Di luar klaim tertulis: `apps/backoffice/app/api/bo/nav-badges/route.ts` (badge Setoran), `apps/backoffice/lib/cashier-variance.ts` (pembagian yang ditentukan Finance), `apps/backoffice/components/ui/proof-photo-field.tsx` (judul isian), satu baris `apps/backoffice/app/pos/(authenticated)/page.tsx` (tombol Setor Tunai), berkas baru `apps/backoffice/app/api/bo/settings/money-places/cash-defaults/route.ts` (tercakup `money-places/**`). F2-3b-2 Pelunasan susulan utang lama (`feat/legacy-settlement-run`: Jalankan/Batalkan Owner saja, `legacy_settlement_runs`, sumber `LEGACY_RUN`, `SUSULAN`/`BATAL_SUSULAN`, penyaring Utang lama, migrasi petshop `0058`) terintegrasi ke staging (2026-11-08); klaim dan kunci `petshop` dilepas. Di luar klaim tertulis: satu baris `apps/backoffice/vitest.stock-integration.config.ts`, berkas baru `apps/backoffice/lib/services/legacy-settlement-run.integration.test.ts` (tercakup `legacy-settlement-*`). F2-4a Dibayar dari di bayar supplier (`feat/supplier-payment-source`: `supplier_payable_payments.money_place_id`, pintu pilihan `supplier-payables/money-places`, migrasi petshop `0059`) terintegrasi ke staging (2026-11-09); klaimnya dilepas, kunci `petshop` berpindah ke `feat/cash-flow-tidy`. Di luar klaim tertulis: tes integrasi bayar supplier `apps/backoffice/lib/services/{payment-proof-photo,po-alur-baru,supplier-return,supplier-return-cancel}.integration.test.ts` (diberi Rekening uji). F2-4b Arus Kas dirapikan (`feat/cash-flow-tidy`, di atas `feat/supplier-payment-source`: tanggal uang, untuk bulan, cabang/Bersama, Tempat Uang, foto, batal beralasan + trigger, jenis laporan kategori, daftar bawaan, sambungan kategori Pengeluaran Kasir, hak `cashflow.record`/`cashflow.cancel`, migrasi petshop `0060`) terintegrasi ke staging (2026-11-09); klaimnya dilepas, kunci `petshop` berpindah ke `feat/money-transfer`. Di luar klaim tertulis: satu baris `apps/backoffice/vitest.stock-integration.config.ts`, berkas baru `apps/backoffice/lib/services/cash-flow.integration.test.ts` (tercakup `cash-flow-*` secara makna). F2-4c Pindah Dana (`feat/money-transfer`, di atas `feat/cash-flow-tidy`: `money_transfers`, sumber `TRANSFER` di `money_movements`, menu Keuangan › Pindah Dana, migrasi petshop `0061`) terintegrasi ke staging (2026-11-09); klaim dan kunci `petshop` dilepas. Di luar klaim tertulis: satu baris `apps/backoffice/vitest.stock-integration.config.ts`, satu impor tak terpakai di `apps/backoffice/app/api/bo/cash-flow/entries/route.ts`. Terima barang melebihi qty PO (`feat/po-over-receive`, tanpa migrasi) terintegrasi ke staging (2026-11-10); klaimnya dilepas. Di luar klaim tertulis: fragment `apps/backoffice/changelog.d/feat-po-over-receive.md`. Larangan jual di bawah modal (`feat/below-cost-guard`, tanpa migrasi; spec periksa harga jual Tahap 1) terintegrasi ke staging (2026-11-10); klaimnya dilepas. Di luar klaim tertulis: satu baris `apps/backoffice/app/(dashboard)/audit-log/_components/audit-actions.ts` (label Jual di bawah modal), satu baris `apps/backoffice/vitest.stock-integration.config.ts`, berkas baru `apps/backoffice/lib/services/below-cost.integration.test.ts`, tes `apps/backoffice/app/api/bo/bulk-sales/route.test.ts`. Pemeriksaan Harga Jual (`feat/sell-price-review`, di atas `feat/below-cost-guard`, migrasi petshop `0062` `price_reviews`) terintegrasi ke staging (2026-11-10); klaim dan kunci `petshop` dilepas. Di luar klaim tertulis: satu baris `apps/backoffice/vitest.stock-integration.config.ts`, satu kalimat `apps/backoffice/app/(dashboard)/purchase-orders/[id]/receive/_components/receiving-warnings.ts` (tercakup `purchase-orders/[id]/**`); `apps/backoffice/app/api/bo/cost-reviews/**` tidak jadi diubah. Batalkan pembayaran manual Utang Internal (`feat/ibp-payment-cancel`: baris `BATAL_BAYAR`, catatan Arus Kas asal ditandai Batal, hak `payable.payment_cancel`, migrasi petshop `0063`) terintegrasi ke staging (2026-11-11); klaim dan kunci `petshop` dilepas. Di luar klaim tertulis: satu baris `apps/backoffice/vitest.stock-integration.config.ts`, berkas baru `apps/backoffice/lib/services/inter-branch-payment-cancel.integration.test.ts` (tercakup `inter-branch-payment-cancel*`); `audit-actions.ts` tidak jadi diubah. PDF/foto PO pilihan Tampilkan harga (`feat/po-document-price-toggle`, tanpa migrasi) terintegrasi ke staging (2026-11-11), tayang produksi 1.107.127; klaimnya dilepas. Di luar klaim tertulis: tes `apps/backoffice/lib/po-document-layout.test.ts`, fragment changelog. Bebaskan Hutang Supplier + Cari Supplier di daftar PO (`feat/supplier-payable-waive`, hak `payable.supplier_waive`, migrasi petshop `0064`) terintegrasi ke staging (2026-11-11); klaim dan kunci `petshop` dilepas. Di luar klaim tertulis: fragment changelog; tes route tercakup `waive/**`. PO Barang kembali + Duplikat PO + Total PO ikut barang berlebih (`feat/po-returned-goods`, di atas `feat/supplier-payable-waive`, kolom `purchase_orders.keep_current_cost`, hak `po.returned_goods`, koreksi total PO berlebih, migrasi petshop `0065`) terintegrasi ke staging (2026-11-11); klaim dan kunci `petshop` dilepas. Di luar klaim tertulis: `apps/backoffice/app/(dashboard)/purchase-orders/page.tsx` dan `apps/backoffice/app/(dashboard)/purchase-orders/_components/po-list-client.tsx` (hak Barang kembali ke form Buat PO), satu baris `apps/backoffice/vitest.stock-integration.config.ts`, berkas baru `apps/backoffice/lib/services/po-returned-goods.integration.test.ts`, fragment changelog. Kembalikan Modal dari PO Selesai (`feat/po-cost-restore`, tanpa migrasi; `restoreCostBeforePO` di `cost-sync-service.ts`, route `restore-cost`, hak `po.returned_goods`) terintegrasi ke staging (2026-11-11); klaimnya dilepas. Di luar klaim tertulis: berkas baru `apps/backoffice/lib/services/po-cost-restore.integration.test.ts`, fragment changelog. Kembalikan Modal ikut HPP sisa stok (`feat/po-cost-restore-hpp`, tanpa migrasi) terintegrasi ke staging (2026-11-11); klaimnya dilepas. Di luar klaim tertulis: satu baris `apps/backoffice/app/(dashboard)/audit-log/_components/audit-actions.ts`, satu kalimat `apps/backoffice/app/(dashboard)/purchase-orders/[id]/_components/po-detail-client.tsx`, tes `apps/backoffice/lib/services/po-cost-restore.integration.test.ts`, fragment changelog. F2-6f Koreksi bulan lalu: Back Office `feat/month-close-corrections` (kolom `cash_flow_entries.correction_reason`, trigger tutup bulan membolehkan koreksi beralasan ke bulan tertutup, galat `HM002`, migrasi petshop `0071`) terintegrasi ke staging dan Finance `feat/finance-month-corrections` (Laba Rugi bulan tertutup disajikan kembali, daftar koreksi, tanda di Rincian) terintegrasi ke dev_hris dan staging (2026-11-14); klaim dan kunci `petshop` dilepas. Di luar klaim tertulis: tidak ada. F2-6f Tutup Bulan: Back Office `feat/month-closings` (kunci catatan uang bulan tertutup, migrasi petshop `0070` `month_closings`, galat `HM001` → 409 di rute Arus Kas/Pindah Dana/Hitung Kas/Aset/Saldo awal/Biaya Rutin) terintegrasi ke staging dan Finance `feat/finance-month-close` (menu Tutup Bulan, salinan Laba Rugi & saldo, Perubahan sesudah ditutup, INSERT `finance_app` hanya pada `petshop.month_closings`) terintegrasi ke dev_hris dan staging (2026-11-12); klaim dan kunci `petshop` dilepas. Di luar klaim tertulis: `apps/finance/app/page.tsx` (pengingat tanggal 10 di Saldo), satu baris `apps/backoffice/vitest.stock-integration.config.ts`. F2-6e Hitung Kas: Back Office `feat/cash-counts` (menu Keuangan › Hitung Kas, kategori sistem Selisih kas kurang/lebih, migrasi petshop `0069` `cash_counts`) terintegrasi ke staging dan Finance `feat/finance-cash-counts` (Saldo kolom Hitung terakhir, halaman Hitung Kas, penanda di Mutasi, SELECT `finance_app` pada `petshop.cash_counts`) terintegrasi ke dev_hris dan staging (2026-11-12); klaim dan kunci `petshop` dilepas. Di luar klaim tertulis: tidak ada; `cash-flow-*` tidak jadi diubah (kategori sistem sudah ditolak di Arus Kas). F2-6d-1 Aset & Penyusutan (`feat/fixed-assets`: Keuangan › Aset, kategori sistem Beli aset/Jual aset, migrasi petshop `0068` `fixed_assets`) terintegrasi ke staging dan F2-6d-2 (`feat/finance-asset-depreciation`: penyusutan & kerugian aset di Laba Rugi dan Setoran vs Laba Finance, SELECT `petshop.fixed_assets` untuk `finance_app`) terintegrasi ke dev_hris dan staging (2026-11-12); klaim dan kunci `petshop` dilepas. Di luar klaim tertulis: satu baris `apps/backoffice/vitest.stock-integration.config.ts`, fragment changelog; `packages/shared/**` dan `packages/db/src/seed/permissions.ts` tidak jadi diubah (hak memakai `cashflow.record`/`cashflow.cancel`). Multi laci Tahap 0 Pengeluaran Susulan (`feat/shift-late-expense`: ajuan/keputusan/batal, kas sistem shift dihitung ulang, migrasi petshop `0078`) terintegrasi ke staging dan HRIS `feat/hris-payslip-lock` (pintu internal cek slip gaji tertutup, tanpa migrasi) terintegrasi ke dev_hris dan staging (2026-12-04); klaim dan kunci `petshop` dilepas. Di luar klaim tertulis: satu baris `apps/backoffice/app/(dashboard)/_components/sidebar.tsx` (Riwayat Shift untuk MANAGER), satu baris `apps/backoffice/lib/new-features.ts`, satu baris `apps/backoffice/vitest.stock-integration.config.ts`, `apps/backoffice/app/(dashboard)/shift-history/page.tsx` tercakup `shift-history/**`. Multi laci Tahap 1 (`feat/multi-laci-pengaturan`: pengaturan Jumlah laci 1/2 per cabang, laci kedua di Tempat Uang, shift menempel ke laci, migrasi petshop `0079`; bercabang dari `feat/shift-late-expense`) terintegrasi ke staging (2026-12-04); klaim dan kunci `petshop` dilepas — dirilis ke produksi bersama Tahap 0, 2, dan 3. Di luar path klaim: satu baris `apps/backoffice/lib/new-features.ts`, satu baris `apps/backoffice/vitest.stock-integration.config.ts`, tiruan laci di `apps/backoffice/app/api/bo/bulk-sales/route.test.ts`. Kalimat tombol keputusan Perlu Dijelaskan + Telat/Pulang cepat tolak final (`fix/hris-tombol-penjelasan`, tanpa migrasi) terintegrasi ke staging (2026-12-04); klaimnya dilepas. Di luar klaim tertulis: tidak ada. Multi laci Tahap 2 (`feat/multi-laci-kasir`: layar kasir per laci, tanpa migrasi; ikut menyentuh `lib/{escpos-receipt,escpos-settlement,receipt-data}.ts` dan daftar tes di `vitest.stock-integration.config.ts` untuk nama laci di struk & tes) terintegrasi ke staging (2026-12-04); klaimnya dilepas. Multi laci Tahap 3 Backoffice (`feat/multi-laci-backoffice`, tanpa migrasi; juga menyentuh `app/pos/(authenticated)/{piutang/page.tsx,cash-deposits/**}`, `app/api/pos/cash-deposits/route.ts`, `lib/deposit-drawers.ts`, `vitest.stock-integration.config.ts`) terintegrasi ke staging (2026-12-04); klaimnya dilepas. Gaji 2 jenis tahap 1 (`feat/hris-gaji-mingguan`: isian gaji total + tarif harian uang mingguan, migrasi hris `0085`) terintegrasi ke dev_hris dan staging (2026-12-05), menunggu uji owner; klaim dan kunci `hris` dilepas.

Deposit Pelanggan Tahap 4b (`feat/deposit-pelanggan-pakai`: deposit dipakai otomatis untuk nota Hutang, kembali saat retur/void/koreksi, Isi Deposit dari kasir, baris deposit di struk; migrasi petshop `0083`) terintegrasi ke staging (2026-12-05), menunggu uji owner; klaim dan kunci `petshop` dilepas. Di luar path klaim ikut tersentuh seperlunya: `lib/services/{pos-debt-service,debt-write-off-service}.ts`, `lib/receipt-image.ts`, `vitest.stock-integration.config.ts`.

Deposit Pelanggan Tahap 4c (`feat/deposit-pelanggan-kembali`: tombol Kembalikan Deposit Owner/GM — tunai dari laci atau non-tunai, boleh sebagian, alasan wajib — dan Batalkan pengembalian; uang keluar ikut laci, verifikasi non-tunai, dashboard, Finance; migrasi petshop `0084`) terintegrasi ke staging (2026-12-05), menunggu uji owner; klaim dan kunci `petshop` dilepas. Rilis produksi bersama Tahap 2–4b (migrasi 0078–0084).

## Riwayat — bukan aturan development

Nama tier harga Grosir menjadi Agen (`feat/bo-nama-tier-agen`: hanya nama tampilan, kode `GROSIR` di DB dan kolom Excel `harga_grosir` tetap; tanpa migrasi) terintegrasi ke staging (2026-12-24), menunggu uji owner; klaimnya dilepas.

Modal per sak dan supplier di Stok per Cabang (`feat/bo-modal-per-sak`; tanpa migrasi) terintegrasi ke staging (2026-12-23), menunggu uji owner; klaimnya dilepas.

Riwayat stok mudah dibaca (`feat/bo-mutasi-stok-jelas`: stok awal/masuk/keluar/sisa dalam satuan besar, kejadian sebagai kalimat, pihak & pengaju retur; tab Stok per Cabang; tanpa migrasi; juga menyentuh route timeline stock-overview dan `apps/backoffice/vitest.stock-integration.config.ts`) terintegrasi ke staging (2026-12-23), menunggu uji owner; klaimnya dilepas.

Hotel Kucing Tahap 1–3 (`feat/bo-jasa-penitipan`, `feat/bo-hotel-kucing`, `feat/bo-laporan-hotel`: jenis Jasa Penitipan, tab Hotel kasir, Riwayat Hotel Kucing; migrasi petshop `0099` + `0100`) terintegrasi ke staging (2026-12-22), menunggu uji owner; klaim dan kunci `petshop` dilepas.

Pesan gagal PO Internal kasir (`fix/bo-po-internal-error-message`: pesan tetap tampil sampai ditutup, alasan tolak cabang diperjelas di PO Internal dan Transfer Masuk, Panduan PO Internal; tanpa migrasi) terintegrasi ke staging (2026-12-17), menunggu uji owner; klaimnya dilepas.

Filter Uang Driver + filter Tier dan Panduan Riwayat Transaksi (`feat/bo-filter-uang-driver-tier`; tanpa migrasi) terintegrasi ke staging (2026-12-16), menunggu uji owner; klaimnya dilepas.

HRIS cabang penanggung biaya bongkaran (`fix/hris-unloading-cost-branch`: Laporan Bongkaran tidak error saat cabangnya belum diatur, pengaturannya tampil di Pengaturan; tanpa migrasi) terintegrasi ke staging (2026-12-16), menunggu uji owner; klaimnya dilepas.

HRIS Sisa Cuti tahun lama (`fix/hris-sisa-cuti-tahun-lama`: halaman karyawan & Sisa Cuti tidak error untuk tahun cuti sebelum 2026; tanpa migrasi) terintegrasi ke staging (2026-12-15), menunggu uji owner; klaimnya dilepas.

Salin harga jual satu produk ke cabang lain (`feat/bo-salin-harga-cabang`: tombol ke cabang lain di Manajemen Harga, riwayat untuk Salin dari Cabang Lain; tanpa migrasi; juga menyentuh `apps/backoffice/vitest.stock-integration.config.ts`) terintegrasi ke staging (2026-12-14), tayang produksi (Backoffice 1.107.170, 2026-12-14); klaimnya dilepas.

Uang Driver batal per nota (`feat/bo-uang-driver-batal-nota`: Batalkan nota ini per toko di penerimaan tunai, nota lain pindah ke penerimaan pengganti; migrasi petshop `0095`) terintegrasi ke staging (2026-12-14), menunggu uji owner; klaim dan kunci `petshop` dilepas.

Bensin mobil Dibayar dari (`feat/hris-fuel-paid-from`: Dibayar dari + Tanggal bayar di Logistik › Bensin & Mobil, saldo Finance berkurang, kategori Bensin Arus Kas ditutup, Buku Panduan Bensin & Mobil; migrasi logistics `0036` + petshop `0094`; juga menyentuh `apps/finance/lib/links.ts`, `packages/hris-db/test-stubs/petshop-pos.sql`, `apps/hris/modules/logistics/server/driver-trip.integration.test.ts`) terintegrasi ke staging (2026-12-14), menunggu uji owner; klaim dan kunci `petshop` + `logistics` dilepas.

Blokir jalur internal di gerbang publik (`fix/caddy-block-internal`: `infra/apps/Caddyfile`, `/api/jobs` & `/api/internal` ditolak 404 di Back Office/HRIS/Logistik/Finance; tanpa migrasi) terintegrasi ke staging (2026-12-14); Caddyfile produksi baru berubah saat rilis ke `main`; klaimnya dilepas.

HRIS Kunci absen 7 hari tidak masuk Tahap 1 (`feat/hris-kunci-absen-7-hari`: kunci lahir bersama tanda tidak masuk berturut-turut, pintu absen Masuk & pengajuan ditolak selama terkunci, Buka kunci Pemilik/GM di Data Karyawan dengan catatan, izin/sakit maks 3 hari kerja per pengajuan, hari kerja ke-7 ditolak; migrasi hris `0097`) terintegrasi ke staging (2026-12-12), menunggu uji owner. Tahap 2 (akun kasir ikut terkunci) belum diklaim.

HRIS Absen masuk di hari libur sendiri (`feat/hris-masuk-di-hari-libur`: tombol "Saya tetap masuk hari ini" + alasan, libur hangus, Kompensasi libur, tidak dihitung telat/pulang cepat, kepala cabang & HR diberi tahu; tanpa migrasi) terintegrasi ke staging (2026-12-12), menunggu uji owner; klaimnya dilepas.

Uang Driver di Setoran Tahap 1–5 (`feat/bo-uang-driver`: tab Uang Driver BO — Terima tunai trip truk ke Tempat Uang Finance, Terima transfer per toko ke antrean Non-tunai, Batalkan Owner/GM, tanggal mulai Uang Driver; HRIS Kurang Serah Uang Driver + Laporan Logistik membaca penerimaan BO; migrasi logistics `0031` + petshop `0091`; path di luar klaim yang ikut tersentuh: `apps/backoffice/app/(dashboard)/audit-log/_components/audit-actions.ts`, route void pelunasan piutang, `apps/finance/lib/links.ts`, `apps/backoffice/vitest.stock-integration.config.ts`, `packages/hris-db/test-stubs/petshop-pos.sql`, `packages/db-roles/tests/roles.integration.test.mjs`, `apps/hris/app/(app)/logistics/store-deposits/page.tsx`, `apps/hris/modules/guides/rules/settings-guides.ts`, `apps/hris/modules/access/rules/actions.ts` — tidak ada klaim lain aktif) terintegrasi ke staging (2026-12-11); klaim dan kunci petshop 0091 + logistics 0031 dilepas.

Cocokkan Hutang Supplier (`feat/bo-cocokkan-hutang`: kotak Cocokkan dengan Rekap Supplier di layar kerja Hutang Supplier, tanda Cocok/Selisih di daftar, Batalkan beralasan, saklar fitur, hak `payable.reconcile`, migrasi petshop `0089`) terintegrasi ke staging (2026-12-09), menunggu uji owner; klaim dan kunci `petshop` dilepas. Di luar klaim tertulis: satu baris `apps/backoffice/vitest.stock-integration.config.ts`, `docs/work/WIP.md`.

HRIS Logistik Tahap 3a catat kasir otomatis (`feat/hris-catat-kasir-otomatis`, bertumpuk di atas `feat/hris-surat-jalan-mulai-pakai` atas izin owner: Perlu dicatat di kasir dicentang otomatis bila putihkan piutang / nota dikurangi / retur / pelunasan ditemukan, tanda Cocokkan; migrasi logistics `0022`) terintegrasi ke staging (2026-12-09), menunggu uji owner; klaim dan kunci `logistics` dilepas.
HRIS Logistik Tahap 3b catat kasir (`feat/hris-catat-kasir-3b`, bertumpuk di atas `feat/hris-catat-kasir-otomatis` atas izin owner: titipan toko jadi Isi Deposit Pelanggan kasir (HRIS hanya membaca), uang toko belum masuk kasir + Batal kirim di Perlu dicatat di kasir; migrasi logistics `0023`) terintegrasi ke staging (2026-12-09), menunggu uji owner; klaim dan kunci `logistics` dilepas.

HRIS Logistik Tahap 4 laporan kejadian pilih barang (`feat/hris-laporan-kejadian-barang`, bertumpuk di atas `feat/hris-catat-kasir-3b` atas izin owner: driver/antar sendiri pilih barang dari isi nota dengan + / −, jenis Salah muat / Kurang-lupa muat / Rusak / Retur / Harga beda / Lainnya; view baca-saja `logistics.pos_note_items`, migrasi logistics `0024`) terintegrasi ke staging (2026-12-09), menunggu uji owner; klaim dan kunci `logistics` dilepas.

HRIS Logistik tambah surat jalan ke trip berjalan (`feat/hris-logistik-tambah-nota-berjalan`, bertumpuk di atas `fix/hris-logistik-nama-toko-ambil-barang` atas izin owner, tanpa migrasi) terintegrasi ke staging (2026-12-10); klaimnya dilepas.
HRIS Trip Saya dua tab (`feat/hris-trip-saya-dua-tab`: tab Berjalan/Selesai, posisi layar tetap, tanpa migrasi, dari `origin/main`) terintegrasi ke staging (2026-12-10); klaimnya dilepas.
HRIS Logistik nama toko di foto Ambil barang (`fix/hris-logistik-nama-toko-ambil-barang`, bertumpuk di atas `feat/hris-logistik-jalan-keluar` atas izin owner, tanpa migrasi; juga menyentuh `trip-notes.integration.test.ts`) terintegrasi ke staging (2026-12-10); klaimnya dilepas.
HRIS Perbaikan Logistik Tahap 4–7 (bertumpuk atas izin owner: `feat/hris-logistik-alur-toko` alur Terkirim berurutan + Salah nota + "Langkah x dari y", migrasi logistics `0026`; `feat/hris-logistik-pesan-trip` pesan dua arah wajib dibaca, `0027`; `feat/hris-logistik-ritase-rupiah` ritase + Rupiah di Trip Saya/Gaji Saya; `feat/hris-logistik-jalan-keluar` mode uji coba + jalan keluar driver + Buku Panduan Trip Saya/Mobil & Rute/Jalan keluar driver, `0028`; juga menyentuh `apps/hris/lib/new-features.ts` dan `docs/work/specs/`) terintegrasi ke staging (2026-12-10); klaim dan kunci logistics dilepas.
HRIS Perbaikan Logistik Tahap 2 (`feat/hris-hak-dasar-jabatan`, bertumpuk di atas `feat/hris-logistik-cari-foto` atas izin owner: jabatan baru otomatis diberi 14 hak dasar + tombol Isi hak dasar, tanpa migrasi) terintegrasi ke staging (2026-12-10); klaimnya dilepas.
HRIS Perbaikan Logistik Tahap 1 (`feat/hris-logistik-cari-foto`: cari/saringan Surat Jalan di SQL + foto Logistik langsung tampil & jendela foto, tanpa migrasi) terintegrasi ke staging (2026-12-09); klaimnya dilepas.
HRIS Logistik Tahap 5 rampingkan menu (`feat/hris-rampingkan-logistik`, bertumpuk di atas `feat/hris-laporan-kejadian-barang` atas izin owner: menu Logistik kantor 20 → 8, lima bertab, tanpa migrasi) terintegrasi ke staging (2026-12-09); klaimnya dilepas.

HRIS Surat Jalan mulai pakai (`feat/hris-surat-jalan-mulai-pakai`: tanggal mulai pakai di `logistics.config.go_live_on` diatur Pemilik/GM, tab Perlu dicek / Selesai sebelum Logistik, tombol Kembalikan, tanda Sudah dibayar di muka / Lunas belum dikirim; migrasi logistics `0021`) terintegrasi ke staging (2026-12-09), menunggu uji owner; klaim dan kunci `logistics` dilepas.

HRIS Antar Sendiri lupa Foto 3 (`feat/hris-antar-sendiri-lupa-foto3`: absen Pulang tidak lagi ditolak; perjalanan lunas & semua Foto 2 ditutup otomatis bertanda lupa Foto 3, selain itu tetap berjalan + Kepala Toko diberi tahu; peringatan diulang saat Masuk; tanpa migrasi) terintegrasi ke staging (2026-12-09), menunggu uji owner; klaim dilepas.

HRIS Libur Menunggu ACC (`feat/hris-libur-acc`: karyawan geser libur sendiri selama belum di-ACC kantor, tombol ACC/ACC semua di Libur Cabang; migrasi hris `0093`) terintegrasi ke staging (2026-12-08), menunggu uji owner; klaim dan kunci `hris` dilepas.

HRIS Pelamar Kerja lanjutan (`feat/hris-job-applicants`: jenis kelamin lowongan + tes terputus bisa dilanjutkan; migrasi hris `0089`) terintegrasi ke staging (2026-12-07), menunggu uji owner; klaim dan kunci `hris` dilepas.

HRIS Pelamar Kerja (`feat/hris-job-applicants`: link/QR lamaran umum `/apply`, cek status nomor WA + tanggal lahir, tes kecepatan matematika, menu Pelamar Kerja & Pengaturan Lowongan; migrasi hris `0088`) terintegrasi ke staging (2026-12-07), menunggu uji owner; klaim dan kunci `hris` dilepas.

Alamat halaman bahasa Inggris (`feat/english-routes`: folder halaman HRIS/Logistik/Finance + semua tautan, pengalihan 308 alamat lama di `apps/{hris,finance}/lib/legacy-paths.ts` + middleware, tanpa migrasi) terintegrasi ke dev_hris dan staging (2026-11-14); klaimnya dilepas. Di luar klaim tertulis: tidak ada.

Catatan di bawah merekam alur lama; izin commit/push langsung di dalamnya sudah tidak berlaku.

_Riwayat sebelum perubahan aturan staging: `feat/diskon-persen` sudah ter-merge & tayang (PR #23, squash `8a380917`, deploy VPS hijau 2026-10-21): opsi **Diskon %** di popup Diskon per barang — kasir ketik persen bulat 1–100, potongan = persen × nilai baris **dibulatkan ke bawah** (favor toko). Nilai uang tetap `amount` rupiah; `percent` hanya untuk ditampilkan (kolom baru `transaction_item_discounts.percent`, migrasi `0048`, nullable = diskon rupiah). Struk cetak "Diskon 10%" (cetak pertama & cetak ulang via `manualDiscountPercentOfItemSql`), Laporan Riwayat Diskon beri akhiran "(10%)". Kunci migrasi 0048 sudah dilepas. **Tayang — menunggu uji coba owner** (belum diklik di layar sebelum rilis). Catatan: diskon 100% membuat baris tampil gaya hadiah "GRATIS" di struk (jujur, diterima); batas diskon kasir `maxPercentOfLine` masih tanpa batas. `feat/so-hitung-ulang` sudah ter-merge & tayang (lihat di bawah). SO Besar reset halaman diperbaiki 1.107.83; Riwayat Pelunasan (filter metode + Nota Asal diklik) dirilis 1.107.82; P4 & IBT perjelas tidak dipenuhi juga sudah dirilis — lihat tabel riwayat di bawah._

`feat/so-hitung-ulang` **sudah ter-merge ke `main` & tayang** (PR #20, squash `d7194759`, deploy VPS hijau 2026-10-21): tombol **"Hitung Ulang"** pada SO Besar (`type=FULL`) yang sudah `APPROVED` → dokumen koreksi tertaut ke SO induk (nomor `SOR-…`, kolom `recount_of_so_id`), catatan wajib. Pembanding = stok sistem terkini (transaksi tercatat saling meniadakan; kolom "Mutasi sejak SO induk" menjelaskan selisih). Menyetujui per item mengoreksi stok lewat `/items/decide` + `applySOStockAdjustment`. Dikecualikan dari ringkasan nilai selisih laporan (`recount_of_so_id IS NULL`). Migrasi `0047_so_recount_link` (kunci migrasi sudah dilepas). **Tayang — menunggu uji coba owner** (belum diklik di layar sebelum rilis). Potongan changelog `changelog.d/feat-so-hitung-ulang.md` menunggu `changelog:release` berikutnya untuk dapat nomor versi. Batasan R3 (bila SO induk sudah lewat resolusi pembebanan karyawan, balik stok TIDAK otomatis balik pembebanan uang) dicatat untuk owner — di luar cakupan. Spec: `docs/work/specs/2026-10-21-so-hitung-ulang-design.md`.

### Pekerjaan 10–11 Okt 2026 tanpa klaim saat itu (dicatat susulan)

Dikerjakan Claude atas permintaan owner, langsung di folder utama (bukan worktree) dan **tanpa
commit klaim** di `main` sebelum mulai. Dicatat susulan 2026-10-11 supaya jejaknya tetap ada.
**Semua sudah ter-merge & tayang — tidak ada yang masih berjalan.** Branch-nya ada di remote.

| Branch | Domain | Path utama | Rilis | Tanggal | Dokumen |
|---|---|---|---|---|
| fix/promo-gratis-gift-flag | Promo & diskon + POS & transaksi | Promo **"beli X gratis Y"** selalu ditolak saat bayar ("Promo ... sudah tidak berlaku, keranjang dihitung ulang"): skema Zod baris nota di `app/api/pos/transactions/route.ts` membuang `promo.gift`, sehingga baris hadiah dikira barang beli berpromo (`promo-judge.ts:101`). Tambah `gift: z.boolean().optional()` + test regresi jalur HTTP di `route.test.ts`. Ditemukan dari promo nyata "Oricat kotak promo". Tanpa migrasi; PR #31 squash `efd6f465` (tayang sejak merge 2026-10-27, versi dicatat di 1.107.99). **Tayang — menunggu uji coba owner**. | 1.107.99 | 2026-10-29 | — |
| main (langsung) | Infra | `infra/apps/docker-compose.yml`: service `waha` dipindah ke profil `whatsapp` supaya tidak dinyalakan ulang oleh `docker compose up -d` saat deploy (belum dipakai, ±950 MB RAM; container dimatikan manual 2026-10-28). Commit `51d0e0d2`. Tanpa migrasi. | 1.107.99 | 2026-10-29 | — |
| fix/shift-pelunasan-piutang | Shift | Detail Shift (Riwayat Shift) kini menjelaskan pelunasan piutang tunai yang membuat **Kas Expected** tidak cocok dengan jumlah kolom "Kas Penjualan": baris rekonsiliasi `Total Kas Penjualan + Pelunasan Piutang Tunai = Kas Expected` di bawah tabel Breakdown Kasir, tab baru **"Pelunasan Piutang"** (pelanggan/nota/metode/penerima/nominal, ditandai tunai vs non-tunai + total tunai), tooltip rumus. Tampilan saja — data `debtPaymentsReceived`/`totalDebtPaymentCash` sudah dikirim `api/bo/shifts/[id]`, berlaku untuk shift berjalan & tertutup. `app/(dashboard)/shift-history/_components/shift-history-client.tsx`, `lib/new-features.ts`. Tanpa migrasi; sesi solo, diklaim di branch (PR #30 squash `c5404103`); typecheck/lint/CI hijau. Pemicu: owner hitung manual kas Toko Pusat tak cocok (gap Rp 256.000 = pelunasan piutang tunai tak terlihat). **Tayang — menunggu uji coba owner**. | 1.107.98 | 2026-10-27 | — |
| fix/popup-shift-retur | Shift + Transaksi & retur | Popup daftar nota di balik angka "Trx" Breakdown Kasir (Riwayat Shift) kini mengurangi retur aktif — nominal bersih + baris retur + nilai kotor dicoret, sama seperti Riwayat Transaksi. Sebelumnya tampil kotor (payableAmount apa adanya). `api/bo/shifts/[id]/transactions/route.ts` (join `returns` aktif `cancelledAt IS NULL`, kirim `returnAmount` — logika sama dgn `/api/bo/transactions`), `shift-transactions-modal.tsx`. Tanpa migrasi; sesi solo, diklaim di branch (PR #29 squash `bd7408a7`); typecheck/lint/CI hijau. **Tayang — menunggu uji coba owner**. Catatan: popup **Laba Rugi per kelas harga** (`tier-transactions`) sengaja belum diubah — retur satu-nota belum tentu milik item tier yang sama, perlu keputusan pemetaan retur→tier. | 1.107.97 | 2026-10-26 | — |
| feat/transaksi-tier-kolom | Transaksi + Shift | Kolom **Tier** (kelas harga unik per nota, inisial ret/res/gro/mem, campuran berjejer) di Riwayat Transaksi & popup Transaksi per kasir; popup diperlebar max-w-5xl — helper `lib/tier-initials.ts` + `components/ui/tier-tags.tsx`, endpoint `api/bo/{transactions,shifts/[id]/transactions}` kirim distinct `priceTier` per nota. Tanpa migrasi; sesi solo, diklaim di branch. **Tayang — menunggu uji coba owner** (belum diklik di layar sebelum rilis) | 1.107.96 | 2026-10-25 | — |
| feat/shift-lintas-cabang | Shift + Laporan + Transaksi | (1) OWNER/GM pindah cabang walau shift terbuka (popup peringatan) — `pos/select-branch`, penukar cabang BO; (2) angka Trx Breakdown Kasir diklik → popup nota (`api/bo/shifts/[id]/transactions`, `shift-transactions-modal.tsx`); (3) Jml Transaksi per kelas harga di Laba Rugi diklik → popup nota (`api/bo/reports/profit-loss/tier-transactions`, `tier-transactions-modal.tsx`, `tier-breakdown-client.tsx`); (4) inisial kelas harga (ret/res/gro) di samping subtotal Detail Transaksi (layar saja, bukan struk) — tanpa migrasi; 4 fitur digabung satu rilis atas perintah owner. **Tayang — menunggu uji coba owner** (belum diklik di layar sebelum rilis) | 1.107.95 | 2026-10-25 | — |
| fix/manajemen-harga-tampil-modal | Master data | `api/bo/master-data/prices/route.ts` (GET: baris satuan non-dasar yang hanya punya modal dari terima PO ikut tampil, bukan cuma yang punya harga jual) — tanpa migrasi; diklaim di main lokal; dirilis sendiri atas permintaan owner (hanya perbaikan ini; pekerjaan promo ditahan, tidak ikut di-push). **Tayang — menunggu uji coba owner** | 1.107.77 | 2026-10-15 | — |
| feat/retur-pintu-pilihan → feat/retur-batalkan → feat/retur-internal-db → feat/retur-internal-service → feat/retur-internal-layar → feat/retur-internal-saldo → feat/retur-internal-revisi-harga → feat/retur-internal-revisi-laporan → feat/retur-internal-revisi-layar | Retur supplier (pintu, batalkan & tarik) + Retur internal (Barang Dikembalikan, Saldo Internal, Revisi Harga Beli, laporan) | `purchase-orders/retur/**`, `lib/services/supplier-return-*`, `lib/services/internal-return-*.ts`, `internal-credit-service.ts`, `internal-price-revision-service.ts`, `api/{bo,pos}/internal-returns/**`, `components/internal-returns/**`, `api/bo/internal-transfers/[id]/status` (terima transfer), `stock-ledger.ts`, `report-service.ts`, migrasi `0033`–`0035` (RI3–RI9, branch bertumpuk, satu rilis gabungan atas keputusan owner; tiap branch diklaim di main sebelum mulai, kunci migrasi dilepas saat rilis; **belum diuji di layar sebelum rilis**) | 1.107.62 | 2026-10-11 | `docs/work/specs/2026-10-11-retur-internal-design.md`, `docs/work/backlog/2026-10-11-retur-internal.md` |
| fix/nomor-transaksi-kembar | POS & transaksi | `lib/services/transaction-service.ts` (coba ulang ≤5× hanya untuk constraint `transactions_trx_number_unique`; kunci idempotensi tidak diulang; format nomor tetap), tes `trx-number-retry.integration.test.ts` — tanpa migrasi; diklaim di main sebelum mulai; **tayang — menunggu uji coba owner** | 1.107.68 | 2026-10-11 | `docs/work/backlog/2026-10-11-daftar-tunda-owner.md` |
| feat/jasa-tanda-produk → feat/jasa-groomer-kucing → feat/jasa-grooming-order → feat/jasa-delivery-ongkir → feat/jasa-tab-grooming → feat/jasa-tambah-belanja → feat/jasa-riwayat-bonus (J1–J4, bertumpuk, satu rilis) | Jasa & grooming + Master data produk + Inventory & stok + POS & transaksi + Laporan | migrasi `0037`–`0041`; `lib/services/stock-service.ts` (penjaga jasa), `transaction-service.ts`, `grooming-*-service.ts`, `lib/grooming-bonus.ts`, `pos/(authenticated)/grooming/**`, `components/pos/cart-store.ts`, `(dashboard)/reports/grooming/**`, `settings/groomers/**`, `master-data/pets/**` — lima branch pertama diklaim di main sebelum mulai; J3c & J4 diklaim di branch (catatan ke main tidak bisa dikirim dari sesi itu). **Tayang — menunggu uji coba owner**; dirilis atas perintah owner tanpa uji di layar lebih dulu | 1.107.69 | 2026-10-12 | [`specs/2026-10-11-jasa-grooming-design.md`](../work/specs/2026-10-11-jasa-grooming-design.md) |
| feat/antar-barang-pengantar | Jasa & grooming + POS & transaksi | migrasi `0042`; `components/pos/checkout-modal.tsx` (pilih pengantar + Gratis ongkir bila ada ongkir), `transaction-service.ts` & `grooming-order-service.ts` (ongkir wajib pengantar; antar barang; gratis ongkir), laporan Delivery & Antar Barang — diklaim di main sebelum mulai. **Tayang — menunggu uji coba owner** | 1.107.70 | 2026-10-12 | [`specs/2026-10-11-jasa-grooming-design.md`](../work/specs/2026-10-11-jasa-grooming-design.md) butir 28–34 |
| docs/promo-rancangan → feat/diskon-per-barang-mesin → -server → -retur → -layar → -struk → -jalur-lain → -laporan → -periksa (P0, P1a–P1g, bertumpuk, satu rilis) | Promo & diskon + POS & transaksi + Transaksi & retur + Shift + Laporan | migrasi `0043` (`transaction_item_discounts`); `lib/manual-discount.ts`, `lib/line-net-value.ts`, `lib/receipt-lines.ts`, `lib/discount-history.ts`; `lib/services/line-discount-service.ts`, `transaction-service.ts`, `retur-service.ts` (uang kembali = nilai dibayar), `transaction-edit-service.ts`; `components/pos/**` (tombol Diskon per barang, diskon total nota dihapus), tab Grooming, tiga penyusun struk, "Total Diskon" shift, `(dashboard)/reports/discount-history/**` — klaim ditulis di branch karena owner menunda push dokumen ke `main`. **Tayang — menunggu uji coba owner** (belum diklik di layar sebelum rilis) | 1.107.75 | 2026-10-13 | [`specs/2026-10-12-promo-otomatis-design.md`](../work/specs/2026-10-12-promo-otomatis-design.md) |
| feat/promo-mesin → feat/promo-layar-bo → feat/promo-server → feat/promo-layar-kasir → feat/promo-struk-jalur-lain → feat/promo-laporan → feat/promo-periksa (P2a–P2g, bertumpuk, satu rilis) | Promo & diskon + POS & transaksi + Laporan | migrasi `0044` (`promos`, `promo_branches`, `promo_conditions`, `promo_rewards`); `lib/promo/promo-engine.ts` (mesin promo), `promo-service.ts` + `api/bo/promos/**` + `(dashboard)/promos/**` (layar Promo + saklar darurat), `promo-judge.ts` + `promo-sale-service.ts` + `transaction-service.ts` (server sebagai hakim) + `api/pos/promos`, `components/pos/promo-store.ts` + `promo-cart.ts` + `cart-panel.tsx`/`checkout-*` (layar kasir), `lib/receipt-lines.ts` + `receipt-data.ts` + `promo-server.ts` (nama promo di struk), `lib/promo/promo-report.ts` + `promo-report-service.ts` + `(dashboard)/reports/promo/**` (Laporan Promo) — bertumpuk, satu rilis P2; **P2c membuat server menolak promo bila layar kasir lama → P2a–P2g wajib tayang bersama**. **Tayang — menunggu uji coba owner** (belum diklik di layar sebelum rilis) | 1.107.78 | 2026-10-15 | [`specs/2026-10-12-promo-otomatis-design.md`](../work/specs/2026-10-12-promo-otomatis-design.md), [`backlog/2026-10-12-promo-otomatis.md`](../work/backlog/2026-10-12-promo-otomatis.md) |
| fix/so-besar-reset-halaman | Inventory & opname | `inventory/stock-opname/_components/so-full-input-table.tsx` (prop `resetPageKey={search\|statusFilter}` di DataTable) — tanpa migrasi; sesi solo, diklaim di branch; tabel input SO Besar tidak lagi lompat ke halaman 1 saat Kunci/Simpan/Setujui/Tolak. typecheck 0, lint 0 error/51 warning, 11 tes DataTable lulus. **Tayang — menunggu uji coba owner** (belum diklik di layar sebelum rilis) | 1.107.83 | 2026-10-20 | — |
| feat/riwayat-pelunasan-filter-nota | Laporan (pelunasan) + Transaksi & retur | `reports/debt-payments/_components/debt-payments-client.tsx` (filter metode bayar dari data termuat + Nota Asal jadi tautan ke detail nota di tab baru), `transactions/page.tsx` & `transactions/_components/transaction-list-client.tsx` (param `?trx=` langsung membuka modal `TransactionDetailModal` yang sudah ada), `lib/new-features.ts` (`fitur/pelunasan-filter-metode`, `fitur/pelunasan-nota-klik`) — tanpa migrasi; sesi solo, diklaim di branch; typecheck+lint hijau, diverifikasi DB salinan prod (5 metode bayar, semua pelunasan tertaut nota). **Tayang — menunggu uji coba owner** (belum diklik di layar sebelum rilis) | 1.107.82 | 2026-10-18 | — |
| feat/ibt-perjelas-tidak-dipenuhi | Purchase order (Transfer Internal) + Inventory (Mutasi Stok) | `purchase-orders/internal/**` (detail + daftar), `lib/ibt-fulfillment.ts` (+tes), `inventory/stock-logs/_components/stock-logs-client.tsx` (baca filter dari URL) — tanpa migrasi; diklaim di main sebelum mulai; kejelasan tampilan "item tidak dipenuhi" (stok tak berpindah, tidak ditagih) + tautan bukti Mutasi Stok. **Tayang — menunggu uji coba owner** (belum diklik di layar sebelum rilis; DB salinan prod membuktikan IBT-20261015-0001 = 2 item) | 1.107.81 | 2026-10-18 | [`specs/2026-10-18-ibt-perjelas-tidak-dipenuhi.md`](../work/specs/2026-10-18-ibt-perjelas-tidak-dipenuhi.md) |
| feat/promo-gratis-mesin → -layar-bo → -server → -layar-kasir → -struk-retur → -jalur-lain (P4a–P4f, bertumpuk, satu rilis) | Promo & diskon + POS & transaksi + Transaksi & retur + Laporan | migrasi `0046` (`transaction_items.promo_package_no` untuk retur paket utuh); `lib/promo/promo-engine.ts` (hadiah `GRATIS` → `PromoResult.gifts` + bundling banyak syarat), `promo-form.ts`/`promo-service.ts` + `(dashboard)/promos/**` (bentuk beli X gratis Y & bundling), `promo-judge.ts` + `promo-sale-service.ts` + `transaction-service.ts` (hakim: baris gratis + nomor grup paket), `api/{bo,pos}/promos`, `components/pos/promo-store.ts` + `promo-cart.ts` + `cart-panel.tsx`/`checkout-*` (baris hadiah gratis otomatis), `lib/receipt-lines.ts` (struk hadiah "GRATIS"), `retur-service.ts` (retur paket utuh) + `transaction-edit-service.ts` (koreksi kunci baris paket), `promo-report-service.ts` (laporan hadiah gratis sbg potongan/laba) — bertumpuk, satu rilis P4; **P4c menolak promo paket bila layar kasir lama → P4a–P4f tayang bersama**. **Tayang — menunggu uji coba owner** (belum diklik di layar sebelum rilis) | 1.107.80 | 2026-10-18 | [`specs/2026-10-12-promo-otomatis-design.md`](../work/specs/2026-10-12-promo-otomatis-design.md), [`backlog/2026-10-12-promo-otomatis.md`](../work/backlog/2026-10-12-promo-otomatis.md) |
| feat/promo-kuota-mesin → -layar-bo → -server → -layar-kasir → -jalur-lain (P3a–P3e, bertumpuk, satu rilis) | Promo & diskon + POS & transaksi + Laporan | migrasi `0045` (kolom `quota_kind`/`quota_per_branch`/`require_stock` di `promos` + tabel `promo_branch_usage`); `lib/promo/promo-engine.ts` (kuota & syarat stok di mesin), `promo-form.ts`/`promo-service.ts` (isi & tampil kuota), `promo-sale-service.ts` + `void-service.ts` (hakim: kunci `promo_branch_usage` FOR UPDATE, tambah pemakaian, batal kembalikan jatah, retur hangus), `api/{bo,pos}/promos`, `components/pos/promo-store.ts` + `promo-cart.ts` (layar kasir berhenti sendiri saat jatah/stok habis), `lib/promo/promo-report.ts` + `(dashboard)/reports/promo/**` (jatah terpakai/sisa per cabang) — bertumpuk, satu rilis P3; **P3c menolak promo berkuota bila layar kasir lama → P3a–P3e wajib tayang bersama**. **Tayang — menunggu uji coba owner** (belum diklik di layar sebelum rilis) | 1.107.79 | 2026-10-18 | [`specs/2026-10-12-promo-otomatis-design.md`](../work/specs/2026-10-12-promo-otomatis-design.md), [`backlog/2026-10-12-promo-otomatis.md`](../work/backlog/2026-10-12-promo-otomatis.md) |
| fix/cari-produk-per-kata | Master data produk + Inventory & stok + Laporan | pencarian produk per kata diratakan: `lib/search-words.ts` (layar) & `lib/product-search.ts` (server) dipakai di Master Harga + ekspor harga, Cetak Barcode, Stock Opname (tabel input, saran, kandidat), `components/ui/product-{select,multi-select}.tsx`, Log Penyesuaian Stok, Peringatan Margin, laporan Utang Stok — tanpa migrasi; diklaim di main sebelum mulai. **Tayang — menunggu uji coba owner** (belum dilihat di layar sebelum rilis). Pencarian bukan produk & reset halaman di layar lain belum diratakan | 1.107.74 | 2026-10-12 | — |
| fix/laporan-grooming-tanggal | Laporan | `(dashboard)/reports/grooming/page.tsx` — saringan tanggal Riwayat Grooming & Bonus memakai `isCalendarDay` (tanggal yang tidak ada di kalender kembali ke bulan berjalan); tanpa migrasi; diklaim di main sebelum rilis. **Tayang — menunggu uji coba owner** | 1.107.76 | 2026-10-13 | — |
| fix/produk-halaman-reset | Master data produk | `components/ui/data-table.tsx` (prop opsional `resetPageKey` — tabel lain tidak berubah), `lib/search-words.ts` (pencarian per kata), `(dashboard)/master-data/products/_components/product-{client,table}.tsx` — tanpa migrasi; diklaim di main sebelum mulai. **Tayang — menunggu uji coba owner** (belum dilihat di layar sebelum rilis). ±13 layar daftar lain masih memakai pencarian frasa utuh & reset halaman bawaan — belum diratakan | 1.107.73 | 2026-10-12 | — |
| feat/mesin-berat | Master data produk + Penjualan grosir (tonase surat jalan) | `lib/product-weight.ts` (mesin berat — satu-satunya tempat aturan berat per satuan: satuan besar = isi × berat satuan terkecil; GRAM/KG pasti), `api/bo/bulk-sale-products`, `api/bo/transactions/[trxNumber]/detail`, `(dashboard)/master-data/products/**` (tanda "Belum ada berat", berat tab Satuan dihitung otomatis) — tanpa migrasi; diklaim di main sebelum mulai. **Tayang — menunggu uji coba owner** (belum dilihat di layar sebelum rilis) | 1.107.72 | 2026-10-12 | [`specs/2026-10-12-mesin-berat-design.md`](../work/specs/2026-10-12-mesin-berat-design.md) |
| feat/mesin-ongkir | Jasa & grooming + POS & transaksi + Laporan | `lib/ongkir.ts` & `lib/ongkir-server.ts` (mesin ongkir + tes penjaga), struk (`escpos-receipt`, `receipt-image`, `receipt-print`, cetak ulang), pengaturan nilai gratis ongkir, rumus pendapatan `report-service.ts` — tanpa migrasi; diklaim di main sebelum mulai. **Tayang — menunggu uji coba owner** | 1.107.71 | 2026-10-12 | [`specs/2026-10-11-jasa-grooming-design.md`](../work/specs/2026-10-11-jasa-grooming-design.md) butir 35–38 |
| feat/badge-baru-di-halaman | Navigasi | kunci `fitur/...` di `lib/new-features.ts` + `<NewBadge>` di tambahan dalam halaman (foto bukti, daftar pilih kiriman, Saldo Internal, Estafet, tab Belum Ada Harga) — tanpa migrasi; diklaim di main sebelum mulai; **tayang — menunggu uji coba owner** | 1.107.67 | 2026-10-11 | `apps/backoffice/lib/new-features.ts` |
| feat/badge-baru → feat/retur-internal-daftar-kiriman | Navigasi + Retur internal | `lib/new-features.ts`, `components/ui/new-badge.tsx`, sidebar & navigasi POS (tanda "Baru" 7 hari); `listReturnableTransfers`, `api/{bo,pos}/internal-returns/candidates`, `components/internal-returns/transfer-picker.tsx` (daftar pilih kiriman, terbaru di atas) — dua branch bertumpuk, satu rilis, tanpa migrasi; diklaim di main sebelum mulai; **tayang — menunggu uji coba owner** | 1.107.66 | 2026-10-11 | `docs/work/backlog/2026-10-11-daftar-tunda-owner.md` |
| chore/deploy-buang-image-lama | Infra deploy | `.github/workflows/deploy-vps.yml` (image aplikasi lama dibuang otomatis, sisakan 6 terbaru), `docs/ops/**`, `docs/work/backlog/2026-10-11-daftar-tunda-owner.md` (diklaim di main sebelum mulai; tanpa perubahan aplikasi/DB) | 1.107.65 | 2026-10-11 | `docs/ops/README.md` |
| feat/foto-bukti-transfer | Keuangan & kas | `components/ui/proof-photo-field.tsx`, `lib/proof-photo.ts`, `api/pos/uploads` (hanya gambar), `api/bo/customers/[id]/debts/**`, `api/bo/supplier-payables/[id]/pay`, `purchase-orders/supplier-payables/**`, `master-data/customers/[id]`, `reports/{receivables,debt-payments}`, migrasi `0036` (diklaim di main + kunci migrasi sebelum mulai, dilepas saat rilis; **tayang — menunggu uji coba owner, belum diuji di layar**) | 1.107.64 | 2026-10-11 | `docs/work/specs/2026-10-11-foto-bukti-transfer-design.md` |
| fix/mutasi-stok-batal-retur | Laporan (stok) | `lib/services/stock-ledger.ts` (baris `RETURN_CANCEL_OUT`), `inventory/stock-logs/_components/stock-logs-client.tsx`, `reports/stock-overview/_components/mutation-format.ts` (tanpa migrasi; diklaim di main sebelum mulai; belum diuji di layar sebelum rilis) | 1.107.63 | 2026-10-11 | `docs/work/backlog/2026-10-11-retur-internal.md` ("Perbaikan terpisah") |
| fix/void-lunasi-utang-stok | Inventory & stok | `lib/services/void-service.ts`, `stock-service.ts` (addStock `settleShortfalls`, sumber `VOID_REVERSAL`), `lib/po-batch-updater.ts` | 1.107.52 | 2026-10-10 | CHANGELOG 1.107.52 |
| fix/utang-stok-filter | Inventory & stok | `(dashboard)/inventory/stock-shortfalls/**` | 1.107.53 | 2026-10-10 | CHANGELOG 1.107.53 |
| feat/timeline-pihak | Laporan (stok) | `lib/services/stock-mutation-summary.ts`, `reports/stock-overview/_components/stock-mutation-timeline-dialog.tsx` (`stockLedgerUnion` tidak diubah) | 1.107.54 | 2026-10-10 | CHANGELOG 1.107.54 |
| feat/hutang-supplier | Keuangan & kas + Purchase order | `purchase-orders/supplier-payables/**`, `purchase-orders/internal/payables/**`, `api/bo/supplier-payables/**`, `api/bo/inter-branch-payables/**`, `lib/supplier-due-date.ts`, `lib/payment-date.ts` | 1.107.55 | 2026-10-10 | `docs/work/specs/2026-10-10-hutang-supplier-design.md` |
| feat/alur-po-baru | Purchase order | `purchase-orders/**` (daftar, terima, detail), `api/bo/purchase-orders/[id]/{receive,cancel-receiving}`, `lib/po-stage*.ts`, `lib/po-payment-status.ts`, `lib/po-batch-updater.ts` | 1.107.56 | 2026-10-10 | `docs/work/specs/2026-10-10-alur-po-baru-design.md` |
| feat/retur-alasan-tidak-datang | Retur supplier | alasan `TIDAK_DATANG` di `components/supplier-returns/types.ts`, `lib/services/supplier-return-service.ts` (RI2, tanpa migrasi; diklaim di main sebelum mulai) | 1.107.61 | 2026-10-11 | `docs/work/backlog/2026-10-11-retur-internal.md` |
| feat/supplier-tanpa-hapus | Master data supplier | master-data/suppliers (tombol Hapus dihapus), `api/bo/master-data/suppliers/[id]` DELETE → 405 (RI1b, tanpa migrasi) | 1.107.60 | 2026-10-11 | `docs/work/backlog/2026-10-11-retur-internal.md` |
| feat/supplier-nonaktif | Master data supplier | migrasi `0032` `suppliers.is_active`, master-data/suppliers, pilihan supplier PO & retur (RI1; diklaim + kunci migrasi, dilepas saat rilis) | 1.107.59 | 2026-10-11 | `docs/work/backlog/2026-10-11-retur-internal.md` |
| feat/retur-supplier | Retur supplier | `purchase-orders/supplier-returns/**`, `pos/(authenticated)/produk/retur-supplier/**`, `api/{bo,pos}/supplier-returns/**`, `lib/services/supplier-return-*.ts`, migrasi `0031` (diklaim + kunci migrasi 2026-10-11, dilepas saat rilis) | 1.107.58 | 2026-10-11 | `docs/work/specs/2026-10-10-retur-supplier-design.md` |
| feat/estafet-shift | Shift & kasir | `components/pos/settlement-*.tsx`, `lib/escpos-settlement.ts`, `lib/services/shift-day-recap.ts`, `(dashboard)/shift-history/**` | 1.107.57 | 2026-10-11 | `docs/work/specs/2026-10-11-estafet-shift-design.md` |

Catatan: commit dari laptop owner tercatat atas nama **"Naurakhazzam"** (akun git laptop belum
dibetulkan). Estafet shift mengubah perilaku serah terima kanban #53 (tombol hanya di shift 1)
atas permintaan owner — lihat dokumen estafet.

`feat/inline-edit-batch-stok` **sudah ter-merge ke `main` & di-push** (2026-09-22): koreksi
inline modal/unit batch stok di Laporan Nilai Stok (drill-down cabang → batch), permission baru
`inventory.stock_batch.correct_cost` (OWNER/GM). Qty sisa batch sengaja tetap read-only —
koreksi qty tetap lewat Stock Adjustment (FIFO) supaya aggregate `product_stocks` tidak drift.
Tanpa migrasi DB; permission baru perlu di-seed manual ke produksi
(`pnpm --filter @petshop/db db:seed-permissions` tidak bisa langsung ke prod karena TCP
langsung mati — dieksekusi lewat SQL manual via SSH+docker exec).

`feat/export-customer-csv` **sudah ter-merge ke `main`** (2026-09-21, belum di-push): export
daftar customer ke CSV (`GET /api/bo/customers/export`, ikut filter pencarian aktif) + tombol
"Export CSV" di Master Data > Customer. Tanpa migrasi DB, tanpa perubahan API lain.

`feat/ship-manual-po-internal-pos` **sudah ter-merge ke `main`** (2026-09-17, belum di-push):
task kanban #38 Bagian C. PO Internal yang diproses jadi Bulk Sale di kasir tidak lagi
otomatis naik ke `IN_TRANSIT` (autoShipIbt dicabut dari `TransactionService.createTransaction`)
— berhenti di `APPROVED`, kasir mengonfirmasi kirim manual lewat endpoint baru
`PATCH /api/pos/internal-po/[id]/ship` (qty dikunci lewat `resolveBulkSaleQtyByItem`, helper
yang sudah ada). Sengaja TIDAK merefactor `PATCH /api/bo/internal-transfers/[id]/status` (700+
baris, sensitif finansial) — duplikasi yang tersisa cuma ~15 baris. Drawer kasir dapat tab baru
"Menunggu Pengiriman" (`GET /api/pos/internal-po?scope=awaiting_ship`), badge gabung
pending+awaiting_ship. Tanpa migrasi DB. Belum diuji end-to-end di layar.

`feat/draft-bulk-sale-ke-db` **sudah ter-merge ke `main`** (2026-09-17, belum di-push):
task kanban #38 Bagian B. Draft "Tahan" Bulk Sale dipindah dari localStorage ke DB — draft
berbentuk list snapshot bernama per user (bukan satu draft aktif seperti Bagian A), tabel baru
`bulk_sale_drafts` (migrasi `0025`). API baru `GET/POST /api/bo/bulk-sale-drafts` +
`DELETE /api/bo/bulk-sale-drafts/[id]`; batas 20 draft/user ditegakkan di server. Tipe
`BulkSaleDraft.id` dipertahankan `string` di klien (di-stringify dari serial id server) supaya
komponen drawer tidak perlu berubah. Diverifikasi unit test + query manual ke Postgres
worktree; belum diuji end-to-end di layar.

`feat/draft-po-internal-ke-db` **sudah ter-merge ke `main`** (2026-09-17, belum di-push):
task kanban #38 Bagian A. Draft form pembuatan PO Internal di kasir dipindah dari localStorage
ke DB — sebelumnya draft cuma tersimpan di browser tempat ia diketik, hilang begitu kasir ganti
device/browser. Tabel baru `internal_order_drafts` (migrasi `0024`), satu draft aktif per
(branchId, createdById) lewat unique index + upsert. API baru
`GET/PUT/DELETE /api/pos/internal-order/draft`; `internal-order-draft-storage.ts` jadi wrapper
fetch async, autosave di-debounce 600ms. Diverifikasi unit test + query manual langsung ke
Postgres worktree (upsert idempotent, delete bersih); belum diuji end-to-end di layar (perlu
login POS sungguhan).

`feat/barang-rusak-approval-foto` **sudah ter-merge ke `main`** (2026-09-16, belum di-push):
input barang rusak kasir tidak lagi memotong stok seketika — laporan masuk PENDING (stok
belum tersentuh, costPrice/lossValue item cuma estimasi FIFO baca-saja) sampai OWNER/GM
approve di halaman baru `/inventory/damaged-goods-approval` (tab Menunggu/Disetujui/Ditolak).
Approve memilih tindak lanjut (Musnahkan/Retur Supplier/Jual Diskon/Lainnya) lalu baru
memanggil `StockService.deductStock` sungguhan (nilai FIFO nyata, `allowNegative=false` —
kalau stok ternyata tidak cukup lagi, approval ditolak 409); reject butuh alasan dan tidak
menyentuh stok. Kasir wajib lampirkan foto per item (upload ke `/api/pos/uploads`, endpoint
lama yang sebelumnya cuma dipakai pos-desktop). Laporan Barang Rusak (`/reports/damaged-goods`)
sekarang cuma menampilkan yang APPROVED. Migrasi `0023_damaged_goods_approval`: kolom
status/resolved_by/resolved_at/resolution_action/resolution_notes/rejection_reason di
`damaged_goods`, photo_url di `damaged_goods_items`. Permission baru `damaged_goods.approve`
(OWNER/GM) — **perlu di-seed manual ke produksi setelah deploy** (`pnpm db:seed-permissions`).
Ditemukan saat testing: beberapa produk lama punya `product_stocks.qty` positif tapi nol baris
di `product_stock_batches` (drift lama, bukan bug fitur ini) — approve akan menolak (409) untuk
produk begini sampai batch-nya direkonsiliasi lewat Stock Opname (`applySOStockAdjustment`
otomatis membuat batch koreksi kalau hasil hitung fisik = angka sistem).

`fix/internal-po-riwayat-void` **sudah ter-merge ke `main`** (2026-09-15, belum di-push):
halaman detail PO Internal kini menampilkan riwayat Bulk Sale yang pernah dibuat dari transfer
tersebut lalu dibatalkan (void) — sebelumnya lenyap total dari layar karena void mereset
`convertedTransactionId` ke NULL. Dipicu insiden nyata: `IBT-20260914-0002` diproses jadi Bulk
Sale, di-void, lalu dipenuhi manual di POS tanpa tertaut ke PO-nya, lalu diproses ulang jadi Bulk
Sale kedua yang duplikat (`TRX-20260915-3961`, metode bayarnya salah CASH sehingga sempat
membengkakkan kas settle — dikoreksi manual lewat psql produksi, di luar migrasi). Tanpa migrasi
DB, tanpa endpoint baru.

`refactor/laporan-stok-pagination` **sudah ter-merge ke `main`** (2026-09-15, belum di-push):
Laporan Nilai Stok FIFO & Ringkasan Stok per Produk kepanjangan ke bawah (semua baris dirender
sekaligus, total di paling bawah). Tabel valuasi dimigrasi ke `DataTable` (paginasi 20
baris/halaman, persisted page index); ringkasan per produk dipaginasi manual (baris expandable,
tidak cocok pakai `DataTable` langsung). Total nilai stok (& total utang stok) dipindah ke header
atas. Tanpa migrasi, tanpa endpoint baru.

`feat/laporan-stok-batch-agregat` **sudah ter-merge ke `main` dan ter-push** (2026-09-15):
halaman baru `/reports/stock-overview` ("Ringkasan Stok per Produk") mengagregasi
`product_stock_batches` per produk lintas cabang (bukan per produk×cabang seperti Laporan Nilai
Stok FIFO), dengan drill-down per cabang lalu per batch — termasuk utang stok terbuka dari
`stock_shortfalls`, di-union (bukan inner join) supaya cabang yang kehabisan semua batch tapi
masih ber-shortfall tetap muncul. Ditautkan dari Laporan Nilai Stok FIFO. Dibatasi
OWNER/GM/MANAGER lewat permission baru `report.stock_overview.view` — **perlu di-seed manual ke
produksi setelah deploy** (`pnpm db:seed-permissions`), pipeline tidak menjalankan seed otomatis.
Migrasi `0022_batch_code_po_link`: tambah `batch_code` (nullable, `BTC-YYYYMMDD-NNNN`, batch lama
tidak di-backfill) dan `purchase_order_id` (nullable) ke `product_stock_batches`; batch baru dapat
kode otomatis lewat `StockService.addStock()`, hanya penerimaan PO yang mengisi
`purchase_order_id`. Kunci migrasi sudah dilepas.

`feat/stock-shortfall-ledger` (+ `-fase2`) **Fase 1 & 2 sudah ter-merge ke `main`**
(2026-09-15, belum di-push): task kanban #32. Oversell (jual/koreksi nota melebihi stok)
sekarang membuat baris ledger `stock_shortfalls` (produk, cabang, qty kurang, referensi
transaksi asal) alih-alih hilang dari angka stok — dilunasi FIFO oleh penerimaan PO
berikutnya, dengan true-up HPP kalau harga PO beda dari estimasi saat oversell. Invariant
baru: `product_stocks.qty = SUM(batch.qty_remaining) - SUM(shortfall terbuka)` — sengaja
membalikkan sebagian aritmatika "Fix A" (`fix/stok-ledger-agregat-vs-batch`), bedanya
sekarang minus itu berjejak, bukan diam-diam. SO Besar/adjustment manual (qty naik)
otomatis menutup shortfall terbuka produk itu; reverse-receiving PO yang sudah melunasi
shortfall diblokir (409) sampai reversal penuh dikerjakan terpisah. Migrasi
`0021_stock_shortfalls`, kunci migrasi sudah dilepas.

Fase 2: halaman `/inventory/stock-shortfalls` (Owner/GM, permission
`inventory.stock_shortfall.manage` — **perlu di-seed manual ke produksi setelah deploy**,
pipeline tidak menjalankan seed) menampilkan shortfall terbuka dengan tanda "tinjau"
setelah >=7 hari, plus tombol tutup manual (write-off, alasan wajib, tidak mengubah
qty/batch/agregat) untuk kasus barang terbukti hilang/rusak. Badge jumlah terbuka di
sidebar.

**Di luar cakupan** (dicatat untuk owner, bukan lupa): jalur oversell IBT ship dengan
bypass PIN Owner (FIFO sendiri, bukan lewat `deductStock`) belum masuk ledger; backfill
shortfall historis dari `audit_logs` OVERSELL dan rekonsiliasi satu-kali
`product_stocks.qty` lama (Fix B) belum dikerjakan; reversal penuh reverse-receiving PO
yang sudah melunasi shortfall belum dikerjakan (saat ini diblokir, bukan direversal).
Belum diuji manual end-to-end di layar (jual melebihi stok → cek qty minus & baris
shortfall → terima PO produk sama → cek pelunasan & HPP true-up → cek halaman laporan +
tombol tutup manual).

`fix/stock-shortfall-invariant` **sudah ter-merge ke `main`** (2026-09-15, belum
di-push): pertanyaan user ("kenapa -3 jadi 4, bukan 10?") membongkar bug nyata di
aritmatika Fase 1 — porsi pelunasan PO terpotong dua kali (batch baru tidak dikurangi
porsi pelunasan, tapi agregat dikurangi terpisah), dan `applyManualStockAdjustment`
menutup shortfall tanpa kompensasi ke agregat. Diperbaiki + ditambah test invariant
end-to-end berantai (oversell → PO) yang sebelumnya tidak pernah benar-benar
menyambungkan dua state — celah metodologis yang membuat bug ini lolos di Fase 1.

`fix/piutang-internal-po-cancel-orphan` **sudah ter-merge ke `main`** (2026-09-14, belum
di-push): task kanban #28. Field customer di form Bulk Sale sekarang terkunci ke customer
internal cabang tujuan saat prefill dari Internal PO berhasil menemukannya — sebelumnya field
pencarian tetap bisa diketik ulang, dan kalau ada customer biasa yang kebetulan namanya sama
(ditemukan: dua data "Toko Pusat", id 109 non-internal vs id 151 internal), kasir bisa salah
pilih sehingga piutang tertaut ke customer yang salah. Juga rekonsiliasi data manual satu kali
di produksi (bukan lewat migrasi): `IBT-20260904-0004` sempat di-cancel setelah terlanjur
terkonversi jadi Bulk Sale (`TRX-20260905-7446`, sebelum guard 409 di commit `896e720`/task #15
ada) — transaksinya sekarang VOIDED, piutang Rp 2.480.000 (customer salah, id 109) VOIDED, stok
96 PCS x2 produk dikembalikan ke Gudang, IBT direset ke PENDING_APPROVAL. Tanpa migrasi DB.

`fix/tombol-konfirmasi-koreksi-tampil-void` **sudah ter-merge ke `main`** (2026-09-14, belum
di-push): modal Setujui/Tolak di halaman Permintaan Persetujuan (`/void-requests`) selalu
menampilkan teks "Void Transaksi" walau permintaannya berjenis Koreksi — tombol konfirmasi,
judul, dan deskripsi modal sekarang mengikuti `kind` (KOREKSI/VOID). Tanpa migrasi DB, tanpa
endpoint baru.

`feat/pagination-persistent-list` **sudah ter-merge ke `main`** (2026-09-14, belum di-push):
tabel daftar (produk, customer, pengguna, PO, transfer internal, payables, piutang, pelunasan,
laporan SO, resolusi SO) tidak lagi reset ke halaman pertama saat balik dari halaman detail —
`components/ui/data-table.tsx` dapat prop opt-in `persistKey` yang menyimpan `pageIndex` ke
sessionStorage. Transaksi, Retur Riwayat, dan POS History tidak disentuh karena paginasinya
sudah lewat query param URL (otomatis persistent). Tanpa migrasi DB, tanpa endpoint baru.

`fix/so-besar-tombol-ganda-dan-kunci-item` **sudah ter-merge ke `main`** (2026-09-13, belum
di-push): tombol "Simpan Koreksi" ganda di modal review SO Besar dihapus (footer modal tidak
pernah aktif untuk SO Besar, cuma dobel dengan tombol milik tabel input); tambah tombol "Kunci"
per baris di tabel input SO Besar supaya qty fisik yang baru dihitung langsung tersimpan &
mengunci stok sistem pembanding saat itu juga, alih-alih menunggu "Simpan Koreksi" batch di akhir
sesi hitung yang bisa berjam-jam (jendela itu yang tadinya bikin transaksi jual/beli di tengah
sesi ikut menggeser stok sistem pembanding). Tanpa migrasi DB, tanpa endpoint baru.

`fix/stok-ledger-agregat-vs-batch` **sudah ter-merge ke `main`** (2026-09-04): dua ledger stok
berhenti memisah. `deductStock` dulu memotong `product_stocks.qty` sebesar qty yang dijual
padahal batch hanya terpotong sebanyak stok yang ada, sehingga tiap oversell melebarkan
`SUM(qty_remaining)` vs `qty` secara permanen; kini agregat turun `coveredQty` saja. Bypass PIN
Owner saat kirim IBT berhenti menulis stok minus tanpa batch. Approval Stock Opname berhenti
melewati item ber-selisih 0 — justru item itulah yang membuktikan agregat benar, jadi batch-nya
kini ikut disamakan (jalur rekonsiliasi ini sengaja toleran supaya satu produk tidak
membatalkan approval seluruh SO). Tanpa migrasi DB. Diagnostik, query verifikasi, dan desainnya
di `docs/audit-stok-nilai-vs-pos/`.

**Belum dikerjakan, menyusul:** rekonsiliasi data lama (toko lewat SO Besar, Gudang lewat SQL ke
nilai batch) dan kebijakan gerbang oversell (Fix B) — keduanya butuh keputusan owner.

`feat/so-resolusi-grouping-per-so` **sudah ter-merge ke `main`** (2026-08-27): halaman
Resolusi Selisih SO dikelompokkan per SO — pilih SO dulu (daftar dengan jumlah item &
total nilai minus/plus), baru masuk ke item-itemnya di `/resolusi/[soId]`.

`feat/so-resolusi-modal-filter` **sudah ter-merge ke `main`** (2026-08-27): harga modal
manual untuk resolusi minus saat HPP tidak berhasil dihitung otomatis, plus filter
(cabang/tanggal/pencarian) & pagination di halaman Resolusi Selisih SO.

`feat/so-resolusi-selisih` **sudah ter-merge ke `main`** (2026-08-27): fase investigasi &
resolusi selisih SO Besar pasca-approval — disposisi ditemukan (koreksi stok otomatis),
kerugian toko, tagihan ke karyawan (boleh dibagi & sebagian, penanggung jawab tidak wajib
punya akun sistem), atau lebih dijelaskan. Migrasi `0020_so_variance_resolution`, permission
baru `stock_opname.resolve` (OWNER/GM), halaman `/inventory/stock-opname/resolusi`, tab baru
di laporan SO. Diverifikasi end-to-end terhadap Postgres sungguhan.

`feat/po-riwayat-cetak-penerimaan` **sudah ter-merge ke `main`** (2026-08-26): halaman detail PO
kini menampilkan riwayat tiap sesi penerimaan (penerima, waktu, item, qty diterima/rusak,
catatan) dengan tombol cetak bukti penerimaan (thermal 80mm) per sesi.

`fix/po-notes-null-validasi` dan `feat/po-penerimaan-langsung-bo` **sudah ter-merge ke `main` dan
ter-push** (2026-08-26): penerimaan PO langsung dari BO oleh OWNER/GM
(`/purchase-orders/[id]/receive`), plus perbaikan `POST /api/bo/purchase-orders` yang dulu
menolak `notes: null` dengan pesan "expected string, received null".

`feat/so-besar-input-langsung-bo` **sudah ter-merge ke `main`** (2026-08-26): input langsung SO
Besar dari backoffice (daftar kandidat produk, search, paginasi, draft localStorage) plus
perbaikan bug fokus hilang tiap ketikan pada kolom `DataTable` yang editable (`meta` baru di
`components/ui/data-table.tsx`, dipakai lewat `table.options.meta` alih-alih closure di `columns`).

Tidak ada klaim aktif lainnya (2026-08-25) — ketujuh branch dari batch feedback user 2026-08-20 sudah
di-merge lokal ke `main` (belum di-push ke remote): `fix/piutang-tanggal-transaksi`,
`feat/copy-harga-modal-opsional`, `feat/hapus-produk-master`, `fix/open-bill-harga-edit`,
`fix/void-reset-ibt`, `investigate/sj-internal-transfer`, `feat/edit-po-internal`. Worktree-nya
belum dibersihkan (`pnpm worktree:remove`) — biarkan sampai push/PR beres, siapa tahu masih perlu
dicek ulang.

Gelombang 2 (domain `purchase-orders/internal`) dikerjakan sekuensial, bukan paralel:
`fix/void-reset-ibt` → `investigate/sj-internal-transfer` → `feat/edit-po-internal`. Baris untuk
dua branch berikutnya ditambah saat masing-masing benar-benar mulai dikerjakan.

**Migrasi DB kini jalan sendiri saat deploy** (`chore/migrasi-db-di-deploy`, ter-merge
2026-08-16). `deploy-vps.yml` menjalankan image `migrator` di dalam jaringan compose sebelum
container app di-restart, jadi migrasi tidak perlu — dan tidak bisa — dijalankan manual dari
laptop: sejak Postgres pindah ke jaringan Docker VPS (tanpa `ports:`), DB produksi memang tidak
terjangkau dari luar. Yang perlu dilakukan penambah migrasi hanya menaruh berkasnya di
`packages/db/src/migrations/` + `_journal.json` seperti biasa; pipeline yang menerapkannya.

Tiga pekerjaan retur (`feat/riwayat-retur`, `fix/retur-piutang`, `chore/migrasi-db-di-deploy`)
**sudah ter-merge 2026-08-16**, migrasi terakhir `0018_retur_piutang`.

`chore/pindah-postgres-ke-vps` memindahkan Postgres produksi dari VPS lama ke VPS baru,
sebagai container tanpa port yang terbuka ke internet. Hanya menyentuh `infra/apps/**`,
tidak ada perubahan kode aplikasi. **Selama pekerjaan ini berjalan, jangan mengubah
`DATABASE_URL` di mana pun.**

`chore/migrasi-deployment-vps` **sudah ter-merge** (2026-08-15). Hasilnya: backoffice di
`admin.hammielion.com`, order-web di `order.hammielion.com`, keduanya di VPS baru dengan
deploy otomatis lewat `deploy-vps.yml`. Vercel masih hidup sebagai cadangan, belum dimatikan.
Catatan lengkap: `docs/work/specs/2026-08-14-migrasi-deployment-vps.md`.

Pekerjaan yang siap diambil ada di `docs/work/backlog/2026-08-10-input-user-15-item.md`.

### Belum dipetakan

`#12` (harga reseller otomatis) **kodenya sudah masuk** — sisa uji di layar dengan satu pelanggan
bertier non-RETAIL. Menyentuh POS **dan** master data customer (`master-data/customers/**`,
`api/bo/customers/**`), karena `default_tier_type` ternyata belum bisa diisi dari mana pun.
`#18` (cetak struk via QZ Tray, tanpa dialog) **kodenya sudah masuk `main`** — sisa satu langkah:
uji cetak di printer termal asli, lalu setel `RECEIPT_COLUMNS` bila 56 kolom terlalu rapat.
`#16` (staf bertugas di banyak cabang) **sudah mendarat di `main`** — migrasi `0013`,
tabel `user_branch_assignments`. Sisa: uji di layar dengan staf bercabang dua, dan **semua user
wajib login ulang** supaya `branchIds` masuk ke token.
`#7` (satu akun satu perangkat) **sudah mendarat di `main`** — migrasi `0014`, tabel `user_sessions`.
Cek sesi ada di `verifyAccessToken`; `middleware.ts` sengaja hanya memverifikasi tanda tangan karena
Edge tak bisa memanggil Postgres. Sisa: uji dua perangkat.
`#6` (ajukan void/koreksi dari POS) **sudah mendarat di `main`** — migrasi `0015`, `void_requests`
kini menampung dua jenis lewat kolom `kind` + `payload`. Namanya sengaja tidak diganti meski
cakupannya melebar. Settlement ditahan selama ada permintaan menggantung untuk nota shift itu.
Sisa: uji alur ajukan → setujui/tolak → settle dengan transaksi sungguhan.

**Seluruh #16, #7, #6 sudah di `main`.** Yang tersisa dari triase 2026-08-10 tinggal uji di
layar/perangkat dan `#2` yang ditahan.
`#2` (pemasukan stok supplier luar) **ditahan** sampai jelas apa yang sebenarnya gagal.

---

## Peta domain

Bagi pekerjaan **per domain (irisan vertikal)**, bukan per lapisan. Satu orang mengerjakan
UI + API + service satu domain; jangan satu orang memegang semua API sementara yang lain
memegang semua UI — irisan mendatar seperti itu dijamin bertabrakan di tiap berkas.

| Domain | UI | API | Service & schema |
|---|---|---|---|
| Master data | `app/(dashboard)/master-data/**` | `app/api/bo/master-data/**`, `products/**` | `schema/master.ts`, `products.ts` |
| Inventory & opname | `(dashboard)/inventory/**` | `api/bo/inventory/**`, `stock-opnames/**` | `lib/services/stock-*.ts`, `stock-ledger.ts`, `schema/inventory.ts`, `stock_opnames.ts` |
| Transaksi & retur | `(dashboard)/transactions/**`, `retur/**` | `api/bo/transactions/**`, `retur/**`, `bulk-sales/**` | `lib/services/transaction-*.ts`, `retur-service.ts`, `schema/transactions.ts`, `returns.ts` |
| Purchase order | `(dashboard)/purchase-orders/**` | `api/bo/purchase-orders/**`, `internal-transfers/**` | `lib/po-batch-updater.ts`, `schema/purchase_orders.ts` |
| Keuangan & kas | `(dashboard)/cash-flow/**` | `api/bo/cash-flow/**`, `supplier-payables/**`, `inter-branch-payables/**` | `lib/services/shift-debt-cash.ts`, `schema/finance.ts`, `cash_flow.ts` |
| Shift & kasir | `(dashboard)/shift-history/**` | `api/bo/shifts/**` | `lib/services/shift-resolver.ts`, `schema/shifts.ts` |
| Laporan | `(dashboard)/reports/**` | `api/bo/reports/**` | `lib/services/report-service.ts` |
| Pesanan pelanggan | `(dashboard)/orders/**` | `api/bo/customer-orders/**` | `schema/customer_portal.ts` + `apps/order-web/**` |
| Pengguna & akses | `(dashboard)/settings/**`, `staff/**` | `api/bo/settings/**` | `lib/authz.ts`, `lib/auth.ts`, `schema/users.ts` |
| Audit & void | `(dashboard)/audit-log/**`, `void-requests/**` | `api/bo/audit-log/**`, `void-requests/**` | `lib/services/void-service.ts`, `schema/audit.ts` |
| POS (web) | `app/pos/**` | `app/api/pos/**` | `lib/pos-branch.ts` |
| Retur supplier | `(dashboard)/purchase-orders/supplier-returns/**`, `pos/(authenticated)/produk/retur-supplier/**`, `components/supplier-returns/**` | `api/bo/supplier-returns/**`, `api/pos/supplier-returns/**` | `lib/services/supplier-return-*.ts`, `lib/supplier-return-http.ts`, `schema/supplier_returns.ts` (saldo: `supplier_credit_entries`) |
| Jasa & grooming | `(dashboard)/settings/groomers/**`, `(dashboard)/master-data/pets/**`, `pos/(authenticated)/grooming/**`, `(dashboard)/reports/grooming/**` | `api/bo/groomers/**`, `api/bo/pets/**`, `api/pos/grooming/**`, `api/bo/grooming/**` | `lib/services/grooming-master-service.ts`, `grooming-order-service.ts`, `grooming-report-service.ts`, `lib/grooming-bonus.ts`, `lib/ongkir.ts` & `lib/ongkir-server.ts` (mesin ongkir — satu-satunya tempat aturan & tampilan ongkir), `lib/product-kind.ts`, `lib/pet-age.ts`, `lib/phone.ts`, `schema/grooming.ts` |
| Promo & diskon | `(dashboard)/reports/discount-history/**` (laporan Riwayat Diskon; P1d: keranjang & layar bayar kasir), `(dashboard)/promos/**` (layar Promo + saklar darurat; P2b), `components/pos/{cart-panel,checkout-modal,pos-client}.tsx` (tanda promo di keranjang + kiriman promo; P2d) | `api/pos/transactions` (menerima `manualDiscount` & `promo` per baris), `api/pos/promos` (promo untuk layar kasir; P2c), `api/bo/promos/**`, `api/bo/settings/promo-switch` | `lib/services/line-discount-service.ts` (pintu tulis catatan potongan), `lib/promo/promo-engine.ts` (mesin promo — satu-satunya tempat aturan promo otomatis; P2a), `lib/promo/promo-form.ts` (isian layar Promo → aturan promo; P2b), `lib/promo/promo-judge.ts` + `lib/services/promo-sale-service.ts` (server sebagai hakim promo saat nota disimpan; P2c), `lib/services/promo-service.ts` (simpan/daftar/nonaktifkan promo, saklar darurat; P2b), `components/pos/promo-store.ts` (promo cabang + jam server untuk layar) & `components/pos/promo-cart.ts` (hitung promo keranjang di layar — pakai mesin promo yang sama; P2d), `lib/manual-discount.ts` (mesin diskon manual — satu-satunya tempat aturan diskon ketikan kasir), `lib/line-net-value.ts` (mesin nilai bersih baris — satu rumus untuk bonus, retur, laporan), `lib/discount-history.ts` + `lib/services/discount-history-service.ts` (laporan Riwayat Diskon — hanya membaca), `schema/transaction_discounts.ts` |
| Retur internal | `purchase-orders/internal-returns/**`, `pos/(authenticated)/produk/retur-internal/**`, `components/internal-returns/**`, antrean di `void-requests/_components/internal-return-approvals.tsx` (Revisi Harga Beli: RI9, belum ada) | `api/bo/internal-returns/**`, `api/pos/internal-returns/**`, `lib/services/internal-return-*.ts`, `lib/internal-return-http.ts` (RI7–RI8 belum ada) | `schema/internal_returns.ts` (Saldo Internal: `internal_credit_entries`), `inter_branch_payments.source_type` |
| Keuangan Fase 2 (BO) | `(dashboard)/{assets,cash-counts,deposits,recurring-costs,expenses}/**`, `cash-flow/transfers/**`, `settings/money-places/**` | `api/bo/{assets,cash-counts,deposits,recurring-costs,expense-categories,shift-expenses}/**` | `lib/services/{asset,cash-count,deposit,deposit-settlement,legacy-settlement,money-place,money-place-opening-balance,money-transfer,recurring-cost}-*.ts`; tutup bulan BO: `month_closings` (galat `HM001`) |
| Gateway — API (BO) | — | `app/api/gateway/**` | `lib/web-access.ts` (aturan hak per web), `packages/auth` (sesi akun `gateway`) |
| Gateway — web | `apps/gateway/src/**` | (memakai API gateway BO) | `apps/gateway/{Caddyfile,Dockerfile}`, situs Caddy `infra/staging/**` |
| HRIS (selain Logistik) | `apps/hris/app/(app)/**` kecuali `logistik/**`, `trip-saya/**` | `apps/hris/app/api/**` | `apps/hris/modules/**` kecuali `logistics/**`, `packages/hris-db/**` (aliran migrasi `hris`) |
| Logistik (web `logistik.*`, app HRIS) | `apps/hris/app/(app)/{logistik,trip-saya}/**` | `apps/hris/app/api/**` bagian logistik | `apps/hris/modules/logistics/**`, `packages/logistics/**` (aliran migrasi `logistics`) |
| Finance (web baca-saja) | `apps/finance/app/**` | `apps/finance/app/api/**` | `apps/finance/lib/**`; hak SELECT role `finance_app` di `packages/db-roles` |

Baris lama di luar Back Office/portal dulu berbasis `origin/dev_hris`; sejak 2026-12-08 semua berbasis `origin/main` (lihat tabel branch di `AGENTS.md`).

---

## Berkas magnet

Berkas yang hampir semua pekerjaan tergoda menyentuhnya. Di sinilah konflik paralel
benar-benar muncul — bukan di kode domain masing-masing.

| Berkas | Kenapa berbahaya | Aturan |
|---|---|---|
| `app/(dashboard)/_components/sidebar.tsx` | 440 baris daftar menu; tiap fitur baru menambah entry | Tambah entry di dekat kelompok domainmu, jangan rapikan urutan menu lain |
| `packages/db/src/schema/*.ts` | dua branch menambah kolom di tabel yang sama | Klaim path domain; ambil kunci aliran bila menambah migrasi |
| `packages/db/src/migrations/**` | penomoran berurut, tabrakan tak terdeteksi git | Kunci migrasi; `pnpm migrations:check` sebelum push |
| `lib/authz.ts` | daftar permission dipakai semua route | Tambah konstanta, jangan ubah/urutkan yang sudah ada |
| `lib/db.ts` | 11 baris re-export yang diimpor semua orang | Nyaris tidak pernah perlu diubah |
| `apps/backoffice/CHANGELOG.md` | dulu selalu diedit di baris paling atas | **Jangan disentuh** — tulis potongan di `changelog.d/` |
| `CLAUDE.md`, `AGENTS.md` | aturan bersama | Ubah lewat PR tersendiri, jangan dibonceng PR fitur |
