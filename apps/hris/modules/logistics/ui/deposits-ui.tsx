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
import type { DepositEntryView, DepositStoreView, DepositUseView, PendingDepositView } from '../server/store-deposits';

const digits = (value: string) => value.replace(/\D/g, '').slice(0, 12);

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

/** Terima Uang › Titipan toko menunggu diperiksa (A1): Cocok atau angka sebenarnya + catatan. */
export function DepositChecks({ rows, canCheck }: { rows: PendingDepositView[]; canCheck: boolean }) {
  const { busy, error, act } = useAct();
  const [actual, setActual] = useState<Record<number, string>>({});
  const [note, setNote] = useState<Record<number, string>>({});
  if (!rows.length) return null;
  return (
    <Card className="space-y-2">
      <h2 className="flex items-center gap-2 font-semibold">Titipan toko menunggu diperiksa ({rows.length}) <NewBadge feature="fitur/titipan-toko" /></h2>
      <p className="text-xs text-ink-muted">Uang lebih bayar / titip saja dari driver. Sesudah diperiksa, catat sebagai <b>Isi Deposit</b> toko itu di kasir (Logistik › Uang Toko › tab Perlu dicatat di kasir). <Link className="underline" href="/logistics/store-deposits">Buka Titipan Toko</Link></p>
      {error && <Alert tone="danger">{error}</Alert>}
      <ul className="space-y-2">
        {rows.map((r) => {
          const value = actual[r.id] ?? String(r.amount);
          const differs = Number(value || 0) !== r.amount;
          return (
            <li key={r.id} data-required-scope className="space-y-2 rounded-lg border border-line p-2 text-sm">
              <div className="flex items-start justify-between gap-2">
                <span><b>{r.store}</b> · dilaporkan <b className="tabular-nums">{rupiah(r.amount)}</b></span>
                {r.tripId && <Link className="text-xs underline" href={`/logistics/trips/${r.tripId}`}>{r.tripNumber}</Link>}
              </div>
              <p className="text-xs text-ink-muted">{r.by} · {r.on} {r.at}</p>
              {!r.ready ? <p className="text-xs text-ink-muted">Menunggu trip Menuju Garasi.</p> : canCheck && (
                <div className="flex flex-wrap items-end gap-2">
                  <Field id={`dep-${r.id}`} label="Uang titipan diterima (Rp)">
                    <Input id={`dep-${r.id}`} inputMode="numeric" value={value} onChange={(e) => setActual({ ...actual, [r.id]: digits(e.target.value) })} className="w-36" />
                  </Field>
                  {differs && (
                    <Field id={`dep-note-${r.id}`} label="Catatan (wajib bila beda)" required>
                      <Input id={`dep-note-${r.id}`} value={note[r.id] ?? ''} onChange={(e) => setNote({ ...note, [r.id]: e.target.value })} maxLength={300} required minLength={5} />
                    </Field>
                  )}
                  <Button size="sm" loading={busy} data-check-required onClick={() => act({ action: 'check_deposit', id: r.id, actual: Number(value || 0), note: note[r.id] ?? null }, `Titipan ${r.store} diperiksa.`)}>
                    {differs ? 'Simpan (tidak cocok)' : 'Cocok'}
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function EntryLine({ e, onVoid }: { e: DepositEntryView; onVoid?: (e: DepositEntryView) => void }) {
  const sign = e.kind === 'IN' ? '+' : '−';
  return (
    <li className={`flex flex-wrap items-start justify-between gap-2 py-1 text-sm ${e.voided ? 'opacity-60 line-through' : ''}`}>
      <span>
        {e.on} · {e.label}{e.trxNumber ? ` ${e.trxNumber}` : ''}{e.tripNumber ? ` (trip ${e.tripNumber})` : ''} · {e.by}
        {e.kind === 'IN' && !e.checked && <Badge tone="warn">Belum diperiksa</Badge>}
        {e.kind === 'IN' && e.checked && e.actual !== e.amount && <span className="block text-xs text-danger-fg">Dilaporkan {rupiah(e.amount)}, diterima {rupiah(e.actual ?? 0)}: {e.checkNote}</span>}
        {e.kind === 'USE' && !e.voided && (e.recorded ? <span className="block text-xs text-ink-muted">Dicatat di kasir: {e.recorded.ref}</span> : <Badge tone="warn">Belum dicatat di kasir</Badge>)}
        {e.kind === 'IN' && e.checked && (e.actual ?? 0) > 0 && (e.recorded ? <span className="block text-xs text-ink-muted">Isi Deposit di kasir: {e.recorded.ref}</span> : <Badge tone="warn">Belum Isi Deposit di kasir</Badge>)}
        {e.note && <span className="block text-xs text-ink-muted">{e.note}</span>}
        {e.voided && <span className="block text-xs">Dibatalkan: {e.voided.reason}</span>}
      </span>
      <span className="flex items-center gap-2">
        <b className="tabular-nums">{sign}{rupiah(e.kind === 'IN' ? e.actual ?? e.amount : e.amount)}</b>
        {onVoid && !e.voided && e.kind !== 'IN' && !e.recorded && <Button size="sm" variant="ghost" onClick={() => onVoid(e)}>Batalkan</Button>}
      </span>
    </li>
  );
}

/** Halaman Logistik › Uang Toko › Titipan Toko: saldo Deposit Pelanggan kasir (baca saja), menunggu diperiksa / dicatat, riwayat. */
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
      <Alert tone="info">Saldo titipan dibaca dari <b>Deposit Pelanggan</b> di kasir (Back Office). Memakai saldo untuk nota atau mengembalikan uang ke toko dilakukan di Back Office, bukan di sini.</Alert>
      {!stores.length && <EmptyState title="Belum ada titipan toko">Titipan tercatat saat driver memilih Lunas + titip atau Titip saja di Terkirim.</EmptyState>}
      {stores.map((s) => (
        <Card key={s.customerId} className="space-y-2">
          <div>
            <h2 className="font-semibold">{s.store}</h2>
            <p className="text-sm">
              Deposit di kasir:{' '}
              {s.kasir.length ? s.kasir.map((k) => <span key={k.branchId} className="mr-2"><b className="tabular-nums">{rupiah(k.balance)}</b> ({k.branch})</span>) : <b>Rp 0</b>}
            </p>
            {s.waitingCheck > 0 && <p className="text-xs text-ink-muted">{rupiah(s.waitingCheck)} menunggu diperiksa di Terima Uang.</p>}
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
      <p className="text-xs text-ink-muted">Uang titipan yang sudah diperiksa di Terima Uang. Catat di Back Office sebagai <b>Isi Deposit</b> toko itu, nominal sama (kasir otomatis melunasi nota terbuka cabang itu dulu, sisanya jadi saldo). Tiap 10 menit sistem memeriksa kasir dan mencentang sendiri bila Isi Deposit bernominal sama ditemukan; bila tidak, isi nomor / keterangan lalu tekan Sudah dicatat.</p>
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
