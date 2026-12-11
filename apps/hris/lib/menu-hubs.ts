import type { ActionName } from '@/modules/access';
import type { NavIconName } from '@/components/nav-links';
import type { NavCountKey } from './nav';

/**
 * Menu bertab (permintaan owner 2026-12-08: "slip terlalu tersebar", 31 menu gaji → Kantor › Penggajian › 3 menu;
 * lalu menu pribadi karyawan → Saya, lihat `SELF_HUBS`; lalu menu kantor, lihat `OFFICE_HUBS`).
 * Satu menu samping membuka beberapa halaman lama lewat tab; alamat halaman TIDAK berubah, jadi tautan di
 * pemberitahuan, Buku Panduan, dan penjaga hak di tiap halaman tetap berlaku. Tab berisi lebih dari satu halaman
 * menampilkan baris pilihan kedua. Tombol Pengaturan di kanan atas membuka tab pengaturan menu itu.
 * Berkas ini ikut ke browser (dipakai menu samping dan bilah tab); tanpa impor server.
 */
export type HubLink = {
  href: string;
  label: string;
  action?: ActionName | ActionName[];
  /** Hanya alamat ini persis (tanpa halaman di bawahnya), kecuali yang cocok `under`. */
  exact?: boolean;
  /** Halaman lain yang ikut tab ini (awalan alamat atau pola). */
  under?: (string | RegExp)[];
};
export type HubTab = { label: string; links: HubLink[] };
export type MenuHub = {
  id: string;
  /** Alamat menu samping; halamannya meneruskan ke tab pertama yang boleh dibuka. */
  href: string;
  label: string;
  /** Jejak di atas judul, mis. "Kantor › Penggajian". */
  crumb: string;
  description: string;
  tabs: HubTab[];
  settings: HubTab[];
  /** Kalimat di bawah judul halaman Pengaturan menu ini. */
  settingsNote?: string;
  /** Ikon di menu samping (bawaan: tabel). */
  icon?: NavIconName;
  /** Angka penanda di samping menu: jumlah angka halaman di dalamnya. */
  count?: NavCountKey[];
};

const PAYROLL_SETTINGS_NOTE = 'Semua pengaturan gajian ini di satu tempat. Sumber Uang (dipakai juga Finance) tetap di menu Pengaturan.';

export const PAYROLL_HUBS: MenuHub[] = [
  {
    id: 'gajian-staf',
    href: '/penggajian/staf',
    label: 'Gajian Staf',
    crumb: 'Kantor › Penggajian',
    settingsNote: PAYROLL_SETTINGS_NOTE,
    description: 'Semua orang bergaji bulanan (toko, gudang, office): uang mingguan tiap Selasa, gaji bulanan tanggal 1.',
    tabs: [
      {
        label: 'Bayar Gaji',
        links: [
          { href: '/payroll/weekly-pay', label: 'Uang Mingguan (Selasa)', action: 'weekly_pay.pay' },
          { href: '/payroll/settle', label: 'Pelunasan Gaji', action: 'payslip.pay' },
          { href: '/payroll/pay-schedule', label: 'Gaji Bulanan (Jadwal Bayar)', action: ['payslip.pay', 'pay_schedule.view'], under: ['/payroll/pay', '/payroll/off-slip'] },
        ],
      },
      {
        label: 'Slip',
        links: [
          { href: '/payroll/periods', label: 'Periode Slip', action: ['payslip.view', 'payslip.view_periods'], under: ['/payroll/payslips'] },
        ],
      },
      {
        label: 'Data Gaji',
        links: [
          { href: '/payroll/weekly-rates', label: 'Gaji & Uang Mingguan', action: ['salary.view', 'salary.change'] },
          { href: '/payroll', label: 'Gaji per Orang', action: ['salary.view', 'salary.change'], exact: true, under: [/^\/payroll\/\d+(\/|$)/] },
        ],
      },
      {
        label: 'Potongan',
        links: [
          { href: '/deductions/lost-items', label: 'Kehilangan Barang', action: ['inventory_loss.view', 'deduction.approve'] },
          { href: '/deductions/so-variance', label: 'Selisih SO', action: ['inventory_loss.view', 'deduction.approve'] },
          { href: '/deductions/cash-shortages', label: 'Minus Kas', action: ['cash_shortage.view', 'deduction.approve'] },
          { href: '/deductions/other', label: 'Potongan Lain', action: ['other_deduction.view', 'deduction.approve'] },
          { href: '/payroll/receivables', label: 'Piutang Lain', action: ['receivable.view', 'receivable.manage'] },
          { href: '/payroll/waivers', label: 'Tiadakan Potongan', action: ['salary.view', 'pay_waiver.manage'] },
          { href: '/payroll/advances', label: 'Kasbon', action: ['advance.view', 'advance.review', 'advance.hand_over', 'advance.decide', 'advance.repay'] },
        ],
      },
      {
        label: 'Bonus',
        links: [
          { href: '/bonuses/approvals', label: 'Persetujuan Bonus', action: 'bonus.view' },
          { href: '/bonuses/ledger', label: 'Buku Bonus', action: ['bonus.view', 'bonus.view_totals'], under: ['/bonuses/record'] },
        ],
      },
      {
        label: 'Laporan',
        links: [
          { href: '/payroll/total-received', label: 'Total Diterima per Orang', action: 'payroll_totals.view' },
          { href: '/funds', label: 'Dana Disiplin & Tidak Hadir', action: 'fund.view' },
        ],
      },
    ],
    settings: [
      {
        label: 'Gaji',
        links: [
          { href: '/settings/salary-components', label: 'Jenis Komponen Gaji', action: ['salary.view', 'salary_components.manage'] },
          { href: '/settings/standard-pay', label: 'Gaji Standar', action: ['salary.view', 'salary_standard.manage'] },
        ],
      },
      {
        label: 'Potongan & Lembur',
        links: [
          { href: '/settings/deductions-overtime', label: 'Potongan & Lembur', action: ['settings.view', 'settings.manage'] },
          { href: '/settings/loss-liabilities', label: 'Tanggungan Kehilangan', action: ['inventory_loss.view', 'settings.manage'] },
          { href: '/settings/other-deduction-types', label: 'Jenis Potongan Lain', action: ['other_deduction.view', 'other_deduction_types.manage'] },
        ],
      },
      {
        label: 'Bonus',
        links: [
          { href: '/settings/bonus-types', label: 'Jenis Bonus', action: ['bonus.view', 'settings.manage'] },
          { href: '/bonuses/pairings', label: 'Pasangkan Groomer', action: ['bonus.view', 'pos_groomer_link.manage'] },
        ],
      },
    ],
  },
  {
    id: 'gajian-driver',
    href: '/penggajian/driver',
    label: 'Gajian Driver & Kenek',
    crumb: 'Kantor › Penggajian',
    settingsNote: PAYROLL_SETTINGS_NOTE,
    description: 'Slip mingguan driver dan kenek (minggu Jumat–Kamis, dibayar Sabtu): upah ritase, belanja, denda.',
    tabs: [
      {
        label: 'Bayar Gaji',
        links: [
          { href: '/payroll/periods', label: 'Slip Mingguan (Periode Slip)', action: ['payslip.view', 'payslip.view_periods'], under: ['/payroll/payslips'] },
          { href: '/payroll/pay-schedule', label: 'Jadwal Bayar', action: ['payslip.pay', 'pay_schedule.view'], under: ['/payroll/pay', '/payroll/off-slip'] },
        ],
      },
      { label: 'Upah Ritase', links: [{ href: '/payroll/trip-wages', label: 'Upah Ritase', action: 'wage.trip.view' }] },
      { label: 'Denda', links: [{ href: '/payroll/driver-fines', label: 'Denda Driver & Kenek', action: ['fine.propose', 'fine.view', 'fine.decide'] }] },
    ],
    settings: [
      {
        label: 'Tarif Ritase',
        links: [
          { href: '/settings/trip-rates', label: 'Tarif Ritase', action: 'wage.rate.view' },
          { href: '/settings/wage-types', label: 'Jenis Upah', action: 'wage.rate.view' },
        ],
      },
      { label: 'Jenis Denda', links: [{ href: '/settings/fine-types', label: 'Jenis Denda', action: ['fine.view', 'fine.propose', 'fine_kind.manage'] }] },
    ],
  },
  {
    id: 'gajian-lepas',
    href: '/penggajian/lepas',
    label: 'Gajian Pekerja Lepas & Bongkar Muat',
    crumb: 'Kantor › Penggajian',
    settingsNote: PAYROLL_SETTINGS_NOTE,
    description: 'Upah bongkar muat dibayar tunai hari itu: total kg × tarif per kg, dibagi rata ke peserta.',
    tabs: [
      { label: 'Bongkaran', links: [{ href: '/payroll/unloading', label: 'Laporan Bongkaran', action: ['unloading.view', 'unloading.create', 'unloading.decide'] }] },
      { label: 'Pekerja Lepas', links: [{ href: '/employees/casual-workers', label: 'Pekerja Lepas', action: ['freelancer.manage', 'unloading.create'] }] },
    ],
    settings: [
      { label: 'Tarif Bongkar', links: [{ href: '/settings/wage-types', label: 'Jenis Upah (tarif per kg)', action: 'wage.rate.view' }] },
    ],
  },
];

/**
 * Menu bertab bagian Saya (permintaan owner 2026-12-08: menu HRIS terlalu banyak; menu pribadi dipisah dari
 * menu kantor). Hak tiap halaman sama dengan menu lamanya; halaman tanpa `action` boleh dibuka semua karyawan.
 */
export const SELF_HUBS: MenuHub[] = [
  {
    id: 'saya-tugas',
    href: '/saya/tugas',
    label: 'Tugas Saya',
    crumb: 'Saya',
    icon: 'list',
    description: 'Tugas yang harus Anda kerjakan hari ini dan rapor kinerja Anda sendiri.',
    tabs: [
      { label: 'Tugas Hari Ini', links: [{ href: '/tasks/mine', label: 'Tugas Hari Ini', action: 'task.self.report' }] },
      { label: 'Rapor Saya', links: [{ href: '/my-performance', label: 'Rapor Saya', action: 'performance.self.view' }] },
    ],
    settings: [],
  },
  {
    id: 'saya-jadwal',
    href: '/saya/jadwal',
    label: 'Jadwal & Libur Saya',
    crumb: 'Saya',
    icon: 'calendar',
    description: 'Jadwal shift Anda, memilih hari libur, dan tukar libur atau shift dengan teman.',
    tabs: [
      { label: 'Jadwal', links: [{ href: '/schedule', label: 'Jadwal Saya', action: 'attendance.my_schedule.view' }] },
      { label: 'Pilih Libur', links: [{ href: '/days-off', label: 'Pilih Libur', action: 'attendance.self.check' }] },
      { label: 'Tukar Libur & Shift', links: [{ href: '/swaps', label: 'Tukar Libur & Shift', action: 'attendance.self.check' }] },
    ],
    settings: [],
  },
  {
    id: 'saya-hadir',
    href: '/saya/kehadiran',
    label: 'Kehadiran Saya',
    crumb: 'Saya',
    icon: 'history',
    count: ['clarifications', 'overtime'],
    description: 'Rekap absen Anda, kejadian yang perlu Anda jelaskan, lembur, dan serah terima.',
    tabs: [
      { label: 'Rekap', links: [{ href: '/my-attendance', label: 'Kehadiran Saya', action: 'attendance.my_recap.view' }] },
      { label: 'Perlu Dijelaskan', links: [{ href: '/clarifications', label: 'Perlu Dijelaskan', action: 'attendance.self.check' }] },
      { label: 'Lembur', links: [{ href: '/overtime', label: 'Lembur Saya', action: 'attendance.self.check' }] },
      { label: 'Serah Terima', links: [{ href: '/handovers', label: 'Serah Terima Saya', action: 'attendance.self.check' }] },
    ],
    settings: [],
  },
  {
    id: 'saya-pengajuan',
    href: '/saya/pengajuan',
    label: 'Pengajuan Saya',
    crumb: 'Saya',
    icon: 'inbox',
    description: 'Semua pengajuan Anda: izin, sakit, cuti, surat dokter, dan sisa cuti.',
    tabs: [
      { label: 'Daftar Pengajuan', links: [{ href: '/requests', label: 'Pengajuan Saya' }] },
      { label: 'Ajukan Izin / Sakit / Cuti', links: [{ href: '/absence/submit', label: 'Ajukan Izin, Sakit, Cuti', action: 'attendance.self.check' }] },
      { label: 'Sisa Cuti', links: [{ href: '/leave', label: 'Sisa Cuti Saya', action: 'attendance.self.check' }] },
      { label: 'Susulkan Surat Dokter', links: [{ href: '/absence/doctor-notes', label: 'Susulkan Surat Dokter', action: 'attendance.self.check' }] },
    ],
    settings: [],
  },
  {
    id: 'saya-stok',
    href: '/saya/stok',
    label: 'Stok Saya',
    crumb: 'Saya',
    icon: 'check',
    description: 'Produk yang Anda jaga, hitung SO, dan lapor barang rusak.',
    tabs: [
      { label: 'Produk Saya', links: [{ href: '/my-products', label: 'Produk Saya' }] },
      { label: 'Hitung SO', links: [{ href: '/stock/count', label: 'Hitung SO' }] },
      { label: 'Lapor Barang Rusak', links: [{ href: '/stock/damaged', label: 'Lapor Barang Rusak' }] },
    ],
    settings: [],
  },
  {
    id: 'saya-gaji',
    href: '/saya/gaji',
    label: 'Gaji Saya',
    crumb: 'Saya',
    icon: 'table',
    description: 'Pendapatan dan slip gaji Anda, serta kasbon Anda.',
    tabs: [
      { label: 'Pendapatan', links: [{ href: '/earnings', label: 'Pendapatan Saya', action: 'profile.view' }] },
      { label: 'Kasbon', links: [{ href: '/advances', label: 'Kasbon Saya', action: 'profile.view' }] },
    ],
    settings: [],
  },
  {
    id: 'saya-info',
    href: '/saya/info',
    label: 'Info & Aturan',
    crumb: 'Saya',
    icon: 'bell',
    description: 'Semua bacaan untuk karyawan: catatan rapat, perubahan aturan, panduan, pedoman lapor, dan kabar aplikasi.',
    tabs: [
      // Catatan Rapat bagian kantor (/meeting-notes/office) bukan bagian tab ini.
      { label: 'Catatan Rapat', links: [{ href: '/meeting-notes', label: 'Catatan Rapat', action: 'meeting.read', exact: true, under: [/^\/meeting-notes\/(?!office(\/|$))[^/]+$/] }] },
      { label: 'Perubahan Aturan', links: [{ href: '/rule-board', label: 'Papan Perubahan Aturan' }] },
      // Kelola Panduan (/guides/manage) milik kantor.
      { label: 'Panduan Karyawan', links: [{ href: '/guides', label: 'Panduan Karyawan', exact: true, under: [/^\/guides\/(?!manage(\/|$)|report(\/|$))[^/]+(\/.*)?$/] }] },
      { label: 'Pedoman Lapor', links: [{ href: '/guides/report', label: 'Pedoman Lapor' }] },
      { label: 'Apa yang baru', links: [{ href: '/whats-new', label: 'Apa yang baru' }] },
    ],
    settings: [],
  },
];

/**
 * Tindakan "putuskan"/"periksa" semua jenis pengajuan (pemegang salah satunya melihat menu Persetujuan).
 * Ditulis di sini karena berkas ini ikut ke browser; tes menyamakannya dengan `deciderActions()` di modul requests.
 */
export const APPROVAL_ACTIONS: ActionName[] = ['identity_change.decide', 'position_settings.approve', 'relocation.decide', 'absence.decide', 'clarification.decide', 'overtime.decide', 'salary.change', 'deduction.approve', 'bonus.approve_free', 'payslip.reopen', 'payslip_objection.decide', 'payslip_objection.decide_owner', 'advance.decide', 'advance.review', 'fine.decide', 'unloading.decide', 'announcement.rule.approve'];

/**
 * Menu bertab bagian Kantor, tahap 2 (permintaan owner 2026-12-08): Persetujuan, Karyawan, Kehadiran, serta Toko
 * & Kinerja digabung per urusan. Hak tiap halaman sama persis dengan menu lamanya; halaman di bawahnya (detail,
 * buat baru, cetak) ikut tab lewat awalan alamat. Pengaturan, Akun, dan Logistik menyusul di tahap berikutnya.
 */
export const OFFICE_HUBS: MenuHub[] = [
  {
    id: 'kantor-persetujuan',
    href: '/kantor/persetujuan',
    label: 'Persetujuan',
    crumb: 'Kantor',
    icon: 'check',
    count: ['approvals'],
    description: 'Tempat memutuskan semua pengajuan karyawan, dan mengisikan pengajuan atas nama karyawan yang tidak bisa mengisi sendiri.',
    tabs: [
      { label: 'Menunggu Keputusan', links: [{ href: '/approvals', label: 'Persetujuan', action: APPROVAL_ACTIONS }] },
      { label: 'Isikan atas Nama', links: [{ href: '/attendance/on-behalf', label: 'Isikan Pengajuan atas Nama', action: 'absence.submit_for' }] },
    ],
    settings: [],
  },
  {
    id: 'kantor-karyawan',
    href: '/kantor/karyawan',
    label: 'Karyawan',
    crumb: 'Kantor › Karyawan',
    icon: 'users',
    count: ['onboarding'],
    description: 'Data induk semua karyawan dan formulir data karyawan baru yang menunggu diperiksa.',
    tabs: [
      // Pekerja Lepas (/employees/casual-workers) milik Penggajian › Gajian Pekerja Lepas & Bongkar Muat.
      { label: 'Daftar Karyawan', links: [{ href: '/employees', label: 'Karyawan', action: ['employee.list', 'employee.directory'] }] },
      { label: 'Formulir Data Karyawan', links: [{ href: '/employees/onboarding', label: 'Formulir Data Karyawan', action: ['onboarding.decide', 'onboarding.correct'] }] },
    ],
    settings: [],
  },
  {
    id: 'kantor-pelamar',
    href: '/kantor/pelamar',
    label: 'Pelamar Kerja',
    crumb: 'Kantor › Karyawan',
    icon: 'inbox',
    count: ['recruitment'],
    description: 'Lamaran yang masuk lewat link atau QR lowongan: periksa, undang tes, dan terima.',
    tabs: [
      { label: 'Pelamar', links: [{ href: '/recruitment', label: 'Pelamar Kerja', action: 'recruitment.manage' }] },
    ],
    settings: [
      { label: 'Lowongan', links: [{ href: '/recruitment/posting', label: 'Pengaturan Lowongan', action: 'recruitment.manage' }] },
    ],
    settingsNote: 'Lowongan, link, dan QR lamaran yang dibagikan ke calon karyawan.',
  },
  {
    id: 'kantor-jadwal',
    href: '/kantor/jadwal-cabang',
    label: 'Jadwal Cabang',
    crumb: 'Kantor › Kehadiran',
    icon: 'calendar',
    description: 'Jadwal shift tiap cabang, hari libur karyawan, permintaan masuk di hari libur, hari tutup, dan perbantuan antarcabang.',
    tabs: [
      { label: 'Jadwal & Shift', links: [{ href: '/attendance/schedule', label: 'Jadwal & Shift', action: 'attendance.schedule.view' }] },
      { label: 'Libur Cabang', links: [{ href: '/attendance/days-off', label: 'Libur Cabang', action: 'attendance.dayoff.view' }] },
      { label: 'Minta Masuk di Hari Libur', links: [{ href: '/attendance/work-requests', label: 'Minta Masuk di Hari Libur', action: 'attendance.dayoff.request_work' }] },
      { label: 'Hari Tutup', links: [{ href: '/attendance/closed-days', label: 'Hari Tutup', action: 'attendance.closure.view' }] },
      { label: 'Perbantuan', links: [{ href: '/attendance/assistance', label: 'Daftar Perbantuan', action: 'attendance.assist.view' }] },
    ],
    settings: [],
  },
  {
    id: 'kantor-periksa',
    href: '/kantor/periksa-absen',
    label: 'Periksa Absen',
    crumb: 'Kantor › Kehadiran',
    icon: 'shield',
    description: 'Memeriksa absen: tinjau absen, foto absen hari ini, absen trip driver dan kenek, serta koreksi absen.',
    tabs: [
      { label: 'Tinjau Absen', links: [{ href: '/attendance/review', label: 'Tinjau Absen', action: 'attendance.review.view' }] },
      { label: 'Foto Hari Ini', links: [{ href: '/attendance/todays-photos', label: 'Foto Absen Hari Ini', action: 'attendance.photo.view' }] },
      { label: 'Absen Trip', links: [{ href: '/attendance/trip-attendance', label: 'Absen Trip', action: 'attendance.trip.view' }] },
      { label: 'Koreksi Absen', links: [{ href: '/attendance/corrections', label: 'Koreksi Absen', action: ['attendance.correction.create', 'attendance.correction.view'] }] },
    ],
    settings: [],
  },
  {
    id: 'kantor-rekap',
    href: '/kantor/rekap-kehadiran',
    label: 'Rekap Kehadiran',
    crumb: 'Kantor › Kehadiran',
    icon: 'table',
    description: 'Rekap kehadiran per orang per periode, catatan hari kerja, dan serah terima tim.',
    tabs: [
      { label: 'Rekap', links: [{ href: '/attendance/recap', label: 'Rekap Kehadiran', action: 'attendance.recap.view' }] },
      { label: 'Catatan Hari Kerja', links: [{ href: '/attendance/day-notes', label: 'Catatan Hari Kerja', action: 'attendance.recap.view' }] },
      { label: 'Serah Terima Tim', links: [{ href: '/attendance/handovers', label: 'Serah Terima Tim', action: 'attendance.handover.view' }] },
    ],
    settings: [],
  },
  {
    id: 'kantor-pantau',
    href: '/kantor/pantau-tim',
    label: 'Pantau Tim',
    crumb: 'Kantor › Kehadiran',
    icon: 'users',
    description: 'Memantau tim: kejadian yang belum dijelaskan, lembur tim, dan kebiasaan lupa absen. Keputusannya di menu Persetujuan.',
    tabs: [
      { label: 'Perlu Dijelaskan Tim', links: [{ href: '/attendance/clarifications', label: 'Perlu Dijelaskan Tim', action: 'clarification.team.view' }] },
      { label: 'Lembur Tim', links: [{ href: '/attendance/overtime', label: 'Lembur Tim', action: 'overtime.team.view' }] },
      { label: 'Kebiasaan Lupa Absen', links: [{ href: '/attendance/missed-clock-in-habits', label: 'Kebiasaan Lupa Absen', action: 'clarification.habit.view' }] },
    ],
    settings: [],
  },
  {
    id: 'kantor-tugas',
    href: '/kantor/tugas-tim',
    label: 'Tugas Tim',
    crumb: 'Kantor › Toko & Kinerja',
    icon: 'list',
    description: 'Tugas rutin dan tugas sekali jalan untuk tim, kemajuannya, kerapian display rak, dan laporan yang perlu diperiksa.',
    tabs: [
      // Tugas Saya (/tasks/mine) milik Saya; "Tugas baru" (/tasks/new) ikut daftar tugas.
      { label: 'Daftar Tugas', links: [{ href: '/tasks', label: 'Tugas', action: ['task.manage', 'task.progress.view'], exact: true, under: ['/tasks/new'] }] },
      { label: 'Kemajuan Tim', links: [{ href: '/tasks/progress', label: 'Kemajuan Tim', action: 'task.progress.view' }] },
      { label: 'Kerapian Display', links: [{ href: '/tasks/racks', label: 'Kerapian Display', action: 'rack.view' }] },
      { label: 'Periksa Laporan Akhir', links: [{ href: '/tasks/review', label: 'Periksa Laporan Akhir', action: ['task.final.review', 'task.manage'] }] },
      { label: 'Laporan Bertanda', links: [{ href: '/tasks/flags', label: 'Laporan Bertanda', action: ['task.flag.review', 'task.invalid.set'] }] },
    ],
    settings: [
      { label: 'Judul Tugas', links: [{ href: '/settings/task-titles', label: 'Judul Tugas', action: ['task.title.manage', 'task.manage'] }] },
      { label: 'Daftar Rak', links: [{ href: '/settings/racks', label: 'Daftar Rak', action: ['rack.manage', 'rack.view'] }] },
    ],
    settingsNote: 'Daftar judul tugas yang bisa dipilih dan daftar rak tiap cabang.',
  },
  {
    id: 'kantor-rapor',
    href: '/kantor/rapor',
    label: 'Rapor',
    crumb: 'Kantor › Toko & Kinerja',
    icon: 'table',
    description: 'Rapor tiap orang per periode 26–25 dan penjualan produk promo untuk bonus karyawan.',
    tabs: [
      { label: 'Rapor', links: [{ href: '/performance', label: 'Rapor', action: 'performance.report.view' }] },
      { label: 'Penjualan Promo', links: [{ href: '/performance/promo', label: 'Penjualan Promo', action: ['promo.manage', 'promo.rate.set', 'promo.view'] }] },
    ],
    settings: [
      { label: 'Kriteria Rapor', links: [{ href: '/settings/performance', label: 'Kriteria Rapor', action: ['performance.criteria.manage', 'performance.report.view', 'measured_bonus.view'] }] },
    ],
    settingsNote: 'Kriteria penilaian rapor, target, ukuran, dan aturan Bonus Terukur.',
  },
];

/**
 * Logistik (permintaan owner 2026-12-09, Logistik tahap 5): 20 menu Logistik kantor jadi 8 menu, 5 di antaranya
 * bertab. Alamat halaman dan hak tiap halaman sama dengan menu lamanya; menu bertab beralamat `/logistics/<menu>`
 * supaya tetap di web Logistik bila web dipisah.
 */
export const LOGISTICS_HUBS: MenuHub[] = [
  {
    id: 'logistik-pengiriman',
    href: '/logistics/pengiriman',
    label: 'Pengiriman',
    crumb: 'Logistik',
    icon: 'truck',
    description: 'Trip driver, surat jalan nota truk dan PO Internal, jemput retur dari toko, dan barang yang kembali ke gudang.',
    tabs: [
      { label: 'Trip', links: [{ href: '/logistics/trips', label: 'Trip', action: 'logistics.trip.view' }] },
      { label: 'Surat Jalan', links: [{ href: '/logistics/delivery-notes', label: 'Surat Jalan', action: 'logistics.delivery_note.view' }] },
      { label: 'Jemput Retur', links: [{ href: '/logistics/return-pickups', label: 'Jemput Retur', action: ['logistics.return_pickup.manage', 'logistics.trip.manage', 'logistics.trip.view'] }] },
      { label: 'Barang Kembali', links: [{ href: '/logistics/returned-goods', label: 'Barang Kembali', action: ['logistics.returned_goods.receive', 'logistics.trip.view'] }] },
    ],
    settings: [],
  },
  {
    id: 'logistik-antar-cabang',
    href: '/logistics/antar-cabang',
    label: 'Pengiriman Toko',
    crumb: 'Logistik',
    icon: 'truck',
    description: 'Menyiapkan barang nota Truk di toko (Siapkan Kiriman, termasuk Perbantuan dari cabang lain) dan pengantaran oleh karyawan cabang sendiri (Antar Sendiri) beserta pemeriksaannya di kantor.',
    tabs: [
      // Semua karyawan yang bisa absen melihat tab ini (owner 11 Des 2026: penempatan cabang + tombol Perbantuan dari cabang lain).
      { label: 'Siapkan Kiriman', links: [{ href: '/logistics/load-reports', label: 'Siapkan Kiriman', action: ['logistics.load_report.create', 'logistics.load_report.view', 'logistics.load_report.close', 'attendance.self.check'] }] },
      { label: 'Antar Sendiri', links: [{ href: '/logistics/self-delivery', label: 'Antar Sendiri', action: ['logistics.self_delivery.run', 'logistics.self_delivery.cash_receive', 'logistics.self_delivery.view'] }] },
      { label: 'Antar Sendiri · Kantor', links: [{ href: '/logistics/self-delivery/office', label: 'Antar Sendiri · Kantor', action: ['logistics.self_delivery.view', 'logistics.self_delivery.manage'] }] },
    ],
    settings: [],
  },
  {
    id: 'logistik-uang-toko',
    href: '/logistics/uang-toko',
    label: 'Uang Toko',
    crumb: 'Logistik',
    icon: 'table',
    description: 'Uang yang dibawa driver dari toko, penerimaannya di kantor, titipan toko, dan daftar yang perlu dicatat di kasir.',
    tabs: [
      { label: 'Uang dari Toko', links: [{ href: '/logistics/store-money', label: 'Uang dari Toko', action: 'logistics.store_payment.view' }] },
      { label: 'Kurang Serah Uang Driver', links: [{ href: '/logistics/money-checks', label: 'Kurang Serah Uang Driver', action: ['logistics.money_check.do', 'logistics.store_payment.view', 'other_deduction.propose'] }] },
      { label: 'Titipan Toko', links: [{ href: '/logistics/store-deposits', label: 'Titipan Toko', action: ['logistics.money_check.do', 'logistics.store_payment.view'] }] },
      { label: 'Perlu dicatat di kasir', links: [{ href: '/logistics/cashier-entries', label: 'Perlu dicatat di kasir', action: 'logistics.note_cut.decide' }] },
    ],
    settings: [],
  },
  {
    id: 'logistik-toko',
    href: '/logistics/toko',
    label: 'Toko',
    crumb: 'Logistik',
    icon: 'users',
    description: 'Data toko pelanggan, laporan kejadian di toko (kurang, rusak, retur, harga beda), dan kunjungan di luar titik toko.',
    tabs: [
      { label: 'Data Toko', links: [{ href: '/logistics/stores', label: 'Data Toko', action: 'logistics.store.view' }] },
      { label: 'Laporan Toko', links: [{ href: '/logistics/store-reports', label: 'Laporan Toko', action: 'logistics.delivery_note.view' }] },
      { label: 'Di Luar Titik', links: [{ href: '/logistics/off-site', label: 'Di Luar Titik', action: 'logistics.outside_point.review' }] },
    ],
    settings: [],
  },
  {
    id: 'logistik-mobil',
    href: '/logistics/mobil',
    label: 'Mobil',
    crumb: 'Logistik',
    icon: 'truck',
    description: 'Bensin dan tindak lanjut mobil, serta rekap dan pembayaran mobil sewa per ritase.',
    tabs: [
      { label: 'Bensin & Mobil', links: [{ href: '/logistics/fuel', label: 'Bensin & Mobil', action: ['logistics.vehicle_followup.manage', 'logistics.fuel.record'] }] },
      { label: 'Sewa Mobil', links: [{ href: '/logistics/vehicle-rental', label: 'Sewa Mobil', action: ['logistics.vehicle_rental.view', 'logistics.vehicle_rental.pay'] }] },
    ],
    settings: [
      { label: 'Mobil & Rute', links: [{ href: '/logistics/vehicles-routes', label: 'Mobil & Rute', action: ['logistics.fleet.manage', 'logistics.trip.view'] }] },
    ],
    settingsNote: 'Daftar mobil (milik sendiri atau sewa) dan rute pengiriman.',
  },
];

/** Semua menu bertab (Saya + Kantor + Penggajian + Logistik). */
export const MENU_HUBS: MenuHub[] = [...SELF_HUBS, ...OFFICE_HUBS, ...PAYROLL_HUBS, ...LOGISTICS_HUBS];

/** Nama kelompok untuk Cari menu, mis. "Penggajian › Gajian Staf" atau "Saya › Kehadiran Saya". */
export function hubSearchLabel(hub: MenuHub): string {
  return `${hub.crumb.split(' › ').at(-1)} › ${hub.label}`;
}

/** Menu bertab yang alamat menu sampingnya ini (untuk halaman pengalih). */
export function hubByHref(href: string): MenuHub | null {
  return MENU_HUBS.find((hub) => hub.href === href) ?? null;
}

/** Semua tindakan yang membuka paling tidak satu halaman di menu itu (untuk menu samping). */
export function hubActions(hub: MenuHub): ActionName[] {
  const all = [...hub.tabs, ...hub.settings].flatMap((tab) => tab.links).flatMap((link) => (link.action ? (Array.isArray(link.action) ? link.action : [link.action]) : []));
  return [...new Set(all)];
}

/**
 * Hak menu samping untuk menu bertab: cukup salah satu tindakan halaman di dalamnya; bila ada halaman tanpa
 * tindakan (boleh untuk semua), menu tampil untuk semua. Kerangka aplikasi tetap menyaring lewat `hubHrefs`.
 */
export function hubNavAction(hub: MenuHub): ActionName[] | undefined {
  const open = [...hub.tabs, ...hub.settings].some((tab) => tab.links.some((link) => !link.action));
  return open ? undefined : hubActions(hub);
}

/** Menu bertab yang boleh dilihat: halaman yang tidak lolos `allowed` dibuang, tab kosong dibuang, menu kosong dibuang. */
export function filterHubs(allowed: (link: HubLink) => boolean, hubs: MenuHub[] = MENU_HUBS): MenuHub[] {
  const keep = (tabs: HubTab[]) => tabs.map((tab) => ({ ...tab, links: tab.links.filter(allowed) })).filter((tab) => tab.links.length > 0);
  return hubs
    .map((hub) => ({ ...hub, tabs: keep(hub.tabs), settings: keep(hub.settings) }))
    .filter((hub) => hub.tabs.length > 0 || hub.settings.length > 0);
}

/** Saringan menurut hak (dipakai server). */
export function visibleHubs(canDo: (action: ActionName) => boolean, hubs: MenuHub[] = MENU_HUBS): MenuHub[] {
  return filterHubs((link) => !link.action || (Array.isArray(link.action) ? link.action : [link.action]).some(canDo), hubs);
}

/**
 * Alamat halaman yang boleh dibuka, untuk dikirim dari server ke browser (pola `under` berupa RegExp tidak bisa
 * dikirim sebagai props; browser menyusun ulang menu dari `MENU_HUBS` dengan `hubsForHrefs`).
 */
export function allowedHubHrefs(canDo: (action: ActionName) => boolean, hubs: MenuHub[] = MENU_HUBS): string[] {
  return [...new Set(visibleHubs(canDo, hubs).flatMap((hub) => [...hub.tabs, ...hub.settings]).flatMap((tab) => tab.links.map((link) => link.href)))];
}

export function hubsForHrefs(hrefs: string[], hubs: MenuHub[] = MENU_HUBS): MenuHub[] {
  const set = new Set(hrefs);
  return filterHubs((link) => set.has(link.href), hubs);
}

/** Alamat pertama yang dibuka saat menu samping diklik (tab pertama; bila hanya punya pengaturan, pengaturan). */
export function hubLanding(hub: MenuHub): string | null {
  return (hub.tabs[0] ?? hub.settings[0])?.links[0]?.href ?? null;
}

/** Panjang kecocokan alamat dengan halaman tab; 0 = tidak cocok. Lebih panjang = lebih tepat. */
export function linkMatch(pathname: string, link: HubLink): number {
  if (pathname === link.href) return link.href.length + 1;
  if (!link.exact && pathname.startsWith(`${link.href}/`)) return link.href.length;
  for (const extra of link.under ?? []) {
    if (typeof extra === 'string' ? pathname === extra || pathname.startsWith(`${extra}/`) : extra.test(pathname)) return typeof extra === 'string' ? extra.length : link.href.length;
  }
  return 0;
}

export type HubPlace = { hub: MenuHub; settings: boolean; tab: HubTab; link: HubLink };

/**
 * Semua tempat (menu, tab, halaman) yang paling cocok dengan alamat ini. Bisa lebih dari satu menu bila halaman
 * dipakai bersama (mis. Periode Slip di Gajian Staf dan Gajian Driver); pemanggil memilih yang terakhir dibuka.
 */
export function hubPlaces(pathname: string, hubs: MenuHub[]): HubPlace[] {
  let best = 0;
  let places: HubPlace[] = [];
  for (const hub of hubs) {
    for (const [settings, tabs] of [[false, hub.tabs], [true, hub.settings]] as const) {
      for (const tab of tabs) {
        for (const link of tab.links) {
          const score = linkMatch(pathname, link);
          if (!score || score < best) continue;
          if (score > best) {
            best = score;
            places = [];
          }
          if (!places.some((p) => p.hub.id === hub.id)) places.push({ hub, settings, tab, link });
        }
      }
    }
  }
  return places;
}

/** Pilih satu tempat: menu yang terakhir dibuka bila termasuk, selain itu yang pertama. */
export function pickPlace(places: HubPlace[], lastHubId: string | null): HubPlace | null {
  return places.find((p) => p.hub.id === lastHubId) ?? places[0] ?? null;
}
