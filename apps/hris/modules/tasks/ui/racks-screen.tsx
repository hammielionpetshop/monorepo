'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, buttonClass } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert, Badge, Card, EmptyState } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { PER_WEEK_MAX, RACK_NAME_MAX, RACK_REASON_MAX, type RackSchedule } from '../rules/rack';
import type { RackRow, RacksScreen } from '../server/rack-office';
import { dateLabel, when } from './report-list';

type Editing = { mode: 'new' } | { mode: 'change'; row: RackRow } | { mode: 'stop'; row: RackRow } | { mode: 'history'; row: RackRow };

function RackDialog({ editing, screen, onClose }: { editing: Extract<Editing, { mode: 'new' | 'change' }>; screen: RacksScreen; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const row = editing.mode === 'change' ? editing.row : null;
  const base = row?.upcoming ?? row?.current;
  const [branchId, setBranchId] = useState<number | ''>(row?.branchId ?? screen.branchId ?? (screen.branches.length === 1 ? screen.branches[0].id : ''));
  const [name, setName] = useState('');
  const [pic, setPic] = useState<number | ''>(base?.picEmployeeId ?? '');
  const [schedule, setSchedule] = useState<RackSchedule>(base?.schedule ?? 'EVERY_WORKDAY');
  const [perWeek, setPerWeek] = useState(base?.perWeek ?? 3);
  const [from, setFrom] = useState(screen.today);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const people = screen.people.filter((p) => p.branchId === branchId);
  async function save() {
    setBusy(true);
    const common = { schedule, perWeek: schedule === 'PER_WEEK' ? perWeek : null, picEmployeeId: pic === '' ? null : pic, effectiveFrom: from };
    const result = row
      ? await postJson('/api/tasks', { kind: 'rack.change', id: row.id, ...common, reason })
      : await postJson('/api/tasks', { kind: 'rack.create', branchId, name, ...common });
    setBusy(false);
    if (!result.ok) return toast(result.error ?? 'Gagal menyimpan.', 'danger');
    const warning = typeof result.data?.warning === 'string' ? result.data.warning : null;
    toast(warning ?? (row ? 'Perubahan rak disimpan, berlaku mulai tanggal itu.' : 'Rak ditambahkan.'), warning ? 'danger' : 'ok');
    onClose();
    router.refresh();
  }
  const ready = (row ? reason.trim().length >= 3 : name.trim() && branchId !== '') && from >= screen.today;
  return (
    <Dialog open onClose={onClose} title={row ? `Ganti penanggung jawab / jadwal: ${row.name}` : 'Rak baru'} footer={
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Batal</Button>
        <Button loading={busy} disabled={!ready} onClick={save}>Simpan</Button>
      </div>
    }>
      {!row && (
        <>
          {screen.branches.length > 1 && (
            <Field id="rack-branch" label="Cabang">
              <Select id="rack-branch" value={branchId} onChange={(e) => { setBranchId(e.target.value ? Number(e.target.value) : ''); setPic(''); }}>
                <option value="">Pilih cabang</option>
                {screen.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </Field>
          )}
          <Field id="rack-name" label="Nama rak">
            <Input id="rack-name" value={name} maxLength={RACK_NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder="mis. Rak Makanan Kucing" />
          </Field>
        </>
      )}
      <Field id="rack-pic" label="Penanggung jawab">
        <Select id="rack-pic" value={pic} onChange={(e) => setPic(e.target.value ? Number(e.target.value) : '')}>
          <option value="">Belum ada (rak ditandai)</option>
          {people.map((p) => <option key={p.employeeId} value={p.employeeId}>{p.name}</option>)}
        </Select>
      </Field>
      <Field id="rack-schedule" label="Jadwal">
        <Select id="rack-schedule" value={schedule} onChange={(e) => setSchedule(e.target.value as RackSchedule)}>
          <option value="EVERY_WORKDAY">Tiap hari kerja</option>
          <option value="PER_WEEK">N kali seminggu</option>
        </Select>
      </Field>
      {schedule === 'PER_WEEK' && (
        <Field id="rack-per-week" label="Berapa kali seminggu">
          <Select id="rack-per-week" value={perWeek} onChange={(e) => setPerWeek(Number(e.target.value))}>
            {Array.from({ length: PER_WEEK_MAX }, (_, n) => n + 1).map((n) => <option key={n} value={n}>{n}×</option>)}
          </Select>
        </Field>
      )}
      <Field id="rack-from" label="Berlaku mulai">
        <Input id="rack-from" type="date" min={screen.today} value={from} onChange={(e) => setFrom(e.target.value)} />
      </Field>
      {row && (
        <Field id="rack-reason" label="Alasan (wajib)">
          <Textarea id="rack-reason" value={reason} maxLength={RACK_REASON_MAX} onChange={(e) => setReason(e.target.value)} />
        </Field>
      )}
      <p className="text-sm text-ink-muted">Jatah mingguan tidak lebih dari hari kerja penanggung jawab minggu itu. Hari ia libur, cuti, izin, atau sakit bukan jatah.</p>
    </Dialog>
  );
}

function StopRackDialog({ row, today, onClose }: { row: RackRow; today: string; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [from, setFrom] = useState(today);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const result = await postJson('/api/tasks', { kind: 'rack.stop', id: row.id, from, reason });
    setBusy(false);
    if (!result.ok) return toast(result.error ?? 'Gagal menyimpan.', 'danger');
    toast('Rak dihentikan. Jatah sebelum tanggal itu tetap terhitung.', 'ok');
    onClose();
    router.refresh();
  }
  return (
    <Dialog open onClose={onClose} title={`Hentikan rak: ${row.name}`} footer={
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Batal</Button>
        <Button variant="danger" loading={busy} disabled={reason.trim().length < 3} onClick={save}>Hentikan</Button>
      </div>
    }>
      <Field id="stop-from" label="Dihentikan mulai">
        <Input id="stop-from" type="date" min={today} value={from} onChange={(e) => setFrom(e.target.value)} />
      </Field>
      <Field id="stop-reason" label="Alasan (wajib)">
        <Textarea id="stop-reason" value={reason} maxLength={RACK_REASON_MAX} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </Dialog>
  );
}

function HistoryDialog({ row, onClose }: { row: RackRow; onClose: () => void }) {
  return (
    <Dialog open onClose={onClose} title={`Riwayat rak: ${row.name}`}>
      <ul className="space-y-2 text-sm">
        {row.stoppedFrom && <li className="rounded-lg border border-line p-2">Dihentikan mulai {dateLabel(row.stoppedFrom)}{row.stopReason ? `: ${row.stopReason}` : ''}</li>}
        {row.versions.map((v) => (
          <li key={v.version} className="rounded-lg border border-line p-2">
            <p className="font-medium">Versi {v.version} · berlaku {dateLabel(v.effectiveFrom)}</p>
            <p>Penanggung jawab: {v.pic ?? 'belum ada'} · {v.scheduleLabel}</p>
            {v.reason && <p>Alasan: {v.reason}</p>}
            <p className="text-xs text-ink-muted">oleh {v.by}, {when(v.at)}</p>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

/** KIN-L29 Daftar Rak: HR/Pemilik/GM mengubah; kepala cabang melihat. Tidak ada hapus; berubah = versi baru bertanggal. */
export function RacksView({ screen }: { screen: RacksScreen }) {
  const router = useRouter();
  const path = usePathname();
  const [editing, setEditing] = useState<Editing | null>(null);
  const noPic = screen.rows.filter((row) => row.noPic).length;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        {screen.branches.length > 1 && (
          <Field id="racks-branch" label="Cabang">
            <Select id="racks-branch" value={screen.branchId ?? ''} onChange={(e) => router.push(e.target.value ? `${path}?branch=${e.target.value}` : path)}>
              <option value="">Semua cabang</option>
              {screen.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
        )}
        {screen.canManage && <Button onClick={() => setEditing({ mode: 'new' })}>Rak baru <NewBadge feature="/settings/racks" /></Button>}
        <Link href="/tasks/racks" className={buttonClass({ variant: 'secondary' })}>Kerapian Display</Link>
      </div>
      {noPic > 0 && <Alert tone="danger">{noPic} rak belum punya penanggung jawab hari ini. Jatahnya tidak dihitung untuk siapa pun sampai diisi.</Alert>}
      {screen.rows.length === 0 ? (
        <Card><EmptyState title="Belum ada rak.">{screen.canManage ? 'Tambahkan rak dan penanggung jawabnya.' : 'HR menambahkan rak dan penanggung jawabnya.'}</EmptyState></Card>
      ) : (
        <ul className="space-y-2">
          {screen.rows.map((row) => (
            <li key={row.id}>
              <Card className={row.stoppedFrom && row.stoppedFrom <= screen.today ? 'opacity-70' : undefined}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {row.name} <span className="text-sm text-ink-muted">· {row.branch}</span>{' '}
                      {row.noPic && <Badge tone="danger">Tanpa penanggung jawab</Badge>}
                      {row.stoppedFrom && <Badge tone="info">Berhenti {dateLabel(row.stoppedFrom)}</Badge>}
                      {row.startsOn > screen.today && <Badge tone="warn">Mulai {dateLabel(row.startsOn)}</Badge>}
                    </p>
                    <p className="text-sm">Penanggung jawab: {row.current.pic ?? 'belum ada'} · {row.current.scheduleLabel}</p>
                    {row.upcoming && row.upcoming.version !== row.current.version && (
                      <p className="text-sm text-ink-muted">Mulai {dateLabel(row.upcoming.effectiveFrom)}: {row.upcoming.pic ?? 'belum ada'} · {row.upcoming.scheduleLabel}</p>
                    )}
                    <p className="text-xs text-ink-muted">Versi {row.versions[0]?.version ?? 1}</p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {screen.canManage && !row.stoppedFrom && (
                      <>
                        <Button size="sm" variant="secondary" onClick={() => setEditing({ mode: 'change', row })}>Ganti penanggung jawab / jadwal</Button>
                        <Button size="sm" variant="secondary" onClick={() => setEditing({ mode: 'stop', row })}>Hentikan</Button>
                      </>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => setEditing({ mode: 'history', row })}>Riwayat</Button>
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {(editing?.mode === 'new' || editing?.mode === 'change') && <RackDialog editing={editing} screen={screen} onClose={() => setEditing(null)} />}
      {editing?.mode === 'stop' && <StopRackDialog row={editing.row} today={screen.today} onClose={() => setEditing(null)} />}
      {editing?.mode === 'history' && <HistoryDialog row={editing.row} onClose={() => setEditing(null)} />}
    </div>
  );
}
