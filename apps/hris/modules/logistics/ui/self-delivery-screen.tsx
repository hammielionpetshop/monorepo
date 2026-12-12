'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, buttonClass } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/field';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert, Badge, Card, EmptyState } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { usePhotoDraft, type PhotoDraft } from '@/lib/photo-drafts';
import { OTHER, type VisitOutcome } from '../rules/driver-trip';
import { rupiah } from '../rules/rates';
import { SELF_MAX_STOPS, SELF_STOP_TONES, gapMinutes } from '../rules/self-delivery';
import {
  CHOSEN_METHODS, PAYMENT_HINTS, PAYMENT_LABELS, cleanPayment, cleanPromise, leftToCollect, needsPromise, type ChosenMethod,
} from '../rules/store-payments';
import { wibDate } from '../rules/trip';
import type { SelfDeliveryScreenData, SelfStopView, SelfTask, SelfTripView } from '../server/self-delivery';
import { LiveCamera, photoForm, readLocation } from './capture';
import { PaymentCorrectForm, PromiseField, defaultPromise } from './payment-correct';
import { ReportForm } from './report-form';
import { RestoredPhotos, useHoldBack } from './hold-back';
import { HelpCard } from './help-card';
import { PhotoLink } from './photo-popup';

const API = '/api/logistics/self-delivery';
type Step =
  | { kind: 'start'; tasks: SelfTask[] }
  | { kind: 'deliver'; stop: SelfStopView }
  | { kind: 'outcome'; stop: SelfStopView; outcome: VisitOutcome }
  | { kind: 'finish' }
  | { kind: 'point'; stop: SelfStopView; pointKind: 'NEW' | 'CORRECTION' }
  | { kind: 'report'; stop: SelfStopView }
  | { kind: 'payment'; stop: SelfStopView }
  | null;

function Photo({ blob, alt }: { blob: Blob; alt: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={URL.createObjectURL(blob)} alt={alt} className="w-full rounded-lg" />;
}

/** Halaman Antar Sendiri (spec LT1 §15.2): satu layar satu tugas, seperti Trip Saya. */
export function SelfDeliveryScreen({ data }: { data: SelfDeliveryScreenData }) {
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState<Step>(null);
  const [helpBusy, setHelpBusy] = useState(false);
  const [helpError, setHelpError] = useState<string | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const done = (saved: boolean) => { setStep(null); if (saved) { setPicked([]); router.refresh(); } };
  // Perbantuan (owner 12 Des 2026): tombol yang sama dengan Siapkan Kiriman, satu Perbantuan untuk keduanya.
  async function sendHelp(body: unknown, message?: string) {
    setHelpBusy(true);
    setHelpError(null);
    const sent = await postJson('/api/logistics/load-reports', body);
    setHelpBusy(false);
    if (!sent.ok) {
      setHelpError(sent.error ?? 'Gagal menyimpan.');
      return false;
    }
    if (message) toast(message, 'ok');
    setPicked([]);
    router.refresh();
    return true;
  }
  const trip = data.running;
  // Tombol Kembali HP selama langkah terbuka: tanya dulu; foto tetap tersimpan di HP (Siapkan Kiriman Tahap 2).
  const holdBack = useHoldBack(step !== null, () => setStep(null));
  return <>{holdBack}{body()}</>;

  function body() {

  if (step?.kind === 'start') return <StartFlow tasks={step.tasks} onDone={done} />;
  if (step?.kind === 'deliver') return <DeliverFlow tripId={trip!.id} stop={step.stop} onDone={done} />;
  if (step?.kind === 'outcome') return <OutcomeFlow tripId={trip!.id} stop={step.stop} outcome={step.outcome} reasons={data.reasons[step.outcome]} onDone={done} />;
  if (step?.kind === 'finish') return <FinishFlow data={data} onDone={done} />;
  if (step?.kind === 'point') return <PointFlow tripId={trip!.id} stop={step.stop} pointKind={step.pointKind} limitM={data.pointAccuracyM} onDone={done} />;
  // Lapor masalah / retur dan koreksi cara bayar oleh PJ sebelum Foto 3 (spec LT1 §15.4 butir 2, 3).
  if (step?.kind === 'report') {
    return (
      <ReportForm destination={step.stop.destination} origins={[]} items={step.stop.items} endpoint={API} fields={{ action: 'self_report', tripId: trip!.id, stopId: step.stop.id }}
        hint="Finance yang memutuskan potong nota. Retur dibawa pulang ke cabang Anda." onDone={done} />
    );
  }
  if (step?.kind === 'payment' && step.stop.payment) {
    const p = step.stop.payment;
    return (
      <Card className="mx-auto max-w-md space-y-3">
        <h2 className="font-semibold">Koreksi cara bayar: {step.stop.destination}</h2>
        <PaymentCorrectForm
          target={{ visitId: null, selfStopId: step.stop.id, tripId: trip!.id, store: step.stop.destination, bill: p.bill, method: p.method, received: p.received, promiseDate: p.promiseDate, hasProof: !!step.stop.proofUrl }}
          onDone={done}
        />
      </Card>
    );
  }

  const all = data.tasks;
  const toggle = (id: number) => setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  const wait = data.lastStageAt ? new Date(new Date(data.lastStageAt).getTime() + data.minMinutes * 60_000) : null;

  return (
    <div className="space-y-4">
      {trip && (
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Sedang antar · {trip.number}</h2>
            <Badge tone="warn">Berjalan sejak {trip.startedAt.slice(11)}</Badge>
          </div>
          {wait && wait > new Date() && (
            <p className="text-xs text-ink-muted">Tiap tahap paling sedikit {data.minMinutes} menit. Foto berikutnya bisa mulai {wait.toTimeString().slice(0, 5).replace(':', '.')}.</p>
          )}
          <ul className="space-y-2">
            {trip.stops.map((s) => (
              <li key={s.id} className="space-y-2 rounded-lg border border-line p-3">
                <StopHead stop={s} />
                {s.status === 'OPEN' && (
                  <>
                    <p className="text-sm">Tagihan: <b className="tabular-nums">{s.bill > 0 ? rupiah(s.bill) : 'tidak ada (lunas di kasir / nota Umum)'}</b></p>
                    {s.voided && <Alert tone="danger">Nota ini dibatalkan di kasir. Tidak bisa Terkirim; pilih Gagal.</Alert>}
                    <div className="grid grid-cols-3 gap-2">
                      <Button className="min-h-12" disabled={s.voided} onClick={() => setStep({ kind: 'deliver', stop: s })}>Terkirim</Button>
                      <Button className="min-h-12" variant="secondary" onClick={() => setStep({ kind: 'outcome', stop: s, outcome: 'TOMORROW' })}>Kirim Besok</Button>
                      <Button className="min-h-12" variant="danger" onClick={() => setStep({ kind: 'outcome', stop: s, outcome: 'FAILED' })}>Gagal</Button>
                    </div>
                  </>
                )}
                {s.status === 'DELIVERED' && (
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setStep({ kind: 'report', stop: s })}>Lapor masalah</Button>
                    {s.payment && s.payment.bill > 0 && (
                      <Button size="sm" variant="ghost" onClick={() => setStep({ kind: 'payment', stop: s })}>Koreksi cara bayar</Button>
                    )}
                    <NewBadge feature="fitur/antar-sendiri-uang" />
                  </div>
                )}
                {s.customerId != null && (
                  <div className="flex flex-wrap gap-2 text-sm">
                    {s.mapUrl && <a className="text-brand underline" href={s.mapUrl} target="_blank" rel="noreferrer">Buka peta</a>}
                    {s.pointPending ? <span className="text-ink-muted">Titik menunggu persetujuan</span> : (
                      <Button size="sm" variant="ghost" onClick={() => setStep({ kind: 'point', stop: s, pointKind: s.hasPoint ? 'CORRECTION' : 'NEW' })}>
                        {s.hasPoint ? 'Laporkan titik salah' : 'Pasang titik toko'}
                      </Button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <Button block className="min-h-12" disabled={trip.stops.some((s) => s.status === 'OPEN')} onClick={() => setStep({ kind: 'finish' })}>
            Kembali di cabang (Foto 3)
          </Button>
          {trip.stops.some((s) => s.status === 'OPEN') && <p className="text-xs text-ink-muted">Proses semua tujuan dulu (Terkirim / Kirim Besok / Gagal).</p>}
        </Card>
      )}

      {data.canRun && !trip && (
        <>
          {helpError && <Alert tone="danger">{helpError}</Alert>}
          <HelpCard data={data} send={sendHelp} busy={helpBusy} feature="fitur/perbantuan-antar-sendiri" />
        </>
      )}

      {data.canRun && !trip && (
        <Card className="space-y-3">
          <h2 className="font-semibold">Nota kurir yang perlu diantar{data.branch ? ` · ${data.branch}` : ''}{data.help ? ' (Perbantuan)' : ''}</h2>
          {data.help && <p className="text-sm text-ink-muted">Tunai dari nota {data.help.branch} diserahkan ke laci {data.help.branch} saat Foto 3.</p>}
          {!data.onDuty && <Alert tone="warn">Absen masuk dulu. Mulai antar hanya bisa sesudah absen masuk dan sebelum absen pulang.</Alert>}
          {!all.length ? <EmptyState title="Tidak ada nota kurir yang menunggu diantar." /> : (
            <div data-required-scope className="space-y-3">
              <div data-required data-filled={picked.length > 0 ? 'true' : 'false'} data-required-message="Pilih nota yang akan diantar." className="space-y-3">
              <TaskList tasks={all} picked={picked} toggle={toggle}
                hint="Siapa pun karyawan cabang boleh mengantar. Bonus ongkir untuk yang memotret Terkirim (Foto 2) di rumah pelanggan." />
              </div>
              <Button block className="min-h-12" disabled={!data.onDuty || picked.length > SELF_MAX_STOPS} data-check-required
                onClick={() => setStep({ kind: 'start', tasks: all.filter((t) => picked.includes(t.transactionId)) })}>
                Mulai antar ({picked.length} nota) · Foto 1
              </Button>
            </div>
          )}
        </Card>
      )}

      {data.canCash && (data.cashWaiting.length > 0 || data.cashMine.length > 0) && (
        <Card className="space-y-2">
          <h2 className="font-semibold">Tunai antar sendiri untuk laci</h2>
          <p className="text-sm text-ink-muted">Hitung uangnya, masukkan ke laci, lalu tekan Sudah diterima. Uang yang Anda bawa sendiri diterima rekan cabang.</p>
          {data.cashWaiting.map((t) => <CashRow key={t.id} trip={t} />)}
          {data.cashMine.map((t) => (
            <p key={t.id} className="text-sm">{t.number}: {rupiah(t.cash)} dari Anda — menunggu diterima rekan cabang.</p>
          ))}
        </Card>
      )}

      {data.recent.length > 0 && (
        <Card className="space-y-2">
          <h2 className="font-semibold">Perjalanan saya (2 hari)</h2>
          {data.recent.map((t) => <TripSummary key={t.id} trip={t} />)}
        </Card>
      )}

      {data.canView && (
        <Card className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold">Antar sendiri cabang (kantor)</h2>
            <p className="text-sm text-ink-muted">Perjalanan berjalan, belum kembali, Gagal perlu keputusan, tunai belum diterima.</p>
          </div>
          <Link href="/logistics/self-delivery/office" className={buttonClass({ variant: 'secondary' })}>Buka layar kantor</Link>
        </Card>
      )}
    </div>
  );
  }
}

function StopHead({ stop }: { stop: SelfStopView }) {
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">{stop.destination}</p>
        <Badge tone={SELF_STOP_TONES[stop.status]}>{stop.statusLabel}</Badge>
      </div>
      <p className="text-xs text-ink-muted tabular-nums">
        {stop.trxNumber} · {rupiah(stop.amount)}{stop.phone ? ` · ${stop.phone}` : ''}{stop.courierMismatch ? ' · pengantar beda dengan kasir' : ''}
      </p>
      {stop.address && <p className="text-xs text-ink-muted">{stop.address}</p>}
      {stop.reason && <p className="text-xs">{stop.reason}</p>}
      {stop.payment && (
        <p className="text-xs">
          {stop.payment.label}{stop.payment.received ? ` · diterima ${rupiah(stop.payment.received)}` : ''}{stop.payment.left ? ` · sisa ${rupiah(stop.payment.left)}` : ''}
          {stop.distanceM != null ? ` · ${stop.distanceM} m dari titik` : ''}
        </p>
      )}
      {stop.payment?.correctionReason && <p className="text-xs text-ink-muted">Dikoreksi: {stop.payment.correctionReason}</p>}
      {stop.reports.length > 0 && (
        <ul className="space-y-0.5 text-xs">
          {stop.reports.map((r) => (
            <li key={r.id}>
              <Badge tone="warn">{r.label}</Badge>{r.note ? ` ${r.note}` : ''}{' '}
              <PhotoLink href={r.photoUrl} label="foto" className="text-brand" />
              {r.closeNote ? <span className="text-ink-muted"> · {r.closeNote}</span> : <span className="text-ink-muted"> · menunggu keputusan Finance</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TaskList({ hint, tasks, picked, toggle }: { hint?: string; tasks: SelfTask[]; picked: number[]; toggle: (id: number) => void }) {
  if (!tasks.length) return null;
  return (
    <div className="space-y-2">
      {hint && <p className="text-xs text-ink-muted">{hint} <NewBadge feature="fitur/kurir-bonus-foto" /></p>}
      <ul className="space-y-1">
        {tasks.map((t) => (
          <li key={t.transactionId}>
            <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-line p-2">
              <input type="checkbox" className="mt-1 size-4" checked={picked.includes(t.transactionId)} onChange={() => toggle(t.transactionId)} />
              <span className="min-w-0 flex-1 text-sm">
                <span className="font-medium">{t.destination}</span>
                <span className="block text-xs text-ink-muted tabular-nums">
                  {t.trxNumber} · {t.trxOn} {t.at} · {rupiah(t.amount)}{t.tomorrowCount ? ` · pernah Kirim Besok ×${t.tomorrowCount}` : ''}
                </span>
                {t.address && <span className="block text-xs text-ink-muted">{t.address}</span>}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TripSummary({ trip, showPj = false, open = false, stopExtra }: {
  trip: SelfTripView; showPj?: boolean; open?: boolean; stopExtra?: (stop: SelfStopView) => React.ReactNode;
}) {
  return (
    <details className="rounded-lg border border-line p-2 text-sm" open={open}>
      <summary className="cursor-pointer">
        {trip.number}{showPj ? ` · ${trip.pj}` : ''} · {trip.statusLabel} · {trip.startedAt}{trip.returnedAt ? ` → ${trip.returnedAt.slice(11)}` : ''}
        {trip.cash > 0 && ` · tunai ${rupiah(trip.cash)}${trip.cashReceived ? ' diterima' : ''}`}
        {trip.cashLate && <Badge tone="danger">tunai belum diterima</Badge>}
        {trip.late && <> <Badge tone="danger">belum kembali lewat 23.59</Badge></>}
      </summary>
      <div className="mt-2 space-y-2">
        {trip.closed && (trip.closed.auto
          ? <Alert tone="warn">Lupa Foto 3: ditutup otomatis saat absen Pulang {trip.closed.at}. Lain kali ambil Foto 3 sebelum absen Pulang.</Alert>
          : <p className="text-xs">Ditutup kantor oleh {trip.closed.by}, {trip.closed.at}: {trip.closed.reason}</p>)}
        {trip.events.length > 0 && (
          <ul className="space-y-0.5 text-xs text-ink-muted">
            {trip.events.map((e, i) => <li key={i}>{e.at} · {e.label}: {e.text}</li>)}
          </ul>
        )}
        {trip.gapReason && <p className="text-xs">Selisih {trip.gapMinutes} menit: {trip.gapReason}</p>}
        {trip.cashReceived && <p className="text-xs">Tunai diterima {trip.cashReceived.by}, {trip.cashReceived.at}</p>}
        <div className="flex flex-wrap gap-2 text-xs">
          <PhotoLink href={trip.pickupUrl} label="Foto 1" className="text-brand" />
          {trip.returnUrl && <PhotoLink href={trip.returnUrl} label="Foto 3" className="text-brand" />}
        </div>
        {trip.stops.map((s) => (
          <div key={s.id} className="rounded border border-line p-2">
            <StopHead stop={s} />
            <div className="flex gap-2 text-xs">
              {s.photoUrl && <PhotoLink href={s.photoUrl} label="Foto 2" className="text-brand" />}
              {s.proofUrl && <PhotoLink href={s.proofUrl} label="Bukti transfer" className="text-brand" />}
            </div>
            {s.decision && <p className="text-xs">Keputusan: <b>{s.decision.label}</b>{s.decision.reason ? ` · ${s.decision.reason}` : ''} · {s.decision.at}</p>}
            {stopExtra?.(s)}
          </div>
        ))}
      </div>
    </details>
  );
}

export function CashRow({ trip }: { trip: SelfTripView }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function receive() {
    if (!window.confirm(`Uang tunai ${rupiah(trip.cash)} dari ${trip.pj} sudah dihitung dan masuk laci?`)) return;
    setBusy(true);
    const result = await postJson(API, photoForm({ action: 'cash', tripId: trip.id }, null));
    setBusy(false);
    if (!result.ok) return toast(result.error ?? 'Gagal menyimpan.', 'danger');
    toast('Tunai tercatat diterima.', 'ok');
    router.refresh();
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-2 text-sm">
      <span>
        {trip.number} · {trip.pj} · {trip.closed ? `${trip.closed.auto ? 'ditutup otomatis (lupa Foto 3)' : 'ditutup kantor'} ${trip.closed.at}` : `kembali ${trip.returnedAt}`} · <b className="tabular-nums">{rupiah(trip.cash)}</b>
        {trip.cashLate && <> <Badge tone="danger">lewat hari</Badge></>}
      </span>
      <Button size="sm" loading={busy} onClick={receive}>Sudah diterima</Button>
    </div>
  );
}

function FlowCard({ title, sub, error, children, busy, onCancel, shots }: {
  title: string; sub?: string; error: string | null; children: React.ReactNode; busy: boolean; onCancel: () => void;
  /** Foto langkah yang tersimpan di HP: dipulihkan diberi tahu, Batal membuangnya. */
  shots?: PhotoDraft;
}) {
  return (
    <Card className="mx-auto max-w-md space-y-3">
      <div>
        {sub && <p className="text-sm text-ink-muted">{sub}</p>}
        <h2 className="font-semibold">{title}</h2>
      </div>
      {error && <Alert tone="danger">{error}</Alert>}
      {shots && <RestoredPhotos count={shots.restored} />}
      {children}
      <Button variant="ghost" block disabled={busy} onClick={() => { shots?.clear(); onCancel(); }}>Batal</Button>
    </Card>
  );
}

/** Foto 1 ambil barang (LOG-43): kamera langsung, lalu perjalanan dimulai. */
function StartFlow({ tasks, onDone }: { tasks: SelfTask[]; onDone: (saved: boolean) => void }) {
  const toast = useToast();
  const shots = usePhotoDraft(`self:start:${tasks.map((t) => t.transactionId).sort((a, b) => a - b).join(',')}`);
  const photo = shots.one('photo');
  const setPhoto = (p: Blob | null) => shots.setOne('photo', p);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function send() {
    if (!photo) return;
    setBusy(true);
    setError(null);
    const point = await readLocation();
    const result = await postJson(API, photoForm({
      action: 'start', transactionIds: tasks.map((t) => t.transactionId).join(','), latitude: point?.latitude, longitude: point?.longitude, accuracy: point?.accuracy,
    }, photo));
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan.');
    toast('Perjalanan antar dimulai.', 'ok');
    shots.clear();
    onDone(true);
  }
  return (
    <FlowCard title="Foto 1: barang yang dibawa" sub={`Mulai antar · ${tasks.length} nota`} error={error} busy={busy} onCancel={() => onDone(false)} shots={shots}>
      <ul className="text-sm">{tasks.map((t) => <li key={t.transactionId}>{t.destination} <span className="text-ink-muted tabular-nums">{t.trxNumber}</span></li>)}</ul>
      {photo ? (
        <>
          <Photo blob={photo} alt="Foto barang dibawa" />
          <div className="flex gap-2">
            <Button block className="min-h-12" loading={busy} onClick={send}>Mulai antar</Button>
            <Button variant="secondary" className="min-h-12" disabled={busy} onClick={() => setPhoto(null)}>Ulangi</Button>
          </div>
        </>
      ) : <LiveCamera onPhoto={setPhoto} onError={setError} label="Foto barang" />}
    </FlowCard>
  );
}

/** Foto 2 + Terkirim + cara bayar (LOG-117): sama dengan layar Kirim truk. */
function DeliverFlow({ tripId, stop, onDone }: { tripId: number; stop: SelfStopView; onDone: (saved: boolean) => void }) {
  const toast = useToast();
  const bill = stop.bill;
  const [page, setPage] = useState<'PHOTO' | 'PAY' | 'PROOF' | 'SUMMARY'>('PHOTO');
  const shots = usePhotoDraft(`self:${tripId}:deliver:${stop.id}`);
  const photo = shots.one('photo');
  const setPhoto = (p: Blob | null) => shots.setOne('photo', p);
  const proof = shots.one('proof');
  const setProof = (p: Blob | null) => shots.setOne('proof', p);
  const [method, setMethod] = useState<ChosenMethod | null>(null);
  const [partial, setPartial] = useState('');
  const [promise, setPromise] = useState(defaultPromise);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clean = cleanPayment(bill, method, partial ? Number(partial) : null);
  const promiseCheck = clean.ok ? cleanPromise(clean.method, promise, wibDate(new Date())) : null;
  // Kotak kosong ditunjuk penjaga kotak wajib; tombol Lanjut hanya mati untuk angka/tanggal yang salah.
  const payEmpty = !method || (method === 'PARTIAL' && !partial) || (needsPromise(method) && !promise);

  async function send() {
    if (!photo || !clean.ok) return;
    setBusy(true);
    setError(null);
    const point = await readLocation();
    const form = photoForm({
      action: 'deliver', tripId, stopId: stop.id, payMethod: clean.method === 'NONE' ? null : clean.method,
      partialAmount: clean.method === 'PARTIAL' ? clean.received : null, promiseDate: needsPromise(clean.method) ? promise : null,
      latitude: point?.latitude, longitude: point?.longitude, accuracy: point?.accuracy,
    }, photo);
    if (clean.method === 'TRANSFER' && proof) form.append('proof', proof, 'bukti.jpg');
    const result = await postJson(API, form);
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan.');
    toast(`${stop.destination}: Terkirim tercatat.`, 'ok');
    shots.clear();
    onDone(true);
  }

  const title = page === 'PHOTO' ? 'Foto 2: barang diterima' : page === 'PAY' ? 'Cara bayar' : page === 'PROOF' ? 'Foto bukti transfer' : 'Periksa lalu simpan';
  return (
    <FlowCard title={title} sub={`Terkirim · ${stop.destination} · ${stop.trxNumber}`} error={error} busy={busy} onCancel={() => onDone(false)} shots={shots}>
      <p className="text-sm">Tagihan: <b className="tabular-nums">{bill > 0 ? rupiah(bill) : 'tidak ada (lunas di kasir / nota Umum)'}</b></p>
      {page === 'PHOTO' && (photo ? (
        <>
          <Photo blob={photo} alt="Foto barang diterima" />
          <div className="flex gap-2">
            <Button block className="min-h-12" onClick={() => setPage(bill > 0 ? 'PAY' : 'SUMMARY')}>Lanjut</Button>
            <Button variant="secondary" className="min-h-12" onClick={() => setPhoto(null)}>Ulangi</Button>
          </div>
        </>
      ) : <LiveCamera onPhoto={setPhoto} onError={setError} />)}
      {page === 'PAY' && (
        <>
          <div className="grid grid-cols-2 gap-2" data-required data-filled={method ? 'true' : 'false'} data-required-message="Pilih cara bayar.">
            {CHOSEN_METHODS.map((m) => (
              <Button key={m} className="min-h-12" variant={method === m ? 'primary' : 'secondary'} onClick={() => { setMethod(m); setError(null); }}>{PAYMENT_LABELS[m]}</Button>
            ))}
          </div>
          {method && <p className="text-sm text-ink-muted">{PAYMENT_HINTS[method]}</p>}
          {method === 'PARTIAL' && (
            <Field id="self-partial" label="Uang cash yang diterima (Rp)" required hint={`Kurang dari tagihan ${rupiah(bill)}.`}>
              <Input id="self-partial" inputMode="numeric" value={partial} onChange={(e) => setPartial(e.target.value.replace(/\D/g, '').slice(0, 12))} required />
            </Field>
          )}
          {method === 'PARTIAL' && partial && !clean.ok && <p className="text-xs text-danger-fg">{clean.error}</p>}
          {method && needsPromise(method) && <PromiseField value={promise} onChange={setPromise} />}
          {promiseCheck && !promiseCheck.ok && <p className="text-xs text-danger-fg">{promiseCheck.error}</p>}
          <div className="flex gap-2">
            <Button variant="secondary" className="min-h-12" onClick={() => setPage('PHOTO')}>Kembali</Button>
            <Button block className="min-h-12" disabled={!payEmpty && (!clean.ok || !promiseCheck?.ok)} data-check-required onClick={() => setPage(method === 'TRANSFER' ? 'PROOF' : 'SUMMARY')}>Lanjut</Button>
          </div>
        </>
      )}
      {page === 'PROOF' && (proof ? (
        <>
          <Photo blob={proof} alt="Foto bukti transfer" />
          <div className="flex gap-2">
            <Button block className="min-h-12" onClick={() => setPage('SUMMARY')}>Lanjut</Button>
            <Button variant="secondary" className="min-h-12" onClick={() => setProof(null)}>Ulangi</Button>
          </div>
        </>
      ) : (
        <>
          <LiveCamera onPhoto={setProof} onError={setError} label="Foto bukti transfer" />
          <Button variant="secondary" block onClick={() => setPage('PAY')}>Kembali</Button>
        </>
      ))}
      {page === 'SUMMARY' && clean.ok && (
        <>
          <dl className="space-y-1 rounded-lg border border-line p-2 text-sm">
            <div className="flex justify-between gap-2"><dt>Cara bayar</dt><dd className="font-medium">{PAYMENT_LABELS[clean.method]}</dd></div>
            <div className="flex justify-between gap-2"><dt>Uang diterima</dt><dd className="font-medium tabular-nums">{rupiah(clean.received)}</dd></div>
            {leftToCollect(clean.method, bill, clean.received) > 0 && (
              <div className="flex justify-between gap-2"><dt>Sisa ditagih kantor</dt><dd className="font-medium tabular-nums">{rupiah(leftToCollect(clean.method, bill, clean.received))}</dd></div>
            )}
          </dl>
          <p className="text-xs text-ink-muted">Uang tunai diserahkan ke laci cabang saat kembali (Foto 3).</p>
          <div className="flex gap-2">
            <Button variant="secondary" className="min-h-12" disabled={busy} onClick={() => setPage(bill > 0 ? (method === 'TRANSFER' ? 'PROOF' : 'PAY') : 'PHOTO')}>Kembali</Button>
            <Button block className="min-h-12" loading={busy} onClick={send}>Simpan Terkirim</Button>
          </div>
        </>
      )}
    </FlowCard>
  );
}

/** Kirim Besok / Gagal (LOG-56): alasan baku + foto di tujuan (Foto 2). */
function OutcomeFlow({ tripId, stop, outcome, reasons, onDone }: {
  tripId: number; stop: SelfStopView; outcome: VisitOutcome; reasons: { code: string; label: string }[]; onDone: (saved: boolean) => void;
}) {
  const toast = useToast();
  const [code, setCode] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const shots = usePhotoDraft(`self:${tripId}:${outcome}:${stop.id}`);
  const photo = shots.one('photo');
  const setPhoto = (p: Blob | null) => shots.setOne('photo', p);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = outcome === 'TOMORROW' ? 'Kirim Besok' : 'Gagal';
  async function send() {
    if (!photo || !code) return;
    setBusy(true);
    setError(null);
    const point = await readLocation();
    const result = await postJson(API, photoForm({
      action: outcome === 'TOMORROW' ? 'tomorrow' : 'fail', tripId, stopId: stop.id, reasonCode: code, note,
      latitude: point?.latitude, longitude: point?.longitude, accuracy: point?.accuracy,
    }, photo));
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan.');
    toast(`${stop.destination}: ${label} tercatat.`, 'ok');
    shots.clear();
    onDone(true);
  }
  return (
    <FlowCard title={`${label}: ${stop.destination}`} sub={outcome === 'TOMORROW' ? 'Nota kembali ke daftar tugas.' : 'Barang dibawa kembali; cabang memutuskan kirim ulang atau batal.'}
      error={error} busy={busy} onCancel={() => onDone(false)} shots={shots}>
      <div className="grid grid-cols-2 gap-2" data-required data-filled={code ? 'true' : 'false'} data-required-message="Pilih alasannya dulu.">
        {reasons.map((r) => <Button key={r.code} className="min-h-11" variant={code === r.code ? 'primary' : 'secondary'} onClick={() => setCode(r.code)}>{r.label}</Button>)}
      </div>
      <Field id="self-outcome-note" label={code === OTHER ? 'Keterangan (wajib)' : 'Keterangan (boleh kosong)'} required={code === OTHER}>
        <Textarea id="self-outcome-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} required={code === OTHER} minLength={5} />
      </Field>
      {photo ? (
        <>
          <Photo blob={photo} alt="Foto di tujuan" />
          <div className="flex gap-2">
            <Button block className="min-h-12" loading={busy} data-check-required onClick={send}>Simpan {label}</Button>
            <Button variant="secondary" className="min-h-12" disabled={busy} onClick={() => setPhoto(null)}>Ulangi</Button>
          </div>
        </>
      ) : <LiveCamera onPhoto={setPhoto} onError={setError} label="Foto 2 di tujuan" />}
    </FlowCard>
  );
}

/** Foto 3 kembali di cabang (LOG-43, 128): alasan bila selisih lama ≥ batas; tunai diserahkan ke laci. */
function FinishFlow({ data, onDone }: { data: SelfDeliveryScreenData; onDone: (saved: boolean) => void }) {
  const toast = useToast();
  const trip = data.running!;
  const shots = usePhotoDraft(`self:${trip.id}:finish`);
  const photo = shots.one('photo');
  const setPhoto = (p: Blob | null) => shots.setOne('photo', p);
  const [code, setCode] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const times = trip.stops.map((s) => s.doneAt).filter((t): t is string => !!t).sort();
  const toDate = (stamp: string) => new Date(`${stamp.replace(' ', 'T').replace('.', ':')}:00+07:00`);
  const gap = data.startedAtIso && times.length
    ? gapMinutes(new Date(data.startedAtIso), toDate(times[0]), toDate(times[times.length - 1]), new Date()) : 0;
  const needReason = gap >= data.gapLimit;
  const cash = trip.stops.reduce((sum, s) => sum + (s.payment && (s.payment.method === 'CASH' || s.payment.method === 'PARTIAL') ? s.payment.received : 0), 0);
  async function send() {
    if (!photo) return;
    setBusy(true);
    setError(null);
    const point = await readLocation();
    const result = await postJson(API, photoForm({
      action: 'finish', tripId: trip.id, gapReason: needReason ? code : null, gapNote: needReason ? note : null,
      latitude: point?.latitude, longitude: point?.longitude, accuracy: point?.accuracy,
    }, photo));
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan.');
    toast(cash > 0 ? `Kembali tercatat. Serahkan tunai ${rupiah(cash)} ke laci; rekan cabang menekan Sudah diterima.` : 'Kembali tercatat.', 'ok');
    shots.clear();
    onDone(true);
  }
  return (
    <FlowCard title="Foto 3: kembali di cabang" sub={trip.number} error={error} busy={busy} onCancel={() => onDone(false)} shots={shots}>
      {cash > 0 && <Alert tone="info">Tunai yang dibawa: <b>{rupiah(cash)}</b>. Serahkan ke laci cabang; rekan yang bertugas menekan Sudah diterima.</Alert>}
      {trip.stops.some((s) => s.status === 'TOMORROW' || s.status === 'FAILED') && (
        <p className="text-sm">Barang yang tidak terkirim dibawa kembali ke cabang dan ikut difoto.</p>
      )}
      {needReason && (
        <>
          <p className="text-sm">Lama berangkat dan lama kembali berselisih ± {gap} menit. Pilih alasannya.</p>
          <div className="grid grid-cols-2 gap-2" data-required data-filled={code ? 'true' : 'false'} data-required-message="Pilih alasan selisihnya.">
            {data.gapReasons.map((r) => <Button key={r.code} className="min-h-11" variant={code === r.code ? 'primary' : 'secondary'} onClick={() => setCode(r.code)}>{r.label}</Button>)}
          </div>
          <Field id="self-gap-note" label={code === OTHER ? 'Keterangan (wajib)' : 'Keterangan (boleh kosong)'} required={code === OTHER}>
            <Textarea id="self-gap-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} required={code === OTHER} minLength={5} />
          </Field>
        </>
      )}
      {photo ? (
        <>
          <Photo blob={photo} alt="Foto kembali di cabang" />
          <div className="flex gap-2">
            <Button block className="min-h-12" loading={busy} data-check-required onClick={send}>Simpan kembali</Button>
            <Button variant="secondary" className="min-h-12" disabled={busy} onClick={() => setPhoto(null)}>Ulangi</Button>
          </div>
        </>
      ) : <LiveCamera onPhoto={setPhoto} onError={setError} label="Foto 3 di cabang" />}
    </FlowCard>
  );
}

type Located = { latitude: number; longitude: number; accuracy: number };

/** Pasang titik toko / Laporkan titik salah dari tujuan antar sendiri (aturan sama dengan kunjungan trip, spec LT1 §13.4). */
function PointFlow({ tripId, stop, pointKind, limitM, onDone }: { tripId: number; stop: SelfStopView; pointKind: 'NEW' | 'CORRECTION'; limitM: number; onDone: (saved: boolean) => void }) {
  const toast = useToast();
  const [where, setWhere] = useState<Located | null>(null);
  const [reading, setReading] = useState(false);
  const shots = usePhotoDraft(`self:${tripId}:point:${stop.id}`);
  const photo = shots.one('photo');
  const setPhoto = (p: Blob | null) => shots.setOne('photo', p);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const correction = pointKind === 'CORRECTION';
  async function locate() {
    setReading(true);
    setError(null);
    const found = await readLocation();
    setReading(false);
    if (!found) return setError('Lokasi HP tidak terbaca. Nyalakan lokasi (GPS) dan izinkan untuk HRIS, lalu coba lagi.');
    setWhere(found);
  }
  async function send() {
    if (!where || !photo) return;
    setBusy(true);
    setError(null);
    const result = await postJson(API, photoForm({
      action: 'store_point', tripId, stopId: stop.id, kind: pointKind, reason: correction ? reason : null,
      latitude: where.latitude, longitude: where.longitude, accuracy: where.accuracy,
    }, photo));
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan.');
    toast(result.data?.status === 'APPROVED' ? `Titik ${stop.destination} tersimpan.` : `Titik ${stop.destination} terkirim, menunggu persetujuan.`, 'ok');
    shots.clear();
    onDone(true);
  }
  const accurate = !!where && where.accuracy <= limitM;
  return (
    <FlowCard title={`${correction ? 'Laporkan titik salah' : 'Pasang titik toko'}: ${stop.destination}`} error={error} busy={busy} onCancel={() => onDone(false)} shots={shots}>
      <p className="text-sm text-ink-muted">Berdiri di depan pintu toko. 1) Baca lokasi HP (akurasi {limitM} m atau kurang). 2) Foto depan toko.</p>
      <Button block variant={where ? 'secondary' : 'primary'} className="min-h-12" loading={reading} onClick={locate}>{where ? 'Baca lokasi lagi' : 'Baca lokasi HP'}</Button>
      {where && <p className={`text-sm ${accurate ? 'text-ink' : 'text-danger-fg'}`}>Akurasi {Math.round(where.accuracy)} m{accurate ? ' — cukup.' : ` — belum cukup (harus ≤ ${limitM} m).`}</p>}
      {correction && (
        <Field id="self-point-reason" label="Kenapa titik lama salah? (wajib)" required>
          <Textarea id="self-point-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} required minLength={5} />
        </Field>
      )}
      {accurate && (photo ? (
        <>
          <Photo blob={photo} alt="Foto depan toko" />
          <div className="flex gap-2">
            <Button block loading={busy} data-check-required onClick={send} className="min-h-12">Simpan titik</Button>
            <Button variant="secondary" disabled={busy} onClick={() => setPhoto(null)} className="min-h-12">Ulangi</Button>
          </div>
        </>
      ) : <LiveCamera onPhoto={setPhoto} onError={setError} label="Foto depan toko" />)}
    </FlowCard>
  );
}
