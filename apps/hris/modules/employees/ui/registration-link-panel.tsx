'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert, Badge, Card } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import type { RegistrationLinkState } from '../server/registration';

/**
 * Link pendaftaran karyawan tanpa akun kasir (keputusan owner 2026-12-02), di atas daftar formulir.
 * Hanya tampil untuk jabatan berhak penuh. Ganti kode = link lama langsung tidak berlaku.
 */
export function RegistrationLinkPanel({ state }: { state: RegistrationLinkState }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);
  const link = state.code ? `${origin}/register?code=${state.code}` : null;

  async function change(kind: 'enable' | 'disable' | 'regenerate', done: string) {
    setBusy(kind);
    setError(null);
    const result = await postJson('/api/registration/link', { change: kind });
    setBusy(null);
    if (!result.ok) return setError(result.error ?? 'Gagal disimpan.');
    toast(done, 'ok');
    router.refresh();
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      toast('Link disalin. Tempel di WhatsApp.', 'ok');
    } catch {
      setError('Tidak bisa menyalin otomatis. Tekan lama link di atas lalu salin.');
    }
  }

  return (
    <Card>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">Link pendaftaran (karyawan tanpa akun kasir)</h2>
          <Badge tone={state.enabled ? 'ok' : 'warn'}>{state.enabled ? 'Menyala' : 'Mati'}</Badge>
          <NewBadge feature="fitur/link-pendaftaran" />
        </div>
        <p className="text-sm text-ink-muted">
          Untuk karyawan yang tidak memakai POS. Mereka mengisi formulir yang sama dan memilih password sendiri. Akun baru dibuat
          hanya setelah Anda menekan Setuju. Karyawan yang punya akun kasir cukup masuk ke HRIS dengan akun lamanya, bukan lewat link ini.
        </p>
        {state.enabled && link && (
          <div className="space-y-2">
            <p className="break-all rounded-lg border border-line bg-canvas p-2 font-mono text-sm">{link}</p>
            <p className="text-xs text-ink-muted">
              Bagikan hanya ke karyawan. Bila link tersebar ke orang lain, tekan Ganti link: link lama langsung tidak berlaku.
              Pendaftar yang menunggu: {state.openCount}.
            </p>
          </div>
        )}
        {error && <Alert tone="danger">{error}</Alert>}
        <div className="flex flex-wrap gap-2">
          {state.enabled ? (
            <>
              <Button onClick={copy}>Salin link</Button>
              <Button variant="secondary" loading={busy === 'regenerate'} onClick={() => change('regenerate', 'Link baru dibuat. Link lama tidak berlaku.')}>
                Ganti link
              </Button>
              <Button variant="ghost" loading={busy === 'disable'} onClick={() => change('disable', 'Pendaftaran dimatikan.')}>
                Matikan pendaftaran
              </Button>
            </>
          ) : (
            <Button loading={busy === 'enable'} onClick={() => change('enable', 'Pendaftaran menyala. Salin link lalu bagikan.')}>
              Nyalakan pendaftaran
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
