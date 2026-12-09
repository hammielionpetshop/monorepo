'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Textarea } from '@/components/ui/field';
import { HoldButton } from '@/components/ui/hold-button';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert, Badge, Card } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { MESSAGE_MAX, MESSAGE_MIN, UNREAD_WARN_MINUTES } from '../rules/trip-messages';
import type { ThreadMessage, UnreadMessage } from '../server/trip-messages';

const POLL_MS = 30_000;

/**
 * Jendela penuh pesan kantor di Trip Saya (Perbaikan Logistik Tahap 5): menutupi seluruh layar sampai awak menahan
 * "Sudah saya baca". Pesan baru ditanyakan tiap 30 detik dan saat HP dibuka lagi. Langkah yang sedang diisi tidak hilang
 * (jendela ini di atasnya), dan server juga menolak langkah trip selama pesan belum dibaca.
 */
export function MessageGate({ initial }: { initial: UnreadMessage[] }) {
  const router = useRouter();
  const toast = useToast();
  const [messages, setMessages] = useState(initial);
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setMessages(initial), [initial]);

  const check = useCallback(async () => {
    try {
      const res = await fetch('/api/logistics/messages', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { messages?: UnreadMessage[] };
      if (data.messages) setMessages(data.messages);
    } catch {
      // Sinyal putus: coba lagi pada putaran berikutnya.
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(check, POLL_MS);
    const onShow = () => { if (document.visibilityState === 'visible') void check(); };
    document.addEventListener('visibilitychange', onShow);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onShow); };
  }, [check]);

  if (!messages.length) return null;

  async function done() {
    setBusy(true);
    setError(null);
    const text = reply.trim();
    if (text && text.length < MESSAGE_MIN) {
      setBusy(false);
      return setError(`Balasan paling sedikit ${MESSAGE_MIN} huruf, atau kosongkan.`);
    }
    const read = await postJson('/api/logistics', { action: 'read_messages', ids: messages.map((m) => m.id) });
    if (!read.ok) {
      setBusy(false);
      return setError(`${read.error ?? 'Gagal menyimpan.'} Tekan lagi. Bila tetap gagal, telepon kantor.`);
    }
    if (text) {
      const sent = await postJson('/api/logistics', { action: 'send_message', tripId: messages[messages.length - 1].tripId, body: text });
      if (!sent.ok) toast(`Pesan sudah dibaca, tapi balasan gagal terkirim: ${sent.error ?? ''} Kirim lagi dari kotak Pesan di kartu trip.`, 'danger');
    }
    setBusy(false);
    setMessages([]);
    setReply('');
    toast('Pesan sudah dibaca. Silakan lanjutkan.', 'ok');
    router.refresh();
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="trip-message-title" className="fixed inset-0 z-50 overflow-y-auto bg-surface p-4">
      <div className="mx-auto max-w-md space-y-3">
        <h2 id="trip-message-title" className="text-xl font-bold">Pesan dari kantor <NewBadge feature="fitur/pesan-trip" /></h2>
        <p className="text-sm text-ink-muted">Baca sampai habis. Langkah trip terbuka lagi sesudah Anda menekan Sudah saya baca.</p>
        {messages.map((m) => (
          <Card key={m.id} className="space-y-1 border-2 border-brand-500">
            <p className="text-sm text-ink-muted">Trip {m.tripNumber} · {m.from} · {m.at}</p>
            <p className="whitespace-pre-wrap text-lg font-medium leading-snug">{m.body}</p>
          </Card>
        ))}
        {error && <Alert tone="danger">{error}</Alert>}
        <Field id="trip-message-reply" label="Mau membalas? (boleh kosong)">
          <Textarea id="trip-message-reply" value={reply} onChange={(e) => setReply(e.target.value)} maxLength={MESSAGE_MAX} rows={2} />
        </Field>
        <HoldButton key={messages.map((m) => m.id).join('-')} block className="min-h-14 text-lg" loading={busy} onClick={done}>
          Sudah saya baca
        </HoldButton>
      </div>
    </div>
  );
}

/**
 * Percakapan satu trip: awak (kartu trip di Trip Saya) dan kantor (Rincian trip). Kantor melihat jam baca tiap awak dan tanda
 * merah bila pesan belum dibaca lebih dari batas menit.
 */
export function TripThread({ tripId, messages, canSend, office }: { tripId: number; messages: ThreadMessage[]; canSend: boolean; office: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(office);

  async function send(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = await postJson('/api/logistics', { action: 'send_message', tripId, body });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal mengirim.');
    setBody('');
    toast(office ? 'Pesan terkirim. Awak wajib membacanya sebelum lanjut.' : 'Pesan terkirim ke kantor.', 'ok');
    router.refresh();
  }

  if (!messages.length && !canSend) return null;
  const late = messages.filter((m) => m.late).length;
  const replies = messages.filter((m) => m.unseen).length;

  if (!office && !open) {
    return (
      <Button variant="secondary" block className="min-h-11" onClick={() => setOpen(true)}>
        {messages.length ? `Pesan (${messages.length})` : 'Kirim pesan ke kantor'}
      </Button>
    );
  }

  return (
    <div className="space-y-2">
      <h3 className="flex items-center gap-2 font-semibold">
        {office ? 'Pesan ke awak' : 'Pesan dengan kantor'} <NewBadge feature="fitur/pesan-trip" />
        {late > 0 && <Badge tone="danger">{late} belum dibaca &gt; {UNREAD_WARN_MINUTES} menit</Badge>}
        {office && replies > 0 && <Badge tone="warn">{replies} balasan baru</Badge>}
      </h3>
      {!messages.length && <p className="text-sm text-ink-muted">Belum ada pesan.</p>}
      <ul className="space-y-2">
        {messages.map((m) => (
          <li key={m.id} className={`rounded-lg border p-2 text-sm ${m.direction === 'OFFICE' ? 'border-brand-200 bg-brand-50' : 'border-line'} ${m.late ? 'border-danger-fg' : ''}`}>
            <p className="text-xs text-ink-muted">
              {m.direction === 'OFFICE' ? 'Kantor' : 'Awak'} · {m.from} · {m.at}
              {m.unseen && office && <span className="ml-1"><Badge tone="warn">baru</Badge></span>}
            </p>
            <p className="whitespace-pre-wrap">{m.body}</p>
            {m.direction === 'OFFICE' && m.reads.length > 0 && (
              <p className="mt-1 text-xs">
                {m.reads.map((r) => (r.at ? `${r.name} dibaca ${r.at}` : `${r.name} belum dibaca`)).join(' · ')}
              </p>
            )}
          </li>
        ))}
      </ul>
      {canSend ? (
        <form onSubmit={send} className="space-y-2">
          {error && <Alert tone="danger">{error}</Alert>}
          <Field id={`trip-message-${tripId}`} label={office ? 'Tulis pesan untuk awak' : 'Tulis pesan untuk kantor'} required
            hint={office ? 'Awak tidak bisa lanjut langkah trip sebelum menahan Sudah saya baca.' : undefined}>
            <Textarea id={`trip-message-${tripId}`} value={body} onChange={(e) => setBody(e.target.value)} required minLength={MESSAGE_MIN} maxLength={MESSAGE_MAX} rows={2} />
          </Field>
          <Button type="submit" block={!office} className={office ? '' : 'min-h-11'} loading={busy}>Kirim pesan</Button>
        </form>
      ) : office && <p className="text-xs text-ink-muted">Pesan hanya bisa dikirim selama trip Siap Kirim atau Berjalan, oleh Kepala Gudang / Pemilik / GM.</p>}
    </div>
  );
}
