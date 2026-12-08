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
import { addDays, longDate, rupiah } from '../rules/salary';
import type { SettlementOutcome, settlementScreen } from '../server/settlement';

type Data = NonNullable<Awaited<ReturnType<typeof settlementScreen>>>;
type Row = Data['rows'][number];
type Paid = Row['settlements'][number];

/**
 * Pelunasan Gaji (penggajian tahap 2, owner 7–8 Des 2026): pilih "sampai tanggal", centang orang, tempat uang,
 * tanggal uang, foto bukti → tahan untuk Bayar. Nominal dihitung sistem; tercatat di app Keuangan.
 */
export function SettlementScreen({ upTo, today, problem, range, monthlyPayText, rows, sources, totals }: Data) {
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
  const [outcomes, setOutcomes] = useState<SettlementOutcome[] | null>(null);
  const [cancelling, setCancelling] = useState<{ row: Row; paid: Paid } | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const chosen = payable.filter((r) => picked.includes(r.employeeId));
  const chosenTotal = chosen.reduce((s, r) => s + r.amount, 0);
  const source = sources.find((s) => String(s.id) === sourceId);
  const firstMoneyDay = addDays(upTo, 1);
  const back7 = daysBetween(moneyDate || today, today) > MONEY_DATE_FREE_DAYS;
  const dateBad = !moneyDate || moneyDate > today || moneyDate < firstMoneyDay;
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
      kind: 'settle_pay', upTo, employeeIds: chosen.map((r) => r.employeeId), sourceId: Number(sourceId), moneyDate,
      dateReason: back7 ? dateReason.trim() : null, proofFileId,
    });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal membayar.');
    const list = (result.data?.outcomes ?? []) as SettlementOutcome[];
    const paid = list.filter((o) => o.result === 'PAID').length;
    setConfirming(false);
    setOutcomes(list);
    setPicked([]);
    toast(`${paid} orang dibayar${list.length > paid ? `, ${list.length - paid} gagal` : ''}.`, paid ? 'ok' : 'danger');
    router.refresh();
  }

  async function cancel() {
    if (!cancelling) return;
    setBusy(true);
    setError(null);
    const result = await postJson('/api/payroll', { kind: 'settle_cancel', id: cancelling.paid.id, reason: cancelReason.trim() });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal membatalkan.');
    toast(String(result.data?.effect ?? 'Pelunasan dibatalkan.'), 'ok');
    setCancelling(null);
    setCancelReason('');
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-end gap-3 text-sm">
        <Field id="st-upto" label="Gaji dibayar sampai tanggal">
          <Input id="st-upto" type="date" value={upTo} max={addDays(today, -1)} onChange={(e) => e.target.value && router.push(`/payroll/settle?sampai=${e.target.value}`)} />
        </Field>
        <div className="space-y-1">
          <p><b>Kerja {range.label}</b> ({range.days} dari {range.periodDays} hari, gaji {range.periodName}) <NewBadge feature="/payroll/settle" /></p>
          <p className="text-ink-muted">Bisa dibayar sekarang {rupiah(totals.payable)} · sisa gaji {range.periodName} dibayar tanggal {monthlyPayText}</p>
        </div>
      </Card>

      {problem && <Alert tone="warn">{problem}</Alert>}

      {outcomes && outcomes.some((o) => o.result !== 'PAID') && (
        <Alert tone="warn" title="Ada yang gagal dibayar">
          <ul className="mt-1 space-y-1">{outcomes.filter((o) => o.result !== 'PAID').map((o) => <li key={o.employeeId}>{o.name}: {o.text}</li>)}</ul>
        </Alert>
      )}

      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="bg-canvas text-left text-ink-muted">
            <tr>
              <th className="w-10 p-2" aria-label="Pilih" />
              <th className="p-2">Nama</th>
              <th className="p-2">Status · lama bekerja</th>
              <th className="p-2 text-right">Pendapatan s.d. tanggal</th>
              <th className="p-2 text-right">Sudah diterima</th>
              <th className="p-2 text-right">Potongan</th>
              <th className="p-2 text-right">Dibayar sekarang</th>
              <th className="p-2">Keterangan</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.employeeId} className="border-t border-line align-top">
                <td className="p-2">
                  {row.canPay && <input type="checkbox" aria-label={`Pilih ${row.name}`} checked={picked.includes(row.employeeId)} onChange={() => toggle(row.employeeId)} />}
                </td>
                <td className="p-2">
                  <div className="font-medium">{row.name}</div>
                  <div className="text-xs text-ink-muted">{row.positionName} · {row.branchName}</div>
                  {row.lines.length > 0 && (
                    <details className="mt-1 text-xs">
                      <summary className="cursor-pointer text-brand-700">Rincian</summary>
                      <ul className="mt-1 space-y-0.5">
                        {row.lines.map((l, i) => (
                          <li key={i} className="flex justify-between gap-3">
                            <span>{l.label}</span>
                            <span className="tabular-nums">{l.section === 'INCOME' ? '' : '− '}{rupiah(l.amount)}</span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </td>
                <td className="p-2">
                  <Badge tone={row.workStatus === 'Training' ? 'warn' : 'info'}>{row.workStatus}</Badge>
                  <div className="text-xs text-ink-muted">{row.tenure} (mulai {row.joinedOn})</div>
                </td>
                <td className="p-2 text-right tabular-nums">{rupiah(row.income)}</td>
                <td className="p-2 text-right tabular-nums">{row.alreadyPaid ? `− ${rupiah(row.alreadyPaid)}` : '-'}</td>
                <td className="p-2 text-right tabular-nums">{row.deducted ? `− ${rupiah(row.deducted)}` : '-'}</td>
                <td className="p-2 text-right tabular-nums"><b>{row.blocked ? '-' : rupiah(row.amount)}</b></td>
                <td className="p-2">
                  {row.blocked ? <span className="text-ink-muted">{row.blocked}</span>
                    : row.payNote ? <span className="text-ink-muted">{row.payNote}</span>
                      : <Badge tone="warn">Belum dibayar</Badge>}
                  {row.settlements.map((s) => (
                    <div key={s.id} className="mt-1 space-y-0.5 text-xs">
                      {s.cancelled
                        ? <div className="text-ink-muted">Dibatalkan {s.cancelled.at} oleh {s.cancelled.by}: {s.cancelled.reason} ({rupiah(s.amount)}, sampai {s.upTo})</div>
                        : (
                          <div>
                            <Badge tone="ok">Dibayar</Badge> sampai {s.upTo}: <b>{rupiah(s.amount)}</b> · {s.moneyDate} · {s.method} dari {s.place} · oleh {s.by}
                          </div>
                        )}
                      <div className="flex gap-2">
                        <Link className="text-brand-700 hover:underline" href={`/payroll/settle/slip?id=${s.id}`}>Lihat slip</Link>
                        {s.canCancel && <button type="button" className="text-danger-fg hover:underline" onClick={() => { setError(null); setCancelling({ row, paid: s }); }}>Batal bayar</button>}
                      </div>
                    </div>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && <Alert tone="warn">Belum ada orang bergaji bulanan di periode ini.</Alert>}

      {payable.length > 0 && (
        <Card className="max-w-2xl space-y-3 text-sm">
          <p className="font-medium">Bayar {chosen.length} orang · {rupiah(chosenTotal)}</p>
          {!sources.length && <Alert tone="warn">Belum ada Tempat Uang aktif yang bisa dipakai membayar.</Alert>}
          <Field id="st-source" label="Dibayar dari (tempat uang)">
            <Select id="st-source" value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
              {sources.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.methodLabel})</option>)}
            </Select>
          </Field>
          <Field id="st-date" label="Tanggal uang" hint={`Hari uangnya keluar. Tidak sebelum ${longDate(firstMoneyDay)}; mundur lebih dari ${MONEY_DATE_FREE_DAYS} hari tulis alasan.`} required>
            <Input id="st-date" type="date" value={moneyDate} max={today} min={firstMoneyDay} onChange={(e) => setMoneyDate(e.target.value)} required />
          </Field>
          {back7 && (
            <Field id="st-reason" label="Alasan tanggal mundur" hint="Paling sedikit 15 huruf." required>
              <Textarea id="st-reason" value={dateReason} onChange={(e) => setDateReason(e.target.value)} required minLength={15} />
            </Field>
          )}
          <Field id="st-proof" label="Foto bukti (dianjurkan)" hint="Satu foto untuk semua orang yang dibayar sekarang.">
            <Input id="st-proof" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
          </Field>
          {dateBad && moneyDate && <Alert tone="warn">Tanggal uang tidak boleh sesudah hari ini atau sebelum {longDate(firstMoneyDay)}.</Alert>}
          <Button disabled={chosen.length === 0 || !source || dateBad} data-check-required onClick={() => { setError(null); setConfirming(true); }}>Lanjut</Button>
        </Card>
      )}

      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`Bayar gaji ${range.label}`}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setConfirming(false)} disabled={busy}>Kembali</Button>
            <HoldButton loading={busy} disabled={busy} onClick={pay}>Bayar {chosen.length} orang</HoldButton>
          </>
        )}
      >
        <div className="space-y-3 text-sm">
          <ul className="divide-y divide-line">
            {chosen.map((r) => <li key={r.employeeId} className="flex justify-between py-1"><span>{r.name}</span><b className="tabular-nums">{rupiah(r.amount)}</b></li>)}
          </ul>
          <p className="font-medium">Jumlah {rupiah(chosenTotal)} dari {source?.name} ({source?.methodLabel}), tanggal {moneyDate ? longDate(moneyDate) : '-'}.</p>
          {!photo && <p><Badge tone="warn">Tanpa foto bukti</Badge></p>}
          <p className="text-ink-muted">Nominal dihitung ulang saat ditekan. Tiap orang diberi tahu lewat notifikasi. Hari kerja sampai {longDate(upTo)} tidak dibayar lagi lewat Uang Mingguan, dan gaji bulanan tanggal {monthlyPayText} dikurangi jumlah ini. Salah bayar bisa dibatalkan.</p>
          {error && <Alert tone="danger">{error}</Alert>}
        </div>
      </Dialog>

      <Dialog
        open={Boolean(cancelling)}
        onClose={() => setCancelling(null)}
        title={`Batal bayar ${cancelling?.row.name ?? ''}`}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setCancelling(null)} disabled={busy}>Kembali</Button>
            <HoldButton loading={busy} disabled={busy} data-check-required onClick={cancel}>Batalkan pembayaran</HoldButton>
          </>
        )}
      >
        <div className="space-y-3 text-sm">
          <p>Pelunasan {cancelling ? rupiah(cancelling.paid.amount) : ''} ditandai Dibatalkan (catatannya tetap ada), dan uang keluarnya tidak dihitung lagi di Keuangan. Orangnya bisa dibayar ulang.</p>
          <Field id="st-cancel" label="Alasan" hint="Paling sedikit 15 huruf." required><Textarea id="st-cancel" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} required minLength={15} /></Field>
          {error && <Alert tone="danger">{error}</Alert>}
        </div>
      </Dialog>
    </div>
  );
}
