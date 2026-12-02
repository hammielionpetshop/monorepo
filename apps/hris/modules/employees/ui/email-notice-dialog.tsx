'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { postJson } from '@/lib/post-json';
import { EMAIL_NOTICE_SECONDS } from '../rules/onboarding';

/**
 * Pop-up email login (keputusan owner 2026-12-02): muncul saat formulir dikirim (usulan) dan sesudah disetujui
 * (berlaku). Tombol tutup baru aktif sesudah 10 detik supaya sempat dibaca; Esc dan × tidak menutup.
 */
export function EmailNoticeDialog({ email, stage, onClosed }: {
  email: string;
  stage: 'proposed' | 'approved';
  onClosed?: () => void;
}) {
  const [open, setOpen] = useState(true);
  const [left, setLeft] = useState(EMAIL_NOTICE_SECONDS);

  useEffect(() => {
    if (!open || left <= 0) return;
    const timer = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [open, left]);

  async function close() {
    if (left > 0) return;
    setOpen(false);
    if (stage === 'approved') await postJson('/api/onboarding/notice-seen', {});
    onClosed?.();
  }

  return (
    <Dialog
      open={open}
      onClose={() => undefined}
      dismissible={false}
      title={stage === 'approved' ? 'Email login Anda sudah berlaku' : 'Usulan email login Anda'}
      footer={(
        <Button onClick={close} disabled={left > 0}>
          {left > 0 ? `Tutup (${left})` : 'Saya sudah mencatatnya'}
        </Button>
      )}
    >
      <div className="space-y-3">
        <p>{stage === 'approved' ? 'Email login Anda sekarang adalah:' : 'Setelah disetujui Owner/GM, email login Anda adalah:'}</p>
        <p className="break-all rounded-card bg-brand-50 px-3 py-3 text-center text-lg font-semibold text-brand-700">{email}</p>
        <p className="text-ink-muted">
          Password tetap sama. Alamat ini hanya untuk masuk ke sistem (kasir, HRIS, dan web lain), bukan kotak email: tidak ada
          email yang dikirim ke alamat ini.
          {stage === 'proposed' && ' Selama menunggu, kasir tetap bisa dipakai seperti biasa.'}
        </p>
      </div>
    </Dialog>
  );
}
