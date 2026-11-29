'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Select } from '@/components/ui/field';
import { Badge, Card, EmptyState } from '@/components/ui/surface';
import type { FlaggedScreen } from '../server/guard';
import { ReportList, dateLabel } from './report-list';
import { TasksTabs } from './tasks-office-screen';

const STATUS_LABELS: Record<FlaggedScreen['status'], string> = {
  open: 'Perlu diputuskan', kept: 'Dibiarkan sah', proposed: 'Diusulkan Tidak sah', invalid: 'Tidak sah', all: 'Semua',
};

/** KIN-L27 Laporan Bertanda: tanda janggal laporan tugas & rak, foto pembanding berdampingan, Biarkan sah / Tidak sah. */
export function FlaggedView({ screen }: { screen: FlaggedScreen }) {
  const router = useRouter();
  const [zoom, setZoom] = useState<string | null>(null);
  function go(next: { branchId?: number | null; status?: string; flag?: string | null }) {
    const query = new URLSearchParams();
    const branchId = next.branchId !== undefined ? next.branchId : screen.branchId;
    const status = next.status ?? screen.status;
    const flag = next.flag !== undefined ? next.flag : screen.flag;
    if (branchId != null) query.set('branch', String(branchId));
    if (status !== 'open') query.set('status', status);
    if (flag) query.set('flag', flag);
    router.push(`/tasks/flags?${query}`);
  }
  return (
    <div className="space-y-4">
      <TasksTabs active="flags" />
      <div className="flex flex-wrap gap-2">
        {(Object.keys(STATUS_LABELS) as FlaggedScreen['status'][]).map((status) => (
          <Button key={status} size="sm" variant={screen.status === status ? 'primary' : 'secondary'} onClick={() => go({ status })}>
            {STATUS_LABELS[status]}{status !== 'all' ? ` (${screen.counts[status]})` : ''}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        {screen.branches.length > 1 && (
          <Field id="f-branch" label="Cabang">
            <Select id="f-branch" value={screen.branchId ?? ''} onChange={(e) => go({ branchId: e.target.value ? Number(e.target.value) : null })}>
              <option value="">Semua cabang</option>
              {screen.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
        )}
        <Field id="f-flag" label="Tanda">
          <Select id="f-flag" value={screen.flag ?? ''} onChange={(e) => go({ flag: e.target.value || null })}>
            <option value="">Semua tanda</option>
            {screen.flags.map((f) => <option key={f.kind} value={f.kind}>{f.label}</option>)}
          </Select>
        </Field>
      </div>
      <p className="text-sm text-ink-muted">
        Tanda tidak menggugurkan laporan dan tetap dihitung sampai ditetapkan Tidak sah. Kepala cabang membiarkan sah atau mengusulkan Tidak sah;
        HR/Pemilik/GM menetapkan, menolak usulan, atau mencabut. Tidak ada yang memutuskan laporannya sendiri. Tampil 90 hari terakhir.
      </p>
      {screen.rows.length === 0 ? (
        <Card><EmptyState title="Tidak ada laporan di sini." /></Card>
      ) : (
        <ul className="space-y-3">
          {screen.rows.map((row) => (
            <li key={row.key}>
              <Card className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{row.title}</span>
                  <span>{dateLabel(row.item.workDate)}</span>
                  <span className="text-ink-muted">{row.item.reporter} · {row.branch}</span>
                  {row.item.statusCode !== 'DONE' && <Badge>{row.item.status}</Badge>}
                </div>
                <ReportList items={[row.item]} office />
                {row.compare.map((c, n) => (
                  <div key={n} className="rounded border border-dashed border-line p-2 text-sm">
                    <p className="text-ink-muted">Pembanding — {c.text}</p>
                    <div className="mt-1 flex flex-wrap gap-2">
                      {c.photos.map((photo, i) => (
                        <button key={i} type="button" onClick={() => setZoom(photo.url)} className="text-center">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={photo.url} alt={photo.stage} className="h-20 w-20 rounded object-cover" loading="lazy" />
                          <span className="text-xs text-ink-muted">{photo.stage}</span>
                        </button>
                      ))}
                      {c.photos.length === 0 && <span className="text-xs text-ink-muted">Foto pembanding tidak tersedia.</span>}
                    </div>
                  </div>
                ))}
              </Card>
            </li>
          ))}
        </ul>
      )}
      {zoom && (
        <button type="button" className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setZoom(null)} aria-label="Tutup foto">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoom} alt="Foto pembanding" className="max-h-full max-w-full rounded" />
        </button>
      )}
    </div>
  );
}
