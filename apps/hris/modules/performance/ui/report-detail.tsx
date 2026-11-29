'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Field, Select } from '@/components/ui/field';
import { Alert, Badge, Card } from '@/components/ui/surface';
import { percentText } from '../rules/measures';
import type { PersonReport } from '../server/compute';
import type { PeriodChoice } from '../server/screens';

/** Pilih periode lewat ?period= (parameter lain di URL tetap). */
export function PeriodPicker({ periods, value, extra }: { periods: PeriodChoice[]; value: string; extra?: Record<string, string> }) {
  const router = useRouter();
  const path = usePathname();
  return (
    <Field id="perf-period" label="Periode">
      <Select id="perf-period" value={value} onChange={(e) => router.push(`${path}?${new URLSearchParams({ ...extra, period: e.target.value })}`)}>
        {periods.map((p) => <option key={p.start} value={p.start}>{p.label}</option>)}
      </Select>
    </Field>
  );
}

export function when(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

/** Tahap rapor: Perkiraan / Ditetapkan / Dikoreksi (versi n). */
export function StageBadge({ report }: { report: Pick<PersonReport, 'final'> }) {
  if (!report.final) return <Badge tone="warn">Perkiraan</Badge>;
  return report.final.stage === 'CORRECTED'
    ? <Badge tone="info">Dikoreksi · versi {report.final.version}</Badge>
    : <Badge tone="ok">Ditetapkan</Badge>;
}

const weightText = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));

/** Sumber angka tiap ukuran di kantor (KIN-L03): tautan ke layar asal. */
const SOURCE_LINKS: Record<string, { href: string; label: string }> = {
  ATTENDANCE: { href: '/attendance/recap', label: 'Rekap Kehadiran' },
  PUNCTUAL: { href: '/attendance/recap', label: 'Rekap Kehadiran' },
  ROUTINE_TASKS: { href: '/tasks/progress', label: 'Kemajuan Tim' },
  DISPLAY: { href: '/tasks/racks', label: 'Kerapian Display' },
  CASHIER_ACCURACY: { href: '/deductions/cash-shortages', label: 'Minus Kas' },
  SALES_TARGET: { href: '/settings/performance/targets', label: 'Target Omzet Cabang' },
};

/** Isi rapor satu orang (KIN-12): nilai keseluruhan, tiap kriteria beserta angka di baliknya, tugas dan rak. */
export function ReportDetail({ report, office }: { report: PersonReport; office: boolean }) {
  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
          <StageBadge report={report} />
          <span>{report.position} · {report.branch}</span>
          {report.partial && <Badge tone="info">Periode tidak penuh</Badge>}
        </div>
        <div className="mt-3 text-4xl font-semibold">{report.overall == null ? 'Belum ada data' : percentText(report.overall)}</div>
        <p className="mt-1 text-sm text-ink-muted">
          Nilai keseluruhan = rata-rata berbobot kriteria yang ada datanya.
          {report.final
            ? ` Ditetapkan ${when(report.final.finalizedAt)} oleh ${report.final.finalizedBy}; angka tidak berubah walau data sumber berubah.`
            : ' Perkiraan — angka berubah sampai rapor ditetapkan.'}
        </p>
        {report.final?.correction && (
          <p className="mt-1 text-sm">Catatan Koreksi ({report.final.correction.cause}): {report.final.correction.reason}</p>
        )}
        {report.placeNote && <p className="mt-2 text-sm">Kriteria memakai tempat paling lama: {report.placeNote}.</p>}
      </Card>
      {(report.pending.reports > 0 || report.pending.attendance > 0 || report.pending.undetermined > 0) && (
        <Alert tone="warn" title={report.final ? 'Saat ditetapkan masih ada yang belum diputuskan' : 'Masih ada yang belum diputuskan'}>
          {report.pending.reports > 0 && <div>{report.pending.reports} laporan tugas/rak bertanda atau diusulkan Tidak sah.</div>}
          {report.pending.attendance > 0 && <div>{report.pending.attendance} tinjauan, penjelasan absen, atau klaim lembur menunggu keputusan.</div>}
          {report.pending.undetermined > 0 && <div>{report.pending.undetermined} hari kehadiran belum ditentukan.</div>}
        </Alert>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {report.lines.map((line) => (
          <Card key={line.code}>
            <div className="flex items-baseline justify-between gap-2">
              <div className="font-medium">{line.name}</div>
              <div className="text-xl font-semibold">{line.percent == null ? '-' : percentText(line.percent)}</div>
            </div>
            <div className="mt-1 text-xs text-ink-muted">
              Bobot {line.weight}
              {line.weightUsed != null && Math.abs(line.weightUsed - line.weight) > 0.05 && <> → dipakai {weightText(line.weightUsed)} (dibagi ulang)</>}
            </div>
            <p className="mt-2 text-sm">{line.percent == null ? <><Badge tone="info">Belum ada data</Badge> {line.sentence}</> : line.sentence}</p>
            {office && SOURCE_LINKS[line.code] && (
              <Link className="mt-2 inline-block text-sm text-brand underline" href={SOURCE_LINKS[line.code].href}>Buka {SOURCE_LINKS[line.code].label}</Link>
            )}
          </Card>
        ))}
      </div>
      {(report.tasks.length > 0 || report.racks.length > 0) && (
        <div className="grid gap-3 md:grid-cols-2">
          {report.tasks.length > 0 && (
            <Card>
              <div className="font-medium">Tugas masuk rapor</div>
              <ul className="mt-2 space-y-1 text-sm">
                {report.tasks.map((t) => <li key={t.id}>{t.name}: {t.done} dari {t.quota} jatah{t.fallen ? ` · ${t.fallen} gugur` : ''}</li>)}
              </ul>
            </Card>
          )}
          {report.racks.length > 0 && (
            <Card>
              <div className="font-medium">Rak</div>
              <ul className="mt-2 space-y-1 text-sm">
                {report.racks.map((r) => <li key={r.id}>{r.name}: {r.done} dari {r.quota} jatah dirapikan{r.fallen ? ` · ${r.fallen} gugur` : ''}</li>)}
              </ul>
            </Card>
          )}
        </div>
      )}
      {!office && (
        <p className="text-sm text-ink-muted">
          {report.final
            ? 'Rapor ini sudah ditetapkan. Kalau ada angka yang salah, sampaikan ke HR untuk Catatan Koreksi.'
            : 'Kalau angka absen atau laporan Anda salah, ajukan klarifikasi di sumbernya sebelum rapor ditetapkan.'}
          {' '}<Link className="underline" href="/tasks/mine">Tugas Saya</Link> · <Link className="underline" href="/my-attendance">Kehadiran Saya</Link>
        </p>
      )}
    </div>
  );
}
