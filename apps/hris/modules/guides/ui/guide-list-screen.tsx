'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Field, Input } from '@/components/ui/field';
import { Badge, Card, EmptyState } from '@/components/ui/surface';
import { matchesGuidePageSearch } from '../rules/guide-pages';

type Item = { id: number; title: string; href: string; audience: string; hidden: boolean; automatic: boolean; searchText: string; updatedAt: string | null };

function PageList({ items }: { items: Item[] }) {
  return (
    <Card className="p-0 sm:p-0">
      <ul className="divide-y divide-line">
        {items.map((item) => (
          <li key={item.id}>
            <Link href={item.href} className="block p-4 hover:bg-canvas">
              <span className="font-medium">{item.title}</span>{' '}
              {item.automatic && <Badge tone="ok">Otomatis dari Pengaturan</Badge>}{' '}
              {item.hidden && <Badge tone="warn">Tersembunyi</Badge>}
              <span className="mt-0.5 block text-xs text-ink-muted">Untuk: {item.audience}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** BER-L10 Panduan Karyawan: halaman untuk jabatan saya di atas, sisanya "Halaman lain". */
export function GuideListScreen({ mine, others, canManage }: { mine: Item[]; others: Item[]; canManage: boolean }) {
  const [query, setQuery] = useState('');
  const match = (item: Item) => matchesGuidePageSearch(item.searchText, query);
  const shownMine = mine.filter(match);
  const shownOthers = others.filter(match);
  const empty = mine.length + others.length === 0;
  return (
    <div className="space-y-4">
      {canManage && (
        <p className="text-sm text-ink-muted">
          Ubah isinya di <Link href="/guides/manage" className="text-brand-700">Kantor › Pengumuman › Panduan Karyawan</Link>.
        </p>
      )}
      {empty ? (
        <Card><EmptyState title="Panduan belum diisi." /></Card>
      ) : (
        <>
          <Field id="gp-search" label="Cari">
            <Input id="gp-search" type="search" placeholder="Mis. absen, slip, kasbon" value={query} onChange={(e) => setQuery(e.target.value)} />
          </Field>
          {shownMine.length + shownOthers.length === 0 && <Card><EmptyState title="Tidak ada yang cocok">Coba kata lain.</EmptyState></Card>}
          {shownMine.length > 0 && <PageList items={shownMine} />}
          {shownOthers.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-sm font-semibold text-ink-muted">Halaman lain</h2>
              <PageList items={shownOthers} />
            </section>
          )}
        </>
      )}
    </div>
  );
}
