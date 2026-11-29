'use client';

import { NewBadge } from '@/components/ui/new-badge';
import { Badge, Card } from '@/components/ui/surface';
import { valueText } from '../rules/measured-bonus';
import type { BonusEstimate } from '../server/measured-bonus';

const STATUS: Record<BonusEstimate['estimate']['status'], { label: string; tone: 'ok' | 'info' | 'warn' }> = {
  MET: { label: 'Terpenuhi', tone: 'ok' }, NOT_MET: { label: 'Belum terpenuhi', tone: 'warn' }, NO_DATA: { label: 'Belum ada data', tone: 'info' }, NOT_ELIGIBLE: { label: 'Tidak dinilai', tone: 'info' },
};

const dayText = (iso: string) => new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

/** Kartu Bonus Terukur — perkiraan (spec F4-4 §5, KIN-12, 16). `office` menampilkan rincian per hari. */
export function BonusEstimates({ bonuses, office }: { bonuses: BonusEstimate[] | null; office: boolean }) {
  if (!bonuses?.length) return null;
  const total = bonuses.reduce((n, b) => n + b.estimate.amount, 0);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-medium">Bonus Terukur — perkiraan <NewBadge feature="fitur/bonus-terukur" /></div>
        <div className="text-lg font-semibold">Rp{total.toLocaleString('id-ID')}</div>
      </div>
      <p className="mt-1 text-xs text-ink-muted">
        Dihitung mesin dari data sejauh ini; angka berubah sampai rapor ditetapkan. Bonus resmi dinilai saat rapor ditetapkan lalu disahkan di Persetujuan Bonus.
      </p>
      <ul className="mt-3 space-y-3">
        {bonuses.map((b) => (
          <li key={b.ruleId} className="border-t border-line pt-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">{b.name}</span>
              <Badge tone={STATUS[b.estimate.status].tone}>{STATUS[b.estimate.status].label}</Badge>
            </div>
            <div className="text-xs text-ink-muted">{b.ruleText}{office ? ` · ${b.fundLabel}` : ''}</div>
            <div className="mt-1">{b.estimate.sentence}</div>
            {office && b.estimate.days.length > 0 && (
              <details className="mt-1">
                <summary className="cursor-pointer text-xs text-brand">Rincian {b.estimate.days.length} hari</summary>
                <ul className="mt-1 grid grid-cols-2 gap-x-4 text-xs sm:grid-cols-3">
                  {b.estimate.days.map((d) => <li key={d.date}>{dayText(d.date)}: {valueText(b.unit, d.value)} {d.met ? '✓' : '✗'}</li>)}
                </ul>
              </details>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
