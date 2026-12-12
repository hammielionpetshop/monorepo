'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Select } from '@/components/ui/field';
import { NewBadge } from '@/components/ui/new-badge';
import { Card } from '@/components/ui/surface';

export type HelpCardData = {
  help: { branch: string; since: string } | null;
  helpable: { id: number; name: string }[];
  onDuty: boolean;
};

/**
 * Kotak Perbantuan (owner 11 Des 2026; Antar Sendiri owner 12 Des 2026): karyawan cabang lain membantu cabang ini hari ini —
 * menyiapkan kiriman dan mengantar nota kurir cabang. Satu Perbantuan berlaku untuk Siapkan Kiriman dan Antar Sendiri.
 */
export function HelpCard({ data, send, busy, feature = 'fitur/perbantuan-siapkan-kiriman' }: {
  data: HelpCardData; send: (body: unknown, done?: string) => Promise<boolean>; busy: boolean; feature?: string;
}) {
  const [open, setOpen] = useState(false);
  const [branchId, setBranchId] = useState<number | null>(null);
  if (!data.help && !data.helpable.length) return null;
  return (
    <Card className="space-y-2">
      <p className="inline-flex flex-wrap items-center gap-1 font-medium">Perbantuan <NewBadge feature={feature} /></p>
      {data.help ? (
        <>
          <p className="text-sm">Anda sedang membantu <b>{data.help.branch}</b> sejak {data.help.since}. Berakhir sendiri saat absen Pulang atau pukul 23.59.</p>
          <Button variant="secondary" disabled={busy} onClick={() => send({ action: 'help_end' }, 'Perbantuan selesai.')}>Selesai bantu</Button>
        </>
      ) : (
        <>
          <p className="text-sm text-ink-muted">Membantu cabang lain hari ini (menyiapkan kiriman atau mengantar nota kurirnya)? Tekan Perbantuan, pilih cabangnya.</p>
          {!data.onDuty && <p className="text-sm text-ink-muted">Absen Masuk dulu hari ini, baru bisa Perbantuan.</p>}
          <Button variant="secondary" disabled={busy || !data.onDuty} onClick={() => { setBranchId(null); setOpen(true); }}>Perbantuan</Button>
        </>
      )}
      <Dialog
        open={open} onClose={() => setOpen(false)} title="Perbantuan: pilih cabang yang dibantu"
        footer={<><Button variant="secondary" disabled={busy} onClick={() => setOpen(false)}>Batal</Button><Button loading={busy} data-check-required onClick={async () => { if (branchId && await send({ action: 'help_start', branchId }, 'Perbantuan dimulai.')) setOpen(false); }}>OK</Button></>}
      >
        <Field id="help-branch" label="Cabang yang dibantu" required>
          <Select id="help-branch" required value={branchId ?? ''} onChange={(e) => setBranchId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">Pilih cabang</option>
            {data.helpable.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        </Field>
        <p className="mt-2 text-sm text-ink-muted">
          Daftar Siapkan Kiriman dan nota kurir Antar Sendiri cabang itu muncul di HP Anda sampai absen Pulang atau pukul 23.59. Nama Anda
          tampil dengan keterangan &quot;bantuan dari&quot; cabang Anda. Tunai dari nota cabang itu diserahkan ke laci cabang itu. Tanpa persetujuan.
        </p>
      </Dialog>
    </Card>
  );
}
