'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, buttonClass } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Select } from '@/components/ui/field';
import { Alert, Card, EmptyState } from '@/components/ui/surface';
import type { DisplayRow, RackDisplayScreen } from '../server/rack-office';
import type { ReportItem } from '../server/office';
import { ReportList } from './report-list';
import { TasksTabs } from './tasks-office-screen';

type Detail = { title: string; items: ReportItem[] };

function pct(row: { percent: number | null }) {
  return row.percent == null ? '-' : `${row.percent}%`;
}

function Table({ rows, label, onOpen, loading }: { rows: DisplayRow[]; label: string; onOpen?: (row: DisplayRow) => void; loading: string | null }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-sm">
        <thead>
          <tr className="border-b border-line text-left text-ink-muted">
            <th className="py-2 pr-2">{label}</th><th className="pr-2 text-right">Dirapikan</th><th className="pr-2 text-right">Gugur</th><th className="pr-2 text-right">Kerapian</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="border-b border-line align-top">
              <td className="py-2 pr-2">{row.name}<div className="text-xs text-ink-muted">{row.sub}</div></td>
              <td className="pr-2 text-right">
                {onOpen ? (
                  <Button size="sm" variant="ghost" loading={loading === row.key} onClick={() => onOpen(row)}>
                    {row.done} dari {row.quota}{row.estimate ? '*' : ''}
                  </Button>
                ) : <>{row.done} dari {row.quota}{row.estimate ? '*' : ''}</>}
              </td>
              <td className="pr-2 text-right">{row.fallen}</td>
              <td className="pr-2 text-right">{pct(row)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** KIN-L31 Kerapian Display: jatah rak yang dirapikan ÷ seluruh jatah, per orang, per rak, dan cabang. */
export function RackDisplayView({ screen }: { screen: RackDisplayScreen }) {
  const router = useRouter();
  const path = usePathname();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  function go(period: string, branch: number | null) {
    const query = new URLSearchParams({ period });
    if (branch != null) query.set('branch', String(branch));
    router.push(`${path}?${query}`);
  }
  async function open(row: DisplayRow, byRack: boolean) {
    setLoading(row.key);
    setError(null);
    const query = new URLSearchParams({ rackId: String(row.rackId), period: screen.period.start });
    if (!byRack && row.employeeId != null) query.set('employeeId', String(row.employeeId));
    const res = await fetch(`/api/tasks/rack-reports?${query}`, { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    setLoading(null);
    if (!res.ok) return setError(data.error ?? 'Gagal membuka laporan.');
    setDetail({ title: byRack ? data.title : `${data.title} · ${row.name}`, items: data.items });
  }
  const empty = screen.byPerson.length === 0;
  return (
    <div className="space-y-4">
      <TasksTabs active="racks" />
      <div className="flex flex-wrap items-end gap-3">
        <Field id="r-period" label="Periode">
          <Select id="r-period" value={screen.period.start} onChange={(e) => go(e.target.value, screen.branchId)}>
            {screen.periods.map((p) => <option key={p.start} value={p.start}>{p.label}</option>)}
          </Select>
        </Field>
        {screen.branches.length > 1 && (
          <Field id="r-branch" label="Cabang">
            <Select id="r-branch" value={screen.branchId ?? ''} onChange={(e) => go(screen.period.start, e.target.value ? Number(e.target.value) : null)}>
              <option value="">Semua cabang</option>
              {screen.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
        )}
        <Link href={screen.branchId != null ? `/settings/racks?branch=${screen.branchId}` : '/settings/racks'} className={buttonClass({ variant: 'secondary' })}>Daftar Rak</Link>
      </div>
      {error && <Alert tone="danger">{error}</Alert>}
      {screen.noPic > 0 && <Alert tone="danger">{screen.noPic} rak tanpa penanggung jawab hari ini. Buka Daftar Rak untuk mengisinya.</Alert>}
      <p className="text-sm text-ink-muted">
        Kerapian = jatah rak yang dirapikan sesuai jadwal ÷ seluruh jatah. Hari penanggung jawab libur, cuti, izin, sakit, atau tutup bukan jatah; dua laporan di satu
        hari dihitung satu. Laporan rak tidak ikut hitungan tugas rutin. * perkiraan.
      </p>
      {empty ? (
        <Card><EmptyState title="Belum ada jatah rak di periode ini." /></Card>
      ) : (
        <>
          <Card><p className="font-medium">Total: rak {screen.total.done} dari {screen.total.quota} jatah ({pct(screen.total)})</p></Card>
          <h2 className="font-semibold">Per orang per rak</h2>
          <Table rows={screen.byPerson} label="Orang" loading={loading} onOpen={(row) => open(row, false)} />
          <h2 className="font-semibold">Per rak</h2>
          <Table rows={screen.byRack} label="Rak" loading={loading} onOpen={(row) => open(row, true)} />
        </>
      )}
      {detail && (
        <Dialog open onClose={() => setDetail(null)} title={detail.title}>
          <ReportList items={detail.items} office onDecided={() => setDetail(null)} />
        </Dialog>
      )}
    </div>
  );
}
