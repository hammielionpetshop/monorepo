'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, buttonClass } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Textarea } from '@/components/ui/field';
import { NewBadge } from '@/components/ui/new-badge';
import { Badge, Card, EmptyState } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { STOP_REASON_MAX } from '../rules/tasks';
import { DUE_REASON_MAX } from '../rules/once';
import type { TaskListRow, TasksScreen } from '../server/office';
import { dateLabel, when } from './report-list';

const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

const STATUS: Record<TaskListRow['status'], { label: string; tone: 'ok' | 'warn' | 'info' }> = {
  ACTIVE: { label: 'Berjalan', tone: 'ok' }, UPCOMING: { label: 'Belum mulai', tone: 'warn' }, STOPPED: { label: 'Berhenti', tone: 'info' },
};

export function TasksTabs({ active }: { active: 'list' | 'progress' | 'review' | 'racks' | 'flags' }) {
  return (
    <div className="mb-4 flex flex-wrap gap-2">
      <Link href="/tasks" className={buttonClass({ variant: active === 'list' ? 'primary' : 'secondary' })}>Daftar tugas</Link>
      <Link href="/tasks/progress" className={buttonClass({ variant: active === 'progress' ? 'primary' : 'secondary' })}>Kemajuan Tim</Link>
      <Link href="/tasks/review" className={buttonClass({ variant: active === 'review' ? 'primary' : 'secondary' })}>
        Periksa Laporan Akhir <NewBadge feature="fitur/periksa-laporan-akhir" />
      </Link>
      <Link href="/tasks/racks" className={buttonClass({ variant: active === 'racks' ? 'primary' : 'secondary' })}>
        Kerapian Display <NewBadge feature="fitur/kerapian-display" />
      </Link>
      <Link href="/tasks/flags" className={buttonClass({ variant: active === 'flags' ? 'primary' : 'secondary' })}>
        Laporan Bertanda <NewBadge feature="fitur/laporan-bertanda" />
      </Link>
    </div>
  );
}

function DueDialog({ row, today, onClose }: { row: TaskListRow; today: string; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [due, setDue] = useState(row.dueDate ?? today);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const result = await postJson('/api/tasks', { kind: 'task.due', id: row.id, dueDate: due, reason });
    setBusy(false);
    if (!result.ok) return toast(result.error ?? 'Gagal menyimpan.', 'danger');
    toast('Tenggat diubah dan tercatat di Riwayat.', 'ok');
    onClose();
    router.refresh();
  }
  return (
    <Dialog open onClose={onClose} title={`Ubah tenggat: ${row.title}`} footer={
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Batal</Button>
        <Button loading={busy} disabled={reason.trim().length < 3 || due === row.dueDate} onClick={save}>Simpan tenggat</Button>
      </div>
    }>
      <p className="text-sm text-ink-muted">Tenggat sekarang {row.dueDate ? dateLabel(row.dueDate) : '-'}. Laporan akhir yang sudah telat tetap bertanda Terlambat.</p>
      <Field id="due-date" label="Tenggat baru">
        <Input id="due-date" type="date" min={today} value={due} onChange={(e) => setDue(e.target.value)} />
      </Field>
      <Field id="due-reason" label="Alasan (wajib)">
        <Textarea id="due-reason" value={reason} maxLength={DUE_REASON_MAX} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </Dialog>
  );
}

function StopDialog({ row, today, onClose }: { row: TaskListRow; today: string; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [from, setFrom] = useState(today);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const result = await postJson('/api/tasks', { kind: 'task.stop', id: row.id, from, reason });
    setBusy(false);
    if (!result.ok) return toast(result.error ?? 'Gagal menyimpan.', 'danger');
    toast('Tugas dihentikan. Periode sebelumnya tetap terhitung.', 'ok');
    onClose();
    router.refresh();
  }
  return (
    <Dialog open onClose={onClose} title={`Hentikan: ${row.title}`} footer={
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Batal</Button>
        <Button variant="danger" loading={busy} disabled={reason.trim().length < 3} onClick={save}>Hentikan</Button>
      </div>
    }>
      <p className="text-sm text-ink-muted">Tugas tidak dihapus. Mulai tanggal ini tidak ada jatah baru; laporan dan jatah sebelumnya tetap.</p>
      <Field id="stop-from" label="Berhenti mulai tanggal">
        <Input id="stop-from" type="date" min={today} value={from} onChange={(e) => setFrom(e.target.value)} />
      </Field>
      <Field id="stop-reason" label="Alasan">
        <Textarea id="stop-reason" value={reason} maxLength={STOP_REASON_MAX} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </Dialog>
  );
}

/** KIN-L22 Tugas (daftar kantor). */
export function TasksOfficeView({ screen, today }: { screen: TasksScreen; today: string }) {
  const router = useRouter();
  const toast = useToast();
  const [stopping, setStopping] = useState<TaskListRow | null>(null);
  const [moving, setMoving] = useState<TaskListRow | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  async function mark(row: TaskListRow) {
    setBusyId(row.id);
    const result = await postJson('/api/tasks', { kind: 'task.in_report', id: row.id, value: !row.inReport });
    setBusyId(null);
    if (!result.ok) return toast(result.error ?? 'Gagal menyimpan.', 'danger');
    const from = typeof result.data?.fromPeriod === 'string' ? ` Berlaku mulai periode 26 ${MONTH_NAMES[Number(result.data.fromPeriod.slice(5, 7)) - 1]} ${result.data.fromPeriod.slice(0, 4)}.` : '';
    toast(`${row.inReport ? 'Tugas dicabut dari rapor.' : 'Tugas ditandai masuk rapor.'}${from}`, 'ok');
    router.refresh();
  }
  const rows = screen.rows.filter((row) => filter === 'all' || row.status !== 'STOPPED');
  return (
    <div className="space-y-4">
      <TasksTabs active="list" />
      <div className="flex flex-wrap items-center gap-2">
        {screen.canCreate && <Link href="/tasks/new" className={buttonClass()}>Tugas baru <NewBadge feature="/tasks" /></Link>}
        <Link href="/settings/task-titles" className={buttonClass({ variant: 'secondary' })}>Master Judul</Link>
        <Button variant="ghost" onClick={() => setFilter(filter === 'open' ? 'all' : 'open')}>{filter === 'open' ? 'Tampilkan yang berhenti' : 'Sembunyikan yang berhenti'}</Button>
      </div>
      {rows.length === 0 ? (
        <Card><EmptyState title="Belum ada tugas.">Buat tugas rutin untuk jabatan di cabang (mis. &quot;Bersihkan Area Kasir&quot; untuk Kasir), atau tugas sekali jalan bertenggat.</EmptyState></Card>
      ) : (
        <ul className="space-y-2">
          {rows.map((row) => (
            <li key={row.id}>
              <Card className={row.status === 'STOPPED' ? 'opacity-70' : undefined}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-medium">
                      {row.title} <Badge tone={STATUS[row.status].tone}>{STATUS[row.status].label}</Badge>{' '}
                      {row.inReport && <Badge tone="ok">Masuk rapor</Badge>}
                    </p>
                    <p className="text-sm">{row.kind} · {row.mode} · {row.photoNeed} · versi {row.version}</p>
                    <p className="text-sm">Sasaran: {row.targets.join('; ')}</p>
                    {row.once && row.dueDate && <p className="text-sm font-medium">Tenggat {dateLabel(row.dueDate)}</p>}
                    {row.pics.length > 0 && <p className="text-sm">PIC: {row.pics.map((p) => `${p.name} (${p.branch})`).join('; ')}</p>}
                    <p className="text-xs text-ink-muted">
                      Mulai {dateLabel(row.startsOn)}{row.stoppedFrom ? ` · berhenti mulai ${dateLabel(row.stoppedFrom)} (${row.stopReason})` : ''} · dibuat {row.createdBy}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {row.canManage && row.status !== 'STOPPED' && (
                      <Link href={`/tasks/new?task=${row.id}`} className={buttonClass({ variant: 'secondary', size: 'sm' })}>Versi baru / PIC</Link>
                    )}
                    {row.canChangeDue && <Button size="sm" variant="secondary" onClick={() => setMoving(row)}>Ubah tenggat</Button>}
                    {row.canStop && <Button size="sm" variant="secondary" onClick={() => setStopping(row)}>Hentikan mulai tanggal</Button>}
                    {row.canMarkReport && (
                      <Button size="sm" variant="secondary" loading={busyId === row.id} onClick={() => mark(row)}>{row.inReport ? 'Cabut dari rapor' : 'Tandai masuk rapor'}</Button>
                    )}
                  </div>
                </div>
                {row.history.length > 0 && (
                  <details className="mt-2 text-sm">
                    <summary className="cursor-pointer text-ink-muted">Riwayat ({row.history.length})</summary>
                    <ul className="mt-1 space-y-1">
                      {row.history.map((h, i) => <li key={i}>{when(h.at)} · {h.by} · {h.what}</li>)}
                    </ul>
                  </details>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
      {stopping && <StopDialog row={stopping} today={today} onClose={() => setStopping(null)} />}
      {moving && <DueDialog row={moving} today={today} onClose={() => setMoving(null)} />}
    </div>
  );
}
