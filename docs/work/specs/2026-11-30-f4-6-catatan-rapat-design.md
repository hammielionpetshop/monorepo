# F4-6 Catatan Rapat: Tulis, Terbit, Versi, Tarik, dan Tugas Tindak Lanjut — rancangan

Status: **disetujui owner 2026-11-30** ("ok lanjutkan", 8 keputusan §9 sesuai saran). Mulai dikoding.

Sumber: PRD Fase 4 `05-catatan-rapat.md` (seluruhnya), `00-ringkasan-fase-4.md` §6; v3 KIN-28, KIN-45 s.d. 47, 48, 50,
KIN-85 s.d. 88; spec Kinerja v3 §3.6 (KIN-L32 s.d. L35).
Dibangun di atas tugas sekali jalan (F4-1b), Papan Perubahan Aturan (F3-3), dan modul berkas, kode `origin/staging`
cffdcc74.

## 0. Pembagian

**Satu langkah F4-6** (migrasi hris `0075`), tidak dipecah (§9 no.1): isinya lebih kecil dari F4-5, dan catatan beserta
tugasnya memang harus tersimpan **dalam satu langkah di server** (KIN-47). Web HRIS, alur `dev_hris`, dengan fragment
changelog HRIS + tanda Baru. Ini langkah terakhir Fase 4.

## 1. Keadaan sekarang (kode `origin/staging` cffdcc74)

- **Tugas sekali jalan** (`modules/tasks/server/once.ts`): `createOnceTask` (judul Master, sasaran jabatan per cabang
  **atau** orang, tenggat, kebutuhan foto), Lapor progres + Laporan akhir, Periksa Laporan Akhir, `changeDue` dan
  `stopTask` berjejak, kabar `task.once_assigned`. `createOnceTask` membuka transaksinya sendiri, jadi perlu bentuk yang
  bisa ikut transaksi lain.
- **Papan**: `createDraft` (konsep aturan), hak `announcement.rule.draft` / `.publish`; konsep menyimpan `announcement_id`
  sesudah terbit.
- **Berkas**: `hris.files` hanya JPG / PNG / WebP, paling besar 10 MB, jenis dibaca dari isi; **PDF belum diterima**.
- **Kabar** (`notify`): satu kabar ke beberapa akun dalam transaksi kejadiannya.

## 2. Aturan catatan (KIN-45, 47, 85, 86, 88)

- **Isian**: judul (3–120 huruf), tanggal rapat (tidak setelah hari ini), isi (teks biasa, paling banyak 10.000 huruf,
  baris baru dipertahankan), lampiran, sasaran, tugas tindak lanjut (§4, boleh kosong).
- **Lampiran**: foto (JPG, PNG, WebP) atau **PDF**, paling banyak **5** per catatan, masing-masing ≤ 10 MB. Angka 5
  tetap di kode (v3 §7: bukan pengaturan).
- **Sasaran**, pilih salah satu:
  - **Semua karyawan**;
  - **Cabang dan/atau jabatan** (irisan, arti sama dengan pengumuman F3-2: cabang Raja + jabatan Kasir = kasir di Raja);
  - **Orang tertentu**;
  - **Khusus HR & Pemilik/GM** = hanya pemegang hak `meeting.manage`.
- **Tahap**: Draf → Terbit → (Ditarik). Draf yang tidak jadi = **Dibuang** (tidak dihapus).
  - **Draf**: hanya pemegang `meeting.manage` yang melihat; boleh diubah bebas.
  - **Terbit**: daftar penerima **disalin saat itu** (§9 no.3), penerima diberi kabar.
  - **Ubah sesudah terbit**: menjadi **versi baru**. Wajib mengisi **"Apa yang berubah"** (5–200 huruf); mesin menambah
    daftar bagian yang berubah (Judul, Tanggal, Isi, Lampiran, Sasaran, Tindak lanjut). Versi lama tetap bisa dibuka
    penerima dan kantor. Menyimpan tanpa perubahan ditolak. Dua orang mengubah bersamaan: yang kedua ditolak ("Catatan ini
    baru saja diubah orang lain. Muat ulang.").
  - **Sasaran berubah**: yang baru masuk mendapat kabar sebagai catatan baru; yang dikeluarkan **tidak bisa lagi membuka**
    catatan itu, termasuk versi lamanya; yang tetap mendapat kabar "diubah". Orang yang baru masuk hanya melihat versi
    sejak ia menjadi sasaran, supaya isi versi yang dulu bukan untuknya tidak terbuka.
  - **Tarik**: alasan wajib (5–300 huruf). Penerima melihat judul + tanda **Ditarik** + alasannya, isi dan lampirannya tidak
    terbuka lagi; kantor tetap bisa membuka semua. Tarik tidak bisa dibalik; tulis catatan baru bila perlu.
- **Siapa yang melihat**: penerima versi terakhir (dirinya sendiri) dan pemegang `meeting.manage`. Lampiran diperiksa
  dengan aturan yang sama. Selain itu 404 (H10).
- **Aturan dan SOP tidak ditulis di sini** (§5). Tidak ada tombol "Sudah Saya Baca", tidak ada pilihan "tanpa pemberitahuan".

## 3. Data (migrasi hris `0075`)

- **`meeting_notes`**: `id`, `status` DRAFT / PUBLISHED / WITHDRAWN / DISCARDED, `draft` jsonb (isian selama draf; kosong
  sesudah terbit), `created_by_account_id`, `created_at`, `updated_by`, `updated_at`, `published_at`, `withdrawn_at`,
  `withdrawn_by_account_id`, `withdraw_reason`. Pemicu DB: status hanya maju (DRAFT → PUBLISHED / DISCARDED, PUBLISHED →
  WITHDRAWN), tidak ada hapus.
- **`meeting_note_versions`**: `note_id`, `version` (1, 2, …; unik), `title`, `met_on`, `body`, `target` jsonb,
  `changed_parts` (kosong untuk versi 1), `change_summary` (wajib mulai versi 2), `by`, `at`. Hanya bertambah.
- **`meeting_note_files`**: `version_id`, `seq` 1–5, `file_id`, `file_name` (nama asli untuk tampilan). Lampiran yang tetap
  dipakai disalin barisnya ke versi baru. Hanya bertambah.
- **`meeting_note_recipients`**: `version_id`, `employee_id`, `since_version` (versi pertama dari rangkaian terakhir ia
  menjadi sasaran), unik per versi + orang. Hanya bertambah.
- **`meeting_note_tasks`**: `note_id`, `task_id` (unik), `added_in_version`. Tugasnya baris biasa di `hris.tasks` jenis ONCE;
  tabel tugas dan pemicunya **tidak diubah**.
- **`meeting_note_rules`**: `note_id`, `announcement_draft_id`, unik (tautan Papan, §5).
- **`meeting_note_opens`**: `note_id`, `employee_id`, `version`, `opened_at`, unik; hanya untuk tanda **Baru** / **Diubah**
  di layar orang itu, tidak ditampilkan ke kantor.
- **`files.mime`**: pemeriksaan DB ditambah `application/pdf`. Pintu unggah lama (`saveUpload`) **tetap foto saja**; pintu
  baru `saveDocument` (foto atau PDF, dibaca dari tanda awal `%PDF-`) hanya dipakai Catatan Rapat, dan
  `filesUploadedBy` yang dipakai lampiran lain menolak PDF. Lampiran PDF dikirim dengan `nosniff` dan CSP `sandbox`.
- **Hak**: `meeting.manage` (tulis, ubah, terbitkan, tarik; HR ALL; Pemilik/GM dari full_access; tidak ada di jabatan
  lain) dan `meeting.read` (selfOnly: semua jabatan **termasuk Finance**, §9 no.5). Catatan audit untuk tiap tindakan.

## 4. Tugas tindak lanjut (KIN-28, 47, 88)

- Satu baris = **judul dari Master Judul**, **sasaran** (orang tertentu, atau jabatan per cabang), **tenggat**, kebutuhan
  foto (bawaan dari judul, boleh diganti). Paling banyak 20 baris per simpanan. Mode selalu **individu**; tugas tim dengan
  PIC tetap dibuat di layar Tugas (§9 no.6).
- Selama **draf** barisnya hanya isian. Saat **Terbitkan**, catatan + versi + penerima + semua tugas + kabar tersimpan
  dalam **satu transaksi**; satu baris tidak sah (tenggat lewat, orang sudah berhenti, judul nonaktif, di luar tim pembuat)
  → seluruhnya batal dan layar menunjuk barisnya. `createOnceTask` dipecah menjadi pemeriksaan + penulisan yang menerima
  transaksi (`insertOnceTask(tx, …)`); perilaku layar Tugas tidak berubah.
- Sesudah terbit: versi baru boleh **menambah** baris tugas. Tugas yang sudah ada **tidak diubah dari catatan**; ubah
  tenggat dan hentikan lewat pintu Tugas yang sudah ada (berjejak).
- **Pemeriksa laporan akhir** tetap aturan F4-1b: pembuat tugas (penerbit catatan / penambah baris) atau pemegang
  `task.final.review`, bukan pelapornya sendiri.
- **Sasaran tugas tidak otomatis menjadi sasaran catatan** (§9 no.4): ia mendapat tugasnya, isi catatan tetap tertutup.
  Layar memberi peringatan "2 orang penerima tugas bukan sasaran catatan ini" sebelum Terbitkan, dengan tombol
  **Tambahkan ke sasaran** bila sasarannya berupa orang.
- **Tugas Saya › Sekali jalan**: kartu bertulisan "Dari rapat: {judul}" + tautan, hanya bila orang itu boleh membuka
  catatannya; selain itu "Dari rapat" saja.
- **Kemajuan** di catatan: per tugas keadaan F4-1b (belum dilapor, progres, menunggu diperiksa, revisi, selesai, terlambat,
  dihentikan). Penerima melihat nama tugas, sasaran, tenggat, dan keadaannya; foto dan isi laporan tetap di layar Tugas
  menurut haknya.
- **Tarik** tidak menghentikan tugas. Layar Tarik menampilkan tugas yang masih berjalan dengan tombol **Hentikan** satu
  per satu (pintu `stopTask`, alasan sendiri).
- Pengingat H-1, tenggat, dan periksa laporan akhir memakai kartu F4-1b yang sudah ada; tidak ada pengingat baru.

## 5. Aturan dari rapat (KIN-46, 87)

- Di langkah 1 Tulis ada tombol **"Ini aturan baru? Tulis di Papan Perubahan Aturan"**. Draf catatan disimpan dulu, lalu
  konsep Papan dibuat lewat `createDraft` (judul terisi), tautannya dicatat, dan layar konsep Papan terbuka. Tombol hanya
  tampil bila orang itu punya hak menulis aturan.
- Rincian catatan menampilkan **Aturan terkait**: untuk penerima hanya pengumuman yang **sudah terbit** dan memang
  ditujukan kepadanya; kantor juga melihat "konsep", "menunggu persetujuan", "dibuang / ditolak".
- Papan tidak diubah: terbit, jarak tanggal berlaku, dan persetujuan uang tetap aturannya sendiri.

## 6. Layar

| Layar | Alamat | Isi |
|---|---|---|
| **Catatan Rapat** kantor (KIN-L32) | Kantor › Kinerja › Catatan Rapat, `/meeting-notes/office` | Tab Terbit / Draf / Ditarik; judul, tanggal rapat, sasaran, versi, kemajuan tindak lanjut ("2 dari 3 selesai"); cari judul, saring bulan. Tombol **Tulis catatan** |
| **Tulis / Ubah** (KIN-L33) | `/meeting-notes/office/new`, `/meeting-notes/office/[id]/edit` | 3 langkah: (1) judul, tanggal, isi, lampiran, tombol aturan baru; (2) sasaran + jumlah penerima; (3) tindak lanjut → **Simpan draf** / **Terbitkan** (ditahan 3 detik). Saat ubah: langkah 3 meminta "Apa yang berubah" → **Terbitkan perubahan** |
| **Rincian** (KIN-L34) | `/meeting-notes/[id]` (`?v=` versi lama) | Isi, lampiran, sasaran, tindak lanjut + keadaannya, aturan terkait, riwayat versi. Kantor: **Ubah**, **Tarik**, **Buang draf** |
| **Tarik** (KIN-L35) | dari Rincian | (1) alasan + tugas yang tetap berjalan; (2) Tarik, ditahan 3 detik |
| **Catatan Rapat saya** | Saya › Catatan Rapat, `/meeting-notes` | HP: catatan untuk saya, terbaru di atas, tanda **Baru** / **Diubah** / **Ditarik** |

**Kabar** (lonceng, kabar biasa; pelaku tidak diberi tahu dirinya sendiri): terbit "Catatan rapat: {judul}"; diubah
"Catatan rapat diubah: {judul}" + "Apa yang berubah"; ditarik "Catatan rapat ditarik: {judul}" + alasan. Semuanya membuka
Rincian. Karyawan tanpa akun tetap tercatat sebagai penerima, tanpa kabar.

## 7. Yang tidak berubah

Layar Tugas, jatah, rapor (tugas sekali jalan tetap tidak masuk rapor), Papan, dan Pengumuman. Tidak ada mesin
terjadwal baru.

## 8. Tes & uji owner

**Tes aturan (vitest)**: validasi isian + lampiran maks 5, bagian yang berubah, simpan tanpa perubahan ditolak, sasaran →
penerima (semua, irisan cabang + jabatan, orang, khusus), `since_version` saat orang keluar lalu masuk lagi, hak lihat per
versi (penerima, bekas sasaran, sasaran baru, pengelola, ditarik), deteksi PDF dan pintu foto tetap menolak PDF.

**Tes integrasi DB**: Terbitkan menyimpan catatan + tugas + kabar sekaligus dan satu tugas tidak sah membatalkan semuanya;
karyawan biasa membuka catatan "Khusus HR & Pemilik/GM" atau lampirannya → ditolak (H10); Tarik tidak menghentikan tugas;
versi lama tetap; pemicu tolak hapus / ubah; ubah bersamaan ditolak; layar Tugas (`createOnceTask`) tetap lulus tes lamanya.

**Uji owner (staging)**:
1. Akun HR/Pemilik di PC: Kantor › Kinerja › Catatan Rapat → Tulis catatan, satu foto + satu PDF, sasaran cabang Raja,
   satu tugas tindak lanjut untuk satu orang Raja tenggat besok → Simpan draf (karyawan belum melihat) → Terbitkan.
2. Akun karyawan itu di HP: lonceng → catatan terbuka, lampiran terbuka; Saya › Catatan Rapat bertanda Baru; Tugas Saya ›
   Sekali jalan ada "Dari rapat". Akun karyawan cabang lain: catatan tidak tampil.
3. Ubah isi → karyawan mendapat kabar "diubah" + ringkasannya, tanda Diubah, versi lama masih bisa dibuka.
4. Catatan "Khusus HR & Pemilik/GM" → akun karyawan tidak melihatnya.
5. Tombol "Ini aturan baru?" → konsep Papan terbuka dengan judul terisi; Rincian menampilkan tautannya.
6. Tarik catatan pertama → karyawan melihat Ditarik + alasan, tugasnya tetap ada.

## 9. Keputusan owner (disetujui 2026-11-30, semua sesuai saran)

1. **Satu langkah F4-6**, tidak dipecah. Saran 💡: ya.
2. **Kepala Toko/Gudang menulis catatan rapat cabangnya?** (❓ PRD §5). Saran 💡: belum, ikut v3 (hanya HR, Pemilik, GM).
   Haknya ada di daftar hak, jadi bisa dibuka kemudian.
3. **Penerima disalin saat terbit**: orang yang pindah cabang tetap bisa membuka catatan lamanya, karyawan baru tidak
   otomatis melihat catatan lama. Saran 💡: ya. Alternatif: mengikuti penempatan hari ini, seperti pengumuman.
4. **Penerima tugas yang bukan sasaran catatan** hanya melihat tugasnya, isi catatan tetap tertutup (penting untuk catatan
   khusus HR & Pemilik/GM). Saran 💡: ya.
5. **Finance boleh membaca catatan yang ditujukan kepadanya** lewat Saya › Catatan Rapat (KIN-48 hanya menutup menu Kinerja
   kantor). Saran 💡: ya.
6. **Tugas tindak lanjut selalu individu** (orang tertentu atau jabatan per cabang); tugas tim ber-PIC tetap di layar Tugas.
   Saran 💡: ya.
7. **Catatan ditarik**: penerima melihat judul + Ditarik + alasan, isi dan lampiran tertutup bagi penerima. Saran 💡: ya.
8. **PDF diterima hanya di Catatan Rapat**, pintu unggah lain tetap foto saja. Saran 💡: ya.

## 10. Klaim & alur (sesudah disetujui)

Klaim modul baru `apps/hris/modules/meetings/**`, `app/(app)/meeting-notes/**`, `app/api/meeting-notes/**`,
`modules/tasks/server/once.ts` + `ui/my-tasks-screen.tsx` + `index.ts`, `modules/files/**`, `lib/nav.ts`,
`lib/new-features.ts`, `modules/access/rules/actions.ts`, `packages/hris-db/src/schema/{meetings,files,index}.ts` +
**kunci migrasi `hris`** (0075) lewat `docs/claim-f4-6-meeting-notes` ke staging; worktree
`feat/hris-f4-6-meeting-notes` dari `origin/dev_hris`. Baca saja: announcements, employees, notifications.

## 11. Bukan lingkup

Jenis "Aturan/SOP" dan tombol "Sudah Saya Baca" (KIN-46); daftar siapa yang sudah membuka; undangan / jadwal rapat dan
daftar hadir; notulen otomatis; komentar; teks berformat (tebal, tabel); tugas tim dari catatan; membalik Tarik.
