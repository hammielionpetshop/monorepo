'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Field, Textarea } from '@/components/ui/field';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert } from '@/components/ui/surface';
import { postJson } from '@/lib/post-json';

export type AttendanceLockCardProps = {
  employeeId: number;
  lock: { id: number; startDate: string; startText: string; days: number; lockedOnText: string; canOpen: boolean };
};

/** Kartu Absen dikunci di Data Karyawan + Buka kunci (Pemilik & GM, catatan wajib) — owner 12 Des 2026. */
export function AttendanceLockCard({ employeeId, lock }: AttendanceLockCardProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save() {
    setBusy(true);
    setError(null);
    const result = await postJson('/api/attendance/lock', { employeeId, lockId: lock.id, note });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal membuka kunci.');
    setOpen(false);
    router.refresh();
  }
  return (
    <section className="space-y-2 rounded-card border border-danger-fg bg-danger-bg p-4">
      <h2 className="flex items-center gap-2 font-semibold">Absen dikunci <NewBadge feature="fitur/kunci-absen" /></h2>
      <p className="text-sm">
        Tidak masuk {lock.days} hari kerja berturut-turut sejak {lock.startText}; dikunci {lock.lockedOnText}. Selama terkunci orang ini
        tidak bisa absen Masuk dan tidak bisa mengajukan izin, sakit, atau cuti.
      </p>
      {!lock.canOpen && <p className="text-sm text-ink-muted">Kunci dibuka oleh Pemilik atau GM.</p>}
      {lock.canOpen && !open && <Button size="sm" onClick={() => setOpen(true)}>Buka kunci</Button>}
      {lock.canOpen && open && (
        <div className="space-y-2" data-required-scope>
          <Field id={`lock-${lock.id}`} label="Catatan buka kunci" hint="Wajib. Misalnya: sudah bicara langsung, dirawat di rumah sakit, masuk lagi mulai besok." required>
            <Textarea id={`lock-${lock.id}`} value={note} onChange={(e) => setNote(e.target.value)} required />
          </Field>
          {error && <Alert tone="danger">{error}</Alert>}
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => setOpen(false)}>Batal</Button>
            <Button size="sm" loading={busy} data-check-required onClick={save}>Buka kunci</Button>
          </div>
        </div>
      )}
    </section>
  );
}
