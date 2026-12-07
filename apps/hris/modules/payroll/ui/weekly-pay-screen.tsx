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
import { MONEY_DATE_FREE_DAYS, daysBetween } from '../rules/payment';
import { longDate, rupiah } from '../rules/salary';
import type { WeeklyPayOutcome, weeklyPayScreen } from '../server/weekly-pay';

type Data = NonNullable<Awaited<ReturnType<typeof weeklyPayScreen>>>;
type Row = Data['rows'][number];

/**
 * Uang Mingguan (gaji 2 jenis tahap 2, owner 5 Des 2026): satu minggu Selasa–Senin, tarif harian × hari Hadir.
 * Centang orang → tempat uang, tanggal, foto bukti → tahan untuk Bayar. Uangnya tercatat di app Keuangan.
 */
export function WeeklyPayScreen({ week, choices, rows, sources, today, totals }: Data) {
  const router = useRouter();
  const toast = useToast();
  const payable = rows.filter((r) => r.canPay);
  const [picked, setPicked] = useState<number[]>(() => payable.map((r) => r.employeeId));
  const [sourceId, setSourceId] = useState(sources[0] ? String(sources[0].id) : '');
  const [moneyDate, setMoneyDate] = useState(today);
  const [dateReason, setDateReason] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<WeeklyPayOutcome[] | null>(null);
  const [cancelling, setCancelling] = useState<Row | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const chosen = payable.filter((r) => picked.includes(r.employeeId));
  const chosenTotal = chosen.reduce((s, r) => s + r.amount, 0);
  const source = sources.find((s) => String(s.id) === sourceId);
  const back7 = daysBetween(moneyDate || today, today) > MONEY_DATE_FREE_DAYS;
  const dateBad = !moneyDate || moneyDate > today || moneyDate < week.payDay;
  const toggle = (id: number) => setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

  async function pay() {
    setBusy(true);
    setError(null);
    let proofFileId: string | null = null;
    if (photo) {
      const form = new FormData();
      form.append('file', photo);
      const uploaded = await postJson('/api/files', form);
      if (!uploaded.ok) { setBusy(false); return setError(uploaded.error ?? 'Foto bukti gagal diunggah.'); }
      proofFileId = String(uploaded.data?.id);
    }
    const result = await postJson('/api/payroll', {
      kind: 'weekly_pay', weekStart: week.start, employeeIds: chosen.map((r) => r.employeeId), sourceId: Number(sourceId), moneyDate,
      dateReason: back7 ? dateReason.trim() : null, proofFileId,
    });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal membayar.');
    const list = (result.data?.outcomes ?? []) as WeeklyPayOutcome[];
    const paid = list.filter((o) => o.result === 'PAID').length;
    setConfirming(false);
    setOutcomes(list);
    setPicked([]);
    toast(`${paid} orang dibayar${list.length > paid ? `, ${list.length - paid} gagal` : ''}.`, paid ? 'ok' : 'danger');
    router.refresh();
  }

  async function cancel() {
    if (!cancelling?.paid) return;
    setBusy(true);
    setError(null);
    const result = await postJson('/api/payroll', { kind: 'weekly_pay_cancel', id: cancelling.paid.id, reason: cancelReason.trim() });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal membatalkan.');
    toast(String(result.data?.effect ?? 'Pembayaran dibatalkan.'), 'ok');
    setCancelling(null);
    setCancelReason('');
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-end gap-3 text-sm">
        <Field id="wp-week" label="Minggu">
          <Select id="wp-week" value={week.start} onChange={(e) => router.push(`/payroll/weekly-pay?minggu=${e.target.value}`)}>
            {choices.map((c) => <option key={c.start} value={c.start}>{c.label}</option>)}
          </Select>
        </Field>
        <div className="space-y-1">
          <p><b>{week.label}</b> · dibayar {week.payDayText} <NewBadge feature="/payroll/weekly-pay" /></p>
          <p className="text-ink-muted">Sudah dibayar {rupiah(totals.paid)} · belum dibayar {rupiah(totals.unpaid)}</p>
        </div>
      </Card>

      {!week.open && <Alert tone="info">Minggu ini belum selesai. Tombol Bayar aktif mulai {week.payDayText}; angka di bawah masih bisa bertambah.</Alert>}

      {outcomes && outcomes.some((o) => o.result !== 'PAID') && (
        <Alert tone="warn" title="Ada yang gagal dibayar">
          <ul className="mt-1 space-y-1">{outcomes.filter((o) => o.result !== 'PAID').map((o) => <li key={o.employeeId}>{o.name}: {o.text}</li>)}</ul>
        </Alert>
      )}

      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-canvas text-left text-ink-muted">
            <tr>
              <th className="w-10 p-2" aria-label="Pilih" />
              <th className="p-2">Nama</th>
              <th className="p-2">Hari Hadir × tarif</th>
              <th className="p-2 text-right">Uang mingguan</th>
              <th className="p-2">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.employeeId} className="border-t border-line align-top">
                <td className="p-2">
                  {row.canPay && (
                    <input type="checkbox" aria-label={`Pilih ${row.name}`} checked={picked.includes(row.employeeId)} onChange={() => toggle(row.employeeId)} />
                  )}
                </td>
                <td className="p-2">
                  <div className="font-medium">{row.name}</div>
                  <div className="text-ink-muted">{row.positionName} · {row.branchName}</div>
                  <Link className="text-xs text-brand-700 hover:underline" href={`/payroll/weekly-pay/slip?orang=${row.employeeId}&minggu=${week.start}`}>Lihat slip</Link>
                </td>
                <td className="p-2">
                  {row.lines.map((l) => (
                    <div key={l.from}>
                      {l.range}: {l.days} hari × {rupiah(l.dailyRate)} = <b className="tabular-nums">{rupiah(l.amount)}</b>
                      {row.lines.length > 1 && <span className="text-ink-muted"> (gaji {l.periodName})</span>}
                    </div>
                  ))}
                  {!row.paid && row.inMonthly.map((note) => <div key={note} className="text-xs text-ink-muted">{note}</div>)}
                </td>
                <td className="p-2 text-right tabular-nums">
                  <b>{rupiah(row.paid?.amount ?? row.amount)}</b>
                  <div className="text-ink-muted">{row.paid?.days ?? row.days} hari</div>
                </td>
                <td className="p-2">
                  {row.paid ? (
                    <div className="space-y-1">
                      <Badge tone="ok">Dibayar</Badge>
                      <div className="text-ink-muted">{row.paid.moneyDate} · {row.paid.method} dari {row.paid.place} · oleh {row.paid.by}</div>
                      {row.paid.amount !== row.amount && week.open && !row.inMonthly.length && (
                        <div className="text-xs text-ink-muted">Absen berubah sesudah dibayar (sekarang {rupiah(row.amount)}); selisihnya diselesaikan di gaji bulanan.</div>
                      )}
                      {row.canCancel && <Button size="sm" variant="ghost" onClick={() => { setError(null); setCancelling(row); }}>Batal bayar</Button>}
                    </div>
                  ) : row.blocked ? <span className="text-ink-muted">{row.blocked}</span>
                    : row.payNote ? <span className="text-ink-muted">{row.payNote}</span>
                      : <Badge tone="warn">Belum dibayar</Badge>}
                  {row.history.map((h) => (
                    <div key={h.id} className="mt-1 text-xs text-ink-muted">Dibatalkan {h.cancelled?.at} oleh {h.cancelled?.by}: {h.cancelled?.reason} ({rupiah(h.amount)})</div>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && <Alert tone="warn">Belum ada orang dengan tarif uang mingguan. Isi tarifnya di Gaji &amp; Uang Mingguan.</Alert>}

      {payable.length > 0 && (
        <Card className="max-w-2xl space-y-3 text-sm">
          <p className="font-medium">Bayar {chosen.length} orang · {rupiah(chosenTotal)}</p>
          {!sources.length && <Alert tone="warn">Belum ada Tempat Uang aktif yang bisa dipakai membayar.</Alert>}
          <Field id="wp-source" label="Dibayar dari (tempat uang)">
            <Select id="wp-source" value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
              {sources.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.methodLabel})</option>)}
            </Select>
          </Field>
          <Field id="wp-date" label="Tanggal uang" hint={`Hari uangnya keluar. Tidak sebelum ${week.payDayText}; mundur lebih dari ${MONEY_DATE_FREE_DAYS} hari tulis alasan.`} required>
            <Input id="wp-date" type="date" value={moneyDate} max={today} min={week.payDay} onChange={(e) => setMoneyDate(e.target.value)} required />
          </Field>
          {back7 && (
            <Field id="wp-reason" label="Alasan tanggal mundur" hint="Paling sedikit 15 huruf." required>
              <Textarea id="wp-reason" value={dateReason} onChange={(e) => setDateReason(e.target.value)} required minLength={15} />
            </Field>
          )}
          <Field id="wp-proof" label="Foto bukti (dianjurkan)" hint="Satu foto untuk semua orang yang dibayar sekarang.">
            <Input id="wp-proof" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
          </Field>
          {dateBad && moneyDate && <Alert tone="warn">Tanggal uang tidak boleh sesudah hari ini atau sebelum {week.payDayText}.</Alert>}
          <Button disabled={chosen.length === 0 || !source || dateBad} data-check-required onClick={() => { setError(null); setConfirming(true); }}>Lanjut</Button>
        </Card>
      )}

      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`Bayar uang mingguan ${week.label}`}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setConfirming(false)} disabled={busy}>Kembali</Button>
            <HoldButton loading={busy} disabled={busy} onClick={pay}>Bayar {chosen.length} orang</HoldButton>
          </>
        )}
      >
        <div className="space-y-3 text-sm">
          <ul className="divide-y divide-line">
            {chosen.map((r) => <li key={r.employeeId} className="flex justify-between py-1"><span>{r.name} · {r.days} hari</span><b className="tabular-nums">{rupiah(r.amount)}</b></li>)}
          </ul>
          <p className="font-medium">Jumlah {rupiah(chosenTotal)} dari {source?.name} ({source?.methodLabel}), tanggal {moneyDate ? longDate(moneyDate) : '-'}.</p>
          {!photo && <p><Badge tone="warn">Tanpa foto bukti</Badge></p>}
          <p className="text-ink-muted">Nominal dihitung ulang dari absen saat ditekan. Tiap orang diberi tahu lewat notifikasi. Salah bayar bisa dibatalkan.</p>
          {error && <Alert tone="danger">{error}</Alert>}
        </div>
      </Dialog>

      <Dialog
        open={Boolean(cancelling)}
        onClose={() => setCancelling(null)}
        title={`Batal bayar ${cancelling?.name ?? ''}`}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setCancelling(null)} disabled={busy}>Kembali</Button>
            <HoldButton loading={busy} disabled={busy} data-check-required onClick={cancel}>Batalkan pembayaran</HoldButton>
          </>
        )}
      >
        <div className="space-y-3 text-sm">
          <p>Pembayaran {cancelling?.paid ? rupiah(cancelling.paid.amount) : ''} ditandai Dibatalkan (catatannya tetap ada), dan uang keluarnya tidak dihitung lagi di Keuangan. Orangnya bisa dibayar ulang.</p>
          <Field id="wp-cancel" label="Alasan" hint="Paling sedikit 15 huruf." required><Textarea id="wp-cancel" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} required minLength={15} /></Field>
          {error && <Alert tone="danger">{error}</Alert>}
        </div>
      </Dialog>
    </div>
  );
}
