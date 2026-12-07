import type { NavIconName } from '@/components/nav-links';
import type { ActionName } from '@/modules/access';
import { MENU_HUBS, PAYROLL_HUBS, SELF_HUBS, hubNavAction, type MenuHub } from './menu-hubs';

/**
 * Daftar menu HRIS, dikelompokkan. Satu tempat; tiap modul menambah barisnya di kelompok yang sesuai.
 * `action` = tindakan bernama yang dibutuhkan; menu tanpa `action` tampil untuk semua yang punya
 * akses HRIS. Menu yang tersembunyi bukan penjaga: halamannya tetap memeriksa di server (SIS-36).
 * `mobile` = ikut jadi pintasan di bilah bawah HP; menu lain dibuka lewat tombol Menu.
 */
export type NavItem = {
  href: string;
  label: string;
  icon: NavIconName;
  action?: ActionName | ActionName[];
  mobile?: boolean;
  /** Angka penanda di samping menu (dihitung kerangka aplikasi tiap permintaan). */
  count?: NavCountKey | NavCountKey[];
  /** Menu bertab (`lib/menu-hubs.ts`): menyala selama halaman salah satu tabnya dibuka. */
  hub?: string;
  /** Hasil Cari menu dari halaman di dalam tab (tidak ikut menyala sebagai menu). */
  inHub?: boolean;
};

export type NavCountKey = 'approvals' | 'notifications' | 'clarifications' | 'overtime' | 'onboarding' | 'recruitment';
export type NavCounts = Partial<Record<NavCountKey, number>>;

/**
 * Tindakan "putuskan"/"periksa" semua jenis pengajuan (pemegang salah satunya melihat menu Persetujuan).
 * Ditulis di sini karena berkas ini ikut ke browser; tes menyamakannya dengan `deciderActions()` di modul requests.
 */
export const APPROVAL_ACTIONS: ActionName[] = ['identity_change.decide', 'position_settings.approve', 'relocation.decide', 'absence.decide', 'clarification.decide', 'overtime.decide', 'salary.change', 'deduction.approve', 'bonus.approve_free', 'payslip.reopen', 'payslip_objection.decide', 'payslip_objection.decide_owner', 'advance.decide', 'advance.review', 'fine.decide', 'unloading.decide', 'announcement.rule.approve'];

/**
 * Kelompok tanpa `label` selalu terbuka (tidak bisa dilipat). `side` = bagian menu (permintaan owner 2026-12-08):
 * 'self' = menu pribadi (Saya), 'office' = mengelola orang lain (Kantor), 'both' = tampil di keduanya.
 */
export type NavSide = 'self' | 'office' | 'both';
export type NavGroup = { id: string; label?: string; side?: NavSide; items: NavItem[] };

/** Bagian kelompok; bawaan Kantor. */
export function groupSide(group: NavGroup): NavSide {
  return group.side ?? 'office';
}

/** Baris menu samping untuk satu menu bertab. */
function hubItem(hub: MenuHub, extra: Partial<NavItem> = {}): NavItem {
  return { href: hub.href, label: hub.label, icon: hub.icon ?? 'table', action: hubNavAction(hub), hub: hub.id, ...(hub.count ? { count: hub.count } : {}), ...extra };
}

const selfHub = (id: string, extra?: Partial<NavItem>) => hubItem(SELF_HUBS.find((hub) => hub.id === id)!, extra);

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'main',
    side: 'both',
    items: [
      { href: '/', label: 'Beranda', icon: 'home', mobile: true },
      { href: '/clock-in', label: 'Absen', icon: 'check', action: 'attendance.self.check', mobile: true },
      selfHub('saya-tugas', { mobile: true }),
      // Driver dan kenek (absen lewat trip) atau orang yang sedang ditugaskan di trip; disaring kerangka aplikasi (spec L6 §4).
      { href: '/my-trips', label: 'Trip Saya', icon: 'truck', mobile: true },
      { href: '/notifications', label: 'Pemberitahuan', icon: 'bell', mobile: true, count: 'notifications' },
    ],
  },
  {
    // Saya (permintaan owner 2026-12-08): 21 menu pribadi jadi menu bertab, lihat SELF_HUBS di lib/menu-hubs.ts.
    id: 'self',
    label: 'Kerja Saya',
    side: 'self',
    items: [
      selfHub('saya-jadwal', { mobile: true }),
      selfHub('saya-hadir'),
      selfHub('saya-pengajuan', { mobile: true }),
      selfHub('saya-stok'),
      { href: '/promo-reports', label: 'Laporan Promo', icon: 'check', action: 'promo.report', mobile: true },
      selfHub('saya-gaji'),
    ],
  },
  {
    id: 'self-info',
    label: 'Info',
    side: 'self',
    items: [
      selfHub('saya-info'),
      { href: '/report-problem', label: 'Lapor Masalah', icon: 'shield', action: 'attendance.self.check' },
      { href: '/profile', label: 'Profil Saya', icon: 'user', action: 'profile.view' },
    ],
  },
  {
    id: 'office',
    label: 'Kantor',
    items: [
      { href: '/approvals', label: 'Persetujuan', icon: 'check', action: APPROVAL_ACTIONS, count: 'approvals' },
      { href: '/tasks', label: 'Tugas', icon: 'list', action: ['task.manage', 'task.progress.view', 'rack.view', 'task.flag.review', 'task.invalid.set'] },
      { href: '/performance', label: 'Rapor', icon: 'table', action: 'performance.report.view' },
      { href: '/performance/promo', label: 'Penjualan Promo', icon: 'list', action: ['promo.manage', 'promo.rate.set', 'promo.view'] },
      { href: '/stock/guards', label: 'Penjaga Produk', icon: 'users', action: ['product_guard.view', 'product_guard.manage', 'product_guard.split'] },
      { href: '/meeting-notes/office', label: 'Catatan Rapat', icon: 'list', action: 'meeting.manage' },
      { href: '/announcements', label: 'Pengumuman', icon: 'bell', action: ['announcement.view', 'announcement.emergency.send', 'announcement.rule.draft', 'announcement.rule.publish'] },
    ],
  },
  {
    // Kantor › Penggajian (permintaan owner 2026-12-08): 31 menu gaji lama jadi 3 menu bertab, lihat lib/menu-hubs.ts.
    id: 'payroll',
    label: 'Penggajian',
    items: PAYROLL_HUBS.map((hub) => hubItem(hub)),
  },
  {
    id: 'logistics',
    label: 'Logistik',
    items: [
      { href: '/logistics/dashboard', label: 'Dashboard Logistik', icon: 'table', action: ['logistics.dashboard.view', 'logistics.money_check.do', 'logistics.store_payment.view', 'logistics.vehicle_followup.manage', 'logistics.fuel.record'] },
      { href: '/logistics/trips', label: 'Trip', icon: 'truck', action: 'logistics.trip.view' },
      { href: '/logistics/trip-counts', label: 'Ritase', icon: 'table', action: 'logistics.wage.view' },
      { href: '/logistics/delivery-notes', label: 'Surat Jalan', icon: 'list', action: 'logistics.delivery_note.view' },
      { href: '/logistics/stores', label: 'Data Toko', icon: 'users', action: 'logistics.store.view' },
      { href: '/logistics/store-money', label: 'Uang dari Toko', icon: 'table', action: 'logistics.store_payment.view' },
      { href: '/logistics/store-deposits', label: 'Titipan Toko', icon: 'table', action: ['logistics.money_check.do', 'logistics.store_payment.view'] },
      { href: '/logistics/money-checks', label: 'Terima Uang', icon: 'table', action: ['logistics.money_check.do', 'logistics.store_payment.view', 'other_deduction.propose'] },
      { href: '/logistics/store-reports', label: 'Laporan Toko', icon: 'list', action: 'logistics.delivery_note.view' },
      { href: '/logistics/load-reports', label: 'Laporan Muat Toko', icon: 'list', action: ['logistics.load_report.create', 'logistics.load_report.view'] },
      { href: '/logistics/self-delivery', label: 'Antar Sendiri', icon: 'truck', action: ['logistics.self_delivery.run', 'logistics.self_delivery.cash_receive', 'logistics.self_delivery.view'] },
      { href: '/logistics/self-delivery/office', label: 'Antar Sendiri · Kantor', icon: 'list', action: ['logistics.self_delivery.view', 'logistics.self_delivery.manage'] },
      { href: '/logistics/cashier-entries', label: 'Perlu dicatat di kasir', icon: 'list', action: 'logistics.note_cut.decide' },
      { href: '/logistics/return-pickups', label: 'Jemput Retur', icon: 'truck', action: ['logistics.return_pickup.manage', 'logistics.trip.manage', 'logistics.trip.view'] },
      { href: '/logistics/returned-goods', label: 'Barang Kembali', icon: 'truck', action: ['logistics.returned_goods.receive', 'logistics.trip.view'] },
      { href: '/logistics/fuel', label: 'Bensin & Mobil', icon: 'truck', action: ['logistics.vehicle_followup.manage', 'logistics.fuel.record'] },
      { href: '/logistics/off-site', label: 'Di Luar Titik', icon: 'list', action: 'logistics.outside_point.review' },
      { href: '/logistics/reports', label: 'Laporan Logistik', icon: 'table', action: 'logistics.report.view' },
      { href: '/logistics/vehicle-rental', label: 'Sewa Mobil', icon: 'table', action: ['logistics.vehicle_rental.view', 'logistics.vehicle_rental.pay'] },
      { href: '/logistics/vehicles-routes', label: 'Mobil & Rute', icon: 'list', action: ['logistics.fleet.manage', 'logistics.trip.view'] },
    ],
  },
  {
    id: 'employees',
    label: 'Karyawan',
    items: [
      { href: '/employees', label: 'Karyawan', icon: 'users', action: ['employee.list', 'employee.directory'] },
      { href: '/employees/onboarding', label: 'Formulir Data Karyawan', icon: 'check', action: ['onboarding.decide', 'onboarding.correct'], count: 'onboarding' },
      { href: '/recruitment', label: 'Pelamar Kerja', icon: 'inbox', action: 'recruitment.manage', count: 'recruitment' },
      { href: '/recruitment/posting', label: 'Pengaturan Lowongan', icon: 'list', action: 'recruitment.manage' },
    ],
  },
  {
    id: 'attendance',
    label: 'Kehadiran',
    items: [
      { href: '/attendance/schedule', label: 'Jadwal & Shift', icon: 'calendar', action: 'attendance.schedule.view' },
      { href: '/attendance/days-off', label: 'Libur Cabang', icon: 'calendar', action: 'attendance.dayoff.view' },
      { href: '/attendance/work-requests', label: 'Minta Masuk di Hari Libur', icon: 'inbox', action: 'attendance.dayoff.request_work' },
      { href: '/attendance/on-behalf', label: 'Isikan Pengajuan atas Nama', icon: 'user', action: 'absence.submit_for' },
      { href: '/attendance/closed-days', label: 'Hari Tutup', icon: 'list', action: 'attendance.closure.view' },
      { href: '/attendance/qr', label: 'Lokasi & QR Cabang', icon: 'grid', action: 'attendance.location.view' },
      { href: '/attendance/assistance', label: 'Daftar Perbantuan', icon: 'users', action: 'attendance.assist.view' },
      { href: '/attendance/todays-photos', label: 'Foto Absen Hari Ini', icon: 'user', action: 'attendance.photo.view' },
      { href: '/attendance/trip-attendance', label: 'Absen Trip', icon: 'truck', action: 'attendance.trip.view' },
      { href: '/attendance/review', label: 'Tinjau Absen', icon: 'shield', action: 'attendance.review.view' },
      { href: '/attendance/corrections', label: 'Koreksi Absen', icon: 'sliders', action: ['attendance.correction.create', 'attendance.correction.view'] },
      { href: '/attendance/day-notes', label: 'Catatan Hari Kerja', icon: 'list', action: 'attendance.recap.view' },
      { href: '/attendance/recap', label: 'Rekap Kehadiran', icon: 'table', action: 'attendance.recap.view' },
      { href: '/attendance/clarifications', label: 'Perlu Dijelaskan Tim', icon: 'shield', action: 'clarification.team.view' },
      { href: '/attendance/overtime', label: 'Lembur Tim', icon: 'table', action: 'overtime.team.view' },
      { href: '/attendance/missed-clock-in-habits', label: 'Kebiasaan Lupa Absen', icon: 'table', action: 'clarification.habit.view' },
      { href: '/attendance/handovers', label: 'Serah Terima Tim', icon: 'inbox', action: 'attendance.handover.view' },
      { href: '/attendance/problem-reports', label: 'Laporan Masalah', icon: 'shield', action: 'attendance.problem.read' },
    ],
  },
  {
    id: 'settings',
    label: 'Pengaturan',
    items: [
      { href: '/settings/work-hours', label: 'Jam Kerja Cabang', icon: 'history', action: 'attendance.work_hours.view' },
      { href: '/settings/organization', label: 'Cabang & Jabatan', icon: 'building', action: 'org.manage' },
      { href: '/settings/access-rights', label: 'Hak Akses Jabatan', icon: 'shield', action: 'position.grants.update' },
      { href: '/settings/positions', label: 'Pengaturan Jabatan', icon: 'table', action: ['position_settings.propose', 'position_settings.approve'] },
      { href: '/settings/general', label: 'Pengaturan', icon: 'sliders', action: 'settings.view' },
      { href: '/settings/go-live-readiness', label: 'Siap Pindah', icon: 'list', action: 'migration.readiness_view' },
      { href: '/settings/request-types', label: 'Jenis Pengajuan', icon: 'list', action: 'request_types.view' },
      { href: '/settings/report-guides', label: 'Pedoman Lapor', icon: 'list', action: 'report_guide.manage' },
      { href: '/settings/task-titles', label: 'Judul Tugas', icon: 'list', action: ['task.title.manage', 'task.manage'] },
      { href: '/settings/racks', label: 'Daftar Rak', icon: 'list', action: ['rack.manage', 'rack.view'] },
      { href: '/settings/performance', label: 'Kriteria Rapor', icon: 'sliders', action: ['performance.criteria.manage', 'performance.report.view', 'measured_bonus.view'] },
      { href: '/settings/money-sources', label: 'Sumber Uang', icon: 'list', action: 'payment_sources.manage' },
    ],
  },
  {
    id: 'system',
    label: 'Sistem',
    items: [
      { href: '/accounts', label: 'Akun & Tautan', icon: 'key', action: 'account.manage' },
      { href: '/accounts/login-policy', label: 'Login Email Lama', icon: 'key', action: 'login_policy.manage' },
      { href: '/login-history', label: 'Riwayat Masuk', icon: 'history', action: 'login_history.view_all' },
      { href: '/payroll/comparison', label: 'Uji Banding', icon: 'table', action: 'migration.comparison' },
    ],
  },
  {
    id: 'developer',
    label: 'Pengembang',
    // Galeri uji tampilan: dulu tampil untuk semua karyawan; kini hanya pengelola akun (GM/Pemilik).
    items: [{ href: '/components', label: 'Komponen', icon: 'grid', action: 'account.manage' }],
  },
];

/** Menu yang tetap ada di web Logistik selain kelompok Logistik (spec F2-7b §4). */
const LOGISTICS_WEB_MENU = ['/', '/my-trips', '/notifications'];

/**
 * Menu per web bila Logistik punya alamat sendiri (spec F2-7b §3): web Logistik hanya Beranda, Trip Saya,
 * Pemberitahuan, dan kelompok Logistik; HRIS tanpa kelompok Logistik dan Trip Saya. `split` false = tidak berubah.
 */
export function navForWeb(groups: NavGroup[], web: 'hris' | 'logistik', split: boolean): NavGroup[] {
  if (!split) return groups;
  return groups
    .map((group) => {
      const logistics = group.id === 'logistics';
      return {
        ...group,
        items: group.items.filter((item) => (web === 'logistik'
          ? logistics || LOGISTICS_WEB_MENU.includes(item.href)
          : !logistics && item.href !== '/my-trips')),
      };
    })
    .filter((group) => group.items.length > 0);
}

/** Bilah bawah HP memuat paling banyak sekian tombol (termasuk tombol Menu). */
export const MOBILE_BAR_SLOTS = 4;

/**
 * Menu yang boleh dilihat, kelompok kosong dibuang. Tanpa pemeriksa hak, menu ber-`action`
 * tersembunyi (gagal tertutup). Daftar tindakan = cukup salah satu.
 */
export function visibleNav(canDo?: (action: ActionName) => boolean, groups: NavGroup[] = NAV_GROUPS): NavGroup[] {
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (!item.action) return true;
        if (!canDo) return false;
        return (Array.isArray(item.action) ? item.action : [item.action]).some(canDo);
      }),
    }))
    .filter((group) => group.items.length > 0);
}

/**
 * Isi bilah bawah HP. Bila semua menu muat, semuanya tampil tanpa tombol Menu;
 * bila tidak, pintasan `mobile` (maksimal slot − 1) + tombol Menu.
 */
export function mobileBar(groups: NavGroup[]): { items: NavItem[]; showMenu: boolean } {
  const all = groups.flatMap((group) => group.items);
  if (all.length <= MOBILE_BAR_SLOTS) return { items: all, showMenu: false };
  return { items: all.filter((item) => item.mobile).slice(0, MOBILE_BAR_SLOTS - 1), showMenu: true };
}

function matchesPath(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

/** Alamat semua menu: menu samping + halaman di dalam menu bertab. */
const ALL_MENU_HREFS = [...NAV_GROUPS.flatMap((group) => group.items.map((item) => item.href)), ...MENU_HUBS.flatMap((hub) => [...hub.tabs, ...hub.settings]).flatMap((tab) => tab.links.map((link) => link.href))];

/**
 * Menu aktif = yang cocok paling panjang (mis. /gaji/tiadakan tidak ikut menyalakan /gaji). Halaman di dalam
 * menu bertab ikut dihitung: /tasks/mine (Saya › Tugas Saya) tidak menyalakan Kantor › Tugas (/tasks).
 */
export function isActivePath(pathname: string, href: string) {
  if (!matchesPath(pathname, href)) return false;
  return !ALL_MENU_HREFS.some((other) => other.length > href.length && matchesPath(pathname, other));
}

/** Nilai angka penanda satu menu (menu bertab menjumlah angka halaman di dalamnya). */
export function itemCount(item: NavItem, counts?: NavCounts): number {
  if (!item.count || !counts) return 0;
  return (Array.isArray(item.count) ? item.count : [item.count]).reduce((sum, key) => sum + (counts[key] ?? 0), 0);
}

/** Teks menu untuk dicari: huruf kecil, tanpa tanda aksen, spasi dirapikan. */
export function menuSearchText(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Cari menu (permintaan owner 2026-12-02: menu terlalu banyak). Semua kata yang diketik harus ada di nama menu
 * atau nama kelompoknya, urutan bebas ("cuti sisa" menemukan "Sisa Cuti Saya"). Kelompok tanpa hasil dibuang.
 */
export function searchNav(groups: NavGroup[], query: string): NavGroup[] {
  const words = menuSearchText(query).split(' ').filter(Boolean);
  if (!words.length) return groups;
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        const text = menuSearchText(`${item.label} ${group.label ?? ''}`);
        return words.every((word) => text.includes(word));
      }),
    }))
    .filter((group) => group.items.length > 0);
}

/** Jumlah angka penanda di satu kelompok (tampil di judul kelompok yang sedang tertutup). */
export function groupCount(group: NavGroup, counts?: NavCounts): number {
  return group.items.reduce((sum, item) => sum + itemCount(item, counts), 0);
}
