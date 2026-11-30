'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LiveCamera, readLocation } from '@/components/live-camera';
import { Button } from '@/components/ui/button';
import { Field, Textarea } from '@/components/ui/field';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert, Badge, Card, EmptyState } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { NOTE_MAX, PHOTOS_MAX } from '../rules/tasks';
import { STAGE_LABELS, type OnceStage } from '../rules/once';
import { dhashFromGray } from '../rules/guard';
import type { MyOnceCard } from '../server/once';
import type { MyRackCard } from '../server/racks';
import type { MyTaskCard, MyTasksScreen } from '../server/reports';
import { ReportList, dateLabel, when } from './report-list';

type Shot = { blob: Blob; takenAt: Date; url: string; dhash: string };

function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

function countdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h ? `${h} jam ${m} menit` : `${m}:${String(s).padStart(2, '0')}`;
}

/** Sisa waktu sampai 23.59.59 WIB hari ini (rangkaian gugur sesudahnya, TG3). */
function untilMidnightWib(now: number): number {
  const wib = new Date(now + 7 * 3600_000);
  const end = Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate(), 23, 59, 59) - 7 * 3600_000;
  return end - now;
}

/** Yang dibutuhkan alur lapor dari kartu tugas rutin atau sekali jalan. */
type ReportTarget = Pick<MyTaskCard, 'taskId' | 'title' | 'howTo' | 'photoNeed' | 'waiting'> & { rackId?: number };

/** KIN-L21 Lapor Tugas: kamera aplikasi saja (tanpa galeri), 1–4 foto, catatan pilihan. `stage` = tugas sekali jalan. */
function ReportFlow({ card, stage, onDone, onClose }: { card: ReportTarget; stage?: OnceStage; onDone: (message: string) => void; onClose: () => void }) {
  const now = useNow(1000);
  const [shots, setShots] = useState<Shot[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const after = card.waiting;
  const step = after ? 'AFTER' : card.photoNeed === 'BEFORE_AFTER' ? 'BEFORE' : card.photoNeed;
  const needCount = after ? after.beforeCount : null;
  const waitMs = after ? new Date(after.afterAllowedAt).getTime() - now : 0;
  const finalStep = step !== 'BEFORE';
  const photosOk = step === 'NONE' || (shots.length >= 1 && (needCount == null || shots.length === needCount));

  function addShot(blob: Blob, gray: number[]) {
    setError(null);
    const dhash = dhashFromGray(gray);
    setShots((list) => (list.length >= (needCount ?? PHOTOS_MAX) ? list : [...list, { blob, takenAt: new Date(), url: URL.createObjectURL(blob), dhash }]));
  }

  async function send() {
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.append('step', step);
    if (card.rackId != null) form.append('rackId', String(card.rackId));
    else form.append('taskId', String(card.taskId));
    if (stage) form.append('stage', stage);
    if (after) form.append('reportId', String(after.reportId));
    if (finalStep && note.trim()) form.append('note', note.trim());
    if (finalStep) {
      const location = await readLocation();
      if (location) {
        form.append('latitude', String(location.latitude));
        form.append('longitude', String(location.longitude));
        form.append('accuracy', String(location.accuracy));
      }
    }
    shots.forEach((shot, n) => {
      form.append(`photo${n}`, shot.blob, `foto${n}.jpg`);
      form.append(`takenAt${n}`, shot.takenAt.toISOString());
      form.append(`dhash${n}`, shot.dhash);
    });
    const result = await postJson('/api/tasks/report', form);
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal mengirim laporan.');
    const clock = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date());
    onDone(step === 'BEFORE' ? 'Foto sebelum terkirim. Kerjakan tugasnya, lalu kirim foto sesudah.'
      : stage === 'FINAL' ? `Laporan akhir ${card.title} terkirim ${clock}. Menunggu diperiksa.`
        : stage === 'PROGRESS' ? `Progres ${card.title} tercatat ${clock}.`
          : card.rackId != null ? `${card.title} tercatat dirapikan ${clock}.` : `Tugas ${card.title} tercatat selesai ${clock}.`);
  }

  const heading = `${stage && !after ? `${STAGE_LABELS[stage]} · ` : ''}${step === 'BEFORE' ? 'Langkah 1 · Foto sebelum' : step === 'AFTER' ? 'Langkah 2 · Foto sesudah' : step === 'ONE' ? 'Foto hasil kerja' : 'Tandai selesai'}`;
  return (
    <Card className="mx-auto max-w-md space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">{card.title}</h2>
          <p className="text-sm text-ink-muted">{heading}</p>
        </div>
        <Button size="sm" variant="ghost" onClick={onClose}>Tutup</Button>
      </div>
      {card.howTo && <p className="text-sm">{card.howTo}</p>}
      {error && <Alert tone="danger">{error}</Alert>}
      {step === 'AFTER' && waitMs > 0 ? (
        <Alert tone="warn">Foto sesudah bisa dikirim dalam {countdown(waitMs)} (jarak minimal sesudah foto sebelum).</Alert>
      ) : step !== 'NONE' && (
        <>
          {shots.length < (needCount ?? PHOTOS_MAX) && <LiveCamera onPhoto={addShot} onError={setError} label={`Ambil foto ${shots.length + 1}`} />}
          <p className="text-sm text-ink-muted">
            {needCount != null ? `Ambil ${needCount} foto sesudah (sama dengan foto sebelum).` : `1 sampai ${PHOTOS_MAX} foto. Foto hanya dari kamera, langsung dikirim.`}
          </p>
          {shots.length > 0 && (
            <div className="flex flex-wrap items-end gap-2">
              {shots.map((shot, n) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={n} src={shot.url} alt={`Foto ${n + 1}`} className="h-20 w-20 rounded object-cover" />
              ))}
              <Button size="sm" variant="ghost" onClick={() => setShots((list) => list.slice(0, -1))}>Hapus foto terakhir</Button>
            </div>
          )}
        </>
      )}
      {finalStep && (
        <Field id="task-note" label="Catatan (pilihan)">
          <Textarea id="task-note" value={note} maxLength={NOTE_MAX} rows={2} onChange={(e) => setNote(e.target.value)} />
        </Field>
      )}
      <Button block className="min-h-12" loading={busy} disabled={!photosOk || (step === 'AFTER' && waitMs > 0)} onClick={send}>
        {step === 'BEFORE' ? 'Kirim foto sebelum' : stage === 'FINAL' ? 'Kirim laporan akhir' : stage === 'PROGRESS' ? 'Kirim progres' : step === 'NONE' ? 'Tandai selesai' : 'Kirim, tugas selesai'}
      </Button>
    </Card>
  );
}

function TaskCard({ card, onOpen, onCancel, busy }: { card: MyTaskCard; onOpen: () => void; onCancel: (reportId: number) => void; busy: boolean }) {
  const now = useNow(30_000);
  const doneToday = card.todayReports.filter((r) => r.statusCode === 'DONE');
  return (
    <Card className="space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium">{card.title}</p>
          <p className="text-sm text-ink-muted">
            {card.kind} · {card.photoNeedLabel}{card.team ? ` · Tim${card.pic ? `, PIC ${card.pic}` : ''}` : ''}
          </p>
        </div>
        {card.slotDone ? <Badge tone="ok">Selesai {card.slotWord}</Badge> : card.waiting ? <Badge tone="warn">Menunggu foto sesudah</Badge> : <Badge tone="warn">Belum</Badge>}
      </div>
      {card.waiting && (
        <Alert tone="warn">
          Foto sebelum terkirim {when(card.waiting.beforeAt)}. Kirim foto sesudah sebelum pukul 23.59 (sisa {countdown(untilMidnightWib(now))}), kalau tidak
          rangkaian ini gugur.
        </Alert>
      )}
      {card.blocked && !card.slotDone && <p className="text-sm text-ink-muted">{card.blocked}</p>}
      <p className="text-xs text-ink-muted">
        Periode ini: {card.period.done} dari {card.period.quota} jatah dikerjakan{card.period.estimate ? ' (perkiraan)' : ''}
        {card.period.fallen ? ` · ${card.period.fallen} gugur` : ''}
      </p>
      <div className="flex flex-wrap gap-2">
        {card.waiting && <Button className="min-h-11" onClick={onOpen}>Kirim foto sesudah</Button>}
        {card.canReport && <Button className="min-h-11" onClick={onOpen}>{card.photoNeed === 'NONE' ? 'Tandai selesai' : 'Lapor'}</Button>}
        {card.waiting && (
          <Button variant="ghost" loading={busy} onClick={() => onCancel(card.waiting!.reportId)}>Batalkan foto sebelum</Button>
        )}
        {doneToday.map((report) => (
          <Button key={report.id} variant="ghost" loading={busy} onClick={() => onCancel(report.id)}>Batalkan laporan {when(report.doneAt!)}</Button>
        ))}
      </div>
    </Card>
  );
}

/** Bagian "Rak saya" (spec F4-2 §5, KIN-L20/L30): penanggung jawab rak melapor sebelum–sesudah. */
function RackCard({ card, onOpen, onCancel, busy }: { card: MyRackCard; onOpen: () => void; onCancel: (reportId: number) => void; busy: boolean }) {
  const now = useNow(30_000);
  const doneToday = card.todayReports.filter((r) => r.statusCode === 'DONE');
  return (
    <Card className="space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium">Rak {card.name}</p>
          <p className="text-sm text-ink-muted">{card.scheduleLabel} · Sebelum dan sesudah{card.week ? ` · minggu ini ${card.week.done} dari ${card.week.quota}` : ''}</p>
        </div>
        {doneToday.length ? <Badge tone="ok">Dirapikan hari ini</Badge> : card.waiting ? <Badge tone="warn">Menunggu foto sesudah</Badge> : <Badge tone="warn">Belum</Badge>}
      </div>
      {card.waiting && (
        <Alert tone="warn">
          Foto sebelum terkirim {when(card.waiting.beforeAt)}. Kirim foto sesudah sebelum pukul 23.59 (sisa {countdown(untilMidnightWib(now))}), kalau tidak
          rangkaian ini gugur.
        </Alert>
      )}
      {card.blocked && <p className="text-sm text-ink-muted">{card.blocked}</p>}
      {card.note && <p className="text-sm text-ink-muted">{card.note}</p>}
      <p className="text-xs text-ink-muted">
        Periode ini: rak {card.period.done} dari {card.period.quota} jatah{card.period.estimate ? ' (perkiraan)' : ''}{card.period.fallen ? ` · ${card.period.fallen} gugur` : ''}
      </p>
      <div className="flex flex-wrap gap-2">
        {card.waiting && <Button className="min-h-11" onClick={onOpen}>Kirim foto sesudah</Button>}
        {card.canReport && <Button className="min-h-11" onClick={onOpen}>Lapor rak</Button>}
        {card.waiting && <Button variant="ghost" loading={busy} onClick={() => onCancel(card.waiting!.reportId)}>Batalkan foto sebelum</Button>}
        {doneToday.map((report) => (
          <Button key={report.id} variant="ghost" loading={busy} onClick={() => onCancel(report.id)}>Batalkan laporan {when(report.doneAt!)}</Button>
        ))}
      </div>
    </Card>
  );
}

const STATE_TONE: Record<MyOnceCard['state'], 'ok' | 'warn' | 'danger' | 'info'> = { OPEN: 'warn', WAITING_REVIEW: 'info', REVISION: 'danger', APPROVED: 'ok' };

/** Kartu tugas sekali jalan (spec F4-1 §6): tenggat, progres, status pemeriksaan, catatan revisi. */
function OnceCard({ card, meeting, today, onOpen, onCancel, busy }: { card: MyOnceCard; meeting?: TaskMeetingLink; today: string; onOpen: (stage: OnceStage | null) => void; onCancel: (reportId: number) => void; busy: boolean }) {
  const now = useNow(30_000);
  const cancellable = card.reports.filter((r) => r.statusCode === 'DONE' && !r.review && r.workDate === today);
  return (
    <Card className="space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium">{card.title}</p>
          <p className="text-sm text-ink-muted">
            Tenggat {dateLabel(card.dueDate)} · {card.photoNeedLabel}{card.team ? ` · Tim${card.pic ? `, PIC ${card.pic}` : ''}` : ''}
            {card.progressCount ? ` · ${card.progressCount} progres` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-1">
          <Badge tone={STATE_TONE[card.state]}>{card.stateLabel}</Badge>
          {card.late && <Badge tone="danger">Terlambat</Badge>}
          {card.overdue && <Badge tone="danger">Lewat tenggat</Badge>}
        </div>
      </div>
      {meeting && (
        <p className="text-sm text-ink-muted">
          Dari rapat{meeting.title ? <>: <Link href={meeting.href!} prefetch={false} className="text-brand-700 underline">{meeting.title}</Link></> : ''}
        </p>
      )}
      {card.howTo && <p className="text-sm">{card.howTo}</p>}
      {card.revisionNote && <Alert tone="danger">Catatan revisi: {card.revisionNote}</Alert>}
      {card.waiting && (
        <Alert tone="warn">
          Foto sebelum terkirim {when(card.waiting.beforeAt)}. Kirim foto sesudah sebelum pukul 23.59 (sisa {countdown(untilMidnightWib(now))}), kalau tidak
          rangkaian ini gugur.
        </Alert>
      )}
      {card.blocked && <p className="text-sm text-ink-muted">{card.blocked}</p>}
      <div className="flex flex-wrap gap-2">
        {card.waiting && <Button className="min-h-11" onClick={() => onOpen(null)}>Kirim foto sesudah</Button>}
        {card.canReport && <Button className="min-h-11" variant="secondary" onClick={() => onOpen('PROGRESS')}>Lapor progres</Button>}
        {card.canFinal && <Button className="min-h-11" onClick={() => onOpen('FINAL')}>{card.state === 'REVISION' ? 'Kirim laporan akhir baru' : 'Laporan akhir'}</Button>}
        {card.waiting && <Button variant="ghost" loading={busy} onClick={() => onCancel(card.waiting!.reportId)}>Batalkan foto sebelum</Button>}
        {cancellable.map((report) => (
          <Button key={report.id} variant="ghost" loading={busy} onClick={() => onCancel(report.id)}>Batalkan {report.stage?.toLowerCase()} {when(report.doneAt!)}</Button>
        ))}
      </div>
      {card.reports.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-ink-muted">Laporan ({card.reports.length})</summary>
          <div className="mt-2"><ReportList items={card.reports} /></div>
        </details>
      )}
    </Card>
  );
}

type Tab = 'today' | 'once' | 'history';

/** Catatan rapat asal tugas tindak lanjut; judul kosong bila orang ini bukan sasaran catatannya (spec F4-6 §4). */
export type TaskMeetingLink = { title: string | null; href: string | null };

/** KIN-L20 Tugas Saya (HP): tab Hari ini, Sekali jalan, dan Riwayat periode ini. */
export function MyTasksView({ screen, initialTab = 'today', meetings = {} }: { screen: MyTasksScreen; initialTab?: Tab; meetings?: Record<number, TaskMeetingLink> }) {
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [open, setOpen] = useState<{ card: ReportTarget; stage?: OnceStage } | null>(null);
  const [busy, setBusy] = useState(false);

  async function cancel(reportId: number, rack = false) {
    setBusy(true);
    const result = await postJson('/api/tasks', { kind: rack ? 'rack.cancel' : 'cancel', reportId });
    setBusy(false);
    if (!result.ok) return toast(result.error ?? 'Gagal membatalkan.', 'danger');
    toast('Laporan dibatalkan. Anda boleh lapor ulang hari ini.', 'ok');
    router.refresh();
  }

  if (open) {
    return (
      <ReportFlow card={open.card} stage={open.stage} onClose={() => setOpen(null)} onDone={(message) => {
        toast(message, 'ok');
        setOpen(null);
        router.refresh();
      }} />
    );
  }
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Button variant={tab === 'today' ? 'primary' : 'secondary'} onClick={() => setTab('today')}>Hari ini <NewBadge feature="/tasks/mine" /></Button>
        <Button variant={tab === 'once' ? 'primary' : 'secondary'} onClick={() => setTab('once')}>
          Sekali jalan{screen.once.length ? ` (${screen.once.length})` : ''} <NewBadge feature="fitur/tugas-sekali-jalan" />
        </Button>
        <Button variant={tab === 'history' ? 'primary' : 'secondary'} onClick={() => setTab('history')}>Riwayat</Button>
      </div>
      {tab === 'once' ? (
        screen.once.length === 0 ? (
          <Card><EmptyState title="Belum ada tugas sekali jalan.">Tugas bertenggat dari kepala cabang atau HR muncul di sini.</EmptyState></Card>
        ) : (
          <>
            <p className="text-sm text-ink-muted">Lapor progres kapan saja, lalu kirim laporan akhir untuk diperiksa. Lewat tenggat tetap bisa dilapor, bertanda Terlambat.</p>
            {screen.once.map((card) => (
              <OnceCard key={`${card.taskId}-${card.branchId}`} card={card} meeting={meetings[card.taskId]} today={screen.today} busy={busy} onCancel={cancel}
                onOpen={(stage) => setOpen({ card, stage: stage ?? undefined })} />
            ))}
          </>
        )
      ) : tab === 'today' ? (
        screen.cards.length === 0 && screen.racks.length === 0 ? (
          <Card><EmptyState title="Belum ada tugas untukmu.">Tugas muncul di sini bila kepala cabang atau HR membuat tugas untuk jabatanmu.</EmptyState></Card>
        ) : (
          <>
            <p className="text-sm text-ink-muted">Lapor hanya untuk hari ini. Lupa lapor berarti jatah itu tidak dikerjakan.</p>
            {screen.cards.map((card) => (
              <TaskCard key={`${card.taskId}-${card.branchId}`} card={card} busy={busy} onOpen={() => setOpen({ card })} onCancel={cancel} />
            ))}
            {screen.racks.length > 0 && (
              <>
                <h2 className="pt-2 font-semibold">Rak saya <NewBadge feature="fitur/rak-saya" /></h2>
                {screen.racks.map((rack) => (
                  <RackCard key={rack.rackId} card={rack} busy={busy} onCancel={(id) => cancel(id, true)}
                    onOpen={() => setOpen({ card: { taskId: 0, rackId: rack.rackId, title: `Rak ${rack.name}`, howTo: null, photoNeed: 'BEFORE_AFTER', waiting: rack.waiting } })} />
                ))}
              </>
            )}
          </>
        )
      ) : (
        <Card className="space-y-2">
          <p className="text-sm text-ink-muted">Laporan saya periode {screen.periodLabel}.</p>
          <ReportList items={screen.history} showTitle />
        </Card>
      )}
    </div>
  );
}
