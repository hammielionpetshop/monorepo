'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Alert, Badge, Card } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';

type Account = { accountId: number; username: string | null; email: string | null };
const label = (a: Account) => [a.username, a.email].filter(Boolean).join(' / ') || `akun #${a.accountId}`;

/**
 * Sakelar "Matikan login dengan email lama" (keputusan owner 2026-12-02). MATI = login lama dan email baru sama-sama
 * berlaku. NYALA = hanya email baru yang disetujui (kecuali akun dikecualikan). Login PIN kasir tidak terpengaruh.
 */
export function LoginPolicyScreen({ disabled, changedAt, notReady, exempt }: {
  disabled: boolean; changedAt: string | null; notReady: Account[]; exempt: Account[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [confirm, setConfirm] = useState<'on' | 'off' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function apply(next: boolean) {
    setBusy(true);
    setError(null);
    const result = await postJson('/api/accounts/login-policy', { disabled: next, confirmedNotReady: notReady.length });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal disimpan.');
    setConfirm(null);
    toast(next ? 'Login dengan email lama dimatikan.' : 'Login dengan email lama diizinkan lagi.', 'ok');
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">Login dengan username/email lama:</span>
            {disabled ? <Badge tone="warn">Dimatikan</Badge> : <Badge tone="ok">Masih berlaku</Badge>}
          </div>
          <p className="text-sm text-ink-muted">
            {disabled
              ? 'Sekarang hanya email login @hammielion.com yang sudah disetujui yang bisa dipakai masuk (kasir, backoffice, HRIS, Finance, Logistik).'
              : 'Sekarang login lama dan email login baru yang sudah disetujui sama-sama bisa dipakai.'}
            {' '}Login PIN kasir tidak terpengaruh.
            {changedAt && ` Terakhir diubah ${new Date(changedAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB.`}
          </p>
          {error && !confirm && <Alert tone="danger">{error}</Alert>}
          <div className="flex justify-end">
            {disabled
              ? <Button variant="secondary" onClick={() => setConfirm('off')}>Izinkan login lama lagi</Button>
              : <Button variant="danger" onClick={() => setConfirm('on')}>Matikan login dengan email lama…</Button>}
          </div>
        </div>
      </Card>

      <Card>
        <div className="space-y-2">
          <h2 className="font-semibold">Belum punya email login baru ({notReady.length})</h2>
          <p className="text-sm text-ink-muted">Akun aktif ini TIDAK akan bisa masuk dengan password bila login lama dimatikan.</p>
          {notReady.length === 0
            ? <p className="text-sm">Semua akun aktif sudah siap.</p>
            : <ul className="list-disc space-y-1 pl-5 text-sm">{notReady.map((a) => <li key={a.accountId}>{label(a)}</li>)}</ul>}
        </div>
      </Card>

      <Card>
        <div className="space-y-2">
          <h2 className="font-semibold">Dikecualikan ({exempt.length})</h2>
          <p className="text-sm text-ink-muted">Akun ini tetap boleh masuk dengan login lama walau sakelar dinyalakan.</p>
          {exempt.length === 0
            ? <p className="text-sm">Belum ada.</p>
            : <ul className="list-disc space-y-1 pl-5 text-sm">{exempt.map((a) => <li key={a.accountId}>{label(a)}</li>)}</ul>}
        </div>
      </Card>

      <Dialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={confirm === 'on' ? 'Matikan login dengan email lama?' : 'Izinkan login lama lagi?'}
        footer={(
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)}>Batal</Button>
            <Button variant={confirm === 'on' ? 'danger' : 'primary'} onClick={() => apply(confirm === 'on')} loading={busy}>
              {confirm === 'on' ? `Ya, matikan (${notReady.length} akun tertolak)` : 'Ya, izinkan lagi'}
            </Button>
          </>
        )}
      >
        <div className="space-y-3">
          {confirm === 'on' ? (
            <>
              <p>Setelah ini, masuk dengan username/email lama ditolak di semua aplikasi. Yang sedang masuk tidak dikeluarkan.</p>
              {notReady.length > 0 ? (
                <Alert tone="warn" title={`${notReady.length} akun tidak akan bisa masuk dengan password`}>
                  <ul className="list-disc pl-5">{notReady.map((a) => <li key={a.accountId}>{label(a)}</li>)}</ul>
                </Alert>
              ) : <p>Semua akun aktif sudah punya email login baru.</p>}
              <p className="text-ink-muted">Bisa dikembalikan kapan saja dengan tombol &quot;Izinkan login lama lagi&quot;.</p>
            </>
          ) : <p>Login dengan username/email lama akan diterima lagi di semua aplikasi.</p>}
          {error && <Alert tone="danger">{error}</Alert>}
        </div>
      </Dialog>
    </div>
  );
}
