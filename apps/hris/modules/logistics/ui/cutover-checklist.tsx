'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Textarea } from '@/components/ui/field';
import { Alert, Badge } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { rupiah } from '../rules/rates';

export type CutoverRow = {
  key: string; number: string; kind: 'SALE' | 'TRANSFER'; on: string; origin: string; destination: string; amount: number | null; link: string | null;
};


/**
 * Masa peralihan (spec LT1 §12.4): centang banyak nota sebelum tanggal mulai pakai, lalu pilih "Sudah dikirim di luar
 * sistem" (alasan wajib) atau "Belum dikirim". Tab Selesai sebelum Logistik hanya punya "Belum dikirim".
 */
export function CutoverChecklist({ rows, mode, canDecide }: { rows: CutoverRow[]; mode: 'TO_CHECK' | 'PRE_LIVE'; canDecide: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [ask, setAsk] = useState<'OUTSIDE' | 'WAITING' | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const allPicked = rows.length > 0 && rows.every((r) => picked.has(r.key));

  function toggle(key: string) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }

  function open(next: 'OUTSIDE' | 'WAITING') {
    if (!picked.size) return toast('Centang dulu nota yang mau dipilih.', 'danger');
    setAsk(next);
    setReason('');
    setError(null);
  }

  async function save(event?: FormEvent) {
    event?.preventDefault();
    if (!ask) return;
    setBusy(true);
    setError(null);
    const result = await postJson('/api/logistics', { action: 'check_cutover', keys: [...picked], decision: ask, reason });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan.');
    toast(ask === 'OUTSIDE' ? `${picked.size} nota ditandai sudah dikirim di luar sistem.` : `${picked.size} nota masuk Menunggu dikirim.`, 'ok');
    setAsk(null);
    setPicked(new Set());
    router.refresh();
  }

  if (!rows.length) {
    return <p className="rounded-lg border border-line px-3 py-6 text-center text-sm text-ink-muted">{mode === 'TO_CHECK' ? 'Tidak ada yang perlu dicek.' : 'Tidak ada nota.'}</p>;
  }

  return (
    <div className="space-y-2">
      {canDecide && (
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2">
          <span className="text-sm"><b className="tabular-nums">{picked.size}</b> dicentang</span>
          {mode === 'TO_CHECK' && <Button size="sm" onClick={() => open('OUTSIDE')}>Sudah dikirim di luar sistem</Button>}
          <Button size="sm" variant="secondary" onClick={() => open('WAITING')}>Belum dikirim</Button>
        </div>
      )}
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full text-sm">
          <thead className="bg-surface-muted text-left text-xs text-ink-muted">
            <tr>
              {canDecide && (
                <th className="w-10 px-3 py-2">
                  <input
                    type="checkbox" aria-label="Centang semua" checked={allPicked}
                    onChange={() => setPicked(allPicked ? new Set() : new Set(rows.map((r) => r.key)))}
                  />
                </th>
              )}
              <th className="px-3 py-2">Nomor</th><th className="px-3 py-2">Tanggal</th><th className="px-3 py-2">Dari</th>
              <th className="px-3 py-2">Tujuan</th><th className="px-3 py-2 text-right">Nominal</th><th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-t border-line" onClick={canDecide ? () => toggle(r.key) : undefined}>
                {canDecide && (
                  <td className="px-3 py-2">
                    <input type="checkbox" aria-label={`Centang ${r.number}`} checked={picked.has(r.key)} onChange={() => toggle(r.key)} onClick={(e) => e.stopPropagation()} />
                  </td>
                )}
                <td className="px-3 py-2">
                  <span className="font-medium">{r.number}</span>{' '}
                  <Badge tone={r.kind === 'SALE' ? 'info' : 'ok'}>{r.kind === 'SALE' ? 'Nota' : 'PO Internal'}</Badge>
                </td>
                <td className="px-3 py-2">{r.on}</td>
                <td className="px-3 py-2">{r.origin}</td>
                <td className="px-3 py-2">{r.destination}</td>
                <td className="px-3 py-2 text-right tabular-nums">{r.amount == null ? '—' : rupiah(r.amount)}</td>
                <td className="px-3 py-2">
                  {r.link && <a href={r.link} target="_blank" rel="noreferrer" className="underline" onClick={(e) => e.stopPropagation()}>Lihat di Back Office</a>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Dialog
        open={!!ask} onClose={() => setAsk(null)} dismissible={false}
        title={ask === 'OUTSIDE' ? `Sudah dikirim di luar sistem (${picked.size} nota)` : `Belum dikirim (${picked.size} nota)`}
        footer={(
          <>
            <Button variant="secondary" disabled={busy} onClick={() => setAsk(null)}>Batal</Button>
            <Button type="submit" form="cutover-form" loading={busy}>Simpan</Button>
          </>
        )}
      >
        <form id="cutover-form" onSubmit={save} className="space-y-3">
          {error && <Alert tone="danger">{error}</Alert>}
          {ask === 'OUTSIDE' ? (
            <>
              <p>Nota pindah ke tab <b>Terkirim</b> bertanda &quot;di luar sistem&quot;. Nota kasir dan piutangnya tidak berubah.</p>
              <Field id="cutover-reason" label="Alasan" required>
                <Textarea
                  id="cutover-reason" required minLength={5} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)}
                  placeholder="Contoh: sudah diantar truk sebelum sistem Logistik dipakai"
                />
              </Field>
            </>
          ) : (
            <>
              <p>Nota pindah ke <b>Menunggu dikirim</b> dan bisa dimasukkan ke trip.</p>
              <Field id="cutover-note" label="Catatan (boleh kosong)">
                <Textarea id="cutover-note" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
              </Field>
            </>
          )}
          <p className="text-xs text-ink-muted">Salah pilih? Tekan <b>Kembalikan</b> di baris notanya.</p>
        </form>
      </Dialog>
    </div>
  );
}

/** Kembalikan pilihan masa peralihan (spec LT1 §12.4). */
export function CutoverUndo({ noteId, number }: { noteId: number; number: string }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    const result = await postJson('/api/logistics', { action: 'undo_cutover', noteId });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan.');
    toast(`${number} dikembalikan.`, 'ok');
    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => { setOpen(true); setError(null); }}>Kembalikan</Button>
      <Dialog
        open={open} onClose={() => setOpen(false)} dismissible={false} title={`Kembalikan ${number}`}
        footer={<><Button variant="secondary" disabled={busy} onClick={() => setOpen(false)}>Batal</Button><Button loading={busy} onClick={run}>Kembalikan</Button></>}
      >
        {error && <Alert tone="danger">{error}</Alert>}
        <p>Pilihan masa peralihan dibatalkan; nota kembali ke tab <b>Perlu dicek</b> atau <b>Selesai sebelum Logistik</b>.</p>
      </Dialog>
    </>
  );
}
