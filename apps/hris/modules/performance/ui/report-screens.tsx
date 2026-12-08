'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { buttonClass } from '@/components/ui/button';
import { Field, Select } from '@/components/ui/field';
import { HoldButton } from '@/components/ui/hold-button';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert, Badge, Card, EmptyState } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { percentText } from '../rules/measures';
import type { MyPerformanceScreen, PersonReportScreen, ReportListScreen } from '../server/screens';
import { BonusEstimates } from './bonus-estimates';
import { PromoCard } from './promo-card';
import { PeriodPicker, ReportDetail, StageBadge, when } from './report-detail';

/** KIN-L01 Kinerja Saya (HP). */
export function MyPerformanceView({ screen }: { screen: MyPerformanceScreen }) {
  return (
    <div className="space-y-4">
      <PeriodPicker periods={screen.periods} value={screen.period.start} />
      {screen.report
        ? <><ReportDetail report={screen.report} office={false} /><BonusEstimates bonuses={screen.bonuses} office={false} /></>
        : <EmptyState title="Belum ada rapor untuk periode ini">Jabatan Anda di periode ini belum punya kriteria rapor.</EmptyState>}
      {screen.promo && <PromoCard card={screen.promo} />}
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
    const head = ['Nama', 'Jabatan', 'Cabang', 'Nilai', ...screen.measures.map((m) => m.name), 'Tahap', 'Tanda'];
    const lines = screen.rows.map((r) => [
      r.name, r.position, r.branch, r.overall == null ? '' : r.overall.toFixed(1),
      ...screen.measures.map((m) => { const l = r.lines.find((x) => x.code === m.code); return l?.percent == null ? '' : l.percent.toFixed(1); }),
      r.final ? (r.final.stage === 'CORRECTED' ? `Dikoreksi v${r.final.version}` : 'Ditetapkan') : 'Perkiraan',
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
        {screen.finalize.can && (
          screen.finalize.window.open
            ? (
              <span className="inline-flex items-center gap-1">
                <Link className={buttonClass({ size: 'sm' })} href={`/performance/finalize?${new URLSearchParams({ period: screen.period.start, ...(screen.branchId != null ? { branch: String(screen.branchId) } : {}) })}`}>
                  Tetapkan Rapor
                </Link>
                <NewBadge feature="fitur/tetapkan-rapor" />
              </span>
            )
            : <span className="text-sm text-ink-muted">Tetapkan aktif mulai {screen.finalize.window.opensText}</span>
        )}
        {screen.bonusResults && (
          <span className="inline-flex items-center gap-1">
            <Link className={buttonClass({ variant: 'secondary', size: 'sm' })} href={`/performance/bonus-results?period=${screen.period.start}`}>Hasil Penilaian Bonus Terukur</Link>
            <NewBadge feature="fitur/bonus-terukur-resmi" />
          </span>
        )}
      </div>
      {screen.finalize.window.testMode && screen.finalize.can && <Alert tone="info" title="Mode uji staging">Periode berjalan juga bisa ditetapkan untuk dicoba; di produksi Tetapkan baru aktif mulai tanggal 29 sesudah periode berakhir.</Alert>}
      <p className="text-sm text-ink-muted"><Badge tone="warn">Perkiraan</Badge> berubah mengikuti data sampai rapor ditetapkan; <Badge tone="ok">Ditetapkan</Badge> tetap.</p>
      {screen.rows.length === 0 ? (
        <EmptyState title="Belum ada rapor">Belum ada jabatan di cabang ini yang punya kriteria rapor untuk periode ini. Atur di Kantor › Rapor › tombol Pengaturan › Kriteria Rapor.</EmptyState>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-ink-muted">
                  <th className="py-2 pr-2">Nama</th><th className="pr-2">Jabatan</th><th className="pr-2 text-right">Nilai</th>
                  {screen.measures.map((m) => <th key={m.code} className="pr-2 text-right">{m.name}</th>)}
                  <th className="pr-2">Tahap</th><th className="pr-2">Tanda</th>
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
                    <td className="pr-2"><StageBadge report={r} /></td>
                    <td className="pr-2">
                      <div className="flex flex-wrap gap-1">
                        {r.partial && <Badge tone="info">Tidak penuh</Badge>}
                        {r.pending.reports > 0 && <Badge tone="warn">{r.pending.reports} laporan bertanda</Badge>}
                        {r.pending.attendance > 0 && <Badge tone="warn">Absen menunggu</Badge>}
                        {r.pending.undetermined > 0 && <Badge tone="warn">{r.pending.undetermined} hari belum ditentukan</Badge>}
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

/** KIN-L03 Rapor Seseorang (+ Tetapkan satu, versi, Catatan Koreksi — spec F4-3 §6–§7). */
export function PersonReportView({ screen }: { screen: PersonReportScreen }) {
  const router = useRouter();
  const path = usePathname();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { report } = screen;
  const isLatest = !report.final || report.final.version === screen.latestVersion;
  async function finalize() {
    setBusy(true);
    setError(null);
    const result = await postJson('/api/performance', { kind: 'report.finalize', periodStart: screen.period.start, employeeIds: [report.employeeId], mode: 'ONE' });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menetapkan rapor.');
    const skipped = (result.data?.skipped as { reason: string }[] | undefined) ?? [];
    if (!result.data?.finalized && skipped.length) return setError(skipped[0].reason);
    toast('Rapor ditetapkan.', 'ok');
    setConfirm(false);
    router.refresh();
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <PeriodPicker periods={screen.periods} value={screen.period.start} />
        {screen.versions.length > 1 && (
          <Field id="perf-version" label="Versi">
            <Select id="perf-version" value={report.final?.version ?? ''} onChange={(e) => router.push(`${path}?${new URLSearchParams({ period: screen.period.start, version: e.target.value })}`)}>
              {screen.versions.map((v) => <option key={v.version} value={v.version}>Versi {v.version} · {v.stage === 'FINAL' ? 'Ditetapkan' : 'Dikoreksi'} {when(v.at)}</option>)}
            </Select>
          </Field>
        )}
        <Link className={buttonClass({ variant: 'ghost', size: 'sm' })} href={`/performance?period=${screen.period.start}`}>Kembali ke Rapor</Link>
      </div>
      <p className="text-sm text-ink-muted">{screen.criteriaLabel}.</p>
      {!isLatest && <Alert tone="info" title="Versi lama">Ini versi {report.final?.version}; yang berlaku versi {screen.latestVersion}.</Alert>}
      {screen.canFinalize && !report.final && (
        screen.window.open ? (
          <Card>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">Tetapkan rapor ini</span>
              <NewBadge feature="fitur/tetapkan-rapor" />
            </div>
            <p className="mt-1 text-sm text-ink-muted">Angka dihitung ulang lalu disimpan; sesudahnya tidak berubah walau absen atau laporan diubah. Perbaikan lewat Catatan Koreksi.</p>
            {error && <div className="mt-2"><Alert tone="danger">{error}</Alert></div>}
            <div className="mt-2 flex gap-2">
              {confirm
                ? <><HoldButton onClick={finalize} disabled={busy}>Ya, tetapkan</HoldButton><button type="button" className={buttonClass({ variant: 'ghost' })} onClick={() => setConfirm(false)}>Batal</button></>
                : <button type="button" className={buttonClass({})} onClick={() => setConfirm(true)}>Tetapkan</button>}
            </div>
          </Card>
        ) : <p className="text-sm text-ink-muted">Tombol Tetapkan aktif mulai {screen.window.opensText}.</p>
      )}
      {screen.canFinalize && report.final && isLatest && (
        <Link className={buttonClass({ variant: 'secondary', size: 'sm' })} href={`/performance/${report.employeeId}/correct?period=${screen.period.start}`}>Catatan Koreksi</Link>
      )}
      <ReportDetail report={report} office />
      <BonusEstimates bonuses={screen.bonuses} office />
    </div>
  );
}
