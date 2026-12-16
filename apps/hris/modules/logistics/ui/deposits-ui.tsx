'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Textarea } from '@/components/ui/field';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert, Badge, Card, EmptyState } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { rupiah } from '../rules/rates';
import type { DepositEntryView, DepositStoreView, DepositUseView } from '../server/store-deposits';

function useAct() {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function act(body: Record<string, unknown>, done: string): Promise<boolean> {
    setBusy(true);
    setError(null);
    const result = await postJson('/api/logistics', body);
    setBusy(false);
    if (!result.ok) {
      setError(result.error ?? 'Gagal menyimpan.');
      return false;
    }
    toast(done, 'ok');
    router.refresh();
    return true;
  }
  return { busy, error, act };
}

function EntryLine({ e, onVoid }: { e: DepositEntryView; onVoid?: (e: DepositEntryView) => void }) {
  const sign = e.kind === 'IN' ? '+' : '−';
  return (
    <li className={`flex flex-wrap items-start justify-between gap-2 py-1 text-sm ${e.voided ? 'opacity-60 line-through' : ''}`}>
      <span>
        {e.on} · {e.label}{e.trxNumber ? ` ${e.trxNumber}` : ''}{e.tripNumber ? ` (trip ${e.tripNumber})` : ''} · {e.by}
        {e.kind === 'IN' && !e.checked && !e.received && !e.closed && <Badge tone="warn">Belum diterima Finance</Badge>}
        {e.received && <span className="block text-xs text-ink-muted">Diterima Finance di Back Office: {e.received.number}</span>}
        {e.received && e.received.expected !== e.amount && <span className="block text-xs text-ink-muted">Dicatat driver {rupiah(e.amount)}, menurut Finance {rupiah(e.received.expected)}</span>}
        {e.received && e.received.actual < e.received.expected && <span className="block text-xs text-danger-fg">Kurang serah {rupiah(e.received.expected - e.received.actual)}</span>}
        {e.closed && <span className="block text-xs text-danger-fg">Ditutup Finance: titipan salah catat</span>}
        {e.kind === 'IN' && e.checked && e.actual !== e.amount && <span className="block text-xs text-danger-fg">Dilaporkan {rupiah(e.amount)}, diterima {rupiah(e.actual ?? 0)}: {e.checkNote}</span>}
        {e.kind === 'USE' && !e.voided && (e.recorded ? <span className="block text-xs text-ink-muted">Dicatat di kasir: {e.recorded.ref}</span> : <Badge tone="warn">Belum dicatat di kasir</Badge>)}
        {e.kind === 'IN' && e.checked && (e.actual ?? 0) > 0 && (e.recorded ? <span className="block text-xs text-ink-muted">Isi Deposit di kasir: {e.recorded.ref}</span> : <Badge tone="warn">Belum Isi Deposit di kasir</Badge>)}
        {e.note && <span className="block text-xs text-ink-muted">{e.note}</span>}
        {e.voided && <span className="block text-xs">Dibatalkan: {e.voided.reason}</span>}
      </span>
      <span className="flex items-center gap-2">
        <b className="tabular-nums">{sign}{rupiah(e.kind === 'IN' ? e.received?.actual ?? e.actual ?? e.amount : e.amount)}</b>
        {onVoid && !e.voided && e.kind !== 'IN' && !e.recorded && <Button size="sm" variant="ghost" onClick={() => onVoid(e)}>Batalkan</Button>}
      </span>
    </li>
  );
}

/** Halaman Logistik › Uang Toko › Titipan Toko: saldo Deposit Pelanggan kasir (baca saja), menunggu diterima Finance, riwayat. */
export function DepositsScreen({ stores, canAct }: { stores: DepositStoreView[]; canAct: boolean }) {
  const { busy, error, act } = useAct();
  const [voiding, setVoiding] = useState<DepositEntryView | null>(null);
  const [reason, setReason] = useState('');

  async function save() {
    if (voiding && await act({ action: 'void_deposit', id: voiding.id, reason }, 'Dibatalkan.')) setVoiding(null);
  }

  return (
    <div className="space-y-4">
      {error && !voiding && <Alert tone="danger">{error}</Alert>}
      <Alert tone="info">Uang titipan diterima Finance di <b>Back Office › Shift › Setoran › tab Uang Driver</b>: dipakai membayar nota lama toko itu, sisanya menjadi <b>Deposit Pelanggan</b>. Halaman ini hanya untuk melihat. <NewBadge feature="fitur/titip-bayar-nota-lama" /></Alert>
      {!stores.length && <EmptyState title="Belum ada titipan toko">Titipan tercatat saat driver menjawab Ada titipan di Terkirim.</EmptyState>}
      {stores.map((s) => (
        <Card key={s.customerId} className="space-y-2">
          <div>
            <h2 className="font-semibold">{s.store}</h2>
            <p className="text-sm">
              Deposit di kasir:{' '}
              {s.kasir.length ? s.kasir.map((k) => <span key={k.branchId} className="mr-2"><b className="tabular-nums">{rupiah(k.balance)}</b> ({k.branch})</span>) : <b>Rp 0</b>}
            </p>
            {s.waitingCheck > 0 && <p className="text-xs text-ink-muted">{rupiah(s.waitingCheck)} menunggu diterima Finance di Back Office.</p>}
            {s.waitingRecord > 0 && <p className="text-xs text-warn-fg">{rupiah(s.waitingRecord)} sudah diperiksa, belum Isi Deposit di kasir (<Link className="underline" href="/logistics/cashier-entries">Perlu dicatat di kasir</Link>).</p>}
          </div>
          <ul className="divide-y divide-line">{s.entries.map((e) => <EntryLine key={e.id} e={e} onVoid={canAct ? (entry) => { setVoiding(entry); setReason(''); } : undefined} />)}</ul>
        </Card>
      ))}
      <Dialog
        open={!!voiding} onClose={() => setVoiding(null)} title="Batalkan"
        footer={<><Button variant="secondary" disabled={busy} onClick={() => setVoiding(null)}>Batal</Button><Button loading={busy} data-check-required onClick={save}>Simpan</Button></>}
      >
        <div className="space-y-3" data-required-scope>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field id="dep-reason" label="Alasan (wajib, paling sedikit 5 huruf)" required>
            <Textarea id="dep-reason" required minLength={5} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
          </Field>
        </div>
      </Dialog>
    </div>
  );
}

/** Perlu dicatat di kasir › Titipan toko: Isi Deposit di kasir (Tahap 3b) dan pemakaian lama → Pelunasan Piutang. */
export function DepositsToRecord({ waiting, done }: { waiting: DepositUseView[]; done: DepositUseView[] }) {
  const { busy, error, act } = useAct();
  const [ref, setRef] = useState<Record<number, string>>({});
  if (!waiting.length && !done.length) return null;
  return (
    <Card className="space-y-2">
      <h2 className="flex items-center gap-2 font-semibold">Titipan toko: Isi Deposit di kasir ({waiting.length}) <NewBadge feature="fitur/titipan-isi-deposit" /></h2>
      <p className="text-xs text-ink-muted">Titipan lama yang sudah diperiksa sebelum 16 Des 2026. Titipan baru diterima di Back Office › Setoran › Uang Driver dan tidak perlu dicatat lagi. Catat di Back Office sebagai <b>Isi Deposit</b> toko itu, nominal sama (kasir otomatis melunasi nota terbuka cabang itu dulu, sisanya jadi saldo). Tiap 10 menit sistem memeriksa kasir dan mencentang sendiri bila Isi Deposit bernominal sama ditemukan; bila tidak, isi nomor / keterangan lalu tekan Sudah dicatat.</p>
      {error && <Alert tone="danger">{error}</Alert>}
      <ul className="space-y-2">
        {waiting.map((w) => (
          <li key={w.id} className="flex flex-wrap items-end justify-between gap-2 rounded-lg border border-line p-2 text-sm">
            <span>
              <b>{w.store}</b> · {w.kind === 'IN' ? <>Isi Deposit{w.tripNumber ? ` (trip ${w.tripNumber})` : ''}</> : <>Pelunasan {w.trxNumber} (pakai titipan lama)</>} · <b className="tabular-nums">{rupiah(w.kind === 'IN' ? w.actual ?? w.amount : w.amount)}</b>
              <span className="block text-xs text-ink-muted">{w.on} · {w.by}</span>{w.hint && <span className="block text-xs text-warn-fg">{w.hint}</span>}
            </span>
            <span className="flex items-end gap-2" data-required-scope>
              <Input aria-label="Nomor / keterangan" required minLength={3} placeholder="No. pelunasan / keterangan" value={ref[w.id] ?? ''} onChange={(e) => setRef({ ...ref, [w.id]: e.target.value })} maxLength={100} className="w-48" />
              <Button size="sm" loading={busy} data-check-required onClick={() => act({ action: 'record_deposit', id: w.id, ref: ref[w.id] }, 'Tercatat di kasir.')}>Sudah dicatat</Button>
            </span>
          </li>
        ))}
      </ul>
      {done.length > 0 && (
        <details>
          <summary className="cursor-pointer text-xs text-ink-muted">30 terakhir yang sudah dicatat</summary>
          <ul className="mt-1 space-y-1 text-xs">{done.map((d) => <li key={d.id}>{d.recorded?.on} · {d.store} · {d.kind === 'IN' ? 'Isi Deposit' : d.trxNumber} · {rupiah(d.kind === 'IN' ? d.actual ?? d.amount : d.amount)} · {d.recorded?.ref}{d.recorded?.auto ? ' (dicentang otomatis)' : ''}</li>)}</ul>
        </details>
      )}
    </Card>
  );
}
