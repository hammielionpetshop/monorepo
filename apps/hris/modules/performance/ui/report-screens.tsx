'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { buttonClass } from '@/components/ui/button';
import { Field, Select } from '@/components/ui/field';
import { Badge, Card, EmptyState } from '@/components/ui/surface';
import { percentText } from '../rules/measures';
import type { MyPerformanceScreen, PersonReportScreen, ReportListScreen } from '../server/screens';
import { PeriodPicker, ReportDetail } from './report-detail';

/** KIN-L01 Kinerja Saya (HP). */
export function MyPerformanceView({ screen }: { screen: MyPerformanceScreen }) {
  return (
    <div className="space-y-4">
      <PeriodPicker periods={screen.periods} value={screen.period.start} />
      {screen.report
        ? <ReportDetail report={screen.report} office={false} />
        : <EmptyState title="Belum ada rapor untuk periode ini">Jabatan Anda di periode ini belum punya kriteria rapor.</EmptyState>}
    </div>
  );
}

/** KIN-L02 Rapor (daftar kantor). */
export function ReportListView({ screen }: { screen: ReportListScreen }) {
  const router = useRouter();
  const path = usePathname();
  function go(period: string, branch: number | null) {
    const query = new URLSearchParams({ period });
    if (branch != null) query.set('branch', String(branch));
    router.push(`${path}?${query}`);
  }
  function csv() {
    const head = ['Nama', 'Jabatan', 'Cabang', 'Nilai', ...screen.measures.map((m) => m.name), 'Tanda'];
    const lines = screen.rows.map((r) => [
      r.name, r.position, r.branch, r.overall == null ? '' : r.overall.toFixed(1),
      ...screen.measures.map((m) => { const l = r.lines.find((x) => x.code === m.code); return l?.percent == null ? '' : l.percent.toFixed(1); }),
      [r.partial ? 'periode tidak penuh' : '', r.pending.reports ? 'laporan bertanda' : '', r.pending.attendance ? 'absen menunggu' : ''].filter(Boolean).join('; '),
    ]);
    const text = [head, ...lines].map((row) => row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([`﻿${text}`], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `rapor-${screen.period.start}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Field id="rl-period" label="Periode">
          <Select id="rl-period" value={screen.period.start} onChange={(e) => go(e.target.value, screen.branchId)}>
            {screen.periods.map((p) => <option key={p.start} value={p.start}>{p.label}</option>)}
          </Select>
        </Field>
        {screen.branches.length > 1 && (
          <Field id="rl-branch" label="Cabang">
            <Select id="rl-branch" value={screen.branchId ?? ''} onChange={(e) => go(screen.period.start, e.target.value ? Number(e.target.value) : null)}>
              <option value="">Semua cabang</option>
              {screen.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
        )}
        {screen.rows.length > 0 && <button type="button" className={buttonClass({ variant: 'secondary', size: 'sm' })} onClick={csv}>Unduh CSV</button>}
      </div>
      <p className="text-sm text-ink-muted"><Badge tone="warn">Perkiraan</Badge> Angka dihitung dari data saat ini dan berubah sampai rapor ditetapkan.</p>
      {screen.rows.length === 0 ? (
        <EmptyState title="Belum ada rapor">Belum ada jabatan di cabang ini yang punya kriteria rapor untuk periode ini. Atur di Pengaturan › Kriteria Rapor.</EmptyState>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-ink-muted">
                  <th className="py-2 pr-2">Nama</th><th className="pr-2">Jabatan</th><th className="pr-2 text-right">Nilai</th>
                  {screen.measures.map((m) => <th key={m.code} className="pr-2 text-right">{m.name}</th>)}
                  <th className="pr-2">Tanda</th>
                </tr>
              </thead>
              <tbody>
                {screen.rows.map((r) => (
                  <tr key={r.employeeId} className="border-b border-line align-top">
                    <td className="py-2 pr-2">
                      <Link className="underline" href={`/performance/${r.employeeId}?period=${screen.period.start}`}>{r.name}</Link>
                      <div className="text-xs text-ink-muted">{r.branch}</div>
                    </td>
                    <td className="pr-2">{r.position}</td>
                    <td className="pr-2 text-right font-medium">{r.overall == null ? 'Belum ada data' : percentText(r.overall)}</td>
                    {screen.measures.map((m) => {
                      const line = r.lines.find((l) => l.code === m.code);
                      return <td key={m.code} className="pr-2 text-right">{line ? (line.percent == null ? <span className="text-ink-muted">tanpa data</span> : percentText(line.percent)) : ''}</td>;
                    })}
                    <td className="pr-2">
                      <div className="flex flex-wrap gap-1">
                        {r.partial && <Badge tone="info">Tidak penuh</Badge>}
                        {r.pending.reports > 0 && <Badge tone="warn">{r.pending.reports} laporan bertanda</Badge>}
                        {r.pending.attendance > 0 && <Badge tone="warn">Absen menunggu</Badge>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

/** KIN-L03 Rapor Seseorang. */
export function PersonReportView({ screen }: { screen: PersonReportScreen }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <PeriodPicker periods={screen.periods} value={screen.period.start} />
        <Link className={buttonClass({ variant: 'ghost', size: 'sm' })} href={`/performance?period=${screen.period.start}`}>Kembali ke Rapor</Link>
      </div>
      <p className="text-sm text-ink-muted">{screen.criteriaLabel}.</p>
      <ReportDetail report={screen.report} office />
    </div>
  );
}
