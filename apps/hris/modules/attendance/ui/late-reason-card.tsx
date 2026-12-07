'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Field, Textarea } from '@/components/ui/field';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert, Card } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';

type LateToday = { date: string; minutes: number; status: 'OPEN' | 'WAITING' | 'APPROVED' | 'REJECTED'; rejection: string | null };

export const LATE_PROOF_HINT = 'Kalau Anda punya foto bukti, misalnya ban bocor, jalan macet, atau kendala lain, lampirkan di sini. Boleh dari galeri. Tidak wajib.';

const skipKey = (date: string) => `hris:telat-tanpa-alasan:${date}`;

/**
 * Kotak "Kenapa telat?" di layar Absen (owner 3 Des 2026): alasan telat dijelaskan hari itu juga dan langsung masuk
 * Perlu Dijelaskan Tim. Tidak menghalangi absen; "Tidak ada alasan" hanya menyembunyikan kotak di perangkat ini untuk hari ini,
 * menjelaskan tetap bisa lewat menu Perlu Dijelaskan sampai batasnya.
 */
export function LateReasonCard({ late }: { late: LateToday }) {
  const router = useRouter();
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [skipped, setSkipped] = useState(true);

  useEffect(() => {
    setSkipped(window.localStorage.getItem(skipKey(late.date)) === '1');
  }, [late.date]);

  if (late.status === 'WAITING') {
    return <Alert tone="info">Alasan telat {late.minutes} menit hari ini sudah terkirim. Menunggu keputusan atasan.</Alert>;
  }
  if (late.status === 'APPROVED') {
    return <Alert tone="ok">Alasan telat {late.minutes} menit hari ini disetujui. Potongan telatnya ditiadakan.</Alert>;
  }
  if (skipped && late.status === 'OPEN') return null;

  async function send() {
    if (reason.trim().length < 5) return setError('Tulis alasannya.');
    setBusy(true);
    setError(null);
    const attachmentIds: string[] = [];
    if (photo) {
      const body = new FormData();
      body.append('file', photo);
      const uploaded = await postJson('/api/files', body);
      if (!uploaded.ok) {
        setBusy(false);
        return setError(uploaded.error ?? 'Foto gagal diunggah.');
      }
      attachmentIds.push(String(uploaded.data?.id));
    }
    const result = await postJson('/api/requests', {
      kind: 'submit', typeKey: 'clarification', fields: { lateToday: true, cause: 'REASON', reason }, attachmentIds,
    });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Alasan gagal dikirim.');
    toast('Terkirim. Menunggu keputusan atasan.', 'ok');
    router.refresh();
  }

  function skip() {
    window.localStorage.setItem(skipKey(late.date), '1');
    setSkipped(true);
  }

  return (
    <Card className="border-2 border-warn-fg/40">
      <div className="space-y-3" data-required-scope>
      <div className="flex items-center gap-2">
        <h2 className="font-semibold">Anda telat {late.minutes} menit hari ini. Ada kendala?</h2>
        <NewBadge feature="fitur/alasan-telat-saat-absen" />
      </div>
      {late.status === 'REJECTED' && (
        <Alert tone="warn">Alasan sebelumnya ditolak{late.rejection ? `: ${late.rejection}` : '.'} Anda boleh menjelaskan ulang.</Alert>
      )}
      <p className="text-sm text-ink-muted">
        Tulis alasannya sekarang. Atasan yang memutuskan; bila disetujui, potongan telat hari ini ditiadakan.
        Bila tidak dijelaskan, potongan telat tetap berlaku.
      </p>
      {error && <Alert tone="danger">{error}</Alert>}
      <Field id="late-reason" label="Alasan telat" required>
        <Textarea id="late-reason" rows={3} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Contoh: ban motor bocor di jalan" required minLength={5} />
      </Field>
      <Field id="late-proof" label="Foto bukti (tidak wajib)" hint={LATE_PROOF_HINT}>
        <input id="late-proof" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setPhoto(event.target.files?.[0] ?? null)} className="block w-full text-sm" />
      </Field>
      <Button block className="min-h-12" loading={busy} data-check-required onClick={() => void send()}>Kirim alasan</Button>
      {late.status === 'OPEN' && (
        <Button block variant="secondary" disabled={busy} onClick={skip}>Tidak ada alasan, saya terima potongan</Button>
      )}
      </div>
    </Card>
  );
}
