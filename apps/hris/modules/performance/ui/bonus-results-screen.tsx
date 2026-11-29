'use client';

import Link from 'next/link';
import { buttonClass } from '@/components/ui/button';
import { DataList } from '@/components/ui/data-list';
import { Alert, Badge, Card, EmptyState } from '@/components/ui/surface';
import { rupiah, valueText } from '../rules/measured-bonus';
import type { BonusResultsScreen } from '../server/screens';
import { PeriodPicker } from './report-detail';

const STATUS_LABEL = { MET: 'Terpenuhi', NOT_MET: 'Tidak terpenuhi', NO_DATA: 'Belum ada data', NOT_ELIGIBLE: 'Tidak dinilai' } as const;
const dayText = (iso: string) => new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

/** KIN-L12 Hasil Penilaian Bonus Terukur: per aturan — dinilai, terpenuhi, bonus lahir, jumlah, status di Buku Bonus. */
export function BonusResultsView({ screen }: { screen: BonusResultsScreen }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <PeriodPicker periods={screen.periods} value={screen.period.start} />
        <Link className={buttonClass({ variant: 'ghost', size: 'sm' })} href={`/performance?period=${screen.period.start}`}>Kembali ke Rapor</Link>
        <Link className={buttonClass({ variant: 'ghost', size: 'sm' })} href={`/bonuses/approvals?periode=${screen.period.start}&tab=measured`}>Persetujuan Bonus</Link>
      </div>
      <Alert tone="info">Hasil resmi lahir saat rapor ditetapkan atau dikoreksi. Bonus yang terpenuhi masuk Buku Bonus sebagai Menunggu dan disahkan HR di Persetujuan Bonus.</Alert>
      {!screen.rules.length && <EmptyState title="Belum ada hasil penilaian">Belum ada rapor periode ini yang ditetapkan dengan aturan Bonus Terukur yang berlaku.</EmptyState>}
      {screen.rules.map((rule) => (
        <Card key={rule.ruleId} className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-medium">{rule.name}</div>
              <div className="text-xs text-ink-muted">{rule.ruleText}</div>
            </div>
            <div className="flex flex-wrap gap-1 text-sm">
              <Badge tone="info">Dinilai {rule.judged}</Badge>
              <Badge tone="ok">Terpenuhi {rule.met}</Badge>
              <Badge tone="ok">Bonus lahir {rule.awarded}</Badge>
              <Badge tone="info">{rupiah(rule.total)}</Badge>
            </div>
          </div>
          <details>
            <summary className="cursor-pointer text-sm text-brand">Rincian {rule.people.length} orang</summary>
            <DataList
              rows={rule.people}
              rowKey={(p) => String(p.employeeId)}
              empty="Tidak ada."
              columns={[
                { key: 'name', header: 'Orang', primary: true, render: (p) => <Link className="underline" href={`/performance/${p.employeeId}?period=${screen.period.start}`}>{p.name}</Link> },
                { key: 'branch', header: 'Cabang', render: (p) => p.branch },
                {
                  key: 'proof', header: 'Hasil', render: (p) => (
                    <div className="text-sm">
                      <Badge tone={p.status === 'MET' ? 'ok' : p.status === 'NOT_MET' ? 'warn' : 'info'}>{STATUS_LABEL[p.status]}</Badge> {p.sentence}
                      {p.days.length > 0 && (
                        <details>
                          <summary className="cursor-pointer text-xs text-brand">Rincian {p.days.length} hari</summary>
                          <ul className="mt-1 grid grid-cols-2 gap-x-4 text-xs sm:grid-cols-3">
                            {p.days.map((d) => <li key={d.date}>{dayText(d.date)}: {valueText(rule.unit, d.value)} {d.met ? '✓' : '✗'}</li>)}
                          </ul>
                        </details>
                      )}
                    </div>
                  ),
                },
                { key: 'amount', header: 'Bonus', render: (p) => <b className="tabular-nums">{rupiah(p.amount)}</b> },
                { key: 'book', header: 'Buku Bonus', render: (p) => (p.bookLabel ? <Badge tone={p.bookLabel === 'Disahkan' || p.bookLabel === 'Masuk slip' ? 'ok' : 'warn'}>{p.bookLabel}</Badge> : <span className="text-xs text-ink-muted">-</span>) },
              ]}
            />
          </details>
        </Card>
      ))}
    </div>
  );
}
