# Aturan Development Hammielion

File ini adalah sumber utama aturan development untuk semua agent. `CLAUDE.md` mengimpor
file ini; WIP, PRD, plan, dan catatan historis tidak menetapkan alur development lain.
Keputusan owner 2026-10-31 menetapkan integrasi staging secara lokal dan PR untuk main;
larangan update langsung ke `main` tetap berlaku.

## Mulai sesi

- Baca `docs/work/WIP.md` untuk fokus sekarang, lalu `docs/agents/claims.md` dari `origin/staging` terbaru untuk klaim/kunci bersama. Jalankan fetch sebelum mengandalkan remote-tracking branch; jika fetch gagal, jangan menganggap klaim lokal mutakhir.
- Periksa branch, worktree, dan perubahan yang belum di-commit; `pnpm session:status` meringkas ini beserta kunci/klaim aktif. Jangan menimpa pekerjaan sesi atau agent lain.
- Baca `docs/glosarium-bisnis.md` sebelum menganalisis istilah atau aturan bisnis owner. Baca `docs/work/backlog/2026-10-11-daftar-tunda-owner.md` untuk keputusan tunda.
- Untuk pekerjaan kode, baca bagian relevan `docs/agents/project-reference.md` dan spec/plan domainnya. Dokumen referensi bukan pengganti pemeriksaan kode aktual.

## Cakupan dan konvensi

- Area utama: `apps/backoffice`; HRIS: `apps/hris` beserta package fondasinya; portal: `apps/order-web`. Kerjakan hanya domain yang diminta.
- **Tanpa data ganda HRIS–POS (permintaan owner 2026-11-05):** bila data atau fitur sudah ada di POS/backoffice (piutang, pelunasan, daftar tagih, nota, pelanggan, ongkir, dan sejenisnya), HRIS membaca atau menautkan ke sana, tidak membuat salinan, daftar, atau pencatatan kedua. Sebelum mengusulkan fitur HRIS, periksa dulu apakah POS sudah memilikinya; bila spec/aturan HRIS lama meminta salinan seperti itu, sampaikan ke owner sebagai usul dibuang sebelum dikerjakan.
- `apps/pos-desktop` dibekukan dan dikecualikan dari build/typecheck/lint/test umum. POS aktif ada di `apps/backoffice/app/pos/`. Sentuh desktop hanya atas permintaan owner.
- Nama teknis memakai bahasa Inggris: file, folder, branch, variabel, fungsi, parameter, tipe, tabel/kolom, enum, route, dan env. Pesan error/log, label, komentar, deskripsi tes, dan dokumen memakai Bahasa Indonesia. Pengecualian nama hanya atas permintaan owner.
- Saat menyentuh kode lama bernama Indonesia, perbarui nama lokal beserta pemakainya dalam lingkup pekerjaan. Jangan merapikan massal; nama tersimpan di DB/URL/API publik dan berkas magnet memerlukan pekerjaan tersendiri.
- Kalkulasi harga/uang memakai `big.js`; nilai uang disimpan sebagai integer. Gunakan helper dan pola domain yang sudah ada.
- Tambahkan komentar hanya untuk logika yang tidak jelas. Client component memakai `'use client'`; pengambilan data awal dilakukan di server component bila sesuai pola halaman.
- Data transaksi/stok/uang tidak boleh diedit atau dihapus; kesalahan diperbaiki dengan pembatalan atau dokumen koreksi yang tercatat dan disetujui sesuai aturan bisnis.

## Panduan menu (permintaan owner 2026-12-05)

Tujuan: cara memakai sistem tertulis di aplikasi, tidak hanya diketahui karyawan lama.

- Perubahan perilaku atau tampilan pada menu yang punya tombol **Panduan** (komponen `Guide` di `apps/*/components/guide.tsx` dan berkas `*guide.tsx` halamannya) wajib memperbarui Panduan itu di branch yang sama, sebelum uji owner. Tombol, tab, atau jendela baru di halaman berpanduan ikut diberi langkah.
- Isi Panduan wajib memuat:
  - **Letak menu**: aplikasi (POS Kasir, Back Office, Finance, HRIS, Logistik) › menu › tab/tombol, misalnya "Back Office › Shift › Setoran › tab Menunggu Verifikasi".
  - **Siapa yang mengerjakan** tiap langkah (Kasir, Kepala Toko, Admin, Finance, GM, Owner), diambil dari role/izin di kode, bukan ditebak.
  - **Langkah berurutan**, satu langkah satu tindakan, dalam bahasa sederhana untuk orang yang belum pernah memakai sistem: kalimat pendek, tanpa istilah teknis; istilah yang tidak bisa dihindari dijelaskan (lihat `docs/glosarium-bisnis.md`).
  - **Contoh tampilan**: gambar layar tiruan dengan nomor langkah (pola `Spot` dalam bingkai CONTOH), angka contoh yang wajar, dan susunan yang sama dengan layar asli.
  - **Kaitan dan akibat**: data/uang/stok masuk ke menu mana sesudah langkah itu, dan cara membetulkan bila salah.
  - **Yang baru**: langkah yang berubah diberi keterangan "Baru (tanggal rilis): dulu …, sekarang …" selama 30 hari sesudah rilis produksi; fragment changelog menyebut bahwa Panduan ikut diperbarui.
- Isi Panduan dicek ke kode (role, angka, status, akibat). Spec mencatat langkah Panduan yang diubah, dan langkah uji owner menyertakan membaca Panduan.
- Menu baru, atau menu yang diubah tetapi belum punya Panduan: tawarkan ke owner pembuatan Panduan dalam pekerjaan yang sama.

## Kotak wajib (permintaan owner 2026-12-07)

Satu aturan untuk semua aplikasi dan semua fitur baru: kotak wajib yang kosong ditunjukkan langsung,
bukan hanya lewat pesan di bawah layar atau tombol yang dimatikan. Mekanismenya
`packages/shared/src/utils/required-guard.ts` (dipasang di akar tiap aplikasi lewat `RequiredGuard`).

- Kotak wajib diberi atribut `required` (dan `minLength` bila ada batas huruf). Pilihan buatan sendiri memakai `data-required` + `data-filled="true|false"`. Label diberi tanda wajib (HRIS: `<Field required>`).
- Tombol simpan/lanjut adalah `type="submit"` di dalam `<form>`, atau diberi `data-check-required`. Jangan mematikan tombol (`disabled`) hanya karena kotak kosong; `disabled` tetap boleh untuk `busy`, hitungan tahan, atau syarat yang bukan isian.
- Penjaga menghentikan klik, menggulir ke kotak kosong pertama, menandai kotak (dan baris tabelnya) merah, dan menampilkan pesan di bawah kotak. Pemeriksaan server tetap wajib.
- Spec: `docs/work/specs/2026-12-07-kotak-wajib-design.md`. Layar lama dipindahkan bertahap; layar yang disentuh pekerjaan lain ikut dipindahkan dalam lingkup pekerjaan itu.

## Branch dan staging

**Tidak boleh commit atau push langsung ke `main`**, termasuk hotfix, dokumentasi, klaim,
perubahan aturan, dan persiapan rilis. Pengembangan tetap di branch/worktree terpisah;
jangan mengembangkan fitur langsung di `staging`. Checkout `staging`
lokal hanya dipakai untuk menggabungkan hasil pekerjaan dan menyelesaikan konflik integrasi.

| Pekerjaan | Dasar branch setelah fetch | Integrasi | Berikutnya |
|---|---|---|---|
| HRIS, backoffice, portal, infra umum, dokumentasi | `origin/main` | Merge lokal ke `staging` | Push hasil gabungan, lalu uji/review di staging |
| Klaim dan pelepasan klaim/kunci | `origin/staging` | Merge lokal ke `staging` | Push batch koordinasi; klaim harus terpublikasi sebelum implementasi |
| Rilis | `origin/main` + perubahan terpilih | Kandidat melalui staging, lalu PR ke `main` | Hanya setelah gerbang rilis di bawah |

- `dev_hris` pensiun (keputusan owner 2026-12-08): HRIS sudah tayang produksi sejak 2026-12-02 dan `dev_hris` tertinggal dari `main`. Pekerjaan HRIS dibuat dari `origin/main` seperti aplikasi lain; jangan membuat branch dari `dev_hris` atau menggabungkan ke sana. Branch fitur yang dibuat di atas branch fitur lain (bertumpuk) hanya atas izin owner dan disebut di klaimnya.
- Integrasi ke `staging` dilakukan secara lokal, tanpa PR ke staging. Setelah fetch, periksa worktree bersih dan sinkronkan staging lokal dengan `origin/staging` sebelum menggabungkan branch yang termasuk batch integrasi.
- Bantu: `pnpm merge:local <target> <sumber...>` untuk merge `--no-ff` ke `staging` (tidak push, berhenti di konflik, dan menolak branch fitur yang belum diklaim di `origin/staging`) dan `pnpm check:candidate` untuk migrations/changelog/typecheck sekali pada kandidat akhir.
- Selesaikan seluruh merge lokal dalam batch, konflik, review diff gabungan, dan pemeriksaan yang relevan sebelum push. Jangan push staging setiap satu branch selesai di-merge. Jika remote staging bergerak selama integrasi, fetch dan periksa kembali hasil gabungannya sebelum push; jangan force-push.
- Setelah seluruh merge lokal dan pemeriksaannya selesai, push `staging` sekali untuk batch tersebut. Push ini men-deploy staging. Batch koordinasi klaim dipublikasikan sebelum pekerjaan implementasinya dimulai.
- Setelah deploy staging berhasil dan perubahan aplikasi lolos uji owner, buat PR rilis ke `main`. Uji owner boleh dilakukan pada kandidat staging lokal atau deployment staging, dengan kode kandidat rilis yang sama; catat commit/tag, lingkungan uji, dan hasilnya. CI wajib hijau sebelum merge PR. Dokumentasi saja cukup review dan CI; gerbang backup dan persetujuan rilis tetap mengikuti bagian rilis di bawah.
- Semua perubahan melewati `staging`; merge PR ke `main` dapat langsung men-deploy produksi sesuai path workflow. Jangan menggabungkan pekerjaan yang belum disetujui ke kandidat produksi.
- Merge lokal ke `staging` bisa membawa commit HRIS yang belum ada di `main` hanya bila memang bagian dari integrasi HRIS yang direncanakan; jangan membawa seluruh fitur staging sebagai dependensi perubahan kecil.
- Catatan lama yang membolehkan fix backoffice langsung ke `main` atau owner hanya mencoba sesudah produksi adalah histori, bukan izin yang masih berlaku.

## Klaim, migrasi, dan worktree

- Satu pekerjaan = satu branch = satu worktree. Bagi pekerjaan per domain vertikal (UI + API + service), sesuai peta di `docs/agents/claims.md`.
- Sebelum membuat branch implementasi, publikasikan klaim path dan kunci yang diperlukan melalui branch koordinasi `docs/claim-<work>` yang digabung lokal ke `staging`. Mulai implementasi setelah batch koordinasi selesai di-push dan klaim tersedia di `origin/staging`. Branch koordinasi boleh dibuat sebelum klaimnya sendiri terpublikasi; isinya terbatas pada klaim/kunci.
- Tidak ada pengecualian "klaim dan lepas sekaligus saat integrasi", juga bila owner meminta cepat: klaim dipublikasikan dulu (satu push koordinasi kecil), baru kode ditulis. Berkas serah-terima/prompt untuk sesi berikutnya (`LANJUT-*.md`) wajib memuat langkah klaim ini bila pekerjaannya belum diklaim. `pnpm merge:local staging` menolak branch `feat/`/`fix/` yang tidak tercantum di klaim `origin/staging`.
- Klaim di branch sendiri atau staging lokal yang belum di-push belum menjadi klaim bersama. Jika path/kunci bertabrakan, selesaikan koordinasi sebelum menggabungkan dan memublikasikan klaim.
- Satu pemegang kunci per aliran migrasi: `petshop`, `auth`, `logistics`, dan `hris`. Catat pemegang per aliran di papan klaim yang sama. Perubahan schema tanpa migrasi baru tetap harus tercakup klaim path; kunci penomoran diperlukan saat menambah migrasi.
- Lepas klaim/kunci melalui branch koordinasi yang digabung lokal ke `staging` dan di-push dalam batch yang sama dengan integrasi branch itu ke `staging` (klaim dilepas begitu kodenya masuk staging, bukan menunggu rilis). Menunggu uji owner atau produksi dicatat di WIP, bukan membiarkan klaim mati.
- Migrasi yang sudah diterapkan di staging/produksi tidak boleh diedit atau dinomori ulang; koreksi dengan migrasi baru. Jalankan `pnpm migrations:check` bila mengubah schema/migrasi.
- Tambahkan berkas magnet (`sidebar.tsx`, `lib/authz.ts`, `schema/*.ts`, dan daftar di papan klaim) hanya seperlunya; jangan sekalian mengurutkan atau merapikannya. Perubahan aturan bersama memakai branch dokumentasi tersendiri dan mengikuti alur integrasi staging lokal, lalu PR ke main.
- Buat worktree dengan dasar eksplisit: `pnpm worktree:new feat/<work> --from origin/main` (termasuk HRIS). Untuk pekerjaan dokumentasi tanpa app, `git worktree add -b docs/<work> <path> <base>` cukup.
- Script pembuat worktree menulis ulang URL DB ke Postgres lokal. Jangan menyalin env produksi/staging untuk menjalankan pengembangan lokal. `--no-db` menggunakan DB lokal bersama, sehingga bukan isolasi DB.
- Sebelum cleanup, pastikan path yang benar, worktree bersih, dan commit sudah tersimpan/terintegrasi. Simpan branch/DB kecuali penghapusannya memang diminta. Baca batas script cleanup di `docs/agents/project-reference.md`; jangan memakai `--force` untuk membuang pekerjaan yang belum terintegrasi.

## Efisiensi kerja dan kuota

- Gunakan alur paling singkat yang memenuhi aturan: satu batch integrasi staging dan satu PR ke main untuk satu lingkup pekerjaan. Jangan membuat PR ke staging atau memecah perubahan menjadi PR administratif tambahan tanpa kebutuhan koordinasi nyata. Publikasi klaim sebelum implementasi tetap wajib.
- Baca hanya dokumen dan bagian kode yang relevan; jangan membaca ulang sumber yang belum berubah atau mengulang investigasi yang hasilnya sudah tersedia. Gabungkan pemeriksaan independen dalam satu pemanggilan tool bila memungkinkan.
- Jalankan pemeriksaan lokal yang relevan sekali pada kandidat akhir. Ulangi hanya bila kode terkait berubah, pemeriksaan gagal, atau ada bukti masalah baru; perubahan dokumentasi/status tidak mengharuskan pengulangan tes aplikasi yang sudah lulus.
- Hindari push bertahap yang memicu CI/deploy berulang. Siapkan seluruh perubahan satu batch sebelum push; jangan memicu ulang pipeline yang masih berjalan atau sudah lulus tanpa alasan baru.
- Periksa status CI/deploy hanya pada gerbang keputusan (sebelum merge atau saat memastikan deployment selesai), atau atas permintaan owner. Jika masih berjalan, gunakan notifikasi atau tunggu dengan jeda wajar; jangan melakukan polling rapat atau berulang tanpa kebutuhan tindakan.
- Jangan menambah alat, dependensi, suite tes, dokumen status, atau lapisan koordinasi hanya untuk membuktikan pekerjaan sederhana. Laporkan hasil dan batasan secara ringkas; jangan meminta ulang izin atau hasil uji yang sudah diberikan owner untuk kandidat yang sama.

## Verifikasi

- Minimum perubahan kode: `pnpm typecheck` dari root sekali pada kandidat akhir (semua workspace yang dicakup script root, kecuali desktop POS).
- Verifikasi UI dilakukan langsung oleh owner pada kandidat staging lokal atau deployment staging. Konfirmasi owner cukup sebagai bukti uji UI; catat kandidat, lingkungan, skenario yang dikonfirmasi, dan hasil yang benar-benar diberikan. Jangan mengarang detail uji atau meminta owner mengulang uji kandidat yang sama tanpa perubahan perilaku terkait.
- Agent tidak menambah atau menjalankan automated testing UI, browser automation, E2E, atau tes interaksi komponen sebagai syarat penyelesaian, kecuali owner secara eksplisit memintanya. Berikan langkah uji singkat bila diperlukan, lalu tunggu hasil owner sebelum meluluskan gerbang UI. Typecheck dan CI tidak menggantikan uji owner.
- Untuk logika non-UI (misalnya kalkulasi uang, otorisasi, API, atau migrasi), tambahkan/jalankan tes terarah hanya untuk perilaku non-trivial atau berisiko; lint bagian relevan bila diperlukan. Jangan menjalankan suite luas secara lokal secara default. CI yang sudah dikonfigurasi tetap berlaku; aturan ini tidak menghapus tes atau mengubah workflow CI.
- Perubahan dokumentasi saja tidak memerlukan typecheck atau tes aplikasi; periksa diff, tautan/path, dan konsistensi instruksi.
- Jalankan `pnpm changelog:check` bila mengubah fragment/rilis dan `pnpm migrations:check` bila mengubah schema/migrasi. Persyaratan uji non-UI khusus pada spec tetap berlaku; aturan uji UI di atas mengatasi instruksi automated testing UI pada spec, plan, atau skill.
- Laporkan pemeriksaan yang dijalankan, hasilnya, dan suite luas yang dilewati. Jangan menyatakan aplikasi teruji hanya berdasarkan typecheck.

## Changelog, status, dan rilis

- Perubahan fitur/bugfix wajib memiliki fragment Bahasa Indonesia di `apps/backoffice/changelog.d/<branch-dengan-slash-diganti-strip>.md`. Gunakan `### Added`, `### Changed`, `### Fixed`, atau `### Removed`, tanpa heading versi. Dokumentasi aturan saja tidak memerlukan fragment produk.
- **HRIS (permintaan owner 2026-11-01): setiap update HRIS wajib mencatat changelog dan tanda Baru.** Pekerjaan yang mengubah `apps/hris` menulis fragment berbahasa pengguna di `apps/hris/changelog.d/<branch-dengan-slash-diganti-strip>.md` (format sama; tampil di HRIS › Apa yang baru), bukan di changelog kasir; bagian backoffice dari pekerjaan HRIS tetap di fragment backoffice. Menu atau bagian halaman HRIS yang baru didaftarkan di `apps/hris/lib/new-features.ts` dan dipasang `<NewBadge feature="..." />`; tanggalnya tanggal tayang staging, lalu diganti tanggal rilis produksi di branch rilis. `pnpm changelog:check` (juga lewat `check:candidate`) gagal bila branch mengubah `apps/hris` tanpa fragment HRIS-nya. Berkas dan pemeriksaan ini sudah ada di `main`.
- Jangan mengedit `apps/backoffice/CHANGELOG.md` secara manual. `pnpm changelog:release <versi|patch|minor|major>` menghasilkan perubahan changelog/versi pada branch rilis, bukan pada `main`; tambahkan `--app hris` untuk changelog HRIS (`apps/hris/CHANGELOG.md`, jangan diedit tangan). Script mengambil semua fragment yang ada: kandidat rilis harus hanya berisi fragment perubahan yang disetujui.
- PR rilis hanya berisi perubahan yang sudah lolos review/CI dan disetujui owner. Catat commit/tag yang diuji, lingkungan dan hasil uji owner (kandidat staging lokal atau deployment staging), serta persetujuan eksplisit owner untuk rilis itu pada PR. Izin rilis lama tidak berlaku untuk perubahan berikutnya.
- Jangan merge seluruh `staging` ke `main` jika ada pekerjaan yang belum disetujui. Siapkan kandidat dari `main` dengan perubahan terpilih beserta dependensi/migrasinya. Jika susunannya berbeda dari yang telah diuji, integrasikan kandidat lewat alur merge lokal staging, selesaikan seluruh merge dan pemeriksaan batch sebelum push, lalu uji kembali sebelum membuat dan menggabungkan PR rilis ke `main`. Hasil merge biasa yang masih membawa fitur lain belum membuktikan kandidat terisolasi; gunakan lingkungan staging lokal atau deployment staging yang menjalankan kandidat persis sebelum meluluskan rilis terpilih.
- Sebelum merge rilis, siapkan backup DB produksi sesuai runbook. Jangan menjalankan migrasi/seed/koreksi produksi dari laptop sebagai bagian verifikasi lokal; migrasi deploy berjalan lewat migrator. Seed atau koreksi data produksi adalah langkah terpisah yang harus tercantum dalam rilis dan disetujui owner.
- Daftarkan fitur baru bermenu/pilihan di `apps/backoffice/lib/new-features.ts` dan pasang `<NewBadge feature="..." />` tepat pada tambahan dalam halaman. Tanggalnya tanggal rilis produksi WIB; badge tampil 7 hari, bukan dihitung sejak tayang staging.
- WIP berisi fokus dan langkah berikutnya; papan klaim berisi penguasaan path/kunci; changelog/fragment berisi perubahan produk. Jangan membuat dokumen status baru atau mengulang aturan development di WIP. Spec, plan, dan backlog boleh menyimpan detail pekerjaannya.
- Bedakan **terintegrasi di development**, **tayang staging — menunggu uji owner**, **lolos uji owner**, dan **tayang produksi**. Rilis lama yang belum dicoba tetap **tayang produksi — menunggu uji owner**, bukan selesai. Perbarui WIP dan backlog terkait pada branch rilis sebelum PR.

## Lingkungan dan pemuatan aturan

- Staging memakai DB `petshop_staging`, role `stg_*`, rahasia sesi dan volume terpisah; OTP console. Refresh DB staging menimpa data uji dan memerlukan koordinasi serta persetujuan owner. Ikuti `infra/staging/README.md`; refresh tidak otomatis dilakukan saat deploy.
- Aturan ini tidak mengonfigurasi proteksi GitHub atau mengubah workflow. Jangan mengklaim direct push sudah ditolak secara teknis sebelum memeriksa pengaturan server.
- Codex membaca `AGENTS.md`; Claude membaca impor `@AGENTS.md` dari `CLAUDE.md`. Jangan membuat salinan aturan permanen di `AGENTS.override.md` atau `CLAUDE.local.md`, karena dapat menutupi perubahan aturan berikutnya.
- Setelah pindah branch/worktree, pastikan kedua entry point berasal dari versi aturan terbaru. Branch lama/checkout lain belum menerima perubahan sampai PR aturan terintegrasi dan branch itu disinkronkan. Jangan mengatasi aturan usang dengan commit langsung ke `main`.
