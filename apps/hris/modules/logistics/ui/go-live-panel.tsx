'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { NewBadge } from '@/components/ui/new-badge';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { Alert } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';

export type GoLiveInfo = { on: string | null; paidLateDays: number; by: string | null; at: string | null; canSet: boolean };

/** Tanggal mulai pakai Surat Jalan (spec LT1 §12.4): Pemilik/GM mengisi atau mengosongkan (jalan keluar). */
export function GoLivePanel({ goLive, today }: { goLive: GoLiveInfo; today: string }) {
  const router = useRouter();
  const toast = useToast();
  const [ask, setAsk] = useState<'SET' | 'CLEAR' | null>(null);
  const [date, setDate] = useState(goLive.on ?? today);
  const [days, setDays] = useState(String(goLive.paidLateDays));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function open(next: 'SET' | 'CLEAR') {
    setAsk(next);
    setDate(goLive.on ?? today);
    setDays(String(goLive.paidLateDays));
    setError(null);
  }

  async function save(event?: FormEvent) {
    event?.preventDefault();
    setBusy(true);
    setError(null);
    const result = await postJson('/api/logistics', {
      action: 'set_go_live', goLiveOn: ask === 'CLEAR' ? null : date, paidLateDays: Number(days),
    });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan.');
    toast(ask === 'CLEAR' ? 'Tanggal mulai pakai dikosongkan. Surat Jalan kembali seperti biasa.' : `Logistik mulai dipakai ${date}.`, 'ok');
    setAsk(null);
    router.refresh();
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm">
        <span>
          <NewBadge feature="fitur/surat-jalan-mulai-pakai" />{' '}
          Tanggal mulai pakai Logistik:{' '}
          {goLive.on ? <b>{goLive.on}</b> : <b>belum diisi</b>}
          {goLive.on
            ? <span className="text-ink-muted"> · nota lunas lebih dari {goLive.paidLateDays} hari belum terkirim diberi tanda{goLive.by ? ` · diatur ${goLive.by}` : ''}</span>
            : <span className="text-ink-muted"> · Surat Jalan berjalan seperti biasa</span>}
        </span>
        {goLive.canSet && (
          <span className="ml-auto flex gap-1">
            <Button size="sm" variant="secondary" onClick={() => open('SET')}>{goLive.on ? 'Ubah tanggal' : 'Atur tanggal'}</Button>
            {goLive.on && <Button size="sm" variant="ghost" onClick={() => open('CLEAR')}>Kosongkan tanggal</Button>}
          </span>
        )}
      </div>
      <Dialog
        open={!!ask} onClose={() => setAsk(null)} dismissible={false}
        title={ask === 'CLEAR' ? 'Kosongkan tanggal mulai pakai' : 'Tanggal mulai pakai Logistik'}
        footer={(
          <>
            <Button variant="secondary" disabled={busy} onClick={() => setAsk(null)}>Batal</Button>
            <Button type="submit" form="go-live-form" loading={busy} variant={ask === 'CLEAR' ? 'danger' : 'primary'}>
              {ask === 'CLEAR' ? 'Kosongkan' : 'Simpan'}
            </Button>
          </>
        )}
      >
        <form id="go-live-form" onSubmit={save} className="space-y-3">
          {error && <Alert tone="danger">{error}</Alert>}
          {ask === 'CLEAR' ? (
            <p>
              Surat Jalan kembali seperti sebelum ada tanggal mulai: tab <b>Perlu dicek</b> dan <b>Selesai sebelum Logistik</b> hilang, semua nota
              lama kembali ke Menunggu dikirim. Nota yang sudah dicentang tetap pada pilihannya. Kasir tidak terpengaruh.
            </p>
          ) : (
            <>
              <p className="text-sm text-ink-muted">
                Nota truk <b>sebelum</b> tanggal ini: yang sudah dibayar atau dicicil masuk <b>Selesai sebelum Logistik</b>; yang belum dibayar dan PO
                Internal yang masih di jalan masuk <b>Perlu dicek</b>. Nota <b>sejak</b> tanggal ini hanya selesai lewat trip; pembayaran tidak menutupnya.
              </p>
              <Field id="go-live-date" label="Mulai pakai tanggal" required>
                <Input id="go-live-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
              </Field>
              <Field id="go-live-days" label='Tanda "Lunas, belum dikirim?" sesudah (hari)' required>
                <Input id="go-live-days" type="number" min={1} max={30} required value={days} onChange={(e) => setDays(e.target.value)} />
              </Field>
            </>
          )}
        </form>
      </Dialog>
    </>
  );
}
