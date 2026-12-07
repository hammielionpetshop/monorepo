'use client';

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';
import { hubLanding, hubPlaces, hubsForHrefs, pickPlace, type HubPlace, type MenuHub } from '@/lib/menu-hubs';

/**
 * Menu bertab Penggajian (permintaan owner 2026-12-08). Halaman lama tetap di alamatnya; bilah ini tampil di atas
 * halaman yang termasuk salah satu tab. Halaman yang dipakai dua menu (Periode Slip, Jadwal Bayar, Jenis Upah)
 * mengikuti menu yang terakhir dibuka (diingat per tab browser).
 */
const LAST_KEY = 'hris-hub-last';

type HubState = { hubs: MenuHub[]; place: HubPlace | null; remember: (hubId: string) => void };
const HubContext = createContext<HubState>({ hubs: [], place: null, remember: () => {} });

function readLast(): string | null {
  try {
    return sessionStorage.getItem(LAST_KEY);
  } catch {
    return null;
  }
}

export function HubProvider({ hrefs, children }: { hrefs: string[]; children: ReactNode }) {
  const pathname = usePathname();
  const hubs = useMemo(() => hubsForHrefs(hrefs), [hrefs]);
  const places = useMemo(() => hubPlaces(pathname, hubs), [pathname, hubs]);
  const [last, setLast] = useState<string | null>(null);
  useEffect(() => setLast(readLast()), []);
  const place = pickPlace(places, last);

  const remember = (hubId: string) => {
    setLast(hubId);
    try {
      sessionStorage.setItem(LAST_KEY, hubId);
    } catch {
      // Penyimpanan diblokir: pilihan berlaku sampai halaman dimuat ulang.
    }
  };

  // Halaman yang hanya milik satu menu ikut menjadi "terakhir dibuka".
  const only = places.length === 1 ? places[0].hub.id : null;
  useEffect(() => {
    if (only && only !== readLast()) remember(only);
  }, [only]);

  return <HubContext.Provider value={{ hubs, place, remember }}>{children}</HubContext.Provider>;
}

export function useHub() {
  return useContext(HubContext);
}

const tabClass = (active: boolean) => cn(
  'inline-flex min-h-10 items-center rounded-lg border px-3.5 text-sm',
  active ? 'border-brand-600 bg-brand-600 font-semibold text-white' : 'border-line bg-surface text-ink hover:bg-canvas',
);

const subClass = (active: boolean) => cn(
  'inline-flex min-h-9 items-center rounded-full border px-3 text-sm',
  active ? 'border-brand-600 bg-brand-100 font-semibold text-brand-700' : 'border-line bg-surface text-ink-muted hover:bg-canvas hover:text-ink',
);

/** Bilah di atas halaman: jejak menu, nama menu, tombol Pengaturan, tab, dan pilihan dalam tab. */
export function HubBar() {
  const { place, remember } = useHub();
  if (!place) return null;
  const { hub, settings, tab, link } = place;
  const tabs = settings ? hub.settings : hub.tabs;
  const settingsHref = hub.settings[0]?.links[0]?.href ?? null;
  const backHref = hubLanding({ ...hub, settings: [] });
  const toggleHref = settings ? backHref : settingsHref;
  const go = () => remember(hub.id);

  return (
    <div className="print:hidden mb-5 space-y-3 border-b border-line pb-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs text-ink-muted">{hub.crumb} › {hub.label}{settings ? ' › Pengaturan' : ''}</p>
          <p className="mt-0.5 text-lg font-semibold">{settings ? `Pengaturan ${hub.label}` : hub.label}</p>
          <p className="mt-0.5 max-w-3xl text-sm text-ink-muted">
            {settings ? 'Semua pengaturan gajian ini di satu tempat. Sumber Uang (dipakai juga Finance) tetap di menu Pengaturan.' : hub.description}
          </p>
        </div>
        {toggleHref && (
          <Link href={toggleHref} onClick={go} className={tabClass(settings)}>
            {settings ? `Kembali ke ${hub.label}` : 'Pengaturan'}
          </Link>
        )}
      </div>
      <nav aria-label={`Tab ${hub.label}`} className="flex flex-wrap gap-1.5">
        {tabs.map((t) => (
          <Link key={t.label} href={t.links[0].href} onClick={go} aria-current={t === tab ? 'page' : undefined} className={tabClass(t === tab)}>
            {t.label}
          </Link>
        ))}
      </nav>
      {tab.links.length > 1 && (
        <nav aria-label={`Pilihan ${tab.label}`} className="flex flex-wrap gap-1.5">
          {tab.links.map((l) => (
            <Link key={l.href} href={l.href} onClick={go} aria-current={l === link ? 'page' : undefined} className={subClass(l === link)}>
              {l.label}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
