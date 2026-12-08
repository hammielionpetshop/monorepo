'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { QueueHold } from '@/components/queue';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { HoldButton } from '@/components/ui/hold-button';
import { Alert, Badge, Card } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { BODY_MAX, CHANGE_MAX, FILES_MAX, FOLLOWUPS_MAX, TITLE_MAX, publishProblem, targetProblem, type FollowUp, type NoteInput, type NoteTarget } from '../rules/meetings';
import type { NoteFile } from '../server/data';
import type { NoteEditor } from '../server/screens';
import type { NotePreview } from '../server/write';
import { dateText } from './shared';

const STEPS = ['Isi', 'Sasaran', 'Tindak lanjut'] as const;
const TARGET_LABELS: Record<NoteTarget['kind'], string> = {
  ALL: 'Semua karyawan', GROUP: 'Cabang dan/atau jabatan tertentu', PEOPLE: 'Orang tertentu', OFFICE: 'Khusus HR & Pemilik/GM',
};

const toggle = (list: number[], id: number) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

/** KIN-L33 Tulis / Ubah Catatan Rapat: Isi → Sasaran → Tindak lanjut, lalu simpan draf atau terbitkan. */
export function NoteEditorView({ editor }: { editor: NoteEditor }) {
  const router = useRouter();
  const toast = useToast();
  const revising = editor.baseVersion > 0;
  const [noteId, setNoteId] = useState(editor.noteId);
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState(editor.input.title);
  const [metOn, setMetOn] = useState(editor.input.metOn);
  const [body, setBody] = useState(editor.input.body);
  const [files, setFiles] = useState<NoteFile[]>(editor.files);
  const [uploading, setUploading] = useState(false);
  const initial = editor.input.target;
  const [kind, setKind] = useState<NoteTarget['kind']>(initial.kind);
  const [branchIds, setBranchIds] = useState<number[]>(initial.kind === 'GROUP' ? initial.branchIds : []);
  const [positionIds, setPositionIds] = useState<number[]>(initial.kind === 'GROUP' ? initial.positionIds : []);
  const [employeeIds, setEmployeeIds] = useState<number[]>(initial.kind === 'PEOPLE' ? initial.employeeIds : []);
  const [followUps, setFollowUps] = useState<FollowUp[]>(editor.input.followUps);
  const [summary, setSummary] = useState('');
  const [preview, setPreview] = useState<NotePreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const target: NoteTarget = kind === 'GROUP' ? { kind, branchIds, positionIds } : kind === 'PEOPLE' ? { kind, employeeIds } : { kind };
  const input: NoteInput = { title, metOn, body, target, fileIds: files.map((f) => f.fileId), followUps };
  const previewKey = JSON.stringify({ target, followUps: followUps.map(({ targets, people }) => ({ targets, people })) });

  useEffect(() => {
    if (step < 1) return;
    let stale = false;
    void postJson('/api/meeting-notes', { kind: 'preview', ...JSON.parse(previewKey) }).then((res) => {
      if (!stale && res.ok) setPreview(res.data as unknown as NotePreview);
    });
    return () => { stale = true; };
  }, [step, previewKey]);

  async function upload(list: FileList | null) {
    if (!list?.length) return;
    setError(null);
    setUploading(true);
    let next = files;
    for (const file of Array.from(list)) {
      if (next.length >= FILES_MAX) { setError(`Lampiran paling banyak ${FILES_MAX}.`); break; }
      const form = new FormData();
      form.append('file', file);
      const res = await postJson('/api/meeting-notes/files', form);
      if (!res.ok) { setError(`${file.name}: ${res.error ?? 'gagal diunggah.'}`); break; }
      next = [...next, res.data as unknown as NoteFile];
      setFiles(next);
    }
    setUploading(false);
    if (fileInput.current) fileInput.current.value = '';
  }

  async function saveDraft(): Promise<number | null> {
    const res = await postJson('/api/meeting-notes', { kind: 'draft.save', noteId, input });
    if (!res.ok) { setError(res.error ?? 'Gagal menyimpan draf.'); return null; }
    const id = Number(res.data?.id);
    if (!noteId) {
      setNoteId(id);
      window.history.replaceState(null, '', `/meeting-notes/office/${id}/edit`);
    }
    return id;
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    await action();
    setBusy(false);
  }

  const onSaveDraft = () => run(async () => { if (await saveDraft()) toast('Draf tersimpan. Hanya HR, Pemilik, dan GM yang melihat.', 'ok'); });

  const onPublish = () => run(async () => {
    const id = await saveDraft();
    if (!id) return;
    const res = await postJson('/api/meeting-notes', { kind: 'publish', noteId: id });
    if (!res.ok) return setError(res.error ?? 'Gagal menerbitkan.');
    toast(`Terbit ke ${res.data?.recipients ?? 0} orang.`, 'ok');
    router.push(`/meeting-notes/${id}`);
    router.refresh();
  });

  const onRevise = () => run(async () => {
    const res = await postJson('/api/meeting-notes', { kind: 'revise', noteId, baseVersion: editor.baseVersion, input, summary });
    if (!res.ok) return setError(res.error ?? 'Gagal menyimpan perubahan.');
    toast(`Versi ${res.data?.version} terbit. Sasaran diberi tahu.`, 'ok');
    router.push(`/meeting-notes/${noteId}`);
    router.refresh();
  });

  const onRule = () => run(async () => {
    const id = revising ? noteId : await saveDraft();
    if (!id) return;
    const res = await postJson('/api/meeting-notes', { kind: 'rule.start', noteId: id });
    if (!res.ok) return setError(res.error ?? 'Gagal membuka Papan.');
    router.push(`/announcements/rules/drafts/${res.data?.draftId}`);
  });

  function next() {
    setError(null);
    if (step === 0) {
      const problem = publishProblem({ ...input, target: { kind: 'ALL' }, followUps: [] }, editor.today);
      if (problem) return setError(problem);
    }
    if (step === 1) {
      const problem = targetProblem(target);
      if (problem) return setError(problem);
    }
    setStep((n) => n + 1);
  }

  return (
    <Card className="max-w-3xl space-y-5">
      <QueueHold />
      {revising && <Alert tone="warn">Mengubah versi {editor.baseVersion}. Perubahan menjadi versi baru, dan sasaran diberi tahu apa yang berubah. Versi lama tetap bisa dilihat.</Alert>}
      <ol className="flex flex-wrap gap-2 text-sm">
        {STEPS.map((label, index) => <li key={label} className={index === step ? 'font-semibold text-brand-700' : 'text-ink-muted'}>{index + 1}. {label}</li>)}
      </ol>

      {step === 0 && (
        <div className="space-y-4">
          <Field id="note-title" label="Judul" required>
            <Input id="note-title" value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} required minLength={3} placeholder="Contoh: Rapat bulanan cabang Raja" />
          </Field>
          <Field id="note-date" label="Tanggal rapat" required>
            <Input id="note-date" type="date" max={editor.today} value={metOn} onChange={(e) => setMetOn(e.target.value)} required />
          </Field>
          <Field id="note-body" label="Isi" required hint={`Hasil rapat dengan bahasa sehari-hari. ${[...body].length}/${BODY_MAX} huruf.`}>
            <Textarea id="note-body" rows={12} value={body} maxLength={BODY_MAX} onChange={(e) => setBody(e.target.value)} required />
          </Field>
          <div className="space-y-2">
            <p className="text-sm font-medium">Lampiran ({files.length}/{FILES_MAX})</p>
            <p className="text-xs text-ink-muted">Foto (JPG, PNG, WebP) atau PDF, paling besar 10 MB per berkas.</p>
            {files.length > 0 && (
              <ul className="space-y-1 text-sm">
                {files.map((file) => (
                  <li key={file.fileId} className="flex flex-wrap items-center gap-2">
                    <Badge>{file.pdf ? 'PDF' : 'Foto'}</Badge>
                    <a href={`/api/meeting-notes/files/${file.fileId}`} target="_blank" rel="noreferrer" className="break-all text-brand-700 underline">{file.name}</a>
                    <Button size="sm" variant="ghost" onClick={() => setFiles(files.filter((f) => f.fileId !== file.fileId))}>Hapus</Button>
                  </li>
                ))}
              </ul>
            )}
            <input ref={fileInput} type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden" onChange={(e) => upload(e.target.files)} />
            <Button size="sm" variant="secondary" loading={uploading} disabled={files.length >= FILES_MAX} onClick={() => fileInput.current?.click()}>Tambah lampiran</Button>
          </div>
          {editor.canWriteRule && (
            <div className="space-y-2 rounded-lg border border-line p-3">
              <p className="text-sm">Aturan dan SOP tidak ditulis di sini, supaya punya tanggal berlaku dan tanda sudah dibaca.</p>
              <Button size="sm" variant="secondary" loading={busy} onClick={onRule}>Ini aturan baru? Tulis di Papan Perubahan Aturan</Button>
              <p className="text-xs text-ink-muted">
                {revising ? 'Perubahan di layar ini yang belum diterbitkan tidak ikut tersimpan.' : 'Draf catatan ini disimpan dulu, lalu konsep aturan dibuka dengan judul terisi.'}
              </p>
            </div>
          )}
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Sasaran: hanya mereka yang bisa membaca catatan ini</legend>
            {(Object.keys(TARGET_LABELS) as NoteTarget['kind'][]).map((k) => (
              <label key={k} className="flex items-center gap-2 text-sm"><input type="radio" name="target" checked={kind === k} onChange={() => setKind(k)} required /> {TARGET_LABELS[k]}</label>
            ))}
          </fieldset>
          {kind === 'GROUP' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <CheckList legend="Cabang" hint="(kosong = semua cabang)" options={editor.branches} value={branchIds} onToggle={(id) => setBranchIds(toggle(branchIds, id))} />
              <CheckList legend="Jabatan" hint="(kosong = semua jabatan)" options={editor.positions} value={positionIds} onToggle={(id) => setPositionIds(toggle(positionIds, id))} />
            </div>
          )}
          {kind === 'PEOPLE' && <PeoplePicker id="note-people" editor={editor} options={editor.people} value={employeeIds} onChange={setEmployeeIds} />}
          <p className="text-sm">Penerima hari ini: <strong>{preview ? `${preview.recipients} orang` : 'menghitung…'}</strong></p>
          <p className="text-xs text-ink-muted">
            {revising ? 'Bila sasaran tidak diubah, penerimanya tetap. Yang dikeluarkan tidak bisa lagi membuka catatan ini; yang baru masuk hanya melihat mulai versi ini.'
              : 'Daftar penerima disalin saat terbit. Karyawan yang masuk sesudahnya tidak otomatis melihat catatan ini.'}
          </p>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          {editor.existingTasks.length > 0 && (
            <div className="space-y-1 text-sm">
              <p className="font-medium">Tindak lanjut yang sudah ada</p>
              <ul className="list-disc space-y-1 pl-5">
                {editor.existingTasks.map((t) => <li key={t.taskId}>{t.title} · {t.targets.join(', ')} · tenggat {dateText(t.dueDate)} · {t.label}</li>)}
              </ul>
              <p className="text-xs text-ink-muted">Ubah tenggat dan hentikan lewat Kantor › Tugas Tim.</p>
            </div>
          )}
          <p className="text-sm text-ink-muted">{revising ? 'Tambah tugas baru bila perlu.' : 'Boleh kosong.'} Setiap baris menjadi tugas sekali jalan di Tugas Saya saat catatan terbit.</p>
          {!editor.task?.titles.length ? (
            <Alert tone="warn">Belum ada judul aktif di Master Judul, atau Anda tidak berhak membuat tugas.</Alert>
          ) : (
            <>
              {followUps.map((row, index) => (
                <FollowUpRow key={index} index={index} row={row} editor={editor} onChange={(value) => setFollowUps(followUps.map((r, i) => (i === index ? value : r)))}
                  onRemove={() => setFollowUps(followUps.filter((_, i) => i !== index))} />
              ))}
              <Button size="sm" variant="secondary" disabled={followUps.length >= FOLLOWUPS_MAX} onClick={() => {
                const first = editor.task!.titles[0];
                setFollowUps([...followUps, { titleId: first.id, photoNeed: first.photoNeed, dueDate: editor.today, targets: [], people: [] }]);
              }}>Tambah tugas tindak lanjut</Button>
            </>
          )}
          {!!preview?.outsiders.length && (
            <Alert tone="warn" title={`${preview.outsiders.length} orang penerima tugas bukan sasaran catatan ini`}>
              <p>{preview.outsiders.map((p) => p.name).join(', ')}. Mereka mendapat tugasnya, tetapi tidak bisa membaca isi catatan.</p>
              {kind === 'PEOPLE' && (
                <Button size="sm" variant="secondary" className="mt-2" onClick={() => setEmployeeIds([...new Set([...employeeIds, ...preview.outsiders.map((p) => p.employeeId)])])}>Tambahkan ke sasaran</Button>
              )}
            </Alert>
          )}
          {revising && (
            <Field id="note-summary" label="Apa yang berubah" required hint={`Dikirim ke sasaran. 5–${CHANGE_MAX} huruf.`}>
              <Textarea id="note-summary" rows={2} value={summary} maxLength={CHANGE_MAX} onChange={(e) => setSummary(e.target.value)} required minLength={5} placeholder="Contoh: jam rapat berikutnya diperbaiki" />
            </Field>
          )}
          <p className="text-sm">Terbit ke <strong>{preview ? `${preview.recipients} orang` : '…'}</strong>{followUps.length ? `, dengan ${followUps.length} tugas ${revising ? 'baru' : 'tindak lanjut'}` : ''}.</p>
        </div>
      )}

      {error && <Alert tone="danger">{error}</Alert>}
      <div className="flex flex-wrap gap-2">
        {step > 0 && <Button variant="ghost" onClick={() => { setError(null); setStep((n) => n - 1); }}>Kembali</Button>}
        {step < 2 && <Button disabled={uploading} data-check-required onClick={next}>Lanjut</Button>}
        {!revising && <Button variant="secondary" loading={busy} disabled={uploading} onClick={onSaveDraft}>Simpan draf</Button>}
        {step === 2 && (revising
          ? <HoldButton loading={busy} data-check-required onClick={onRevise}>Terbitkan perubahan</HoldButton>
          : <HoldButton loading={busy} data-check-required onClick={onPublish}>Terbitkan</HoldButton>)}
      </div>
    </Card>
  );
}

function CheckList({ legend, hint, options, value, onToggle }: {
  legend: string; hint: string; options: { id: number; name: string }[]; value: number[]; onToggle: (id: number) => void;
}) {
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-sm font-medium">{legend} <span className="font-normal text-ink-muted">{hint}</span></legend>
      {options.map((o) => (
        <label key={o.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value.includes(o.id)} onChange={() => onToggle(o.id)} /> {o.name}</label>
      ))}
    </fieldset>
  );
}

function PeoplePicker({ id, editor, options, value, onChange }: {
  id: string; editor: NoteEditor; options: { employeeId: number; name: string; branchId: number | null }[]; value: number[]; onChange: (ids: number[]) => void;
}) {
  const branchName = new Map(editor.branches.map((b) => [b.id, b.name]));
  const names = new Map(editor.people.map((p) => [p.employeeId, p.name]));
  return (
    <div className="space-y-2">
      <Field id={id} label="Orang">
        <Select id={id} value="" onChange={(e) => { if (e.target.value) onChange([...value, Number(e.target.value)]); }}>
          <option value="">Pilih orang untuk ditambahkan</option>
          {options.filter((p) => !value.includes(p.employeeId)).map((p) => (
            <option key={p.employeeId} value={p.employeeId}>{p.name}{p.branchId != null ? ` · ${branchName.get(p.branchId) ?? ''}` : ''}</option>
          ))}
        </Select>
      </Field>
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2 text-sm">
          {value.map((personId) => (
            <li key={personId} className="flex items-center gap-1 rounded-lg border border-line px-2">
              {names.get(personId) ?? `#${personId} (sudah tidak aktif)`}
              <Button size="sm" variant="ghost" onClick={() => onChange(value.filter((x) => x !== personId))}>Hapus</Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FollowUpRow({ index, row, editor, onChange, onRemove }: {
  index: number; row: FollowUp; editor: NoteEditor; onChange: (row: FollowUp) => void; onRemove: () => void;
}) {
  const task = editor.task!;
  const [byPeople, setByPeople] = useState(row.targets.length === 0);
  const [branchId, setBranchId] = useState<number | null>(task.branches[0]?.id ?? null);
  const [positionId, setPositionId] = useState<number | null>(null);
  const branchName = new Map(task.branches.map((b) => [b.id, b.name]));
  const positionName = new Map(task.positions.map((p) => [p.id, p.name]));
  function switchTo(people: boolean) {
    setByPeople(people);
    onChange({ ...row, targets: [], people: [] });
  }
  return (
    <div className="space-y-3 rounded-lg border border-line p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">Baris {index + 1}</p>
        <Button size="sm" variant="ghost" onClick={onRemove}>Hapus baris</Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field id={`fu-title-${index}`} label="Judul">
          <Select id={`fu-title-${index}`} value={row.titleId} onChange={(e) => {
            const title = task.titles.find((t) => t.id === Number(e.target.value));
            if (title) onChange({ ...row, titleId: title.id, photoNeed: title.photoNeed });
          }}>
            {!task.titles.some((t) => t.id === row.titleId) && <option value={row.titleId}>(judul nonaktif)</option>}
            {task.titles.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
        </Field>
        <Field id={`fu-photo-${index}`} label="Kebutuhan foto">
          <Select id={`fu-photo-${index}`} value={row.photoNeed} onChange={(e) => onChange({ ...row, photoNeed: e.target.value })}>
            {editor.photoNeeds.map((need) => <option key={need.value} value={need.value}>{need.label}</option>)}
          </Select>
        </Field>
        <Field id={`fu-due-${index}`} label="Tenggat" required>
          <Input id={`fu-due-${index}`} type="date" min={editor.today} value={row.dueDate} onChange={(e) => onChange({ ...row, dueDate: e.target.value })} required />
        </Field>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={byPeople ? 'primary' : 'secondary'} onClick={() => switchTo(true)}>Orang tertentu</Button>
        <Button size="sm" variant={byPeople ? 'secondary' : 'primary'} onClick={() => switchTo(false)}>Jabatan per cabang</Button>
      </div>
      {byPeople ? (
        <PeoplePicker id={`fu-people-${index}`} editor={editor} options={task.people} value={row.people} onChange={(people) => onChange({ ...row, people, targets: [] })} />
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-end gap-2">
            <Field id={`fu-branch-${index}`} label="Cabang">
              <Select id={`fu-branch-${index}`} value={branchId ?? ''} onChange={(e) => setBranchId(Number(e.target.value))}>
                {task.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </Field>
            <Field id={`fu-position-${index}`} label="Jabatan">
              <Select id={`fu-position-${index}`} value={positionId ?? ''} onChange={(e) => setPositionId(e.target.value ? Number(e.target.value) : null)}>
                <option value="">Pilih jabatan</option>
                {task.positions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
            </Field>
            <Button size="sm" variant="secondary" disabled={branchId == null || positionId == null} onClick={() => {
              if (branchId == null || positionId == null || row.targets.some((t) => t.branchId === branchId && t.positionId === positionId)) return;
              onChange({ ...row, people: [], targets: [...row.targets, { branchId, positionId }] });
            }}>Tambah sasaran</Button>
          </div>
          <ul className="space-y-1 text-sm">
            {row.targets.map((t) => (
              <li key={`${t.branchId}-${t.positionId}`} className="flex items-center gap-2">
                {positionName.get(t.positionId) ?? '?'} · {branchName.get(t.branchId) ?? '?'}
                <Button size="sm" variant="ghost" onClick={() => onChange({ ...row, targets: row.targets.filter((x) => x !== t) })}>Hapus</Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
