import type { ActionName } from '@/modules/access';

/**
 * Menu bertab (permintaan owner 2026-12-08: "slip terlalu tersebar", 31 menu gaji → Kantor › Penggajian › 3 menu).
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
};

export const PAYROLL_HUBS: MenuHub[] = [
  {
    id: 'gajian-staf',
    href: '/penggajian/staf',
    label: 'Gajian Staf',
    crumb: 'Kantor › Penggajian',
    description: 'Semua orang bergaji bulanan (toko, gudang, office): uang mingguan tiap Selasa, gaji bulanan tanggal 1.',
    tabs: [
      {
        label: 'Bayar Gaji',
        links: [
          { href: '/payroll/weekly-pay', label: 'Uang Mingguan (Selasa)', action: 'weekly_pay.pay' },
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

/** Semua tindakan yang membuka paling tidak satu halaman di menu itu (untuk menu samping). */
export function hubActions(hub: MenuHub): ActionName[] {
  const all = [...hub.tabs, ...hub.settings].flatMap((tab) => tab.links).flatMap((link) => (link.action ? (Array.isArray(link.action) ? link.action : [link.action]) : []));
  return [...new Set(all)];
}

/** Menu bertab yang boleh dilihat: halaman yang tidak lolos `allowed` dibuang, tab kosong dibuang, menu kosong dibuang. */
export function filterHubs(allowed: (link: HubLink) => boolean, hubs: MenuHub[] = PAYROLL_HUBS): MenuHub[] {
  const keep = (tabs: HubTab[]) => tabs.map((tab) => ({ ...tab, links: tab.links.filter(allowed) })).filter((tab) => tab.links.length > 0);
  return hubs
    .map((hub) => ({ ...hub, tabs: keep(hub.tabs), settings: keep(hub.settings) }))
    .filter((hub) => hub.tabs.length > 0 || hub.settings.length > 0);
}

/** Saringan menurut hak (dipakai server). */
export function visibleHubs(canDo: (action: ActionName) => boolean, hubs: MenuHub[] = PAYROLL_HUBS): MenuHub[] {
  return filterHubs((link) => !link.action || (Array.isArray(link.action) ? link.action : [link.action]).some(canDo), hubs);
}

/**
 * Alamat halaman yang boleh dibuka, untuk dikirim dari server ke browser (pola `under` berupa RegExp tidak bisa
 * dikirim sebagai props; browser menyusun ulang menu dari `PAYROLL_HUBS` dengan `hubsForHrefs`).
 */
export function allowedHubHrefs(canDo: (action: ActionName) => boolean, hubs: MenuHub[] = PAYROLL_HUBS): string[] {
  return [...new Set(visibleHubs(canDo, hubs).flatMap((hub) => [...hub.tabs, ...hub.settings]).flatMap((tab) => tab.links.map((link) => link.href)))];
}

export function hubsForHrefs(hrefs: string[], hubs: MenuHub[] = PAYROLL_HUBS): MenuHub[] {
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
