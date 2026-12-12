# Kunci absen 7 hari — Tahap 2: akun kasir ikut dikunci

Lanjutan `docs/work/specs/2026-12-12-hris-kunci-absen-7-hari-design.md` (Tahap 1 HRIS, branch
`feat/hris-kunci-absen-7-hari`). Keputusan owner 12 Des 2026 butir 5 dan 7: selama absen HRIS dikunci, akun POS Kasir
ikut dikunci; membuka kunci absen di HRIS › Data Karyawan sekaligus membuka akun kasir. Rilis produksi Tahap 1 dan 2 bersamaan.

## Cara kerja (`feat/bo-kunci-absen-kasir`)

- Backoffice hanya membaca. Jalur: user kasir → `auth.account_links` (`backoffice`, tidak dicabut) → akun pusat yang sama →
  tautan `hris` → `hris.attendance_locks` yang belum punya `hris.attendance_lock_openings`
  (`apps/backoffice/lib/services/attendance-lock.ts`). User kasir tanpa akun pusat atau tanpa karyawan HRIS tidak terkunci.
- Izin baca `bo_app` (`packages/db-roles/src/roles.sql`): kolom `id, employee_id, start_date` kunci dan `lock_id` pembukaan
  saja, dipasang bila tabelnya ada (Tahap 1 belum di `main`).
- Gagal membaca (tabel/izin belum ada) dianggap tidak terkunci, supaya salah pasang tidak mengunci semua kasir.
- Login (`app/api/auth/login/route.ts` legacy, `central-login.ts` central; password dan PIN): diperiksa sesudah kredensial
  benar. Legacy: sebelum sesi dibuat (sesi lain tidak ikut dicabut). Central: sesi pusat yang baru dibuat ditutup lagi.
  Jawaban 403 dengan tulisan kunci, tampil di layar login POS dan Back Office.
- Sesi berjalan: `verifyAccessToken` (`lib/auth.ts`) menolak token pemilik kunci; hasil baca disimpan 30 detik per user
  (kunci lahir sekali sehari dari job HRIS 04.20 WIB). `/api/auth/session-ended` mengenali kunci dan mengantar ke login
  dengan `reason=attendance_locked`, kotak merah "Akun kasir dikunci sementara" (`components/auth/session-ended-notice.tsx`).
- Pemilik (`OWNER`) tidak pernah dikunci dari kasir/Back Office.

Tulisan: "Akun kasir Anda dikunci sementara karena absen Anda dikunci: Anda tercatat tidak masuk kerja 7 hari kerja
berturut-turut sejak …. Silakan hubungi Pemilik untuk memperjelas status kepegawaian Anda. Setelah kunci absen dibuka
Pemilik di HRIS, Anda bisa masuk lagi seperti biasa."

Panduan: halaman login tidak punya tombol Panduan; tidak ada Panduan menu yang berubah. Tanpa menu/tombol baru → tanpa NewBadge.

## Langkah uji owner (staging, sesudah Tahap 1)

1. Pakai karyawan uji yang punya akun HRIS dan akun kasir. Buat dia terkunci (Tahap 1: 7 hari kerja tidak masuk, lalu job harian).
2. Login POS Kasir dengan password, lalu dengan PIN → keduanya ditolak dengan tulisan kunci.
3. Bila dia sedang login di kasir saat kunci lahir: buka/pindah halaman → terlempar ke login dengan kotak merah kunci.
4. HRIS › Data Karyawan › orangnya › Buka kunci (catatan wajib) → login kasir lagi → berhasil.
5. Login Pemilik tetap bisa.
