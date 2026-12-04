'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { HoldButton } from '@/components/ui/hold-button';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert, Badge, Card } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { longDate, rupiah } from '../rules/salary';
import { maxDailyRate, weeklyRateProblem } from '../rules/weekly-rate';
import type { WeeklySetupRow } from '../server/weekly-rates';

type Draft = Record<number, { total: string; rate: string }>;

const digits = (value: string) => value.replace(/\D/g, '');
const toNumber = (value: string) => (value === '' ? null : Number(value));

/**
 * Isian Gaji & Uang Mingguan (gaji 2 jenis tahap 1, owner 5 Des 2026): gaji total + tarif harian semua orang di satu layar.
 * Tahap ini hanya menyimpan angka; hitung uang mingguan Selasa dan slip bulanan baru menyusul di tahap berikutnya.
 */
export function WeeklySetupScreen({ rows, divisor, choices, canEditIds }: {
  rows: WeeklySetupRow[]; divisor: number; choices: { from: string; label: string }[]; canEditIds: number[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [from, setFrom] = useState(choices[0]?.from ?? '');
  const [draft, setDraft] = useState<Draft>({});
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const saved = (row: WeeklySetupRow) => row.byPeriod[from] ?? { total: null, rate: null, multiComponent: false };
  const shown = (row: WeeklySetupRow) => ({
    total: draft[row.id]?.total ?? (saved(row).total == null ? '' : String(saved(row).total)),
    rate: draft[row.id]?.rate ?? (saved(row).rate == null ? '' : String(saved(row).rate)),
  });
  const changes = rows.map((row) => {
    const value = shown(row);
    const total = toNumber(value.total);
    const rate = toNumber(value.rate);
    return {
      row, total, rate,
      totalChanged: total != null && total !== saved(row).total,
      rateChanged: rate != null && rate !== saved(row).rate,
    };
  }).filter((c) => c.totalChanged || c.rateChanged);
  const problemOf = (row: WeeklySetupRow) => {
    const { total, rate } = shown(row);
    if (total !== '' && Number(total) <= 0) return 'Gaji total harus lebih dari 0.';
    if (rate === '') return null;
    return weeklyRateProblem(Number(rate), toNumber(total), divisor);
  };
  const problems = rows.map((row) => [row, problemOf(row)] as const).filter(([, p]) => p);

  function update(id: number, field: 'total' | 'rate', value: string) {
    const row = rows.find((r) => r.id === id)!;
    setDraft({ ...draft, [id]: { ...shown(row), [field]: digits(value) } });
  }

  async function save() {
    setBusy(true);
    const result = await postJson('/api/payroll', {
      kind: 'weekly_setup_save', effectiveFrom: from, reason,
      rows: changes.map((c) => ({ employeeId: c.row.id, total: c.totalChanged ? c.total : null, dailyRate: c.rateChanged ? c.rate : null })),
    });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan.');
    toast(String(result.data?.message ?? 'Tersimpan.'), 'ok');
    setConfirming(false); setDraft({}); setReason('');
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <Alert tone="info" title="Cara kerja gaji 2 jenis">
        <p>Gaji total = gaji sebulan sebelum potongan. Tarif harian = uang yang dibayar tiap <b>Selasa</b> untuk setiap hari masuk minggu sebelumnya
          (selalu menggantung 1 minggu). Sisanya dibayar sebagai gaji bulanan tanggal 1 sesudah potongan.</p>
        <p className="mt-1">Contoh: gaji total Rp2.000.000, tarif Rp50.000, masuk 26 hari → uang mingguan Rp1.300.000, gaji bulanan Rp700.000 (sebelum potongan).
          Tarif 0 atau kosong = orang itu hanya bergaji bulanan.</p>
        <p className="mt-1 text-ink-muted">Tahap ini baru menyimpan angka. Hitungan Selasa dan slip baru menyusul.</p>
      </Alert>

      <Card className="grid gap-3 sm:grid-cols-2">
        <Field id="ws-from" label="Mulai berlaku" hint="Angka di bawah menunjukkan isian yang berlaku pada tanggal ini.">
          <Select id="ws-from" value={from} onChange={(e) => { setFrom(e.target.value); setDraft({}); }}>
            {choices.map((c) => <option key={c.from} value={c.from}>{c.label}</option>)}
          </Select>
        </Field>
        <div className="flex items-end justify-end gap-2">
          <NewBadge feature="/payroll/weekly-rates" />
          <Button disabled={!changes.length || problems.length > 0} onClick={() => { setError(null); setConfirming(true); }}>
            Periksa & simpan {changes.length ? `(${changes.length} orang)` : ''}
          </Button>
        </div>
      </Card>

      <div className="overflow-x-auto rounded-card border border-line">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-surface-muted text-left text-ink-muted">
            <tr>
              <th className="p-2">Nama</th>
              <th className="p-2">Gaji total sebulan</th>
              <th className="p-2">Tarif harian (mingguan)</th>
              <th className="p-2">Keterangan</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const value = shown(row);
              const editable = canEditIds.includes(row.id);
              const multi = saved(row).multiComponent;
              const total = toNumber(value.total);
              const rate = toNumber(value.rate) ?? 0;
              const problem = problemOf(row);
              const changed = changes.some((c) => c.row.id === row.id);
              return (
                <tr key={row.id} className="border-t border-line align-top">
                  <td className="p-2">
                    <Link className="font-medium text-brand-700 hover:underline" href={`/payroll/${row.id}`}>{row.name}</Link>
                    <div className="text-ink-muted">{row.positionName} · {row.branchName}</div>
                    {changed && <Badge tone="info">Diubah</Badge>}
                  </td>
                  <td className="p-2">
                    <Input aria-label={`Gaji total ${row.name}`} inputMode="numeric" value={value.total} placeholder="Belum diisi"
                      disabled={!editable || multi} onChange={(e) => update(row.id, 'total', e.target.value)} />
                    {multi && <p className="mt-1 text-xs text-ink-muted">Terdiri dari beberapa komponen — ubah lewat <Link className="underline" href={`/payroll/${row.id}/edit`}>Ubah Gaji</Link>.</p>}
                  </td>
                  <td className="p-2">
                    <Input aria-label={`Tarif harian ${row.name}`} inputMode="numeric" value={value.rate} placeholder="0 = bulanan saja"
                      disabled={!editable} onChange={(e) => update(row.id, 'rate', e.target.value)} />
                  </td>
                  <td className="p-2 text-ink-muted">
                    {problem ? <span className="text-danger-700">{problem}</span> : total ? (
                      <>
                        <div>Gaji harian {rupiah(maxDailyRate(total, divisor))} (÷ {divisor})</div>
                        {rate > 0
                          ? <div>Masuk {divisor} hari: mingguan {rupiah(rate * divisor)}, bulanan {rupiah(total - rate * divisor)}</div>
                          : <div>Bulanan saja</div>}
                      </>
                    ) : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && <Alert tone="warn">Belum ada orang bergaji bulanan yang bisa Anda lihat.</Alert>}

      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`Simpan mulai ${from ? longDate(from) : '-'}`}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setConfirming(false)}>Kembali</Button>
            <HoldButton loading={busy} onClick={save}>Simpan</HoldButton>
          </>
        )}
      >
        <div className="space-y-3 text-sm">
          <ul className="space-y-1">
            {changes.map((c) => (
              <li key={c.row.id}>
                <b>{c.row.name}</b>
                {c.totalChanged && <> · gaji {saved(c.row).total == null ? '' : `${rupiah(saved(c.row).total!)} → `}<b>{rupiah(c.total!)}</b></>}
                {c.rateChanged && <> · tarif {saved(c.row).rate == null ? '' : `${rupiah(saved(c.row).rate!)} → `}<b>{c.rate ? rupiah(c.rate) : 'bulanan saja'}</b></>}
              </li>
            ))}
          </ul>
          <Field id="ws-reason" label="Alasan"><Textarea id="ws-reason" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          <p className="text-ink-muted">Orang yang gajinya berubah diberi tahu lewat notifikasi. Penurunan gaji hanya bisa mulai periode depan.</p>
          {error && <Alert tone="danger">{error}</Alert>}
        </div>
      </Dialog>
    </div>
  );
}
