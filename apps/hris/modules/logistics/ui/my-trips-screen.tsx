'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useQueueHold } from '@/components/queue';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/field';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert, Badge, Card, EmptyState } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { usePhotoDraft } from '@/lib/photo-drafts';
import { CONDITION_LABELS, VISIT_REASONS, type Condition, type VisitOutcome } from '../rules/driver-trip';
import { prepStateLabel } from '../rules/load-reports';
import { rupiah } from '../rules/rates';
import {
  CHOSEN_METHODS, PAYMENT_HINTS, PAYMENT_LABELS, REPORT_LABELS, cleanPayment, cleanPromise, leftToCollect, needsPromise, type ChosenMethod,
} from '../rules/store-payments';
import { wibDate } from '../rules/trip';
import type { EndReportPending } from '../server/driver-trip';
import type { MyTripHistoryCard, TripCard } from '../server/screens';
import type { TripPickupView, TripVisitView } from '../server/trip-notes';
import { TripNotesPanel, type PointAction, type VisitAction } from './trip-notes-panel';
import { LiveCamera, photoForm, readLocation } from './capture';
import { PhotoSet } from './photo-set';
import { SHOPPING_GOODS_PHOTOS, VISIT_PHOTOS } from '../rules/trip-photos';
import { PaymentCorrectForm, PromiseField, defaultPromise } from './payment-correct';
import { ReportFields, ReportForm, useReportDraft } from './report-form';
import { StepHeader } from './step-header';
import { RestoredPhotos, useHoldBack } from './hold-back';
import { PickupFlow, TripReturnPickups } from './return-pickups-ui';
import { TripThread } from './trip-messages';
import { HeadingMark, isHeading, useHeadTo } from './heading-ui';
import { StepError, TrialBanner, WayOutProvider, useWayOut, type TrialView } from './way-outs';
import { TripWageLines, WeekWagesCard, type TripWagesView } from './my-trip-wages';
import type { ThreadMessage } from '../server/trip-messages';
import type { PickupOutcome } from '../rules/return-pickups';
import type { ReturnPickupView } from '../server/return-pickups';

type Delivery = { visits: TripVisitView[]; pickups: TripPickupView[]; returns: ReturnPickupView[] };
type Step =
  | { kind: 'depart'; tripId: number }
  | { kind: 'shop'; tripId: number; shoppingId: number; name: string }
  | { kind: 'pickup'; tripId: number; pickupId: number; name: string; notes: TripPickupView['notes'] }
  | { kind: 'visit'; tripId: number; visit: TripVisitView; outcome: 'DELIVERED' | VisitOutcome }
  | { kind: 'home'; tripId: number; early: boolean; left: string[]; back: TripVisitView[]; returns: string[] }
  | { kind: 'arrive'; tripId: number }
  | { kind: 'point'; tripId: number; visit: TripVisitView; pointKind: PointAction }
  | { kind: 'deliver'; tripId: number; visit: TripVisitView }
  | { kind: 'report'; tripId: number; visit: TripVisitView }
  | { kind: 'payment'; tripId: number; visit: TripVisitView }
  | { kind: 'returnPickup'; tripId: number; pickup: ReturnPickupView; outcome: PickupOutcome }
  | null;

const OUTCOME_TITLES = { DELIVERED: 'Terkirim', TOMORROW: 'Kirim Besok', FAILED: 'Gagal' } as const;

function crewLine(card: TripCard) {
  return card.crew.filter((c) => !c.removed).map((c) => `${c.name} (${c.roleLabel.toLowerCase()})`).join(', ');
}

/** Yang belum beres sebelum Menuju Garasi (spec LT1 §13.3 butir 3). */
function leftovers(card: TripCard, delivery: Delivery | undefined): string[] {
  const visits = delivery?.visits.filter((v) => v.status === 'OPEN').length ?? 0;
  return [
    visits ? `${visits} kunjungan` : null,
    ...(delivery?.pickups.filter((p) => p.status === 'OPEN').map((p) => `ambil barang di ${p.origin}`) ?? []),
    ...(delivery?.returns.filter((p) => p.status === 'ON_TRIP' && p.tripId === card.id).map((p) => `jemput retur di ${p.store}`) ?? []),
    ...card.shopping.filter((s) => s.status === 'OPEN').map((s) => `belanja ${s.name}`),
  ].filter((x): x is string => !!x);
}

/** Barang yang ikut pulang: kunjungan Kirim Besok / Gagal yang tidak dicoba lagi. */
function goingBack(delivery: Delivery | undefined): TripVisitView[] {
  const open = new Set(delivery?.visits.filter((v) => v.status === 'OPEN').map((v) => v.customerId ?? v.destination) ?? []);
  return delivery?.visits.filter((v) => (v.status === 'TOMORROW' || v.status === 'FAILED') && !open.has(v.customerId ?? v.destination)) ?? [];
}

/** Retur yang dibawa pulang dari laporan kunjungan (spec LT1 §13.5 butir 4). */
function returnsOf(delivery: Delivery | undefined): string[] {
  return [
    ...(delivery?.visits.flatMap((v) => v.reports.filter((r) => r.carriedBack).map((r) => `${v.destination}: retur${r.note ? ` (${r.note})` : ''}`)) ?? []),
    ...(delivery?.returns.filter((p) => p.status === 'PICKED').map((p) => `${p.store}: jemput retur (${p.items.map((i) => `${i.name} ${i.quantity} ${i.unit}`).join(', ')})`) ?? []),
  ];
}

/**
 * Trip Saya (spec L6 §4, LT1 §13.3): Berangkat (trip Siap Kirim) → kunjungan → Foto bak kosong (Menuju Garasi) → Sampai Garasi
 * dengan foto amper → Laporan Pulang driver.
 */
export type MyTripsTab = 'running' | 'done';

type ScreenProps = {
  headline: string; trips: TripCard[]; wages: TripWagesView | null; threads: Record<number, ThreadMessage[]>;
  /** Tab Selesai (owner 10 Des 2026): trip Selesai/Dibatalkan beberapa hari terakhir, terbaru di atas. */
  history: MyTripHistoryCard[]; historyDays: number;
  /** Rincian trip selesai yang sedang dibuka (alamat ?tab=done&trip=). */
  openTrip: { id: number; delivery: Delivery; thread: ThreadMessage[] } | null;
  /** Tab dari alamat; kosong = tab terakhir yang dipilih di HP ini (bila tidak ada trip berjalan). */
  tab: MyTripsTab | null;
  delivery: Record<number, Delivery>; pendingReports: EndReportPending[]; myId: number; today?: string; pointAccuracyM: number;
  /** Mode uji coba Logistik (Perbaikan Logistik Tahap 7). */
  trial: TrialView;
};

/** Kunci foto tersimpan di HP untuk langkah satu layar (Berangkat, kunjungan, Menuju Garasi, Sampai Garasi). */
function stepPhotoKey(step: Step): string | null {
  if (!step) return null;
  if (step.kind === 'visit') return `trip:${step.tripId}:visit:${step.visit.id}:${step.outcome}`;
  if (step.kind === 'depart' || step.kind === 'home' || step.kind === 'arrive') return `trip:${step.tripId}:${step.kind}`;
  return null;
}

export function MyTripsScreen(props: ScreenProps) {
  return <WayOutProvider trial={props.trial}><TripsView {...props} /></WayOutProvider>;
}

const TAB_KEY = 'myTrips:tab';

/** Wadah yang digulir: di layar lebar <main>, di HP jendela. */
function scrollBox(): HTMLElement | null {
  const main = document.querySelector('main');
  return main && main.scrollHeight > main.clientHeight && getComputedStyle(main).overflowY !== 'visible' ? main : null;
}
const readScroll = () => scrollBox()?.scrollTop ?? window.scrollY;
function writeScroll(top: number) {
  const box = scrollBox();
  if (box) box.scrollTop = top;
  else window.scrollTo(0, top);
}

function TripsView({ headline, trips, wages, delivery, pendingReports, myId, pointAccuracyM, threads, trial, history, historyDays, openTrip, tab: urlTab }: ScreenProps) {
  const router = useRouter();
  // Tab tetap: dari alamat; tanpa alamat, tab terakhir di HP ini kecuali ada trip yang menunggu dikerjakan.
  const [storedTab, setStoredTab] = useState<MyTripsTab | null>(null);
  useEffect(() => {
    const saved = sessionStorage.getItem(TAB_KEY);
    if (saved === 'done' || saved === 'running') setStoredTab(saved);
  }, []);
  const tab: MyTripsTab = urlTab ?? (trips.length ? 'running' : storedTab ?? 'running');
  function goTab(next: MyTripsTab, tripId: number | null = null) {
    sessionStorage.setItem(TAB_KEY, next);
    setStoredTab(next);
    router.replace(`/my-trips?tab=${next}${tripId != null ? `&trip=${tripId}` : ''}`, { scroll: false });
  }
  // Posisi layar tetap (owner 10 Des 2026): langkah trip memenuhi layar dari atas; sesudahnya kembali ke posisi semula.
  const savedScroll = useRef<number | null>(null);
  const toast = useToast();
  const [step, setStep] = useState<Step>(null);
  const [report, setReport] = useState<EndReportPending | null>(null);
  // Foto langkah satu layar, tersimpan di HP begitu dijepret (Siapkan Kiriman Tahap 2). Kunjungan Kirim Besok / Gagal /
  // Terkirim ke cabang: 1–10 foto (Perbaikan Logistik Tahap 3); langkah lain 1 foto.
  const draft = usePhotoDraft(stepPhotoKey(step));
  const photo = draft.one('photo');
  const photos = draft.list('photo');
  const setPhoto = (p: Blob | null) => draft.setOne('photo', p);
  const setPhotos = (list: Blob[]) => draft.set('photo', list);
  const [reasonCode, setReasonCode] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Antrean menunggu selama Laporan Pulang atau langkah trip sedang diisi (spec F3-4 §2 butir 5).
  useQueueHold(report !== null || step !== null);
  // Trip yang sedang dikerjakan: kamera boleh galeri (mode uji coba), dicatat ke trip ini.
  const { setTripId } = useWayOut();
  const activeTrip = report?.tripId ?? step?.tripId ?? null;
  // Tujuan berikutnya (Logistik Tahap B, owner 10 Des 2026).
  const heading = useHeadTo();
  useEffect(() => setTripId(activeTrip), [activeTrip, setTripId]);
  const inFlow = step !== null || report !== null;
  // Tombol Kembali HP selama langkah terbuka: tanya dulu (Siapkan Kiriman Tahap 2).
  const holdBack = useHoldBack(inFlow, () => { setStep(null); setReport(null); });
  useLayoutEffect(() => {
    if (inFlow || savedScroll.current == null) return;
    writeScroll(savedScroll.current);
    savedScroll.current = null;
  }, [inFlow]);

  function begin(next: Step) {
    if (savedScroll.current == null) savedScroll.current = readScroll();
    writeScroll(0);
    setError(null);
    setReasonCode('');
    setNote('');
    setStep(next);
  }

  function onVisit(tripId: number, visit: TripVisitView, action: VisitAction) {
    if (action === 'RETRY') return void retry(tripId, visit);
    if (action === 'REPORT') return begin({ kind: 'report', tripId, visit });
    if (action === 'PAYMENT') return begin({ kind: 'payment', tripId, visit });
    // Terkirim ke toko: foto barang → cara bayar → ringkasan (spec LT1 §13.5 butir 2).
    if (action === 'DELIVERED' && visit.customerId != null) return begin({ kind: 'deliver', tripId, visit });
    begin({ kind: 'visit', tripId, visit, outcome: action });
  }

  async function retry(tripId: number, visit: TripVisitView) {
    setBusy(true);
    setError(null);
    const result = await postJson('/api/logistics', { action: 'retry_visit', tripId, visitId: visit.id });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan.');
    toast(`${visit.destination} masuk lagi ke daftar kunjungan.`, 'ok');
    router.refresh();
  }

  async function sendPhoto() {
    if (!step || step.kind === 'point' || step.kind === 'deliver' || step.kind === 'report' || step.kind === 'payment' || step.kind === 'returnPickup'
      || step.kind === 'shop' || step.kind === 'pickup') return;
    if (step.kind === 'visit' ? !photos.length : !photo) return;
    setBusy(true);
    setError(null);
    const needsPoint = step.kind === 'depart' || step.kind === 'visit' || step.kind === 'arrive';
    const point = needsPoint ? await readLocation() : null;
    const where = { latitude: point?.latitude, longitude: point?.longitude, accuracy: point?.accuracy };
    const form = (() => {
      switch (step.kind) {
        case 'depart': return photoForm({ action: 'depart', tripId: step.tripId, ...where }, photo);
        case 'visit': {
          const action = step.outcome === 'DELIVERED' ? 'deliver_visit' : step.outcome === 'TOMORROW' ? 'tomorrow_visit' : 'fail_visit';
          const form = photoForm({ action, tripId: step.tripId, visitId: step.visit.id, reasonCode, note, ...where }, null);
          photos.forEach((p, i) => form.append('photo', p, `foto-${i + 1}.jpg`));
          return form;
        }
        case 'home': return photoForm({ action: 'head_home', tripId: step.tripId, earlyReason: step.early ? note : null }, photo);
        case 'arrive': return photoForm({ action: 'arrive', tripId: step.tripId, ...where }, photo);
      }
    })();
    const result = await postJson('/api/logistics/upload', form);
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan.');
    const done = {
      depart: `Berangkat tercatat ${String(result.data?.at ?? '')}. Absen masuk seluruh awak sudah tercatat.`,
      visit: step.kind === 'visit' ? `${step.visit.destination}: ${OUTCOME_TITLES[step.outcome]} tercatat.` : '',
      home: 'Menuju Garasi tercatat.',
      arrive: `Sampai Garasi tercatat ${String(result.data?.at ?? '')}. Trip selesai.`,
    }[step.kind];
    toast(done, 'ok');
    const arrived = step.kind === 'arrive' ? trips.find((t) => t.id === step.tripId) : null;
    draft.clear();
    setStep(null);
    // Driver langsung diarahkan ke Laporan Pulang trip ini (§13.3 butir 5); kenek tidak mengisi.
    if (arrived && arrived.crew.some((c) => c.role === 'DRIVER' && !c.removed && c.employeeId === myId)) {
      setReport({ tripId: arrived.id, number: arrived.number, vehicle: arrived.vehicle, tripDate: arrived.tripDate ?? '' });
    }
    router.refresh();
  }

  return <>{holdBack}{body()}</>;

  function body() {
  if (report) return <EndReportFlow report={report} onDone={() => { setReport(null); router.refresh(); }} />;
  if (step?.kind === 'point') {
    return <PointFlow step={step} limitM={pointAccuracyM} onDone={(saved) => { setStep(null); if (saved) router.refresh(); }} />;
  }
  if (step?.kind === 'shop') return <ShopFlow step={step} onDone={(saved) => { setStep(null); if (saved) router.refresh(); }} />;
  if (step?.kind === 'pickup') return <LoadNotesFlow step={step} onDone={(saved) => { setStep(null); if (saved) router.refresh(); }} />;
  if (step?.kind === 'deliver') return <DeliverFlow step={step} onDone={(saved) => { setStep(null); if (saved) router.refresh(); }} />;
  if (step?.kind === 'report') return <ReportFlow step={step} onDone={(saved) => { setStep(null); if (saved) router.refresh(); }} />;
  if (step?.kind === 'returnPickup') {
    return <PickupFlow tripId={step.tripId} pickup={step.pickup} outcome={step.outcome} onDone={(saved) => { setStep(null); if (saved) router.refresh(); }} />;
  }
  if (step?.kind === 'payment') {
    const p = step.visit.payment;
    if (!p) return <Card className="mx-auto max-w-md space-y-3"><p>Kunjungan ini belum punya cara bayar.</p><Button onClick={() => setStep(null)}>Kembali</Button></Card>;
    // Koreksi cara bayar salah tekan oleh awak selama trip berjalan (spec LT1 §14.2 butir 4).
    return (
      <Card className="mx-auto max-w-md space-y-3">
        <h2 className="font-semibold">Koreksi cara bayar: {step.visit.destination}</h2>
        <PaymentCorrectForm
          target={{ visitId: step.visit.id, tripId: step.tripId, store: step.visit.destination, bill: p.bill, method: p.method, received: p.received, promiseDate: p.promiseDate, hasProof: !!p.proofUrl }}
          onDone={(saved) => { setStep(null); if (saved) router.refresh(); }}
        />
      </Card>
    );
  }

  if (step) {
    const reasons = step.kind === 'visit' && step.outcome !== 'DELIVERED' ? VISIT_REASONS[step.outcome] : null;
    const early = step.kind === 'home' && step.early;
    const reasonReady = reasons ? !!reasonCode && (reasonCode !== 'OTHER' || note.trim().length >= 5) : early ? note.trim().length >= 5 : true;
    const title = {
      depart: 'Foto awak di dalam mobil',
      visit: step.kind === 'visit' ? (step.outcome === 'DELIVERED' ? 'Foto barang yang diturunkan' : 'Pilih alasan, lalu foto keadaan di tempat') : '',
      home: early ? 'Selesai lebih awal: tulis alasan, lalu foto bak' : 'Foto bak mobil sebelum pulang',
      arrive: 'Foto amper bensin',
    }[step.kind];
    const place = {
      depart: 'Berangkat', visit: step.kind === 'visit' ? `${OUTCOME_TITLES[step.outcome]} · ${step.visit.destination}` : '',
      home: 'Menuju Garasi', arrive: 'Sampai Garasi',
    }[step.kind];
    // Yang difoto di tiap layar (P9).
    const hint = {
      depart: 'semua awak di dalam mobil, wajah terlihat. Satu foto ini jadi absen masuk seluruh awak trip.',
      visit: step.kind === 'visit' && step.outcome === 'DELIVERED'
        ? 'barang yang sudah diturunkan dan diterima. Boleh beberapa foto (1–10) supaya semua barang terlihat.'
        : 'keadaan di tempat (toko tutup, barang ditolak, dst.). Boleh beberapa foto (1–10).',
      home: 'bak mobil: kosong, atau isinya barang yang ikut pulang / belanjaan.',
      arrive: 'jarum atau angka bensin di dasbor. Sampai Garasi bisa di toko, garasi, atau gudang tempat mobil diparkir.',
    }[step.kind];
    const label = {
      depart: 'Berangkat',
      visit: step.kind === 'visit' ? `Simpan ${OUTCOME_TITLES[step.outcome]}` : '', home: 'Menuju Garasi', arrive: 'Sampai Garasi',
    }[step.kind];
    return (
      <Card className="mx-auto max-w-md space-y-3">
        <StepHeader place={place} title={title} shoot={hint} />
        <StepError error={error} step={place} tripId={step.tripId} onLeave={() => setStep(null)} />
        <RestoredPhotos count={draft.restored} />
        {step.kind === 'visit' && (
          <ul className="text-sm">{step.visit.notes.map((n) => <li key={n.key} className="tabular-nums">{n.number} <span className="text-ink-muted">dari {n.origin}</span></li>)}</ul>
        )}
        {early && (
          <Alert tone="warn" title="Masih ada yang belum beres">
            {step.left.join(', ')}. Sisa kunjungan menjadi Kirim Besok (surat jalan kembali ke antrean), ambil barang menjadi Belum siap, belanja tidak jadi.
          </Alert>
        )}
        {step.kind === 'home' && (step.back.length > 0 || step.returns.length > 0) && (
          <div className="text-sm">
            <p className="font-medium">Barang yang ikut pulang:</p>
            <ul className="pl-2">
              {step.back.map((v) => <li key={v.id}>{v.destination} ({v.statusLabel.toLowerCase()}): {v.notes.map((n) => n.number).join(', ')}</li>)}
              {step.returns.map((r) => <li key={r}>{r}</li>)}
            </ul>
          </div>
        )}
        {reasons && (
          <fieldset className="grid grid-cols-2 gap-2" data-required data-filled={reasonCode ? 'true' : 'false'} data-required-message="Pilih alasannya dulu.">
            <legend className="mb-1 text-sm font-medium">Alasan</legend>
            {reasons.map((r) => (
              <Button key={r.code} variant={reasonCode === r.code ? 'primary' : 'secondary'} className="min-h-11" onClick={() => setReasonCode(r.code)}>{r.label}</Button>
            ))}
          </fieldset>
        )}
        {(reasons || early) && (
          <Field id="step-note" label={early ? 'Alasan pulang lebih awal' : reasonCode === 'OTHER' ? 'Keterangan (wajib)' : 'Keterangan (boleh kosong)'} required={early || reasonCode === 'OTHER'}>
            <Textarea id="step-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={early ? 500 : 300} required={early || reasonCode === 'OTHER'} minLength={5} />
          </Field>
        )}
        {step.kind === 'visit' ? (
          <>
            <PhotoSet photos={photos} onChange={setPhotos} limit={VISIT_PHOTOS} label="Ambil foto" onError={setError} />
            <Button block loading={busy} data-check-required onClick={() => sendPhoto()} className="min-h-12">{label}</Button>
          </>
        ) : photo ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={URL.createObjectURL(photo)} alt="Pratinjau foto" className="w-full rounded-lg" />
            <div className="flex gap-2">
              <Button block loading={busy} data-check-required onClick={() => sendPhoto()} className="min-h-12">{label}</Button>
              <Button variant="secondary" disabled={busy} onClick={() => setPhoto(null)} className="min-h-12">Ulangi</Button>
            </div>
            {!reasonReady && <p className="text-xs text-ink-muted">{reasons ? 'Pilih alasan dulu (Lainnya wajib keterangan).' : 'Tulis alasannya, paling sedikit 5 huruf.'}</p>}
          </>
        ) : <LiveCamera onPhoto={setPhoto} onError={setError} />}
        <Button variant="ghost" block disabled={busy} onClick={() => { draft.clear(); setStep(null); }}>Batal</Button>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-md space-y-4">
      <Card>
        <p className="text-sm text-ink-muted">Hari ini</p>
        <p className="text-lg font-semibold">{headline}</p>
        {wages && <WeekWagesCard wages={wages} />}
      </Card>
      {pendingReports.map((r) => (
        <Alert key={r.tripId} tone="warn" title={`Laporan Pulang menunggu: ${r.number}`}>
          <span className="block">{r.vehicle}, tanggal {r.tripDate}. Isi keadaan mobil dan bensin.</span>
          <Button size="sm" className="mt-2" onClick={() => { savedScroll.current = readScroll(); writeScroll(0); setReport(r); }}>Isi Laporan Pulang</Button>
        </Alert>
      ))}
      <TrialBanner trial={trial} />
      {heading.dialog}
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="flex gap-2" role="tablist" aria-label="Trip Saya">
        <Button role="tab" aria-selected={tab === 'running'} variant={tab === 'running' ? 'primary' : 'secondary'} className="min-h-11 flex-1" onClick={() => goTab('running')}>
          Berjalan{trips.length ? ` (${trips.length})` : ''}
        </Button>
        <Button role="tab" aria-selected={tab === 'done'} variant={tab === 'done' ? 'primary' : 'secondary'} className="min-h-11 flex-1" onClick={() => goTab('done')}>
          Selesai{history.length ? ` (${history.length})` : ''}
        </Button>
        <NewBadge feature="fitur/trip-saya-tab-selesai" />
      </div>
      {tab === 'done' ? (
        <DoneTrips history={history} days={historyDays} openTrip={openTrip} wages={wages}
          onOpen={(id) => goTab('done', id)} onClose={() => goTab('done')} />
      ) : !trips.length ? (
        <EmptyState title="Tidak ada trip berjalan">Trip muncul di sini setelah Kepala Gudang menandainya Siap Kirim. Trip yang sudah Sampai Garasi ada di tab Selesai. Hari ini tercatat Tidak jalan bila tidak ada trip sampai malam.</EmptyState>
      ) : trips.map((t) => {
        const d = delivery[t.id];
        const left = leftovers(t, d);
        return (
          <Card key={t.id} className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold">{t.number} · {t.vehicle}</p>
                <p className="text-sm">{t.route ? `Kirim: ${t.route}` : 'Belanja saja'}</p>
              </div>
              <Badge tone={t.tone}>{t.statusLabel}</Badge>
            </div>
            <p className="text-sm text-ink-muted">Awak: {crewLine(t)}</p>
            {t.departedAt && (
              <p className="text-sm">
                Berangkat {t.departedAt}{t.headingHomeAt ? ` · Menuju Garasi ${t.headingHomeAt}` : ''}{t.finishedAt ? ` · Pulang ${t.finishedAt}` : ''}
                {t.officeClosed ? ' · ditutup kantor' : ''}
              </p>
            )}
            {t.earlyFinish && <p className="text-sm text-ink-muted">Selesai lebih awal: {t.earlyFinish}</p>}
            {t.phase === 'RUNNING' && (
              <Alert tone={t.heading ? 'info' : 'warn'} title={t.heading ? `Sedang menuju ${t.heading.label}` : 'Pilih tujuan berikutnya'}>
                <span className="flex flex-wrap items-center gap-1">
                  {t.heading
                    ? `Sejak ${t.heading.since}. Catat hasilnya di tujuan ini, atau tekan Menuju ke sini di tujuan lain bila pindah.`
                    : 'Tekan Menuju ke sini di tempat yang akan Anda datangi sekarang. Tombol Terkirim dan lainnya muncul sesudahnya.'}
                  <NewBadge feature="fitur/tujuan-berikutnya" />
                </span>
              </Alert>
            )}
            {wages && <TripWageLines lines={wages.byTrip[t.id]} done={t.status === 'DONE'} />}
            {t.shopping.length > 0 && (
              <ul className="space-y-2">
                {t.shopping.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2 rounded-lg border border-line p-2 text-sm">
                    <span>Belanja {s.name}</span>
                    {s.status === 'DONE' ? <Badge tone="ok">Selesai</Badge>
                      : t.phase !== 'RUNNING' ? <Badge>Belum</Badge>
                        : isHeading(t.heading, 'SHOPPING', s.id) ? (
                          <span className="flex flex-wrap items-center justify-end gap-1">
                            {t.heading && <HeadingMark heading={t.heading} />}
                            <Button size="sm" onClick={() => begin({ kind: 'shop', tripId: t.id, shoppingId: s.id, name: s.name })}>Belanja selesai</Button>
                          </span>
                        ) : <Button size="sm" variant="secondary" onClick={() => heading.forTrip(t.id, t.heading)('SHOPPING', s.id, `belanja ${s.name}`)}>Menuju ke sini</Button>}
                  </li>
                ))}
              </ul>
            )}
            {d && (d.visits.length > 0 || d.pickups.length > 0) && (
              <TripNotesPanel
                compact visits={d.visits} pickups={d.pickups}
                onPickup={t.phase === 'RUNNING' ? (p) => begin({ kind: 'pickup', tripId: t.id, pickupId: p.id, name: p.origin, notes: p.notes }) : undefined}
                onVisit={t.phase === 'RUNNING' ? (v, action) => onVisit(t.id, v, action) : undefined}
                onPoint={t.phase === 'RUNNING' ? (v, pointKind) => begin({ kind: 'point', tripId: t.id, visit: v, pointKind }) : undefined}
                heading={t.heading} onHeadTo={t.phase === 'RUNNING' ? heading.forTrip(t.id, t.heading) : undefined}
              />
            )}
            {d && (
              <TripReturnPickups tripId={t.id} returns={d.returns}
                onAction={t.phase === 'RUNNING' ? (p, outcome) => begin({ kind: 'returnPickup', tripId: t.id, pickup: p, outcome }) : undefined}
                heading={t.heading} onHeadTo={t.phase === 'RUNNING' ? heading.forTrip(t.id, t.heading) : undefined} />
            )}
            <TripThread tripId={t.id} messages={threads[t.id] ?? []} canSend={t.status === 'RUNNING' || t.phase === 'READY'} office={false} />
            {t.phase === 'READY' && <Button block className="min-h-12" onClick={() => begin({ kind: 'depart', tripId: t.id })}>Berangkat</Button>}
            {t.phase === 'RUNNING' && (left.length ? (
              <div className="space-y-2">
                <p className="text-xs text-ink-muted">Sebelum pulang: {left.join(', ')}.</p>
                <Button block variant="secondary" className="min-h-12" disabled={busy} onClick={() => begin({ kind: 'home', tripId: t.id, early: true, left, back: goingBack(d), returns: returnsOf(d) })}>
                  Selesai lebih awal
                </Button>
              </div>
            ) : (
              <>
                <Button block className="min-h-12" disabled={busy} onClick={() => begin({ kind: 'home', tripId: t.id, early: false, left: [], back: goingBack(d), returns: returnsOf(d) })}>
                  Foto bak kosong
                </Button>
                <p className="flex items-center gap-1 text-xs text-ink-muted">Semua sudah beres. Foto bak lalu jalan pulang ke garasi. <NewBadge feature="fitur/trip-hp-driver" /></p>
              </>
            ))}
            {t.phase === 'HEADING_HOME' && (
              <>
                <Button block className="min-h-12" onClick={() => begin({ kind: 'arrive', tripId: t.id })}>Sampai Garasi</Button>
                <p className="text-xs text-ink-muted">Tekan saat mobil sudah diparkir (toko, garasi, atau gudang), lalu foto amper bensin.</p>
              </>
            )}
          </Card>
        );
      })}
    </div>
  );
  }
}

/** Tab Selesai (owner 10 Des 2026): dikelompokkan per tanggal, terbaru di atas; rincian dibuka satu per satu, hanya dibaca. */
function DoneTrips({ history, days, openTrip, wages, onOpen, onClose }: {
  history: MyTripHistoryCard[]; days: number; openTrip: ScreenProps['openTrip']; wages: TripWagesView | null;
  onOpen: (id: number) => void; onClose: () => void;
}) {
  if (!history.length) {
    return <EmptyState title="Belum ada trip selesai">Trip yang sudah Sampai Garasi atau dibatalkan kantor dalam {days} hari terakhir tampil di sini.</EmptyState>;
  }
  const dayOf = (t: MyTripHistoryCard) => t.tripDate ?? t.cancelledOn ?? t.createdOn;
  const groups: { day: string; trips: MyTripHistoryCard[] }[] = [];
  for (const t of history) {
    const last = groups[groups.length - 1];
    if (last && last.day === dayOf(t)) last.trips.push(t);
    else groups.push({ day: dayOf(t), trips: [t] });
  }
  return (
    <div className="space-y-4">
      <p className="text-xs text-ink-muted">Trip {days} hari terakhir, terbaru di atas. Hanya untuk dilihat.</p>
      {groups.map((g) => (
        <section key={g.day} className="space-y-2">
          <h3 className="text-sm font-semibold text-ink-muted">{longDay(g.day)}</h3>
          {g.trips.map((t) => {
            const open = openTrip?.id === t.id ? openTrip : null;
            const v = t.visits;
            return (
              <Card key={t.id} className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{t.number} · {t.vehicle}</p>
                    <p className="text-sm">{t.route ? `Kirim: ${t.route}` : 'Belanja saja'}</p>
                  </div>
                  <Badge tone={t.tone}>{t.statusLabel}</Badge>
                </div>
                {t.status === 'CANCELLED' ? (
                  <p className="text-sm">Dibatalkan kantor{t.cancelReason ? `: ${t.cancelReason}` : ''}</p>
                ) : (
                  <>
                    <p className="text-sm">
                      Berangkat {t.departedAt ?? '-'} · Pulang {t.finishedAt ?? '-'}{t.officeClosed ? ' · ditutup kantor' : ''}
                    </p>
                    <p className="text-sm">
                      Terkirim {v.delivered} tujuan{v.tomorrow ? ` · Kirim besok ${v.tomorrow}` : ''}{v.failed ? ` · Gagal ${v.failed}` : ''}
                      {t.shopping.length > 0 && ` · Belanja ${t.shopping.map((s) => `${s.name}${s.status === 'DONE' ? ' ✓' : ''}`).join(', ')}`}
                    </p>
                    {t.earlyFinish && <p className="text-sm text-ink-muted">Selesai lebih awal: {t.earlyFinish}</p>}
                  </>
                )}
                <p className="text-sm text-ink-muted">Awak: {crewLine(t)}</p>
                {t.status === 'DONE' && (open ? (
                  <div className="space-y-3 border-t border-line pt-3">
                    {wages?.byTrip[t.id] && <TripWageLines lines={wages.byTrip[t.id]} done />}
                    {(open.delivery.visits.length > 0 || open.delivery.pickups.length > 0) && (
                      <TripNotesPanel compact visits={open.delivery.visits} pickups={open.delivery.pickups} />
                    )}
                    <TripReturnPickups tripId={t.id} returns={open.delivery.returns} />
                    {open.thread.length > 0 && <TripThread tripId={t.id} messages={open.thread} canSend={false} office={false} />}
                    <Button block variant="secondary" className="min-h-11" onClick={onClose}>Tutup rincian</Button>
                  </div>
                ) : (
                  <Button block variant="secondary" className="min-h-11" onClick={() => onOpen(t.id)}>Lihat rincian</Button>
                ))}
              </Card>
            );
          })}
        </section>
      ))}
    </div>
  );
}

/** "2026-12-10" → "Kamis, 10 Des 2026". */
function longDay(iso: string) {
  return new Date(`${iso}T12:00:00+07:00`).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * Terkirim ke toko (spec LT1 §13.5 butir 2; Perbaikan Logistik Tahap 4, owner 9 Des 2026): berurutan, satu layar satu tugas —
 * Foto bongkar (1–10) → Cara bayar (tagihan = sisa piutang kasir; Lunas transfer → foto bukti) → "Ada masalah?" → bila ada:
 * jenis + barang nota + catatan → Periksa lalu Simpan. Simpan = Terkirim dulu, lalu laporan masalah; laporan gagal → Kirim
 * ulang atau Lewati (lapor nanti lewat tombol Lapor masalah di kartu toko), jadi driver tidak macet.
 */
type DeliverPage = 'PHOTO' | 'PAY' | 'PROOF' | 'ASK' | 'PROBLEM' | 'SUMMARY';
const DELIVER_TITLES: Record<DeliverPage, string> = {
  PHOTO: 'Foto barang yang diturunkan', PAY: 'Cara bayar toko', PROOF: 'Foto bukti transfer', ASK: 'Ada masalah dengan barangnya?',
  PROBLEM: 'Masalahnya apa?', SUMMARY: 'Periksa lalu simpan',
};
const DELIVER_SHOOT: Partial<Record<DeliverPage, string>> = {
  PHOTO: 'semua barang yang sudah diturunkan di toko. Barang banyak? Ambil beberapa foto (1–10).',
  PROOF: 'layar HP toko atau struk transfer; nominal dan tanggal harus terbaca.',
  PROBLEM: 'boleh tambah foto barang yang bermasalah. Bila dilewati, foto bongkar pertama yang dipakai.',
};

function DeliverFlow({ step, onDone }: { step: Extract<Step, { kind: 'deliver' }>; onDone: (saved: boolean) => void }) {
  const toast = useToast();
  const bill = step.visit.bill ?? 0;
  const [page, setPage] = useState<DeliverPage>('PHOTO');
  // Foto bongkar 1–10 (Perbaikan Logistik Tahap 3), bukti transfer, foto masalah: tersimpan di HP (Siapkan Kiriman Tahap 2).
  const shots = usePhotoDraft(`trip:${step.tripId}:deliver:${step.visit.id}`);
  const photos = shots.list('goods');
  const setPhotos = (list: Blob[]) => shots.set('goods', list);
  const proof = shots.one('proof');
  const setProof = (p: Blob | null) => shots.setOne('proof', p);
  const [method, setMethod] = useState<ChosenMethod | null>(null);
  const [partial, setPartial] = useState('');
  const [promise, setPromise] = useState(defaultPromise);
  // Titipan toko (A1): Lunas + titip (uang tunai > tagihan) atau Titip saja (tagihan 0).
  const [plus, setPlus] = useState(false);
  const [total, setTotal] = useState('');
  const [titip, setTitip] = useState(false);
  const [titipAmount, setTitipAmount] = useState('');
  const [sure, setSure] = useState(false);
  // Ada masalah? (Tahap 4): null = belum dijawab.
  const [hasProblem, setHasProblem] = useState<boolean | null>(null);
  const draft = useReportDraft(step.visit.items, step.visit.origins);
  const problemPhoto = shots.one('problem');
  const setProblemPhoto = (p: Blob | null) => shots.setOne('problem', p);
  const [problemCamera, setProblemCamera] = useState(false);
  // Terkirim sudah tersimpan tetapi laporan masalah gagal: tampil Kirim ulang / Lewati.
  const [delivered, setDelivered] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clean = cleanPayment(bill, method, partial ? Number(partial) : null);
  const deposit = plus ? Math.max(0, Number(total || 0) - bill) : bill === 0 && titip ? Number(titipAmount || 0) : 0;
  const depositProblem = plus && Number(total || 0) <= bill ? `Uang tunai harus lebih dari tagihan ${rupiah(bill)}.`
    : bill === 0 && titip && deposit <= 0 ? 'Isi uang yang dititipkan toko.' : null;
  // Janji bayar sisa wajib untuk Bayar sebagian / Tempo (spec LT1 §14.2 butir 5).
  const promiseCheck = clean.ok ? cleanPromise(clean.method, promise, wibDate(new Date())) : null;
  // Urutan langkah layar ini (P9 "Langkah x dari y"); Cara bayar hanya bila ada tagihan, bukti hanya untuk transfer.
  const pages: DeliverPage[] = [
    'PHOTO', ...(bill > 0 ? ['PAY' as const] : []), ...(bill > 0 && method === 'TRANSFER' ? ['PROOF' as const] : []),
    'ASK', ...(hasProblem ? ['PROBLEM' as const] : []), 'SUMMARY',
  ];
  const go = (to: DeliverPage) => { setError(null); setPage(to); };
  const back = () => go(pages[Math.max(0, pages.indexOf(page) - 1)]);
  const next = () => go(pages[Math.min(pages.length - 1, pages.indexOf(page) + 1)]);

  // Foto laporan masalah disalin sebelum foto tersimpan di HP dihapus (Terkirim sudah tersimpan, laporan bisa dikirim ulang).
  const [reportPhoto, setReportPhoto] = useState<Blob | null>(null);
  async function sendReport(): Promise<boolean> {
    const photo = reportPhoto ?? problemPhoto ?? photos[0];
    const result = await postJson('/api/logistics/upload', photoForm({
      action: 'visit_report', tripId: step.tripId, visitId: step.visit.id, ...draft.fields(),
    }, photo));
    if (!result.ok) {
      setError(`Terkirim SUDAH tersimpan, tetapi laporan masalah gagal terkirim: ${result.error ?? 'coba lagi'}. Tekan Kirim ulang laporan, atau Lewati lalu lapor nanti lewat tombol Lapor masalah di kartu toko.`);
      return false;
    }
    return true;
  }

  async function send() {
    if (!photos.length || !clean.ok) return;
    setBusy(true);
    setError(null);
    if (!delivered) {
      const point = await readLocation();
      const form = photoForm({
        action: 'deliver_visit', tripId: step.tripId, visitId: step.visit.id, payMethod: clean.method === 'NONE' ? null : clean.method,
        partialAmount: clean.method === 'PARTIAL' ? clean.received : null, depositAmount: deposit || null, promiseDate: needsPromise(clean.method) ? promise : null, latitude: point?.latitude, longitude: point?.longitude, accuracy: point?.accuracy,
      }, null);
      photos.forEach((p, i) => form.append('photo', p, `foto-${i + 1}.jpg`));
      if (clean.method === 'TRANSFER' && proof) form.append('proof', proof, 'bukti.jpg');
      const result = await postJson('/api/logistics/upload', form);
      if (!result.ok) {
        setBusy(false);
        return setError(result.error ?? 'Gagal menyimpan.');
      }
      setReportPhoto(problemPhoto ?? photos[0]);
      setDelivered(true);
      shots.clear();
    }
    const reported = hasProblem ? await sendReport() : true;
    setBusy(false);
    if (!reported) return;
    toast(`${step.visit.destination}: Terkirim tercatat${hasProblem ? ', laporan masalah terkirim ke kantor' : ''}.`, 'ok');
    onDone(true);
  }

  const at = pages.indexOf(page) + 1;
  return (
    <div className="mx-auto max-w-md" data-required-scope>
    <Card className="space-y-3">
      <StepHeader place={`Terkirim · ${step.visit.destination}`} step={at} total={pages.length} title={DELIVER_TITLES[page]} shoot={DELIVER_SHOOT[page]} />
      <StepError error={error} step={`Terkirim · ${step.visit.destination}`} tripId={step.tripId} onLeave={() => onDone(true)} />
      <RestoredPhotos count={shots.restored} />
      <ul className="text-sm">{step.visit.notes.map((n) => <li key={n.key} className="tabular-nums">{n.number} <span className="text-ink-muted">dari {n.origin}</span></li>)}</ul>
      <p className="text-sm">Tagihan: <b className="tabular-nums">{bill > 0 ? rupiah(bill) : 'tidak ada (lunas di kasir)'}</b></p>
      {page === 'PHOTO' && (
        <>
          <p className="text-sm text-ink-muted">Foto salah? Tekan Hapus di bawah fotonya.</p>
          <PhotoSet photos={photos} onChange={setPhotos} limit={VISIT_PHOTOS} label="Ambil foto barang" onError={setError} />
          <Button block className="min-h-12" data-check-required onClick={() => photos.length && next()}>Lanjut</Button>
        </>
      )}
      {page === 'PAY' && (
        <>
          <p className="text-sm text-ink-muted">Tanya toko cara bayarnya, lalu tekan salah satu.</p>
          <div className="grid grid-cols-2 gap-2" data-required data-filled={method ? 'true' : 'false'} data-required-message="Pilih cara bayar toko.">
            {CHOSEN_METHODS.map((m) => (
              <Button key={m} className="min-h-12" variant={method === m && !plus ? 'primary' : 'secondary'} onClick={() => { setMethod(m); setPlus(false); setError(null); }}>{PAYMENT_LABELS[m]}</Button>
            ))}
            <Button className="min-h-12" variant={plus ? 'primary' : 'secondary'} onClick={() => { setMethod('CASH'); setPlus(true); setSure(false); setError(null); }}>Lunas + titip</Button>
          </div>
          {method && !plus && <p className="text-sm text-ink-muted">{PAYMENT_HINTS[method]}</p>}
          {plus && (
            <Field id="plus-total" label="Seluruh uang tunai yang diterima (Rp)" hint={`Lebih dari tagihan ${rupiah(bill)}; kelebihannya jadi titipan toko.`} required>
              <Input id="plus-total" inputMode="numeric" required value={total} onChange={(e) => { setTotal(e.target.value.replace(/\D/g, '').slice(0, 12)); setSure(false); }} />
            </Field>
          )}
          {plus && total && depositProblem && <p className="text-xs text-danger-fg">{depositProblem}</p>}
          {method === 'PARTIAL' && (
            <Field id="partial-amount" label="Uang cash yang diterima (Rp)" hint={`Kurang dari tagihan ${rupiah(bill)}.`} required>
              <Input id="partial-amount" inputMode="numeric" required value={partial} onChange={(e) => setPartial(e.target.value.replace(/\D/g, '').slice(0, 12))} />
            </Field>
          )}
          {method && !clean.ok && method === 'PARTIAL' && partial && <p className="text-xs text-danger-fg">{clean.error}</p>}
          {method && needsPromise(method) && <PromiseField value={promise} onChange={setPromise} />}
          {promiseCheck && !promiseCheck.ok && <p className="text-xs text-danger-fg">{promiseCheck.error}</p>}
          <div className="flex gap-2">
            <Button variant="secondary" className="min-h-12" onClick={back}>Kembali</Button>
            <Button
              block className="min-h-12" data-check-required
              onClick={() => {
                if (!method) return;
                const why = !clean.ok ? clean.error : !promiseCheck?.ok ? promiseCheck?.error : depositProblem;
                if (why) return setError(why);
                next();
              }}
            >Lanjut</Button>
          </div>
        </>
      )}
      {page === 'PROOF' && (proof ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={URL.createObjectURL(proof)} alt="Foto bukti transfer" className="w-full rounded-lg" />
          <div className="flex gap-2">
            <Button block className="min-h-12" onClick={next}>Lanjut</Button>
            <Button variant="secondary" className="min-h-12" onClick={() => setProof(null)}>Ulangi</Button>
          </div>
        </>
      ) : (
        <>
          <LiveCamera onPhoto={setProof} onError={setError} label="Foto bukti transfer" />
          <Button variant="secondary" block onClick={back}>Kembali</Button>
        </>
      ))}
      {page === 'ASK' && (
        <>
          <p className="text-sm text-ink-muted">Cek bersama toko: barang salah, kurang, rusak, dibawa pulang (retur), harga beda, atau nota salah?</p>
          <div className="grid grid-cols-2 gap-2">
            <Button className="min-h-14" variant={hasProblem === false ? 'primary' : 'secondary'} onClick={() => { setHasProblem(false); go('SUMMARY'); }}>Tidak ada masalah</Button>
            <Button className="min-h-14" variant={hasProblem === true ? 'primary' : 'secondary'} onClick={() => { setHasProblem(true); go('PROBLEM'); }}>Ada masalah</Button>
          </div>
          <Button variant="secondary" block className="min-h-12" onClick={back}>Kembali</Button>
        </>
      )}
      {page === 'PROBLEM' && (
        <>
          <ReportFields draft={draft} />
          <p className="text-sm font-medium">4. Foto barang bermasalah <span className="font-normal text-ink-muted">(boleh dilewati)</span></p>
          {problemPhoto ? (
            <div className="space-y-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={URL.createObjectURL(problemPhoto)} alt="Foto barang bermasalah" className="max-h-48 rounded-lg" />
              <Button size="sm" variant="secondary" onClick={() => setProblemPhoto(null)}>Hapus foto</Button>
            </div>
          ) : problemCamera ? <LiveCamera onPhoto={(p) => { setProblemPhoto(p); setProblemCamera(false); }} onError={setError} label="Foto barang bermasalah" />
            : <Button size="sm" variant="secondary" onClick={() => setProblemCamera(true)}>Ambil foto barang bermasalah</Button>}
          <div className="flex gap-2">
            <Button variant="secondary" className="min-h-12" onClick={back}>Kembali</Button>
            <Button block className="min-h-12" data-check-required onClick={() => { const why = draft.problem(); if (why) return setError(why); next(); }}>Lanjut</Button>
          </div>
        </>
      )}
      {page === 'SUMMARY' && clean.ok && (
        <>
          <dl className="space-y-1 rounded-lg border border-line p-2 text-sm">
            <div className="flex justify-between gap-2"><dt>Foto bongkar</dt><dd className="font-medium">{photos.length} foto</dd></div>
            <div className="flex justify-between gap-2"><dt>Cara bayar</dt><dd className="font-medium">{PAYMENT_LABELS[clean.method]}</dd></div>
            <div className="flex justify-between gap-2"><dt>Uang diterima</dt><dd className="font-medium tabular-nums">{rupiah(clean.received + deposit)}{clean.method === 'TRANSFER' ? ' (transfer)' : clean.received + deposit ? ' (cash)' : ''}</dd></div>
            {leftToCollect(clean.method, bill, clean.received) > 0 && (
              <div className="flex justify-between gap-2"><dt>Sisa ditagih kantor</dt><dd className="font-medium tabular-nums">{rupiah(leftToCollect(clean.method, bill, clean.received))}</dd></div>
            )}
            {needsPromise(clean.method) && (
              <div className="flex justify-between gap-2"><dt>Janji bayar sisa</dt><dd className="font-medium tabular-nums">{promise}</dd></div>
            )}
            {deposit > 0 && (
              <div className="flex justify-between gap-2"><dt>Titipan toko (cash)</dt><dd className="font-medium tabular-nums">{rupiah(deposit)}</dd></div>
            )}
            <div className="flex justify-between gap-2">
              <dt>Masalah</dt>
              <dd className="text-right font-medium">{hasProblem && draft.kind ? `${REPORT_LABELS[draft.kind]}${draft.note.trim() ? `: ${draft.note.trim()}` : ''}` : 'Tidak ada'}</dd>
            </div>
          </dl>
          {bill === 0 && !delivered && (
            <div className="space-y-2 rounded-lg border border-line p-2">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={titip} onChange={(e) => { setTitip(e.target.checked); setSure(false); }} /> Toko menitipkan uang (Titip saja)
              </label>
              {titip && (
                <Field id="titip-amount" label="Uang tunai yang dititipkan (Rp)" required>
                  <Input id="titip-amount" inputMode="numeric" required value={titipAmount} onChange={(e) => { setTitipAmount(e.target.value.replace(/\D/g, '').slice(0, 12)); setSure(false); }} />
                </Field>
              )}
            </div>
          )}
          {deposit > 0 && !delivered && (
            <Alert tone="warn" title={`Uang ${rupiah(deposit)} lebih dari tagihan`}>
              <label className="mt-1 flex items-center gap-2"><input type="checkbox" required checked={sure} onChange={(e) => setSure(e.target.checked)} data-required-message="Centang bila toko memang menitipkan kelebihannya." /> Benar, toko menitipkan kelebihannya</label>
              <span className="block text-xs">Bila salah ketik, tekan Kembali dan betulkan angkanya.</span>
            </Alert>
          )}
          <p className="text-xs text-ink-muted">Salah tekan cara bayar bisa dikoreksi (alasan wajib) selama trip belum Menuju Garasi. Masalah lain yang ketahuan belakangan: tekan Lapor masalah di kartu toko.</p>
          {delivered ? (
            <div className="flex gap-2">
              <Button block className="min-h-12" loading={busy} onClick={send}>Kirim ulang laporan</Button>
              <Button variant="secondary" className="min-h-12" disabled={busy} onClick={() => { toast(`${step.visit.destination}: Terkirim tercatat. Laporan masalah belum terkirim, lapor lewat tombol Lapor masalah.`, 'info'); onDone(true); }}>Lewati</Button>
            </div>
          ) : (
            <div className="flex gap-2">
              <Button variant="secondary" className="min-h-12" disabled={busy} onClick={back}>Kembali</Button>
              <Button block className="min-h-12" loading={busy} data-check-required disabled={!!depositProblem && !(titip && !titipAmount)} onClick={() => (deposit > 0 && !sure ? undefined : send())}>Simpan Terkirim</Button>
            </div>
          )}
        </>
      )}
      {!delivered && <Button variant="ghost" block disabled={busy} onClick={() => { shots.clear(); onDone(false); }}>Batal</Button>}
    </Card>
    </div>
  );
}

/** Lapor masalah sesudah Terkirim (spec LT1 §13.5 butir 4): pilihan baku + foto + catatan; retur dibawa pulang. */
function ReportFlow({ step, onDone }: { step: Extract<Step, { kind: 'report' }>; onDone: (saved: boolean) => void }) {
  return (
    <ReportForm
      destination={step.visit.destination} origins={step.visit.origins} items={step.visit.items} endpoint="/api/logistics/upload"
      fields={{ action: 'visit_report', tripId: step.tripId, visitId: step.visit.id }}
      hint="Kantor yang memutuskan potong nota. Retur boleh langsung dibawa pulang." onDone={onDone} wayOutTripId={step.tripId}
    />
  );
}

type Located = { latitude: number; longitude: number; accuracy: number };

/**
 * Pasang titik toko / Laporkan titik salah (spec LT1 §13.4 butir 1, 3): baca lokasi HP dulu (akurasi ≤ batas), lalu foto
 * depan toko dengan kamera langsung. Server memeriksa ulang akurasinya.
 */
function PointFlow({ step, limitM, onDone }: { step: Extract<Step, { kind: 'point' }>; limitM: number; onDone: (saved: boolean) => void }) {
  const toast = useToast();
  const [where, setWhere] = useState<Located | null>(null);
  const [reading, setReading] = useState(false);
  const shots = usePhotoDraft(`trip:${step.tripId}:point:${step.visit.id}`);
  const photo = shots.one('photo');
  const setPhoto = (p: Blob | null) => shots.setOne('photo', p);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const correction = step.pointKind === 'CORRECTION';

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
    const form = photoForm({
      action: 'store_point', tripId: step.tripId, visitId: step.visit.id, kind: step.pointKind, reason: correction ? reason : null,
      latitude: where.latitude, longitude: where.longitude, accuracy: where.accuracy,
    }, photo);
    const result = await postJson('/api/logistics/upload', form);
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan.');
    toast(result.data?.status === 'APPROVED'
      ? `Titik ${step.visit.destination} tersimpan.`
      : `Titik ${step.visit.destination} terkirim, menunggu persetujuan Kepala Gudang.`, 'ok');
    shots.clear();
    onDone(true);
  }

  const accurate = !!where && where.accuracy <= limitM;
  const reasonReady = !correction || reason.trim().length >= 5;
  return (
    <Card className="mx-auto max-w-md space-y-3">
      <StepHeader
        place={`${correction ? 'Laporkan titik salah' : 'Pasang titik toko'} · ${step.visit.destination}`} step={where && accurate ? 2 : 1} total={2}
        title={where && accurate ? 'Foto depan toko' : `Berdiri di depan pintu toko, lalu tekan Baca lokasi HP (akurasi ${limitM} m atau kurang)`}
        shoot="depan toko, papan nama terlihat."
      />
      {correction && <p className="text-sm text-ink-muted">Titik lama tetap dipakai sampai yang baru disetujui.</p>}
      <StepError error={error} step={`${correction ? 'Laporkan titik salah' : 'Pasang titik toko'} · ${step.visit.destination}`} tripId={step.tripId} onLeave={() => onDone(false)} />
      <div className="space-y-1">
        <Button block variant={where ? 'secondary' : 'primary'} className="min-h-12" loading={reading} onClick={locate}>
          {where ? 'Baca lokasi lagi' : 'Baca lokasi HP'}
        </Button>
        {where && (
          <p className={`text-sm ${accurate ? 'text-ink' : 'text-danger-fg'}`}>
            Akurasi {Math.round(where.accuracy)} m{accurate ? ' — cukup.' : ` — belum cukup (harus ≤ ${limitM} m). Tunggu sebentar di luar ruangan lalu baca lagi.`}
          </p>
        )}
      </div>
      {correction && (
        <Field id="point-reason" label="Kenapa titik lama salah? (wajib)" required>
          <Textarea id="point-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} required minLength={5} placeholder="Contoh: titik lama di rumah sebelah, toko pindah" />
        </Field>
      )}
      {accurate && (photo ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={URL.createObjectURL(photo)} alt="Foto depan toko" className="w-full rounded-lg" />
          <div className="flex gap-2">
            <Button block loading={busy} data-check-required onClick={send} className="min-h-12">Simpan titik</Button>
            <Button variant="secondary" disabled={busy} onClick={() => setPhoto(null)} className="min-h-12">Ulangi</Button>
          </div>
          {!reasonReady && <p className="text-xs text-ink-muted">Tulis alasannya, paling sedikit 5 huruf.</p>}
        </>
      ) : <LiveCamera onPhoto={setPhoto} onError={setError} label="Foto depan toko" />)}
      <Button variant="ghost" block disabled={busy} onClick={() => { shots.clear(); onDone(false); }}>Batal</Button>
    </Card>
  );
}

/** Laporan Pulang trip (spec LT1 §13.3 butir 5): satu layar satu tugas. */
function EndReportFlow({ report, onDone }: { report: EndReportPending; onDone: () => void }) {
  const toast = useToast();
  const [page, setPage] = useState<'CONDITION' | 'FUEL' | 'PROBLEM'>('CONDITION');
  const [condition, setCondition] = useState<Condition | null>(null);
  const [conditionNote, setConditionNote] = useState('');
  const shots = usePhotoDraft(`trip:${report.tripId}:end-report`);
  const photo = shots.one('photo');
  const setPhoto = (p: Blob | null) => shots.setOne('photo', p);
  const [camera, setCamera] = useState(false);
  const [needsFuel, setNeedsFuel] = useState<boolean | null>(null);
  const [fuel, setFuel] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fuelNumber = Number(fuel || 0);

  async function send() {
    setBusy(true);
    setError(null);
    const form = photoForm({
      action: 'end_report', tripId: report.tripId, condition, conditionNote, needsFuel: needsFuel ? 1 : 0,
      fuelEstimate: needsFuel ? fuelNumber : null, problemNote: problem,
    }, condition === 'ATTENTION' ? photo : null);
    const result = await postJson('/api/logistics/upload', form);
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal mengirim.');
    toast('Laporan Pulang terkirim.', 'ok');
    shots.clear();
    onDone();
  }

  const fuelReady = needsFuel === false || (needsFuel === true && fuelNumber >= 1000 && fuelNumber % 1000 === 0);
  return (
    <Card className="mx-auto max-w-md space-y-3">
      <StepHeader
        place={`Laporan Pulang · ${report.number} · ${report.vehicle}`} step={page === 'CONDITION' ? 1 : page === 'FUEL' ? 2 : 3} total={3}
        title={page === 'CONDITION' ? 'Keadaan mobil' : page === 'FUEL' ? 'Perlu isi bensin besok?' : 'Ada masalah lain?'}
        shoot={page === 'CONDITION' && condition === 'ATTENTION' ? 'bagian mobil yang bermasalah (boleh dilewati).' : null}
      />
      <StepError error={error} step="Laporan Pulang" tripId={report.tripId} onLeave={onDone} />
      {page === 'CONDITION' && (
        <>
          <div className="grid grid-cols-2 gap-2" data-required data-filled={condition ? 'true' : 'false'} data-required-message="Pilih keadaan mobil.">
            {(['GOOD', 'ATTENTION'] as const).map((c) => (
              <Button key={c} className="min-h-12" variant={condition === c ? 'primary' : 'secondary'} onClick={() => setCondition(c)}>{CONDITION_LABELS[c]}</Button>
            ))}
          </div>
          {condition === 'ATTENTION' && (
            <>
              <Field id="eod-condition" label="Apa masalahnya?" required hint="Contoh: rem bunyi, ban depan kiri kempes, lampu sein mati.">
                <Textarea id="eod-condition" value={conditionNote} onChange={(e) => setConditionNote(e.target.value)} maxLength={500} required minLength={5} />
              </Field>
              {photo ? (
                <div className="space-y-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={URL.createObjectURL(photo)} alt="Foto mobil" className="max-h-48 rounded-lg" />
                  <Button size="sm" variant="secondary" onClick={() => setPhoto(null)}>Hapus foto</Button>
                </div>
              ) : camera ? <LiveCamera onPhoto={(p) => { setPhoto(p); setCamera(false); }} onError={setError} label="Ambil foto masalah" />
                : <Button size="sm" variant="secondary" onClick={() => setCamera(true)}>Tambah foto (boleh)</Button>}
            </>
          )}
          <Button block className="min-h-12" data-check-required onClick={() => setPage('FUEL')}>Lanjut</Button>
        </>
      )}
      {page === 'FUEL' && (
        <>
          <div className="grid grid-cols-2 gap-2" data-required data-filled={needsFuel != null ? 'true' : 'false'} data-required-message="Pilih Ya atau Tidak.">
            <Button className="min-h-12" variant={needsFuel === true ? 'primary' : 'secondary'} onClick={() => setNeedsFuel(true)}>Ya</Button>
            <Button className="min-h-12" variant={needsFuel === false ? 'primary' : 'secondary'} onClick={() => setNeedsFuel(false)}>Tidak</Button>
          </div>
          {needsFuel && (
            <Field id="eod-fuel" label="Perkiraan uang bensin (Rp)" required hint="Kelipatan Rp 1.000. Admin menyiapkan uangnya dari pagi.">
              <Input id="eod-fuel" inputMode="numeric" value={fuel} onChange={(e) => setFuel(e.target.value.replace(/\D/g, ''))} required />
            </Field>
          )}
          <div className="flex gap-2">
            <Button variant="secondary" className="min-h-12" onClick={() => setPage('CONDITION')}>Kembali</Button>
            <Button block className="min-h-12" disabled={needsFuel === true && fuel !== '' && !fuelReady} data-check-required onClick={() => setPage('PROBLEM')}>Lanjut</Button>
          </div>
        </>
      )}
      {page === 'PROBLEM' && (
        <>
          <Field id="eod-problem" label="Ceritakan bila ada (boleh dilewati)" hint="Contoh: toko minta kirim pagi, jalan ditutup, barang kurang di gudang.">
            <Textarea id="eod-problem" value={problem} onChange={(e) => setProblem(e.target.value)} maxLength={1000} />
          </Field>
          <div className="flex gap-2">
            <Button variant="secondary" className="min-h-12" disabled={busy} onClick={() => setPage('FUEL')}>Kembali</Button>
            <Button block className="min-h-12" loading={busy} onClick={send}>{problem.trim() ? 'Kirim' : 'Lewati dan kirim'}</Button>
          </div>
        </>
      )}
      <Button variant="ghost" block disabled={busy} onClick={onDone}>Nanti</Button>
    </Card>
  );
}

/**
 * Belanja selesai (Perbaikan Logistik Tahap 3, owner 9 Des 2026): 1. foto nota supplier → 2. foto barang belanjaan (1–5) → Simpan.
 * Tiap langkah bisa Kembali; foto salah dihapus di bawah fotonya.
 */
function ShopFlow({ step, onDone }: { step: Extract<Step, { kind: 'shop' }>; onDone: (saved: boolean) => void }) {
  const toast = useToast();
  const [page, setPage] = useState<'RECEIPT' | 'GOODS'>('RECEIPT');
  const shots = usePhotoDraft(`trip:${step.tripId}:shop:${step.shoppingId}`);
  const receipt = shots.one('receipt');
  const setReceipt = (p: Blob | null) => shots.setOne('receipt', p);
  const goods = shots.list('goods');
  const setGoods = (list: Blob[]) => shots.set('goods', list);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!receipt || !goods.length) return;
    setBusy(true);
    setError(null);
    const form = photoForm({ action: 'shopping_done', tripId: step.tripId, shoppingId: step.shoppingId }, receipt);
    goods.forEach((g, i) => form.append('goods', g, `barang-${i + 1}.jpg`));
    const result = await postJson('/api/logistics/upload', form);
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan.');
    toast(`Belanja ${step.name} selesai tercatat.`, 'ok');
    shots.clear();
    onDone(true);
  }

  return (
    <Card className="mx-auto max-w-md space-y-3">
      <StepHeader
        place={`Belanja · ${step.name}`} step={page === 'RECEIPT' ? 1 : 2} total={2}
        title={page === 'RECEIPT' ? 'Foto nota supplier' : 'Foto barang belanjaan'}
        shoot={page === 'RECEIPT' ? 'nota dari supplier; tulisan dan angka harus terbaca jelas.' : 'barang yang dibeli, sudah di mobil. Ambil 1 sampai 5 foto supaya semua barang terlihat.'}
      />
      <StepError error={error} step={`Belanja ${step.name}`} tripId={step.tripId} onLeave={() => onDone(false)} />
      <RestoredPhotos count={shots.restored} />
      {page === 'RECEIPT' && (receipt ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={URL.createObjectURL(receipt)} alt="Foto nota supplier" className="w-full rounded-lg" />
          <div className="flex gap-2">
            <Button block className="min-h-12" onClick={() => setPage('GOODS')}>Lanjut</Button>
            <Button variant="secondary" className="min-h-12" onClick={() => setReceipt(null)}>Ulangi</Button>
          </div>
        </>
      ) : (
        <>
          <LiveCamera onPhoto={setReceipt} onError={setError} label="Foto nota" />
        </>
      ))}
      {page === 'GOODS' && (
        <>
          <PhotoSet photos={goods} onChange={setGoods} limit={SHOPPING_GOODS_PHOTOS} label="Foto barang" onError={setError} />
          <div className="flex gap-2">
            <Button variant="secondary" className="min-h-12" disabled={busy} onClick={() => setPage('RECEIPT')}>Kembali</Button>
            <Button block className="min-h-12" loading={busy} data-check-required onClick={() => goods.length && send()}>Simpan belanja selesai</Button>
          </div>
        </>
      )}
      <Button variant="ghost" block disabled={busy} onClick={() => { shots.clear(); onDone(false); }}>Batal</Button>
    </Card>
  );
}

/**
 * Ambil barang di toko asal (Perbaikan Logistik Tahap 3, owner 9 Des 2026): satu foto per nota / surat jalan, berurutan.
 * Daftar nota berubah di tengah jalan → server menolak dengan pesan muat ulang (driver tidak macet: Batal lalu buka lagi).
 */
function LoadNotesFlow({ step, onDone }: { step: Extract<Step, { kind: 'pickup' }>; onDone: (saved: boolean) => void }) {
  const toast = useToast();
  const router = useRouter();
  // Satu foto per nota, tersimpan di HP per nota (slot = id nota).
  const shots = usePhotoDraft(`trip:${step.tripId}:pickup:${step.pickupId}`);
  const photos: Record<number, Blob | null> = Object.fromEntries(step.notes.map((n) => [n.id, shots.one(String(n.id))]));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const next = step.notes.find((n) => !photos[n.id]);
  const index = next ? step.notes.indexOf(next) : step.notes.length;

  async function send() {
    if (next) return;
    setBusy(true);
    setError(null);
    const form = photoForm({ action: 'pickup_done', tripId: step.tripId, pickupId: step.pickupId }, null);
    for (const n of step.notes) form.append(`note_${n.id}`, photos[n.id]!, `nota-${n.id}.jpg`);
    const result = await postJson('/api/logistics/upload', form);
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan.');
    toast(`Ambil barang di ${step.name} tercatat.`, 'ok');
    shots.clear();
    onDone(true);
  }

  if (!step.notes.length) {
    return (
      <Card className="mx-auto max-w-md space-y-3">
        <h2 className="font-semibold">Ambil barang di {step.name}</h2>
        <Alert tone="warn">Daftar nota cabang ini belum termuat. Tekan Muat ulang. Bila tetap kosong, hubungi Kepala Gudang.</Alert>
        <Button block className="min-h-12" onClick={() => { onDone(false); router.refresh(); }}>Muat ulang</Button>
      </Card>
    );
  }
  return (
    <Card className="mx-auto max-w-md space-y-3">
      <StepHeader
        place={`Ambil barang di ${step.name}`} step={Math.min(index + 1, step.notes.length + 1)} total={step.notes.length + 1}
        title={next ? `Foto barang untuk ${next.destination} (nota ${next.number})` : 'Semua nota sudah difoto: simpan'}
        shoot={next ? 'barang nota ini yang sudah dimuat ke mobil, bersama notanya bila bisa.' : null}
      />
      <StepError error={error} step={`Ambil barang di ${step.name}`} tripId={step.tripId} onLeave={() => onDone(false)} />
      <RestoredPhotos count={shots.restored} />
      <ul className="space-y-1 text-sm">
        {step.notes.map((n) => (
          <li key={n.id} className="flex items-center justify-between gap-2">
            <span>
              <span className="block font-medium">{n.destination}</span>
              <span className="block text-xs tabular-nums text-ink-muted">{n.number}</span>
              {n.prep && <span className="block text-xs text-ink-muted">Toko: {prepStateLabel(n.prep)}</span>}
            </span>
            {photos[n.id] ? (
              <span className="inline-flex items-center gap-2">
                <Badge tone="ok">Sudah difoto</Badge>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => shots.setOne(String(n.id), null)}>Ulangi</Button>
              </span>
            ) : <Badge>{n.id === next?.id ? 'Sekarang' : 'Belum'}</Badge>}
          </li>
        ))}
      </ul>
      {next ? (
        <>
          <LiveCamera key={next.id} onPhoto={(p) => shots.setOne(String(next.id), p)} onError={setError} label={`Foto barang ${next.destination}`} />
        </>
      ) : (
        <Button block className="min-h-12" loading={busy} onClick={send}>Simpan barang sudah diambil</Button>
      )}
      <Button variant="ghost" block disabled={busy} onClick={() => { shots.clear(); onDone(false); }}>Batal</Button>
    </Card>
  );
}
