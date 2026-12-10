'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Textarea } from '@/components/ui/field';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert, Badge, Card, EmptyState } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { TRIAL_MAX_DAYS } from '../rules/way-outs';
import type { TrialState, WayOutRow } from '../server/way-outs';

// Perbaikan Logistik Tahap 7 (owner 9 Des 2026): kantor melihat langkah awak yang diselesaikan lewat jalan keluar, lalu Sudah dicek.

/** Mode uji coba Logistik: Pemilik/GM menyalakan sampai tanggal tertentu (paling lama 60 hari) atau mematikan. */
export function TrialPanel({ trial, canSet, today, open }: { trial: TrialState; canSet: boolean; today: string; open: number }) {
  const router = useRouter();
  const toast = useToast();
  const [ask, setAsk] = useState(false);
  const [until, setUntil] = useState(trial.until ?? today);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(next: string | null) {
    setBusy(true);
    setError(null);
    const result = await postJson('/api/logistics', { action: 'set_trial', until: next, reason });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan.');
    toast(next ? `Mode uji coba menyala sampai ${next}.` : 'Mode uji coba dimatikan.', 'ok');
    setAsk(false);
    setReason('');
    router.refresh();
  }

  return (
    <Card className="space-y-3">
      <h2 className="flex items-center gap-2 font-semibold">Mode uji coba Logistik <NewBadge feature="fitur/logistik-jalan-keluar" /></h2>
      <p className="text-sm text-ink-muted">
        Selama menyala: kamera HP awak gagal → boleh foto dari galeri; Sampai Garasi tanpa GPS atau di luar titik garasi → boleh lanjut
        dengan alasan. Tombol &quot;Lanjut tanpa sistem&quot; untuk simpan yang gagal selalu ada. Semua tercatat di Jalan keluar driver.
      </p>
      {trial.active
        ? <Alert tone="warn">Menyala sampai {trial.until}{trial.byName ? `, diatur ${trial.byName}` : ''}. Alasan: {trial.reason ?? '-'}</Alert>
        : <Alert tone="info">Mati. Aturan foto kamera langsung dan titik garasi berlaku penuh.</Alert>}
      <p className="text-sm">
        <Link href="/logistics/way-outs" className="font-medium underline">Buka Jalan keluar driver</Link>
        {open > 0 && <> <Badge tone="warn">{open} belum dicek</Badge></>}
      </p>
      {canSet && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => { setError(null); setUntil(trial.until && trial.active ? trial.until : today); setAsk(true); }}>
            {trial.active ? 'Ubah tanggal akhir' : 'Nyalakan'}
          </Button>
          {trial.active && <Button size="sm" variant="secondary" loading={busy} onClick={() => send(null)}>Matikan sekarang</Button>}
        </div>
      )}
      {error && !ask && <Alert tone="danger">{error}</Alert>}
      <Dialog
        open={ask} onClose={() => setAsk(false)} title="Nyalakan mode uji coba"
        footer={<><Button variant="secondary" disabled={busy} onClick={() => setAsk(false)}>Batal</Button><Button loading={busy} data-check-required onClick={() => send(until)}>Simpan</Button></>}
      >
        <div className="space-y-3">
          {error && <Alert tone="danger">{error}</Alert>}
          <Field id="trial-until" label="Menyala sampai tanggal (termasuk hari itu)" hint={`Paling lama ${TRIAL_MAX_DAYS} hari dari hari ini. Sesudahnya mati sendiri.`} required>
            <Input id="trial-until" type="date" required min={today} value={until} onChange={(e) => setUntil(e.target.value)} />
          </Field>
          <Field id="trial-reason" label="Alasan" required>
            <Textarea id="trial-reason" required minLength={5} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Contoh: Logistik baru mulai dipakai, HP driver belum semua lancar" />
          </Field>
        </div>
      </Dialog>
    </Card>
  );
}

/** Daftar Jalan keluar driver: Belum dicek / Sudah dicek. */
export function WayOutsScreen({ tab, rows, canCheck }: { tab: 'OPEN' | 'DONE'; rows: WayOutRow[]; canCheck: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [target, setTarget] = useState<WayOutRow | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function check() {
    if (!target) return;
    setBusy(true);
    setError(null);
    const result = await postJson('/api/logistics', { action: 'check_way_out', id: target.id, note: note || null });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan.');
    toast('Ditandai sudah dicek.', 'ok');
    setTarget(null);
    setNote('');
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-4 text-sm">
        <Link href="/logistics/way-outs" className={tab === 'OPEN' ? 'font-semibold underline' : 'underline'}>Belum dicek</Link>
        <Link href="/logistics/way-outs?tab=DONE" className={tab === 'DONE' ? 'font-semibold underline' : 'underline'}>Sudah dicek (100 terakhir)</Link>
      </div>
      {!rows.length ? <EmptyState title={tab === 'OPEN' ? 'Tidak ada yang perlu dicek' : 'Belum ada yang dicek'} /> : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id}>
              <Card className="space-y-1 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{r.kindLabel}</span>
                  <Badge tone={r.kind === 'OFFLINE' ? 'danger' : 'warn'}>{r.on} {r.at}</Badge>
                </div>
                <p>
                  {r.who} · {r.step}
                  {r.tripId && <> · <Link href={`/logistics/trips/${r.tripId}`} className="underline">Trip {r.tripNumber}</Link></>}
                </p>
                {r.problem && <p className="text-ink-muted">Pesan di HP: {r.problem}</p>}
                <p>Catatan awak: {r.note}</p>
                {r.checkedAt && <p className="text-ink-muted">Dicek {r.checkedBy} {r.checkedAt}{r.checkNote ? ` · ${r.checkNote}` : ''}</p>}
                {tab === 'OPEN' && canCheck && (
                  <Button size="sm" className="mt-1" onClick={() => { setError(null); setNote(''); setTarget(r); }}>Sudah dicek</Button>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
      <Dialog
        open={!!target} onClose={() => setTarget(null)} title="Tandai sudah dicek"
        footer={<><Button variant="secondary" disabled={busy} onClick={() => setTarget(null)}>Batal</Button><Button loading={busy} onClick={check}>Sudah dicek</Button></>}
      >
        <div className="space-y-3">
          {error && <Alert tone="danger">{error}</Alert>}
          <p className="text-sm">
            {target?.kind === 'OFFLINE'
              ? 'Betulkan dulu langkahnya di sistem (mis. Tutup atas nama driver, Lepas kunjungan, atau catat di layar terkait), lalu tandai.'
              : 'Lihat fotonya di Rincian trip. Wajar? Tandai sudah dicek.'}
          </p>
          <Field id="way-out-check-note" label="Catatan (boleh kosong)">
            <Textarea id="way-out-check-note" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
      </Dialog>
    </div>
  );
}
