# HRIS — Potongan pulang cepat per jam

Tanggal: 2026-12-04 · Branch: `feat/hris-pulang-cepat-per-jam` (dasar `fix/hris-tombol-penjelasan`) · Tanpa migrasi

## Keputusan owner (4 Des 2026)

- Pulang cepat selalu lewat persetujuan HR (Perlu Dijelaskan), diputus berdasarkan alasan.
  - **Setujui & hapus potongan** = upah hari itu dihitung penuh.
  - **Alasan diterima, potongan tetap** (final, tidak dibuka lagi) atau tidak dijelaskan sampai batas = dipotong per jam.
- HR harus melihat berapa lama karyawan pulang cepat.
- Karyawan Training ikut kena; jabatan Pemilik tidak (sama dengan potongan kehadiran lain).
- Berlaku langsung sejak rilis (tanpa hitung mundur) dengan pengumuman ke karyawan. Seluruh aturan Desember = masa uji coba.

## Rumus

- Upah sehari = gaji tetap sebulan ÷ `payroll.daily_divisor`.
- Upah per jam = upah sehari ÷ jam kerja shift tanpa istirahat (versi shift hari itu).
- Jam kurang = (jam selesai shift − jam pulang) − istirahat yang belum diambil, dibulatkan **ke atas** per jam penuh
  (setara keputusan owner "jam kerja dibulatkan ke bawah"), maksimal sejumlah jam kerja shift.
  - Telat tidak ikut dihitung (sudah kena potongan telat per menit).
  - Istirahat belum diambil = tidak ada absen Istirahat pada hari itu.
- Potongan = gaji sebulan × jam kurang × 60 ÷ (pembagi × menit kerja shift), dibulatkan ,5 ke atas (`big.js`).
- Contoh owner: Rp2.600.000 ÷ 26 = Rp100.000; shift 08–17 istirahat 60 menit = 8 jam → Rp12.500/jam; pulang 15.00 → Rp25.000.
- Pulang cepat di bawah ambang `attendance.clarify_early_threshold_minutes` tidak melahirkan kejadian, jadi tidak dipotong.

## Penerapan

- `attendance/rules/clarification.ts`: `EARLY_LEAVE_PAY_FROM` (2026-12-05; ganti di branch rilis bila tanggal rilis berbeda),
  `earlyLeaveShortfall`, `durationText`; judul kejadian pulang cepat memakai jam + menit.
- `attendance/server/clarification.ts`: `payClarificationFacts` mengembalikan `earlyLeave` (kejadian EARLY_LEAVE bukan VOID,
  tanggal ≥ mulai berlaku) dengan keputusan APPROVED / PENDING / CUT; `describe` menampilkan "Lama pulang cepat" dan
  "Bila potongan tetap"; kalimat tombol pulang cepat = "Setujui & hapus potongan" / "Alasan diterima, potongan tetap".
- `payroll/rules/attendance-pay.ts`: baris `EARLY_LEAVE` "Potongan pulang cepat" sesudah Telat; PENDING tetap dipotong
  dengan catatan "Menunggu keputusan HR" (slip sudah tertahan oleh penjelasan Menunggu).
- Baris baru ikut Dana Disiplin (`funds.ts`) dan Koreksi Periode Lalu (`payslip.ts`).
- Tidak ada tombol Tiadakan untuk baris ini (enum `pay_waiver_kind` hanya LATE/FINE; menambahnya perlu migrasi). Jalur
  pembebasan = "Setujui & hapus potongan".

## Tahap 2: jendela peringatan + alasan wajib saat Pulang (branch `feat/hris-pulang-cepat-tahap2`, 4 Des 2026)

- Tombol Pulang di layar Absen bertanya ke server dulu (`/api/attendance/check` aksi `early_leave` → `earlyLeaveCheck`).
  Bila pulang sekarang melewati ambang `attendance.clarify_early_threshold_minutes` (aturan sama dengan mesin harian:
  absen QR, bukan Pemilik/GM, tanggal ≥ mulai menandai; `earlyLeaveNeedsReason`), muncul jendela yang tidak bisa ditutup
  dengan Esc: shift selesai jam berapa, lama pulang cepat, "jam kerja terhitung X dari Y jam", jumlah jam dipotong dan
  perkiraan rupiah (rumus slip `earlyLeaveAmount`; rupiah tidak tampil bila gaji belum diisi). Alasan wajib
  (≥ `shared.reason_min_length`). Pilihan: "Batal, lanjut bekerja" / "Tetap pulang".
- Server mengulang pemeriksaan: `submitAttendance` OUT menolak tanpa alasan (409, sebelum foto disimpan, diulang di dalam
  transaksi). Pulang tanpa Masuk tidak memakai jendela ini (harinya jadi alpha di Perlu Dijelaskan).
- Sesudah Pulang tercatat, pintu `/api/attendance/submit` mengirim pengajuan Perlu Dijelaskan `earlyLeaveToday`
  (`prepareEarlyLeaveToday`): kejadian EARLY_LEAVE lahir saat itu juga (bukan besok pagi), langsung menunggu keputusan HR
  dengan tombol "Setujui & hapus potongan" / "Alasan diterima, potongan tetap". Mesin harian tidak melahirkan kejadian
  kedua (kejadian bertaut penjelasan aktif tidak disentuh). Bila pengiriman gagal, absen tetap tercatat dan karyawan
  diminta menjelaskan lewat menu Perlu Dijelaskan.
- Tanpa migrasi. Tanda Baru: `fitur/alasan-pulang-cepat-saat-absen`.

## Draf pengumuman (dipasang HR/Pemilik lewat menu Pengumuman saat rilis)

> **Aturan baru: Pulang cepat dipotong per jam (uji coba Desember)**
> Mulai [tanggal rilis], pulang sebelum jam selesai shift wajib diberi alasan: saat menekan Pulang muncul jendela
> peringatan berisi perkiraan potongan dan kotak alasan, lalu alasan langsung dikirim ke HR. HR akan memutuskan
> berdasarkan alasan Anda. Bila disetujui, gaji hari itu dihitung penuh. Bila tidak disetujui atau tidak dijelaskan,
> gaji hari itu dipotong per jam kerja yang kurang (gaji harian ÷ jam kerja shift × jam yang kurang, dibulatkan per jam).
> Contoh: gaji harian Rp100.000, shift 8 jam, pulang 2 jam lebih awal → dipotong Rp25.000. Aturan ini juga berlaku
> untuk karyawan Training. Selama Desember aturan ini masih uji coba dan dapat disesuaikan.
