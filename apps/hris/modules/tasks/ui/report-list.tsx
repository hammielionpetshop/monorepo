'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Field, Textarea } from '@/components/ui/field';
import { Alert, Badge } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { REASON_MAX, type Decision } from '../rules/guard';
import type { ReportGuard } from '../server/guard';
import type { ReportItem } from '../server/office';

export function when(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

export function dateLabel(date: string): string {
  return new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${date}T00:00:00Z`));
}

const TONE: Record<string, 'ok' | 'warn' | 'danger' | 'info'> = { DONE: 'ok', WAITING_AFTER: 'warn', FALLEN: 'danger', CANCELLED: 'info' };

const DECISION_BUTTON: Record<Decision, string> = {
  KEEP: 'Biarkan sah', PROPOSE_INVALID: 'Usulkan Tidak sah', INVALID: 'Tetapkan Tidak sah', REVOKE_INVALID: 'Kembalikan sah',
};
const STATE_TONE: Record<ReportGuard['state'], 'ok' | 'warn' | 'danger' | 'info'> = { NONE: 'warn', KEPT: 'ok', PROPOSED: 'warn', INVALID: 'danger' };

/**
 * KIN-L28 Usulkan / Tetapkan Tidak Sah: alasan wajib (kecuali Biarkan sah), tombol sesuai hak, riwayat keputusan.
 * Tampil di bawah laporannya (juga di dalam jendela Kemajuan/Kerapian).
 */
export function DecisionPanel({ guard, reportId, onDecided, correction }: { guard: ReportGuard; reportId: number; onDecided?: () => void; correction?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<Decision | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function decide(decision: Decision) {
    setBusy(decision);
    setError(null);
    const result = await postJson('/api/tasks', { kind: 'report.decide', reportKind: guard.kind, reportId, decision, reason: reason.trim() || null, correction: correction === true });
    setBusy(null);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan keputusan.');
    toast(`${DECISION_BUTTON[decision]}: tersimpan.`, 'ok');
    setReason('');
    onDecided?.();
    router.refresh();
  }
  const needsReason = guard.actions.some((a) => a !== 'KEEP');
  return (
    <div className="mt-2 space-y-2 rounded border border-line bg-canvas p-2">
      {error && <Alert tone="danger">{error}</Alert>}
      {needsReason && (
        <Field id={`reason-${guard.kind}-${reportId}`} label="Alasan (wajib untuk Tidak sah / kembalikan sah)">
          <Textarea id={`reason-${guard.kind}-${reportId}`} rows={2} maxLength={REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      )}
      <div className="flex flex-wrap gap-2">
        {guard.actions.map((action) => (
          <Button key={action} size="sm" variant={action === 'INVALID' || action === 'PROPOSE_INVALID' ? 'danger' : 'secondary'}
            loading={busy === action} disabled={busy != null || (action !== 'KEEP' && reason.trim().length < 3)} onClick={() => decide(action)}>
            {DECISION_BUTTON[action]}
          </Button>
        ))}
      </div>
    </div>
  );
}

/** Tanda, keadaan Sah/Tidak sah, dan riwayat keputusan satu laporan. `office` = tampilan pemeriksa. */
export function GuardInfo({ guard, reportId, office, onDecided, correction }: { guard: ReportGuard; reportId: number; office: boolean; onDecided?: () => void; correction?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!office) {
    return guard.state === 'INVALID'
      ? <p className="mt-1 font-medium text-danger-fg">Tidak sah — alasan: {guard.reason}</p>
      : null;
  }
  return (
    <div className="mt-1 space-y-1">
      {(guard.flags.length > 0 || guard.state !== 'NONE') && (
        <div className="flex flex-wrap items-center gap-1">
          {guard.flags.map((flag) => <Badge key={flag.kind} tone="warn">{flag.text}</Badge>)}
          {(guard.state !== 'NONE' || guard.flags.length > 0) && <Badge tone={STATE_TONE[guard.state]}>{guard.stateLabel}</Badge>}
        </div>
      )}
      {guard.reason && guard.state !== 'NONE' && <p className={guard.state === 'INVALID' ? 'text-danger-fg' : 'text-ink-muted'}>Alasan: {guard.reason}</p>}
      {guard.history.length > 0 && (
        <details className="text-xs text-ink-muted">
          <summary className="cursor-pointer">Riwayat keputusan ({guard.history.length})</summary>
          <ul className="mt-1 space-y-0.5">
            {guard.history.map((h, n) => <li key={n}>{when(h.at)} · {h.by} · {h.decision}{h.reason ? `: ${h.reason}` : ''}</li>)}
          </ul>
        </details>
      )}
      {guard.actions.length > 0 && (
        open ? <DecisionPanel guard={guard} reportId={reportId} correction={correction} onDecided={() => { setOpen(false); onDecided?.(); }} />
          : <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>Putuskan sah / Tidak sah…</Button>
      )}
    </div>
  );
}

/** Daftar laporan tugas beserta fotonya (Tugas Saya › Riwayat, Kemajuan Tim). Foto diklik = diperbesar. */
export function ReportList({ items, showTitle = false, office = false, onDecided, correction = false }: {
  items: (ReportItem & { title?: string })[]; showTitle?: boolean;
  /** Tampilan pemeriksa: tanda janggal + tombol Biarkan sah / Tidak sah (spec F4-2 §7). */
  office?: boolean; onDecided?: () => void;
  /** Dari layar Catatan Koreksi: Tidak sah boleh diubah walau rapor sudah ditetapkan (spec F4-3 §7). */
  correction?: boolean;
}) {
  const [zoom, setZoom] = useState<string | null>(null);
  if (!items.length) return <p className="text-sm text-ink-muted">Belum ada laporan.</p>;
  return (
    <>
      <ul className="space-y-2">
        {items.map((item) => (
          <li key={item.id} className="rounded-lg border border-line p-2 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              {showTitle && item.title && <span className="font-medium">{item.title}</span>}
              <span>{dateLabel(item.workDate)}</span>
              {item.stage && <Badge tone={item.stageCode === 'FINAL' ? 'ok' : 'info'}>{item.stage}</Badge>}
              <Badge tone={TONE[item.statusCode] ?? 'info'}>{item.status}</Badge>
              {item.team && <Badge>Laporan tim · {item.reporter}</Badge>}
              {item.doneAt && <span className="text-ink-muted">selesai {when(item.doneAt)}</span>}
              {!item.doneAt && item.beforeAt && <span className="text-ink-muted">foto sebelum {when(item.beforeAt)}</span>}
            </div>
            {item.note && <p className="mt-1">{item.note}</p>}
            {item.review && (
              <p className={`mt-1 ${item.review.decisionCode === 'REVISION' ? 'text-danger-fg' : 'text-ok-fg'}`}>
                {item.review.decision} {when(item.review.at)}{item.review.note ? `: ${item.review.note}` : ''}
              </p>
            )}
            {item.photos.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {item.photos.map((photo, n) => (
                  <button key={n} type="button" onClick={() => setZoom(photo.url)} className="text-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo.url} alt={photo.stage} className="h-20 w-20 rounded object-cover" loading="lazy" />
                    <span className="text-xs text-ink-muted">{photo.stage}</span>
                  </button>
                ))}
              </div>
            )}
            {item.location && <p className="mt-1 text-xs text-ink-muted">Lokasi: {item.location}</p>}
            {item.guard && <GuardInfo guard={item.guard} reportId={item.id} office={office} onDecided={onDecided} correction={correction} />}
          </li>
        ))}
      </ul>
      {zoom && (
        <button type="button" className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setZoom(null)} aria-label="Tutup foto">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoom} alt="Foto laporan" className="max-h-full max-w-full rounded" />
        </button>
      )}
    </>
  );
}
