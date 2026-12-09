import { describe, expect, it } from 'vitest';
import { NAV_GROUPS, mobileBar, navForWeb, visibleNav, type NavGroup, searchNav, groupCount, menuSearchText } from './nav';

const groups: NavGroup[] = [
  { id: 'main', items: [{ href: '/', label: 'Beranda', icon: 'home', mobile: true }] },
  { id: 'self', label: 'Saya', items: [{ href: '/profile', label: 'Profil', icon: 'user', action: 'profile.view', mobile: true }] },
  {
    id: 'settings',
    label: 'Pengaturan',
    items: [
      { href: '/a', label: 'A', icon: 'building', action: 'org.manage' },
      { href: '/b', label: 'B', icon: 'shield', action: ['position.grants.update', 'org.manage'] },
    ],
  },
];

describe('visibleNav', () => {
  it('tanpa pemeriksa hak hanya menampilkan menu tanpa tindakan dan membuang kelompok kosong', () => {
    expect(visibleNav(undefined, groups).map((g) => g.id)).toEqual(['main']);
  });

  it('membuang kelompok yang semua menunya tidak boleh dilihat', () => {
    const result = visibleNav((action) => action === 'profile.view', groups);
    expect(result.map((g) => g.id)).toEqual(['main', 'self']);
  });

  it('menu dengan daftar tindakan cukup salah satu', () => {
    const result = visibleNav((action) => action === 'org.manage', groups);
    expect(result.find((g) => g.id === 'settings')?.items.map((i) => i.href)).toEqual(['/a', '/b']);
  });

  it('tidak mengubah daftar menu asal', () => {
    visibleNav(() => false, groups);
    expect(groups[2].items).toHaveLength(2);
  });
});

describe('mobileBar', () => {
  it('menampilkan semua menu tanpa tombol Menu bila muat', () => {
    const bar = mobileBar(visibleNav(() => true, groups.slice(0, 2)));
    expect(bar).toEqual({ items: expect.any(Array), showMenu: false });
    expect(bar.items).toHaveLength(2);
  });

  it('memakai pintasan + tombol Menu bila menu lebih banyak dari slot', () => {
    const many: NavGroup[] = [
      ...groups,
      { id: 'x', label: 'X', items: [{ href: '/x', label: 'X', icon: 'grid' }, { href: '/y', label: 'Y', icon: 'grid' }] },
    ];
    const bar = mobileBar(visibleNav(() => true, many));
    expect(bar.showMenu).toBe(true);
    expect(bar.items.map((i) => i.href)).toEqual(['/', '/profile']);
  });
});

it('tiap alamat menu hanya muncul sekali', () => {
  const hrefs = NAV_GROUPS.flatMap((group) => group.items.map((item) => item.href));
  expect(hrefs.filter((href, index) => hrefs.indexOf(href) !== index)).toEqual([]);
});

describe('navForWeb (F2-7b §3)', () => {
  const hrefs = (groups: ReturnType<typeof navForWeb>) => groups.flatMap((group) => group.items.map((item) => item.href));

  it('tanpa pemisahan: menu tidak berubah', () => {
    expect(navForWeb(NAV_GROUPS, 'logistik', false)).toBe(NAV_GROUPS);
  });

  it('web Logistik: hanya Beranda, Trip Saya, Pemberitahuan, dan kelompok Logistik', () => {
    const list = hrefs(navForWeb(NAV_GROUPS, 'logistik', true));
    expect(list).toEqual(expect.arrayContaining(['/', '/my-trips', '/notifications', '/logistics/pengiriman', '/logistics/mobil', '/logistics/trip-counts']));
    expect(list.every((href) => ['/', '/my-trips', '/notifications'].includes(href) || href.startsWith('/logistics/'))).toBe(true);
  });

  it('web HRIS: tanpa kelompok Logistik dan Trip Saya; Absen Trip dan Gajian Driver (Upah Ritase) tetap', () => {
    const list = hrefs(navForWeb(NAV_GROUPS, 'hris', true));
    expect(list.some((href) => href.startsWith('/logistics') || href === '/my-trips')).toBe(false);
    expect(list).toEqual(expect.arrayContaining(['/kantor/periksa-absen', '/penggajian/driver']));
  });
});

describe('cari menu (owner 2026-12-02)', () => {
  const groups = [
    { id: 'top', items: [{ href: '/', label: 'Beranda', icon: 'home' as const }] },
    { id: 'me', label: 'Saya', items: [
      { href: '/leave', label: 'Sisa Cuti Saya', icon: 'calendar' as const },
      { href: '/absence/submit', label: 'Ajukan Izin, Sakit, Cuti', icon: 'inbox' as const, count: 'approvals' as const },
    ] },
    { id: 'office', label: 'Kantor', items: [{ href: '/approvals', label: 'Persetujuan', icon: 'check' as const, count: 'approvals' as const }] },
  ];

  it('kosong = semua; kata urutan bebas; huruf besar/aksen tidak berpengaruh; kelompok kosong dibuang', () => {
    expect(searchNav(groups, '  ')).toBe(groups);
    expect(searchNav(groups, 'CUTI').flatMap((g) => g.items.map((i) => i.href))).toEqual(['/leave', '/absence/submit']);
    expect(searchNav(groups, 'saya sisa').flatMap((g) => g.items.map((i) => i.href))).toEqual(['/leave']);
    expect(searchNav(groups, 'kantor').map((g) => g.id)).toEqual(['office']);
    expect(searchNav(groups, 'tidakada')).toEqual([]);
    expect(menuSearchText('  Pérsetujuan  Saya ')).toBe('persetujuan saya');
  });

  it('angka penanda kelompok = jumlah angka menunya', () => {
    expect(groupCount(groups[1], { approvals: 3 })).toBe(3);
    expect(groupCount(groups[1], undefined)).toBe(0);
  });
});
