'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';
import { groupCount, groupSide, isActivePath, itemCount, mobileBar, searchNav, type NavCounts, type NavGroup, type NavItem } from '@/lib/nav';
import { Dialog } from './ui/dialog';
import { useHub } from './menu-hub';
import { hubSearchLabel, type MenuHub } from '@/lib/menu-hubs';
import { NewBadge, useIsNew, useNewKeys } from './ui/new-badge';

/**
 * Ikon garis satu warna untuk menu (mengikuti warna teks lewat currentColor), tanpa pustaka tambahan.
 * Modul yang menambah menu menambah ikonnya di sini.
 */
const ICON_PATHS = {
  home: (
    <>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9v12h14V9" />
      <path d="M10 21v-6h4v6" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8" />
      <path d="M18 14.2a6.5 6.5 0 0 1 3.5 5.8" />
    </>
  ),
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </>
  ),
  building: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="1.5" />
      <path d="M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1" />
      <path d="M10 21v-3h4v3" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3 5 6v5c0 4.5 3 8.4 7 10 4-1.6 7-5.5 7-10V6z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  key: (
    <>
      <circle cx="8" cy="15" r="4" />
      <path d="m11 12 9-9M17 6l3 3M14 9l2 2" />
    </>
  ),
  history: (
    <>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12" />
      <circle cx="16" cy="6" r="2" />
      <circle cx="10" cy="12" r="2" />
      <circle cx="18" cy="18" r="2" />
    </>
  ),
  table: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="1.5" />
      <path d="M3 10h18M3 15h18M9 4v16" />
    </>
  ),
  sparkle: <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8z" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  chevron: <path d="m9 6 6 6-6 6" />,
  bell: (
    <>
      <path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </>
  ),
  inbox: (
    <>
      <path d="M4 13h4l1.5 3h5L16 13h4" />
      <path d="M5.5 5h13L21 13v6H3v-6z" />
    </>
  ),
  check: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="m8 12 3 3 5-6" />
    </>
  ),
  calendar: <path d="M7 3v4M17 3v4M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />,
  list: <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />,
  truck: <path d="M3 6h11v10H3zM14 10h4l3 3v3h-7M7.5 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM17.5 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z" />,
} satisfies Record<string, ReactNode>;

/** Angka penanda kecil (belum dibaca / menunggu keputusan). */
export function CountBadge({ value, className }: { value?: number; className?: string }) {
  if (!value) return null;
  return (
    <span className={cn('inline-flex min-w-5 items-center justify-center rounded-full bg-brand-600 px-1.5 text-xs font-semibold text-white', className)}>
      {value > 99 ? '99+' : value}
    </span>
  );
}

export type NavIconName = keyof typeof ICON_PATHS;

function NavIcon({ name, size = 20, className }: { name: NavIconName; size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
      className={cn('shrink-0', className)}
    >
      {ICON_PATHS[name]}
    </svg>
  );
}

// Bagian menu yang dipilih: Saya atau Kantor (permintaan owner 2026-12-08). Diingat per perangkat.
const SIDE_KEY = 'hris-nav-side';
type Side = 'self' | 'office';

function readSide(): Side | null {
  try {
    const value = localStorage.getItem(SIDE_KEY);
    return value === 'self' || value === 'office' ? value : null;
  } catch {
    return null;
  }
}

function saveSide(side: Side) {
  try {
    localStorage.setItem(SIDE_KEY, side);
  } catch {
    // Penyimpanan diblokir: pilihan berlaku sampai halaman dimuat ulang.
  }
}

const onSide = (group: NavGroup, side: Side) => groupSide(group) === 'both' || groupSide(group) === side;

// Kelompok yang DIBUKA (permintaan owner 2026-12-02: bawaan tertutup supaya menu tidak ruwet). Diingat per perangkat.
const OPEN_KEY = 'hris-nav-open';

function readOpen(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(OPEN_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function saveOpen(ids: string[]) {
  try {
    localStorage.setItem(OPEN_KEY, JSON.stringify(ids));
  } catch {
    // Penyimpanan diblokir: status buka berlaku sampai halaman dimuat ulang.
  }
}

/** Menu bertab menyala selama halaman salah satu tabnya dibuka; menu lain menurut alamat. */
function useItemActive() {
  const { place } = useHub();
  return (pathname: string, item: NavItem) => (item.hub ? place?.hub.id === item.hub : isActivePath(pathname, item.href));
}

/** Untuk Cari menu: halaman di dalam tab ikut dicari ("Kasbon" menemukan Penggajian › Gajian Staf › Kasbon dan Saya › Gaji Saya › Kasbon Saya). */
function hubSearchGroups(hubs: MenuHub[]): NavGroup[] {
  return hubs.map((hub) => {
    const items = new Map<string, NavItem>();
    for (const tab of [...hub.tabs, ...hub.settings]) {
      for (const link of tab.links) {
        if (!items.has(link.href)) items.set(link.href, { href: link.href, label: link.label, icon: 'list', hub: hub.id, inHub: true });
      }
    }
    return { id: `hub-${hub.id}`, label: hubSearchLabel(hub), side: 'both', items: [...items.values()] };
  });
}

function NavLink({ item, pathname, onNavigate, counts }: { item: NavItem; pathname: string; onNavigate?: () => void; counts?: NavCounts }) {
  const itemActive = useItemActive();
  const { remember } = useHub();
  // Hasil Cari menu dari dalam tab (alamat halaman lama) tidak ikut menyala; menu bertab menyala menurut menunya.
  const active = item.inHub ? false : itemActive(pathname, item);
  return (
    <Link
      href={item.href}
      onClick={() => {
        if (item.hub) remember(item.hub);
        onNavigate?.();
      }}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
        active ? 'bg-brand-100 text-brand-700' : 'text-ink-muted hover:bg-canvas hover:text-ink',
      )}
    >
      <NavIcon name={item.icon} />
      {item.label}
      <span className="ml-auto flex items-center gap-1">
        <NewBadge feature={item.href} />
        <CountBadge value={itemCount(item, counts)} />
      </span>
    </Link>
  );
}

/** Judul kelompok yang tertutup tetap memberi tanda: angka menunggu dan titik "Baru" dari menu di dalamnya. */
function GroupMarks({ group, counts }: { group: NavGroup; counts?: NavCounts }) {
  const newKeys = useNewKeys();
  const total = groupCount(group, counts);
  const hasNew = group.items.some((item) => newKeys.has(item.href));
  return (
    <span className="ml-auto mr-1 flex items-center gap-1">
      {hasNew && !total && <span aria-label="Ada menu baru" className="size-2 rounded-full bg-brand-600" />}
      <CountBadge value={total} />
    </span>
  );
}

/**
 * Isi menu: kotak Cari menu + kelompok berjudul yang bisa dibuka/ditutup (bawaan tertutup, kelompok berisi halaman
 * yang sedang dibuka otomatis terbuka). Saat mencari, semua hasil tampil terbuka. Dipakai di layar lebar dan di HP.
 */
function NavTree({ groups, counts, idPrefix, onNavigate, autoFocus }: {
  groups: NavGroup[]; counts?: NavCounts; idPrefix: string; onNavigate?: () => void; autoFocus?: boolean;
}) {
  const pathname = usePathname();
  const [opened, setOpened] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const itemActive = useItemActive();
  const { hubs } = useHub();

  // Tombol Saya | Kantor hanya untuk yang punya menu Kantor; karyawan biasa hanya melihat menu Saya.
  const hasOffice = groups.some((group) => groupSide(group) === 'office');
  const activeSide = groups.find((group) => groupSide(group) !== 'both' && group.items.some((item) => itemActive(pathname, item)));
  const [chosen, setChosen] = useState<Side>('self');
  useEffect(() => {
    const stored = readSide();
    if (stored) setChosen(stored);
  }, []);
  // Halaman yang sedang dibuka menentukan bagian (membuka halaman Kantor dari tautan menampilkan menu Kantor).
  const pageSide = activeSide ? (groupSide(activeSide) as Side) : null;
  useEffect(() => {
    if (pageSide) {
      setChosen(pageSide);
      saveSide(pageSide);
    }
  }, [pageSide]);
  const side: Side = hasOffice ? chosen : 'self';
  function pickSide(next: Side) {
    setChosen(next);
    saveSide(next);
  }

  // Baca kelompok yang dibuka; kelompok berisi halaman aktif selalu ikut dibuka.
  const activeGroup = groups.find((group) => group.label && group.items.some((item) => itemActive(pathname, item)))?.id;
  useEffect(() => {
    const stored = readOpen();
    const next = activeGroup && !stored.includes(activeGroup) ? [...stored, activeGroup] : stored;
    if (next !== stored) saveOpen(next);
    setOpened(next);
  }, [activeGroup]);

  function toggle(id: string) {
    const next = opened.includes(id) ? opened.filter((x) => x !== id) : [...opened, id];
    saveOpen(next);
    setOpened(next);
  }

  const searching = query.trim() !== '';
  // Saat mencari, semua bagian ikut dicari.
  const shown = searching ? searchNav([...groups, ...hubSearchGroups(hubs)], query) : groups.filter((group) => onSide(group, side));
  const done = () => {
    setQuery('');
    onNavigate?.();
  };

  return (
    <div className="space-y-3">
      <div className="px-1">
        <label htmlFor={`${idPrefix}-search`} className="sr-only">Cari menu</label>
        <input
          id={`${idPrefix}-search`}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari menu…"
          autoComplete="off"
          autoFocus={autoFocus}
          className="min-h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm placeholder:text-ink-muted focus:border-brand-600 focus:outline-none"
        />
      </div>
      {hasOffice && !searching && (
        <div role="group" aria-label="Bagian menu" className="mx-1 grid grid-cols-2 gap-1 rounded-lg bg-canvas p-1">
          {(['self', 'office'] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => pickSide(value)}
              aria-pressed={side === value}
              className={cn(
                'min-h-10 rounded-md text-sm font-semibold',
                side === value ? 'bg-surface text-brand-700 shadow-sm' : 'text-ink-muted hover:text-ink',
              )}
            >
              {value === 'self' ? 'Saya' : 'Kantor'}
            </button>
          ))}
        </div>
      )}
      {searching && shown.length === 0 && <p className="px-3 text-sm text-ink-muted">Tidak ada menu &ldquo;{query.trim()}&rdquo;.</p>}
      {shown.map((group) => {
        const listId = `${idPrefix}-group-${group.id}`;
        const items = (
          <ul id={listId} className="space-y-1">
            {group.items.map((item) => (
              <li key={item.href}><NavLink item={item} pathname={pathname} counts={counts} onNavigate={done} /></li>
            ))}
          </ul>
        );
        if (!group.label) return <div key={group.id}>{items}</div>;
        const open = searching || opened.includes(group.id);
        return (
          <div key={group.id}>
            <button
              type="button"
              onClick={() => toggle(group.id)}
              aria-expanded={open}
              aria-controls={listId}
              disabled={searching}
              className="flex min-h-10 w-full items-center rounded-lg px-3 text-xs font-semibold uppercase tracking-wide text-ink-muted hover:bg-canvas hover:text-ink disabled:hover:bg-transparent"
            >
              {group.label}
              {!open && <GroupMarks group={group} counts={counts} />}
              <NavIcon name="chevron" size={16} className={cn('transition-transform', open && 'ml-auto rotate-90')} />
            </button>
            <div hidden={!open} className="mt-1">{items}</div>
          </div>
        );
      })}
    </div>
  );
}

/** Sisi kiri di layar lebar. */
export function SideNav({ groups, counts }: { groups: NavGroup[]; counts?: NavCounts }) {
  return (
    <nav aria-label="Menu utama">
      <NavTree groups={groups} counts={counts} idPrefix="side-nav" />
    </nav>
  );
}

/** Titik kecil di ikon bilah bawah HP untuk menu yang baru. */
function NewDot({ feature }: { feature: string }) {
  if (!useIsNew(feature)) return null;
  return <span aria-label="Baru" className="absolute -right-1 -top-0.5 size-2 rounded-full bg-brand-600" />;
}

/** Bilah bawah di HP: pintasan + tombol Menu yang membuka seluruh menu berkelompok. */
export function BottomNav({ groups, counts }: { groups: NavGroup[]; counts?: NavCounts }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const { items, showMenu } = mobileBar(groups);
  const itemActive = useItemActive();
  const activeInBar = items.some((item) => itemActive(pathname, item));
  const newKeys = useNewKeys();
  const newInMenu = groups.some((g) => g.items.some((item) => newKeys.has(item.href) && !items.includes(item)));

  useEffect(() => setMenuOpen(false), [pathname]);

  const barButton = (active: boolean) => cn(
    'flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-xs',
    active ? 'font-semibold text-brand-700' : 'text-ink-muted',
  );

  return (
    <>
      <nav aria-label="Menu utama" className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-surface md:hidden">
        {items.map((item) => {
          const active = itemActive(pathname, item);
          return (
            <Link key={item.href} href={item.href} aria-current={active ? 'page' : undefined} className={barButton(active)}>
              <span className="relative">
                <NavIcon name={item.icon} />
                {itemCount(item, counts)
                  ? <CountBadge value={itemCount(item, counts)} className="absolute -right-3 -top-1.5" />
                  : <NewDot feature={item.href} />}
              </span>
              {item.label}
            </Link>
          );
        })}
        {showMenu && (
          <button type="button" onClick={() => setMenuOpen(true)} aria-haspopup="dialog" className={barButton(!activeInBar)}>
            <span className="relative"><NavIcon name="menu" />{newInMenu && <span aria-label="Ada menu baru" className="absolute -right-1 -top-0.5 size-2 rounded-full bg-brand-600" />}</span>
            Menu
          </button>
        )}
      </nav>
      {showMenu && (
        <Dialog open={menuOpen} onClose={() => setMenuOpen(false)} title="Menu">
          <nav aria-label="Semua menu" className="max-h-[60vh] overflow-y-auto">
            <NavTree groups={groups} counts={counts} idPrefix="mobile-nav" onNavigate={() => setMenuOpen(false)} />
          </nav>
        </Dialog>
      )}
    </>
  );
}

/** Lonceng di bilah atas layar lebar (BER-L02); di HP Pemberitahuan ada di bilah bawah. */
export function HeaderBell({ count }: { count?: number }) {
  return (
    <Link
      href="/notifications"
      aria-label={count ? `Pemberitahuan, ${count} belum dibaca` : 'Pemberitahuan'}
      className="relative hidden min-h-11 min-w-11 items-center justify-center rounded-lg text-ink-muted hover:bg-canvas hover:text-ink md:inline-flex"
    >
      <NavIcon name="bell" />
      <CountBadge value={count} className="absolute right-0.5 top-1" />
    </Link>
  );
}
