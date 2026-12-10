'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Textarea } from '@/components/ui/field';
import { Alert } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { REASON_MIN } from '../rules/trip';

export type RunningNoteOption = { key: string; number: string; on: string; origin: string; destination: string; route: string | null };

/**
 * Tambah surat jalan yang lupa ke trip yang sudah Berangkat (permintaan owner 10 Des 2026).
 * Kantor mencentang nota dari antrean Menunggu dan menulis alasan; awak menerima pesan wajib baca.
 */
export function AddRunningNotes({ tripId, notes, open, onClose }: { tripId: number; notes: RunningNoteOption[]; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes.filter((n) => !q || [n.number, n.destination, n.origin, n.route ?? ''].some((v) => v.toLowerCase().includes(q)));
  }, [notes, query]);

  function close() {
    setQuery(''); setPicked([]); setReason(''); setError(null);
    onClose();
  }

  async function save() {
    if (!picked.length) return setError('Centang minimal satu surat jalan.');
    setBusy(true);
    setError(null);
    const result = await postJson('/api/logistics', { action: 'add_running_notes', tripId, keys: picked, reason });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan.');
    toast('Surat jalan masuk trip. Awak mendapat pesan wajib baca.', 'ok');
    close();
    router.refresh();
  }

  return (
    <Dialog
      open={open} onClose={close} title="Tambah surat jalan ke trip berjalan"
      footer={<><Button variant="secondary" disabled={busy} onClick={close}>Batal</Button><Button loading={busy} data-check-required onClick={save}>Simpan</Button></>}
    >
      <div className="space-y-3">
        {error && <Alert tone="danger">{error}</Alert>}
        <p className="text-sm">Untuk surat jalan yang lupa dimasukkan. Tujuannya langsung muncul di Trip Saya driver, dan awak menerima pesan yang wajib dibaca.</p>
        <input
          value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari nomor, toko, atau cabang"
          className="min-h-9 w-full rounded-lg border border-line bg-surface px-3 text-sm"
        />
        <div data-required data-filled={picked.length ? 'true' : 'false'} data-required-message="Centang minimal satu surat jalan." className="max-h-72 space-y-1 overflow-y-auto rounded-lg border border-line p-2">
          {shown.length === 0 && <p className="text-sm text-ink-muted">Tidak ada surat jalan yang menunggu dikirim.</p>}
          {shown.map((n) => (
            <label key={n.key} className="flex items-start gap-2 text-sm">
              <input
                type="checkbox" className="mt-1" checked={picked.includes(n.key)}
                onChange={() => setPicked((all) => (all.includes(n.key) ? all.filter((k) => k !== n.key) : [...all, n.key]))}
              />
              <span>
                <span className="block font-medium">{n.destination}</span>
                <span className="block text-xs text-ink-muted tabular-nums">{n.number} · dari {n.origin} · {n.on}{n.route ? ` · ${n.route}` : ''}</span>
              </span>
            </label>
          ))}
        </div>
        {picked.length > 0 && <p className="text-sm">{picked.length} surat jalan dipilih.</p>}
        <Field id="add-notes-reason" label={`Alasan (wajib, paling sedikit ${REASON_MIN} huruf)`} required>
          <Textarea id="add-notes-reason" value={reason} onChange={(e) => setReason(e.target.value)} required minLength={REASON_MIN} maxLength={300} placeholder="Contoh: lupa dicentang saat buat trip" />
        </Field>
      </div>
    </Dialog>
  );
}
