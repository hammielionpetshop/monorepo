'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { Alert, Card } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { PHOTO_NEEDS, PHOTO_NEED_LABELS, TASK_KINDS, TASK_KIND_LABELS, TASK_MODES, TASK_MODE_LABELS, type PhotoNeed, type TaskKind, type TaskMode } from '../rules/tasks';
import { ONCE_KIND_LABEL } from '../rules/once';
import type { TaskEditor } from '../server/office';

type EditorKind = TaskKind | 'ONCE';
const KIND_OPTIONS: { value: EditorKind; label: string }[] = [...TASK_KINDS.map((k) => ({ value: k, label: TASK_KIND_LABELS[k] })), { value: 'ONCE', label: ONCE_KIND_LABEL }];

const QUOTA_HINT: Record<EditorKind, string> = {
  ONCE: 'tidak berjatah dan belum masuk rapor; sasaran lapor progres lalu laporan akhir, diperiksa pembuat tugas, HR, Pemilik, atau GM',
  DAILY: 'satu jatah tiap hari kerja (libur, cuti, izin, sakit, hari tutup tidak dihitung; alpha tetap dihitung)',
  WEEKLY: 'satu jatah tiap minggu Senin–Minggu yang punya sedikitnya satu hari kerja',
  PERIOD: 'satu jatah tiap periode 26–25 yang punya sedikitnya satu hari kerja',
};

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <Card className="space-y-3">
      <h2 className="font-semibold">{n}. {title}</h2>
      {children}
    </Card>
  );
}

/** Versi baru (judul/kebutuhan foto ke depan) + ganti PIC tugas tim, untuk tugas yang sudah ada. */
function ExistingTaskForm({ editor }: { editor: TaskEditor }) {
  const router = useRouter();
  const toast = useToast();
  const task = editor.task!;
  const [titleId, setTitleId] = useState(task.titleId);
  const [photoNeed, setPhotoNeed] = useState<PhotoNeed>(task.photoNeed);
  const [from, setFrom] = useState(editor.today);
  const [busy, setBusy] = useState(false);
  const [pics, setPics] = useState(() => new Map(task.pics.map((p) => [p.branchId, p.employeeId])));
  const [picFrom, setPicFrom] = useState(editor.today);
  const branchName = new Map(editor.branches.map((b) => [b.id, b.name]));
  async function saveVersion() {
    setBusy(true);
    const result = await postJson('/api/tasks', { kind: 'task.version', id: task.id, titleId, photoNeed, effectiveFrom: from });
    setBusy(false);
    if (!result.ok) return toast(result.error ?? 'Gagal menyimpan.', 'danger');
    toast('Versi baru disimpan. Laporan lama tetap memakai versinya.', 'ok');
    router.push('/tasks');
  }
  async function savePic(branchId: number) {
    const employeeId = pics.get(branchId);
    if (!employeeId) return;
    setBusy(true);
    const result = await postJson('/api/tasks', { kind: 'task.pic', id: task.id, branchId, employeeId, from: picFrom });
    setBusy(false);
    if (!result.ok) return toast(result.error ?? 'Gagal menyimpan.', 'danger');
    toast('PIC disimpan.', 'ok');
    router.refresh();
  }
  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <h2 className="font-semibold">Versi baru: {task.title} (sekarang versi {task.version})</h2>
        <p className="text-sm text-ink-muted">Judul dan kebutuhan foto berubah mulai tanggal berlaku. Sasaran tidak berubah; untuk sasaran lain hentikan tugas ini lalu buat tugas baru.</p>
        <Field id="v-title" label="Judul">
          <Select id="v-title" value={titleId} onChange={(e) => setTitleId(Number(e.target.value))}>
            {editor.titles.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
        </Field>
        <Field id="v-photo" label="Kebutuhan foto">
          <Select id="v-photo" value={photoNeed} onChange={(e) => setPhotoNeed(e.target.value as PhotoNeed)}>
            {PHOTO_NEEDS.map((need) => <option key={need} value={need}>{PHOTO_NEED_LABELS[need]}</option>)}
          </Select>
        </Field>
        <Field id="v-from" label="Berlaku mulai">
          <Input id="v-from" type="date" min={editor.today} value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Button loading={busy} onClick={saveVersion}>Simpan versi baru</Button>
      </Card>
      {task.mode === 'TEAM' && (
        <Card className="space-y-3">
          <h2 className="font-semibold">PIC per cabang</h2>
          <Field id="pic-from" label="PIC baru berlaku mulai">
            <Input id="pic-from" type="date" min={editor.today} value={picFrom} onChange={(e) => setPicFrom(e.target.value)} />
          </Field>
          {task.branchIds.map((branchId) => (
            <div key={branchId} className="flex flex-wrap items-end gap-2">
              <Field id={`pic-${branchId}`} label={branchName.get(branchId) ?? `Cabang #${branchId}`}>
                <Select id={`pic-${branchId}`} value={pics.get(branchId) ?? ''} onChange={(e) => setPics(new Map(pics).set(branchId, Number(e.target.value)))}>
                  <option value="">Pilih orang</option>
                  {editor.people.filter((p) => p.branchId === branchId).map((p) => <option key={p.employeeId} value={p.employeeId}>{p.name}</option>)}
                </Select>
              </Field>
              <Button variant="secondary" loading={busy} disabled={!pics.get(branchId)} onClick={() => savePic(branchId)}>Simpan PIC</Button>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

/** KIN-L23 Tugas Baru (5 langkah). Cabang yang bisa dipilih = tim pembuat (KIN-30). */
export function TaskEditorView({ editor }: { editor: TaskEditor }) {
  const router = useRouter();
  const toast = useToast();
  const [titleId, setTitleId] = useState<number | null>(editor.titles[0]?.id ?? null);
  const [photoNeed, setPhotoNeed] = useState<PhotoNeed>(editor.titles[0]?.photoNeed ?? 'BEFORE_AFTER');
  const [kind, setKind] = useState<EditorKind>('DAILY');
  const [byPeople, setByPeople] = useState(false);
  const [people, setPeople] = useState<number[]>([]);
  const [personId, setPersonId] = useState<number | null>(null);
  const [dueDate, setDueDate] = useState(editor.today);
  const [mode, setMode] = useState<TaskMode>('INDIVIDUAL');
  const [targets, setTargets] = useState<{ branchId: number; positionId: number }[]>([]);
  const [branchId, setBranchId] = useState<number | null>(editor.branches[0]?.id ?? null);
  const [positionId, setPositionId] = useState<number | null>(null);
  const [pics, setPics] = useState(new Map<number, number>());
  const [startsOn, setStartsOn] = useState(editor.today);
  const [inReport, setInReport] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const branchName = useMemo(() => new Map(editor.branches.map((b) => [b.id, b.name])), [editor.branches]);
  const positionName = useMemo(() => new Map(editor.positions.map((p) => [p.id, p.name])), [editor.positions]);
  const targetBranches = [...new Set(targets.map((t) => t.branchId))];
  const once = kind === 'ONCE';
  const usePeople = once && byPeople && mode === 'INDIVIDUAL';
  const affected = usePeople
    ? editor.people.filter((p) => people.includes(p.employeeId))
    : editor.people.filter((p) => targets.some((t) => t.branchId === p.branchId && t.positionId === p.positionId));
  const personName = useMemo(() => new Map(editor.people.map((p) => [p.employeeId, p.name])), [editor.people]);

  if (editor.task) return <ExistingTaskForm editor={editor} />;
  if (!editor.titles.length) {
    return <Alert tone="warn">Belum ada judul aktif. <Link href="/settings/task-titles" className="underline">Isi Master Judul</Link> dulu (HR, Pemilik, GM).</Alert>;
  }

  function addTarget() {
    if (branchId == null || positionId == null) return;
    if (targets.some((t) => t.branchId === branchId && t.positionId === positionId)) return;
    setTargets([...targets, { branchId, positionId }]);
  }
  async function save() {
    if (titleId == null) return;
    setBusy(true);
    setError(null);
    const picList = mode === 'TEAM' ? targetBranches.filter((b) => pics.get(b)).map((b) => ({ branchId: b, employeeId: pics.get(b)! })) : [];
    const result = once
      ? await postJson('/api/tasks', {
        kind: 'task.create_once', titleId, mode, photoNeed, startsOn, dueDate,
        targets: usePeople ? [] : targets, people: usePeople ? people : [], pics: picList,
      })
      : await postJson('/api/tasks', { kind: 'task.create', titleId, taskKind: kind, mode, photoNeed, startsOn, inReport, targets, pics: picList });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan.');
    toast('Tugas dibuat.', 'ok');
    router.push('/tasks');
  }
  const title = editor.titles.find((t) => t.id === titleId);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Step n={1} title="Judul">
        <Field id="t-title" label="Judul dari Master Judul" hint={title?.howTo ?? undefined}>
          <Select id="t-title" value={titleId ?? ''} onChange={(e) => {
            const next = editor.titles.find((t) => t.id === Number(e.target.value));
            setTitleId(next?.id ?? null);
            if (next) setPhotoNeed(next.photoNeed);
          }}>
            {editor.titles.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
        </Field>
        <Field id="t-photo" label="Kebutuhan foto">
          <Select id="t-photo" value={photoNeed} onChange={(e) => setPhotoNeed(e.target.value as PhotoNeed)}>
            {PHOTO_NEEDS.map((need) => <option key={need} value={need}>{PHOTO_NEED_LABELS[need]}</option>)}
          </Select>
        </Field>
      </Step>
      <Step n={2} title="Jenis dan mode">
        <Field id="t-kind" label="Jenis">
          <Select id="t-kind" value={kind} onChange={(e) => setKind(e.target.value as EditorKind)}>
            {KIND_OPTIONS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
          </Select>
        </Field>
        <Field id="t-mode" label="Mode" hint={mode === 'TEAM' ? 'Satu laporan per cabang; bila PIC tidak masuk, anggota yang sudah absen masuk boleh melapor.' : undefined}>
          <Select id="t-mode" value={mode} onChange={(e) => setMode(e.target.value as TaskMode)}>
            {TASK_MODES.map((m) => <option key={m} value={m}>{TASK_MODE_LABELS[m]}</option>)}
          </Select>
        </Field>
      </Step>
      <Step n={3} title={usePeople ? 'Sasaran: orang tertentu' : 'Sasaran: jabatan per cabang'}>
        {once && mode === 'INDIVIDUAL' && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant={!byPeople ? 'primary' : 'secondary'} onClick={() => setByPeople(false)}>Jabatan per cabang</Button>
            <Button size="sm" variant={byPeople ? 'primary' : 'secondary'} onClick={() => setByPeople(true)}>Orang tertentu</Button>
          </div>
        )}
        {usePeople ? (
          <>
            <div className="flex flex-wrap items-end gap-2">
              <Field id="t-person" label="Orang">
                <Select id="t-person" value={personId ?? ''} onChange={(e) => setPersonId(Number(e.target.value))}>
                  <option value="">Pilih orang</option>
                  {editor.people.filter((p) => !people.includes(p.employeeId)).map((p) => (
                    <option key={p.employeeId} value={p.employeeId}>{p.name} · {branchName.get(p.branchId)}</option>
                  ))}
                </Select>
              </Field>
              <Button variant="secondary" disabled={personId == null} onClick={() => { if (personId != null && !people.includes(personId)) setPeople([...people, personId]); setPersonId(null); }}>Tambah orang</Button>
            </div>
            {people.length > 0 && (
              <ul className="space-y-1 text-sm">
                {people.map((id) => (
                  <li key={id} className="flex items-center gap-2">
                    {personName.get(id)}
                    <Button size="sm" variant="ghost" onClick={() => setPeople(people.filter((x) => x !== id))}>Hapus</Button>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (<>
        <div className="flex flex-wrap items-end gap-2">
          <Field id="t-branch" label="Cabang">
            <Select id="t-branch" value={branchId ?? ''} onChange={(e) => setBranchId(Number(e.target.value))}>
              {editor.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
          <Field id="t-position" label="Jabatan">
            <Select id="t-position" value={positionId ?? ''} onChange={(e) => setPositionId(Number(e.target.value))}>
              <option value="">Pilih jabatan</option>
              {editor.positions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          <Button variant="secondary" disabled={positionId == null} onClick={addTarget}>Tambah sasaran</Button>
        </div>
        {targets.length > 0 && (
          <ul className="space-y-1 text-sm">
            {targets.map((t, n) => (
              <li key={n} className="flex items-center gap-2">
                {positionName.get(t.positionId)} · {branchName.get(t.branchId)}
                <Button size="sm" variant="ghost" onClick={() => setTargets(targets.filter((_, i) => i !== n))}>Hapus</Button>
              </li>
            ))}
          </ul>
        )}
        </>)}
        <p className="text-sm text-ink-muted">Terkena hari ini: {affected.length} orang{affected.length ? ` (${affected.map((p) => p.name).join(', ')})` : ''}.{usePeople ? '' : ' Orang yang pindah ke jabatan/cabang ini terkena mulai tanggal pindah.'}</p>
        {mode === 'TEAM' && targetBranches.map((b) => (
          <Field key={b} id={`t-pic-${b}`} label={`PIC ${branchName.get(b)}`}>
            <Select id={`t-pic-${b}`} value={pics.get(b) ?? ''} onChange={(e) => setPics(new Map(pics).set(b, Number(e.target.value)))}>
              <option value="">Pilih PIC</option>
              {editor.people.filter((p) => p.branchId === b).map((p) => <option key={p.employeeId} value={p.employeeId}>{p.name}</option>)}
            </Select>
          </Field>
        ))}
      </Step>
      <Step n={4} title={once ? 'Mulai dan tenggat' : 'Mulai'}>
        <Field id="t-start" label="Mulai tanggal">
          <Input id="t-start" type="date" min={editor.today} value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
        </Field>
        {once && (
          <Field id="t-due" label="Tenggat" hint="Lewat tenggat tetap bisa dilapor, bertanda Terlambat. Tenggat bisa diubah nanti dengan alasan.">
            <Input id="t-due" type="date" min={startsOn} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
        )}
        {once ? (
          <p className="text-sm text-ink-muted">Tugas sekali jalan belum masuk rapor.</p>
        ) : editor.canMarkReport ? (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={inReport} onChange={(e) => setInReport(e.target.checked)} /> Masuk rapor (dipakai ukuran &quot;tugas rutin dikerjakan&quot;)
          </label>
        ) : (
          <p className="text-sm text-ink-muted">Tanda &quot;masuk rapor&quot; diberikan HR, Pemilik, atau GM.</p>
        )}
      </Step>
      <Step n={5} title="Periksa">
        <p className="text-sm">
          {title?.name ?? '-'} · {KIND_OPTIONS.find((k) => k.value === kind)?.label} · {TASK_MODE_LABELS[mode]} · {PHOTO_NEED_LABELS[photoNeed]}, mulai {startsOn}
          {once ? `, tenggat ${dueDate}` : ''}, untuk {(usePeople
            ? people.map((id) => personName.get(id))
            : targets.map((t) => `${positionName.get(t.positionId)} di ${branchName.get(t.branchId)}`)).join('; ') || '(belum ada sasaran)'}.
        </p>
        <p className="text-sm text-ink-muted">Perkiraan jatah tiap orang: {QUOTA_HINT[kind]}.</p>
        {error && <Alert tone="danger">{error}</Alert>}
        <Button loading={busy} disabled={usePeople ? !people.length : !targets.length} onClick={save}>Simpan tugas</Button>
      </Step>
    </div>
  );
}
