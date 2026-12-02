'use client';

import Link from 'next/link';
import { useState } from 'react';
import { buttonClass } from '@/components/ui/button';
import { DataList } from '@/components/ui/data-list';
import { Field, Input } from '@/components/ui/field';
import type { OfficeScreen, OfficeTab } from '../server/screens';
import { dateText, when } from './shared';

const TAB_LABELS: Record<OfficeTab, string> = { published: 'Terbit', draft: 'Draf', withdrawn: 'Ditarik' };

/** KIN-L32 Catatan Rapat (kantor). */
export function MeetingOfficeView({ screen }: { screen: OfficeScreen }) {
  const [query, setQuery] = useState('');
  const [month, setMonth] = useState('');
  const rows = screen.rows.filter((row) => row.title.toLowerCase().includes(query.trim().toLowerCase()) && (!month || row.metOn.startsWith(month)));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(TAB_LABELS) as OfficeTab[]).map((tab) => (
          <Link key={tab} href={`/meeting-notes/office?tab=${tab}`} prefetch={false} className={buttonClass({ size: 'sm', variant: tab === screen.tab ? 'primary' : 'secondary' })}>
            {TAB_LABELS[tab]} ({screen.counts[tab]})
          </Link>
        ))}
      </div>
      <div className="grid gap-3 sm:max-w-xl sm:grid-cols-2">
        <Field id="note-search" label="Cari judul"><Input id="note-search" value={query} onChange={(e) => setQuery(e.target.value)} /></Field>
        <Field id="note-month" label="Bulan rapat"><Input id="note-month" type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></Field>
      </div>
      <DataList rows={rows} rowKey={(row) => row.id} empty={query || month ? 'Tidak ada catatan yang cocok.' : 'Belum ada catatan rapat di sini.'} columns={[
        { key: 'title', header: 'Judul', primary: true, render: (row) => <Link href={`/meeting-notes/${row.id}`} prefetch={false} className="text-brand-700 underline">{row.title}</Link> },
        { key: 'date', header: 'Tanggal rapat', render: (row) => dateText(row.metOn) },
        { key: 'target', header: 'Sasaran', render: (row) => row.targetText },
        { key: 'version', header: 'Versi', render: (row) => (row.version ? row.version : 'Draf') },
        { key: 'tasks', header: 'Tindak lanjut', render: (row) => (!row.tasks.total ? '-' : row.version ? `${row.tasks.done} dari ${row.tasks.total} selesai` : `${row.tasks.total} tugas`) },
        { key: 'by', header: 'Terakhir oleh', render: (row) => `${row.by}, ${when(row.at)}` },
      ]} />
    </div>
  );
}
