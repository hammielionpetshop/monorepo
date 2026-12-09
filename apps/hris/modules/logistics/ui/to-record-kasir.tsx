'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Textarea } from '@/components/ui/field';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert, Badge, Card } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { rupiah } from '../rules/rates';
import type { DroppedToRecordRow, MoneyToRecordRow } from '../server/to-record-kasir';

const SOURCE_LABEL = { TRUCK: 'Truk', SELF: 'Antar sendiri' } as const;

/**
 * Perlu dicatat di kasir (Tahap 3b): uang toko yang belum masuk Pelunasan Piutang kasir, dan Batal kirim yang notanya
 * masih berlaku di kasir. Keduanya hilang sendiri sesudah kasir mencatat; Batal kirim punya jalan keluar beralasan.
 */
export function KasirFollowups({ money, dropped }: { money: MoneyToRecordRow[]; dropped: DroppedToRecordRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const [keeping, setKeeping] = useState<DroppedToRecordRow | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function keep() {
    if (!keeping) return;
    setBusy(true);
    setError(null);
    const result = await postJson('/api/logistics', { action: 'keep_dropped_note', source: keeping.source, refId: keeping.refId, reason });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan.');
    toast(`${keeping.number} ditandai tidak perlu dibatalkan.`, 'ok');
    setKeeping(null);
    router.refresh();
  }

  if (!money.length && !dropped.length) return null;
  return (
    <div className="space-y-4">
      {money.length > 0 && (
        <Card className="space-y-2">
          <h2 className="flex items-center gap-2 font-semibold">Uang toko belum masuk kasir ({money.length}) <NewBadge feature="fitur/kasir-followups" /></h2>
          <p className="text-xs text-ink-muted">
            Uang dari driver / antar sendiri yang sudah diperiksa di Terima Uang, tetapi Pelunasan Piutang nota itu di kasir belum penuh.
            Catat di Back Office › Pelunasan Piutang. Baris hilang sendiri (paling lama 10 menit) sesudah pelunasannya masuk.
          </p>
          <ul className="space-y-2">
            {money.map((m) => (
              <li key={m.key} className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-line p-2 text-sm">
                <span>
                  <b>{m.store}</b> · {m.number} · {SOURCE_LABEL[m.source]}
                  <span className="block text-xs text-ink-muted">
                    Diperiksa {m.checkedOn} · harus masuk {rupiah(m.expected)}{m.paid > 0 ? `, baru ${rupiah(m.paid)}` : ''}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <Badge tone={m.status === 'PARTLY' ? 'warn' : 'info'}>{m.label}</Badge>
                  {m.red && <Badge tone="danger">Lewat {m.days} hari</Badge>}
                  <Link className="text-xs underline" href={m.href}>Terima Uang</Link>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {dropped.length > 0 && (
        <Card className="space-y-2">
          <h2 className="flex items-center gap-2 font-semibold">Batal kirim: batalkan nota di kasir ({dropped.length}) <NewBadge feature="fitur/kasir-followups" /></h2>
          <p className="text-xs text-ink-muted">
            Kiriman ini diputuskan Batal kirim, tetapi notanya masih berlaku di kasir. Batalkan nota di Back Office; baris hilang sendiri
            sesudah nota dibatalkan. Bila nota memang tetap berlaku (mis. toko ambil sendiri), tekan Tidak perlu dibatalkan dan tulis alasannya.
          </p>
          <ul className="space-y-2">
            {dropped.map((d) => (
              <li key={d.key} className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-line p-2 text-sm">
                <span>
                  <b>{d.number}</b> · {d.store} · {d.branch} · {SOURCE_LABEL[d.source]}
                  <span className="block text-xs text-ink-muted">Batal kirim {d.droppedOn}{d.reason ? `: ${d.reason}` : ''}</span>
                  {d.pendingVoid && <span className="block text-xs text-warn-fg">Pembatalan nota menunggu persetujuan di kasir.</span>}
                </span>
                <span className="flex items-center gap-2">
                  {d.red && <Badge tone="danger">Lewat {d.days} hari</Badge>}
                  <Link className="text-xs underline" href={d.href}>Lihat</Link>
                  <Button size="sm" variant="secondary" onClick={() => { setKeeping(d); setReason(''); setError(null); }}>Tidak perlu dibatalkan</Button>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Dialog
        open={!!keeping} onClose={() => setKeeping(null)} title={`Nota ${keeping?.number ?? ''} tidak perlu dibatalkan`}
        footer={<><Button variant="secondary" disabled={busy} onClick={() => setKeeping(null)}>Batal</Button><Button loading={busy} data-check-required onClick={keep}>Simpan</Button></>}
      >
        <div className="space-y-3" data-required-scope>
          {error && <Alert tone="danger">{error}</Alert>}
          <p className="text-sm">Nota tetap berlaku di kasir dan hilang dari daftar ini. Tercatat atas nama Anda dan tidak bisa diubah.</p>
          <Field id="keep-reason" label="Alasan (wajib, paling sedikit 5 huruf)" required>
            <Textarea id="keep-reason" required minLength={5} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Mis. toko ambil sendiri ke cabang" />
          </Field>
        </div>
      </Dialog>
    </div>
  );
}
