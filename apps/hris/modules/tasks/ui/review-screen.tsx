'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Textarea } from '@/components/ui/field';
import { Badge, Card, EmptyState } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { REVIEW_NOTE_MAX } from '../rules/once';
import type { ReviewRow, ReviewScreen } from '../server/once';
import { ReportList, dateLabel, when } from './report-list';
import { TasksTabs } from './tasks-office-screen';

function ReviseDialog({ row, onClose }: { row: ReviewRow; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const result = await postJson('/api/tasks', { kind: 'final.review', reportId: row.reportId, decision: 'REVISION', note });
    setBusy(false);
    if (!result.ok) return toast(result.error ?? 'Gagal menyimpan.', 'danger');
    toast('Revisi diminta. Pelapor diberi tahu.', 'ok');
    onClose();
    router.refresh();
  }
  return (
    <Dialog open onClose={onClose} title={`Minta revisi: ${row.title}`} footer={
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Batal</Button>
        <Button variant="danger" loading={busy} disabled={note.trim().length < 3} onClick={save}>Minta revisi</Button>
      </div>
    }>
      <p className="text-sm text-ink-muted">Pelapor mengirim laporan akhir baru. Catatan telat dari laporan akhir pertama tidak hilang.</p>
      <Field id="revise-note" label="Catatan revisi (wajib)">
        <Textarea id="revise-note" value={note} maxLength={REVIEW_NOTE_MAX} rows={3} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </Dialog>
  );
}

function Row({ row, decided, onApprove, onRevise, busy }: {
  row: ReviewRow & { decision?: string; reviewNote?: string | null }; decided: boolean; onApprove?: () => void; onRevise?: () => void; busy?: boolean;
}) {
  return (
    <Card className={`space-y-2 ${row.flagged ? 'border-danger-fg' : ''}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium">{row.title}</p>
          <p className="text-sm text-ink-muted">
            {row.team ? `Laporan tim · ${row.reporter}` : row.reporter} · {row.branch} · tenggat {dateLabel(row.dueDate)} · dikirim {when(row.submittedAt)}
          </p>
        </div>
        <div className="flex flex-wrap gap-1">
          {row.late && <Badge tone="danger">Terlambat</Badge>}
          {!decided && <Badge tone={row.flagged ? 'danger' : 'info'}>Menunggu {row.waitingWorkdays} hari kerja</Badge>}
          {decided && <Badge tone={row.decision === 'Disetujui' ? 'ok' : 'warn'}>{row.decision}</Badge>}
        </div>
      </div>
      <ReportList items={[row.item]} />
      {!decided && (
        <div className="flex flex-wrap gap-2">
          <Button loading={busy} onClick={onApprove}>Setuju</Button>
          <Button variant="secondary" onClick={onRevise}>Minta revisi</Button>
        </div>
      )}
      {row.history.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-ink-muted">Laporan sebelumnya ({row.history.length})</summary>
          <div className="mt-2"><ReportList items={row.history} /></div>
        </details>
      )}
    </Card>
  );
}

/** KIN-L25 Periksa Laporan Akhir: pembuat tugas, HR, Pemilik, GM — bukan pelapornya sendiri (KIN-49). */
export function ReviewView({ screen }: { screen: ReviewScreen }) {
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<'waiting' | 'decided'>('waiting');
  const [revising, setRevising] = useState<ReviewRow | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  async function approve(row: ReviewRow) {
    setBusyId(row.reportId);
    const result = await postJson('/api/tasks', { kind: 'final.review', reportId: row.reportId, decision: 'APPROVED', note: null });
    setBusyId(null);
    if (!result.ok) return toast(result.error ?? 'Gagal menyimpan.', 'danger');
    toast('Laporan akhir disetujui.', 'ok');
    router.refresh();
  }
  return (
    <div className="space-y-4">
      <TasksTabs active="review" />
      <div className="flex gap-2">
        <Button variant={tab === 'waiting' ? 'primary' : 'secondary'} onClick={() => setTab('waiting')}>Menunggu ({screen.waiting.length})</Button>
        <Button variant={tab === 'decided' ? 'primary' : 'secondary'} onClick={() => setTab('decided')}>Sudah diperiksa (30 hari)</Button>
      </div>
      {tab === 'waiting' ? (
        screen.waiting.length === 0 ? (
          <Card><EmptyState title="Tidak ada laporan akhir yang menunggu.">Laporan akhir tugas sekali jalan muncul di sini untuk diperiksa.</EmptyState></Card>
        ) : (
          <>
            <p className="text-sm text-ink-muted">Ditandai merah bila menunggu lebih dari {screen.flagDays} hari kerja (Senin–Sabtu).</p>
            {screen.waiting.map((row) => (
              <Row key={row.reportId} row={row} decided={false} busy={busyId === row.reportId} onApprove={() => approve(row)} onRevise={() => setRevising(row)} />
            ))}
          </>
        )
      ) : screen.decided.length === 0 ? (
        <Card><EmptyState title="Belum ada yang diperiksa 30 hari terakhir." /></Card>
      ) : (
        screen.decided.map((row) => <Row key={row.reportId} row={row} decided />)
      )}
      {revising && <ReviseDialog row={revising} onClose={() => setRevising(null)} />}
    </div>
  );
}
