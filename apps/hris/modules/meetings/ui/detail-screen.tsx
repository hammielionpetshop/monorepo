'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, buttonClass } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Textarea } from '@/components/ui/field';
import { HoldButton } from '@/components/ui/hold-button';
import { Alert, Badge, Card } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import type { OnceTaskStatus } from '@/modules/tasks';
import { WITHDRAW_MAX, withdrawProblem } from '../rules/meetings';
import type { NoteDetail } from '../server/screens';
import { dateText, when } from './shared';

const toneOf = (t: OnceTaskStatus) => (t.stopped ? 'info' : t.done ? 'ok' : t.overdue ? 'danger' : 'warn');

/** KIN-L34 Rincian Catatan Rapat + KIN-L35 Tarik. */
export function NoteDetailView({ note }: { note: NoteDetail }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<'withdraw' | 'discard' | null>(null);
  const { content } = note;
  const old = !!content && content.version < content.latestVersion;

  async function act(body: Record<string, unknown>, done: string, href?: string) {
    setBusy(true);
    const res = await postJson('/api/meeting-notes', { noteId: note.id, ...body });
    setBusy(false);
    if (!res.ok) return toast(res.error ?? 'Gagal.', 'danger');
    setDialog(null);
    toast(done, 'ok');
    if (href) router.push(href);
    router.refresh();
  }

  async function startRule() {
    setBusy(true);
    const res = await postJson('/api/meeting-notes', { kind: 'rule.start', noteId: note.id });
    setBusy(false);
    if (!res.ok) return toast(res.error ?? 'Gagal membuka Papan.', 'danger');
    router.push(`/announcements/rules/drafts/${res.data?.draftId}`);
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {note.withdrawn && <Alert tone="danger" title={`Catatan ini ditarik ${when(note.withdrawn.at)}${note.withdrawn.by ? ` oleh ${note.withdrawn.by}` : ''}`}>Alasan: {note.withdrawn.reason}</Alert>}
      {note.status === 'DRAFT' && <Alert tone="warn">Masih draf. Hanya HR, Pemilik, dan GM yang melihat.</Alert>}
      {note.status === 'DISCARDED' && <Alert>Draf ini sudah dibuang.</Alert>}
      {note.manager && (note.status === 'DRAFT' || note.status === 'PUBLISHED') && (
        <div className="flex flex-wrap gap-2">
          <Link href={`/meeting-notes/office/${note.id}/edit`} prefetch={false} className={buttonClass({ size: 'sm' })}>{note.status === 'DRAFT' ? 'Lanjutkan draf' : 'Ubah'}</Link>
          {note.canWriteRule && note.status === 'PUBLISHED' && <Button size="sm" variant="secondary" loading={busy} onClick={startRule}>Tulis aturan di Papan</Button>}
          {note.status === 'DRAFT' ? <Button size="sm" variant="ghost" onClick={() => setDialog('discard')}>Buang draf</Button>
            : <Button size="sm" variant="ghost" onClick={() => setDialog('withdraw')}>Tarik</Button>}
        </div>
      )}
      {content && (
        <>
          {old && (
            <Alert tone="warn">
              Ini versi {content.version}, sudah diganti. <Link href={`/meeting-notes/${note.id}`} prefetch={false} className="underline">Lihat versi terakhir (versi {content.latestVersion})</Link>
            </Alert>
          )}
          {!old && content.changeSummary && <Alert title={`Diubah ${when(content.at)}`}>{content.changeSummary} ({content.changedParts.join(', ')})</Alert>}
          <Card className="space-y-3">
            <p className="text-sm text-ink-muted">
              Rapat {dateText(note.metOn)} · {content.version ? `versi ${content.version}` : 'draf'}{content.by ? ` · ${content.by}` : ''}, {when(content.at)}
            </p>
            <div className="whitespace-pre-wrap break-words">{content.body}</div>
            {content.files.length > 0 && (
              <div className="space-y-2">
                <h2 className="font-semibold">Lampiran</h2>
                <ul className="flex flex-wrap gap-3">
                  {content.files.map((file) => (
                    <li key={file.fileId}>
                      <a href={`/api/meeting-notes/files/${file.fileId}`} target="_blank" rel="noreferrer" className="block max-w-40 text-sm text-brand-700 underline">
                        {file.pdf ? <span className="mb-1 flex h-28 w-40 items-center justify-center rounded border border-line text-ink-muted no-underline">PDF</span>
                          // eslint-disable-next-line @next/next/no-img-element
                          : <img src={`/api/meeting-notes/files/${file.fileId}`} alt="" loading="lazy" className="mb-1 h-28 w-40 rounded object-cover" />}
                        <span className="break-all">{file.name}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="text-sm text-ink-muted">Sasaran: {content.targetText} ({content.recipients} orang)</p>
          </Card>
          {content.tasks.length > 0 && (
            <Card className="space-y-3">
              <h2 className="font-semibold">Tindak lanjut</h2>
              <ul className="space-y-2 text-sm">
                {content.tasks.map((t) => (
                  <li key={t.taskId} className="flex flex-wrap items-start justify-between gap-2">
                    <span><span className="font-medium">{t.title}</span><br /><span className="text-ink-muted">{t.targets.join(', ')} · tenggat {dateText(t.dueDate)}</span></span>
                    <span className="flex gap-1"><Badge tone={toneOf(t)}>{t.label}</Badge>{t.overdue && <Badge tone="danger">Lewat tenggat</Badge>}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {content.rules.length > 0 && (
            <Card className="space-y-2">
              <h2 className="font-semibold">Aturan terkait</h2>
              <ul className="space-y-1 text-sm">
                {content.rules.map((rule, n) => (
                  <li key={n} className="flex flex-wrap items-center gap-2">
                    {rule.href ? <Link href={rule.href} prefetch={false} className="text-brand-700 underline">{rule.title}</Link> : rule.title} <Badge>{rule.label}</Badge>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {content.history.length > 1 && (
            <Card className="space-y-2">
              <h2 className="font-semibold">Riwayat versi</h2>
              <ul className="space-y-2 text-sm">
                {content.history.map((v) => (
                  <li key={v.version}>
                    {v.version === content.version ? <span className="font-medium">Versi {v.version}</span>
                      : <Link href={`/meeting-notes/${note.id}?v=${v.version}`} prefetch={false} className="text-brand-700 underline">Versi {v.version}</Link>}
                    <span className="text-ink-muted"> · {when(v.at)}{v.by ? ` · ${v.by}` : ''}</span>
                    {v.changeSummary && <p className="text-ink-muted">{v.changeSummary} ({v.changedParts.join(', ')})</p>}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
      {dialog === 'withdraw' && (
        <WithdrawDialog note={note} busy={busy} onClose={() => setDialog(null)} onWithdraw={(reason) => act({ kind: 'withdraw', reason }, 'Catatan ditarik. Sasaran diberi tahu.')} />
      )}
      <Dialog open={dialog === 'discard'} onClose={() => setDialog(null)} title="Buang draf ini?" footer={(
        <>
          <Button variant="ghost" onClick={() => setDialog(null)}>Batal</Button>
          <Button loading={busy} onClick={() => act({ kind: 'draft.discard' }, 'Draf dibuang.', '/meeting-notes/office?tab=draft')}>Buang draf</Button>
        </>
      )}>
        <p className="text-sm">Draf yang dibuang tidak bisa dilanjutkan lagi.</p>
      </Dialog>
    </div>
  );
}

function WithdrawDialog({ note, busy, onClose, onWithdraw }: { note: NoteDetail; busy: boolean; onClose: () => void; onWithdraw: (reason: string) => void }) {
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState<1 | 2>(1);
  const [reason, setReason] = useState('');
  const [stopping, setStopping] = useState<number | null>(null);
  const [stopReason, setStopReason] = useState('');
  const [stopBusy, setStopBusy] = useState(false);
  const running = (note.content?.tasks ?? []).filter((t) => !t.stopped && !t.done);

  async function stop(taskId: number) {
    setStopBusy(true);
    const res = await postJson('/api/tasks', { kind: 'task.stop', id: taskId, from: note.today, reason: stopReason });
    setStopBusy(false);
    if (!res.ok) return toast(res.error ?? 'Gagal menghentikan tugas.', 'danger');
    setStopping(null);
    setStopReason('');
    toast('Tugas dihentikan mulai hari ini.', 'ok');
    router.refresh();
  }

  return (
    <Dialog open onClose={onClose} title={`Tarik catatan (${step}/2)`} footer={(
      <>
        <Button variant="ghost" onClick={step === 1 ? onClose : () => setStep(1)}>{step === 1 ? 'Batal' : 'Kembali'}</Button>
        {step === 1 ? <Button disabled={reason.trim().length >= 5 && withdrawProblem(reason) != null} data-check-required="#withdraw-reason-box" onClick={() => setStep(2)}>Lanjut</Button>
          : <HoldButton loading={busy} onClick={() => onWithdraw(reason)}>Tarik catatan</HoldButton>}
      </>
    )}>
      {step === 1 ? (
        <div className="space-y-4">
          <div id="withdraw-reason-box">
            <Field id="withdraw-reason" label="Alasan" required hint={`5–${WITHDRAW_MAX} huruf, dibaca sasaran.`}>
              <Textarea id="withdraw-reason" rows={3} maxLength={WITHDRAW_MAX} value={reason} onChange={(e) => setReason(e.target.value)} required minLength={5} />
            </Field>
          </div>
          {running.length > 0 && (
            <div className="space-y-2 text-sm">
              <p className="font-medium">Tugas yang tetap berjalan</p>
              <ul className="space-y-2">
                {running.map((t) => (
                  <li key={t.taskId} className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>{t.title} · {t.targets.join(', ')} · {t.label}</span>
                      {t.canStop && stopping !== t.taskId && <Button size="sm" variant="secondary" onClick={() => { setStopping(t.taskId); setStopReason(''); }}>Hentikan</Button>}
                    </div>
                    {stopping === t.taskId && (
                      <div data-required-scope className="space-y-2">
                        <Field id="stop-reason" label="Alasan menghentikan tugas" required><Textarea id="stop-reason" rows={2} value={stopReason} onChange={(e) => setStopReason(e.target.value)} required minLength={3} /></Field>
                        <div className="flex gap-2">
                          <Button size="sm" loading={stopBusy} data-check-required onClick={() => stop(t.taskId)}>Hentikan tugas</Button>
                          <Button size="sm" variant="ghost" onClick={() => setStopping(null)}>Batal</Button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <p className="text-sm">Sasaran diberi tahu dan hanya melihat judul serta alasannya. Catatan yang ditarik tidak bisa diterbitkan lagi. Tugas tindak lanjut tetap berjalan.</p>
      )}
    </Dialog>
  );
}
