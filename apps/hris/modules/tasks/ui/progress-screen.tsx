'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Select } from '@/components/ui/field';
import { Alert, Badge, Card, EmptyState } from '@/components/ui/surface';
import type { ProgressScreen, ReportItem } from '../server/office';
import { ReportList } from './report-list';
import { TasksTabs } from './tasks-office-screen';

type Detail = { title: string; name: string; items: ReportItem[] };

/** KIN-L26 Kemajuan Tim: per orang per tugas, periode 26–25. Klik angka = daftar laporan + foto. */
export function ProgressView({ screen }: { screen: ProgressScreen }) {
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
  async function open(taskId: number, employeeId: number) {
    const key = `${taskId}-${employeeId}`;
    setLoading(key);
    setError(null);
    const res = await fetch(`/api/tasks/person-reports?taskId=${taskId}&employeeId=${employeeId}&period=${screen.period.start}`, { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    setLoading(null);
    if (!res.ok) return setError(data.error ?? 'Gagal membuka laporan.');
    setDetail(data as Detail);
  }
  return (
    <div className="space-y-4">
      <TasksTabs active="progress" />
      <div className="flex flex-wrap gap-3">
        <Field id="p-period" label="Periode">
          <Select id="p-period" value={screen.period.start} onChange={(e) => go(e.target.value, screen.branchId)}>
            {screen.periods.map((p) => <option key={p.start} value={p.start}>{p.label}</option>)}
          </Select>
        </Field>
        {screen.branches.length > 1 && (
          <Field id="p-branch" label="Cabang">
            <Select id="p-branch" value={screen.branchId ?? ''} onChange={(e) => go(screen.period.start, e.target.value ? Number(e.target.value) : null)}>
              <option value="">Semua cabang</option>
              {screen.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
        )}
      </div>
      {error && <Alert tone="danger">{error}</Alert>}
      <p className="text-sm text-ink-muted">
        Jatah membaca hari kerja dari Kehadiran: libur, cuti, izin, sakit, dan hari tutup tidak dihitung; alpha tetap dihitung. &quot;Perkiraan&quot; = ada hari yang
        belum ditentukan Kehadiran. Laporan rutin dihitung otomatis, tidak disetujui satu per satu.
      </p>
      {screen.rows.length === 0 ? (
        <Card><EmptyState title="Belum ada jatah tugas di periode ini." /></Card>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-ink-muted">
                <th className="py-2 pr-2">Orang</th><th className="pr-2">Tugas</th><th className="pr-2 text-right">Dikerjakan</th>
                <th className="pr-2 text-right">Gugur</th><th className="pr-2 text-right">Dibatalkan</th><th className="pr-2">Hari ini</th>
              </tr>
            </thead>
            <tbody>
              {screen.rows.map((row) => (
                <tr key={`${row.taskId}-${row.employeeId}`} className="border-b border-line align-top">
                  <td className="py-2 pr-2">{row.name}<div className="text-xs text-ink-muted">{row.branch}</div></td>
                  <td className="pr-2">{row.title} <span className="text-xs text-ink-muted">({row.kind})</span> {row.inReport && <Badge tone="ok">Rapor</Badge>}</td>
                  <td className="pr-2 text-right">
                    <Button size="sm" variant="ghost" loading={loading === `${row.taskId}-${row.employeeId}`} onClick={() => open(row.taskId, row.employeeId)}>
                      {row.done} dari {row.quota}{row.estimate ? '*' : ''}
                    </Button>
                  </td>
                  <td className="pr-2 text-right">{row.fallen}</td>
                  <td className="pr-2 text-right">{row.cancelled}</td>
                  <td className="pr-2">{row.todayState ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-xs text-ink-muted">* perkiraan</p>
        </div>
      )}
      {detail && (
        <Dialog open onClose={() => setDetail(null)} title={`${detail.title} · ${detail.name}`}>
          <ReportList items={detail.items} office onDecided={() => setDetail(null)} />
        </Dialog>
      )}
    </div>
  );
}
