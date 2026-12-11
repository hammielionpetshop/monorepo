'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueueClockInSent } from '@/components/queue';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { NewBadge } from '@/components/ui/new-badge';
import { Field, Select, Textarea } from '@/components/ui/field';
import { Alert, Badge, Card } from '@/components/ui/surface';
import { postJson } from '@/lib/post-json';
import { KIND_LABELS, type AttendanceKind, type ScreenState } from '../rules/attendance';

type Props = {
  branchName: string; shiftName: string | null; hours: string | null; state: ScreenState;
  times: Partial<Record<AttendanceKind, string>>; breakUntil: string | null; aloneNoBreak: boolean;
  presetCode: string | null;
  /** Jabatan wajib absen istirahat dan shiftnya punya istirahat; selain itu dua baris istirahat disembunyikan. */
  breakApplies: boolean; breakWindow: { from: string; until: string } | null;
  breakEndsAt: string | null; breakOverMinutes: number | null;
  /** Cabang dengan lebih dari satu shift: pilih shift yang dijalani hari ini sebelum Masuk (owner 4 Des 2026). */
  swap?: { scheduledId: number; options: { id: number; name: string; hours: string; opensAt: string | null }[] } | null;
};

/** Sama dengan pengaturan "panjang alasan minimal" di produksi; server tetap memeriksa ulang. */
const SWAP_REASON_MIN = 15;

const TEGURAN = 'Anda berpotensi terkena teguran.';

type Row = { kind: AttendanceKind; done: string | null; active: boolean; locked?: boolean; note: string | null; tone: 'danger' | 'muted' };

/** Empat langkah hari ini selalu tampil berurutan; yang belum bisa diberi alasan (owner 2 Des 2026). */
function dayRows(props: Pick<Props, 'state' | 'times' | 'breakApplies' | 'breakWindow' | 'aloneNoBreak'>): Row[] {
  const { state, times, breakApplies, breakWindow } = props;
  const can = (kind: AttendanceKind) => state.buttons.includes(kind);
  const notIn = (): string => {
    switch (state.status) {
      case 'TOO_EARLY': return `Dibuka mulai ${state.opensAt}`;
      case 'CLOSED': return 'Hari ini cabang tutup';
      case 'DAY_OFF': return 'Hari ini jadwal libur Anda';
      case 'NO_POINT': return 'Absen di cabang ini belum bisa dipakai. Hubungi HR';
      default: return 'Anda belum absen masuk';
    }
  };
  const rows: Row[] = [{
    kind: 'IN', done: times.IN ?? null, active: can('IN'),
    note: times.IN ? null : times.OUT ? `Tidak absen masuk. Jelaskan di Perlu Dijelaskan. ${TEGURAN}` : notIn(),
    tone: !times.IN && (can('IN') || times.OUT) ? 'danger' : 'muted',
  }];
  if (breakApplies) {
    const window = breakWindow ? `Waktu istirahat ${breakWindow.from}–${breakWindow.until}` : null;
    let breakNote: string | null = window;
    if (props.aloneNoBreak) breakNote = 'Hari ini tidak istirahat karena sendiri';
    else if (times.OUT) breakNote = 'Tidak absen istirahat';
    else if (!times.IN) breakNote = 'Masuk dulu';
    else if (!can('BREAK') && !window) breakNote = 'Belum waktunya istirahat';
    rows.push({ kind: 'BREAK', done: times.BREAK ?? null, active: can('BREAK'), note: times.BREAK ? null : breakNote, tone: 'muted' });
    let returnNote = 'Istirahat dulu';
    if (times.BREAK && times.OUT) returnNote = `Terlewat. ${TEGURAN}`;
    else if (times.BREAK) returnNote = 'Tekan setelah selesai istirahat';
    rows.push({
      kind: 'RETURN', done: times.RETURN ?? null, active: can('RETURN'), note: times.RETURN ? null : returnNote,
      tone: times.BREAK && !times.RETURN ? 'danger' : 'muted',
    });
  }
  let outNote: string | null = null;
  if (!times.IN) outNote = can('OUT') ? 'Lupa absen masuk? Tetap bisa pulang' : 'Masuk dulu';
  else if (state.outLocked) outNote = `Bisa mulai ${state.opensAt}`;
  rows.push({
    kind: 'OUT', done: times.OUT ?? null, active: can('OUT'), locked: can('OUT') && state.outLocked,
    note: times.OUT ? null : outNote, tone: 'muted',
  });
  return rows;
}


type ScanData = {
  branchId: number; branchName: string; needsAssist: boolean; matchedShift: string | null;
  shiftOptions: { id: number; name: string; hours: string }[];
};

type Step = 'idle' | 'shift' | 'find' | 'ask' | 'scan' | 'assist' | 'locate' | 'photo' | 'confirm' | 'done';
type Located = { attemptId: number; distanceM: number; inside: boolean; branchName: string };
type Coords = { latitude: number | null; longitude: number | null; accuracy: number | null };
type Choice = ScanData & { distanceM: number; qrRequired: boolean };
type Found =
  | { mode: 'QR'; branchName: string }
  | { mode: 'GO'; branchId: number; branchName: string }
  | { mode: 'ASK'; homeBranchId: number; homeName: string; choices: Choice[] };
/** Absen tanpa QR: cabang yang dituju dan jawaban perbantuan, dibawa ke "Coba lagi". */
type Target = { branchId: number; assist: boolean; shiftId: number | null };
/** Pulang sebelum shift selesai (owner 4 Des 2026, Tahap 2); dihitung server saat tombol Pulang ditekan. */
type EarlyLeave = {
  minutes: number; endTime: string; workMinutes: number; shortHours: number; breakTaken: boolean; reasonMin: number; amountText: string | null;
};

const hoursText = (minutes: number) => String(Number((minutes / 60).toFixed(2))).replace('.', ',');
const durationText = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? (rest ? `${hours} jam ${rest} menit` : `${hours} jam`) : `${rest} menit`;
};
const cleanLength = (text: string) => text.trim().replace(/\s+/g, ' ').length;

const STATUS_TEXT = (state: ScreenState, times: Props['times'], breakUntil: string | null): string => {
  switch (state.status) {
    case 'NOT_IN': return 'Belum masuk';
    case 'TOO_EARLY': return `Absen baru bisa dibuka mulai ${state.opensAt}`;
    case 'CLOSED': return 'Hari ini cabang tutup';
    case 'DAY_OFF': return 'Hari ini jadwal libur Anda';
    case 'NO_POINT': return 'Absen di cabang ini belum bisa dipakai. Hubungi HR';
    case 'IN': return `Sudah masuk ${times.IN}`;
    case 'ON_BREAK': return `Sedang istirahat sejak ${times.BREAK}${breakUntil ? `, sampai ${breakUntil}` : ''}`;
    case 'OUT': return `Foto pulang ${times.OUT}`;
  }
};

function readCodeFromQr(text: string): string | null {
  try {
    return new URL(text).searchParams.get('c');
  } catch {
    return null;
  }
}

function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

const CAMERA_ERROR = 'Kamera tidak bisa dibuka. Izinkan kamera di browser lalu coba lagi. Handphone bermasalah? Hubungi HR.';

/** Pindai QR dengan kamera belakang. Pustakanya dimuat saat dibutuhkan saja. */
function QrScanner({ onCode, onError }: { onCode: (code: string) => void; onError: (message: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer = 0;
    let stopped = false;
    (async () => {
      try {
        const { default: jsQR } = await import('jsqr');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        if (stopped) return stopStream(stream);
        const element = video.current!;
        element.srcObject = stream;
        await element.play();
        const canvas = document.createElement('canvas');
        const tick = () => {
          if (stopped) return;
          if (element.videoWidth) {
            canvas.width = element.videoWidth;
            canvas.height = element.videoHeight;
            const context = canvas.getContext('2d', { willReadFrequently: true })!;
            context.drawImage(element, 0, 0);
            const found = jsQR(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
            const code = found ? readCodeFromQr(found.data) : null;
            if (code) return onCode(code);
          }
          timer = window.setTimeout(tick, 250);
        };
        tick();
      } catch {
        onError(CAMERA_ERROR);
      }
    })();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stopStream(stream);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <video ref={video} playsInline muted className="aspect-square w-full rounded-lg bg-black object-cover" />;
}

/**
 * Foto diri hanya dari kamera langsung, tanpa pilihan berkas (KEH-15). Pratinjau DAN hasil dicerminkan seperti kaca
 * (bahu kiri tampil di kiri, seperti kamera depan WhatsApp), lalu dipotong kotak di tengah; yang terlihat saat membidik
 * sama dengan foto tersimpan (owner 4 Des 2026, meralat 1.7.0 yang membuat keduanya tidak dicerminkan).
 */
function SelfieCamera({ onPhoto, onError }: { onPhoto: (photo: Blob) => void; onError: (message: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
        if (stopped) return stopStream(stream);
        video.current!.srcObject = stream;
        await video.current!.play();
        setReady(true);
      } catch {
        onError(CAMERA_ERROR);
      }
    })();
    return () => {
      stopped = true;
      stopStream(stream);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function capture() {
    const element = video.current!;
    const side = Math.min(element.videoWidth, element.videoHeight);
    const size = Math.min(side, 960);
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d')!;
    // Dicerminkan seperti pratinjau.
    context.translate(size, 0);
    context.scale(-1, 1);
    context.drawImage(element, (element.videoWidth - side) / 2, (element.videoHeight - side) / 2, side, side, 0, 0, size, size);
    canvas.toBlob((blob) => (blob ? onPhoto(blob) : onError('Foto gagal diambil. Coba lagi.')), 'image/jpeg', 0.75);
  }
  return (
    <div className="space-y-3">
      <video ref={video} playsInline muted className="aspect-square w-full -scale-x-100 rounded-lg bg-black object-cover" />
      <Button block disabled={!ready} onClick={capture} className="min-h-12">Ambil foto</Button>
    </div>
  );
}

function coordsOf(found: GeolocationCoordinates | null): Coords {
  return { latitude: found?.latitude ?? null, longitude: found?.longitude ?? null, accuracy: found?.accuracy ?? null };
}

function readLocation(): Promise<GeolocationCoordinates | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition((position) => resolve(position.coords), () => resolve(null), {
      enableHighAccuracy: true, timeout: 20_000, maximumAge: 0,
    });
  });
}

export function AttendanceScreen(props: Props) {
  const { branchName, shiftName, hours, state, times, breakUntil, presetCode, breakEndsAt, breakOverMinutes, swap } = props;
  const router = useRouter();
  const queueAfterClockIn = useQueueClockInSent();
  const [step, setStep] = useState<Step>('idle');
  const [kind, setKind] = useState<AttendanceKind>('IN');
  const [code, setCode] = useState<string | null>(presetCode);
  const [scan, setScan] = useState<ScanData | null>(null);
  const [shiftId, setShiftId] = useState('');
  const [located, setLocated] = useState<Located | null>(null);
  const [coords, setCoords] = useState<Coords | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [choiceId, setChoiceId] = useState<number | null>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const [qrNote, setQrNote] = useState<string | null>(null);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const [confirmOut, setConfirmOut] = useState(false);
  const [confirmNoIn, setConfirmNoIn] = useState(false);
  // Pulang cepat: jendela peringatan wajib + alasan (dikirim bersama foto Pulang).
  const [early, setEarly] = useState<EarlyLeave | null>(null);
  const [earlyDraft, setEarlyDraft] = useState('');
  const [earlyReason, setEarlyReason] = useState('');
  // Tukar shift: shift yang dipilih (null = belum memilih) dan alasannya bila bukan jadwal sendiri.
  const [swapPick, setSwapPick] = useState<number | null>(null);
  const [swapReason, setSwapReason] = useState('');
  // Masuk di hari libur sendiri (owner 12 Des 2026): jendela konfirmasi + alasan, dikirim bersama foto Masuk.
  const [dayOffAsk, setDayOffAsk] = useState(false);
  const [dayOffDraft, setDayOffDraft] = useState('');
  const [dayOffReason, setDayOffReason] = useState('');
  // Dibaca langsung oleh langkah absen yang dimulai di klik yang sama (state belum diperbarui saat itu).
  const dayOffRef = useRef('');
  // Istirahat lewat batas: cukup peringatan, absen tetap jalan (owner 2 Des 2026). Diperiksa tiap 30 detik.
  const [breakLate, setBreakLate] = useState(false);
  useEffect(() => {
    if (state.status !== 'ON_BREAK' || !breakEndsAt) return setBreakLate(false);
    const ends = new Date(breakEndsAt).getTime();
    const tick = () => setBreakLate(Date.now() > ends);
    tick();
    const timer = window.setInterval(tick, 30_000);
    return () => window.clearInterval(timer);
  }, [state.status, breakEndsAt]);

  useEffect(() => {
    if (!photo) return setPhotoUrl(null);
    const url = URL.createObjectURL(photo);
    setPhotoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const reset = useCallback(() => {
    setStep('idle'); setScan(null); setShiftId(''); setLocated(null); setPhoto(null);
    setCoords(null); setFound(null); setChoiceId(null); setTarget(null); setQrNote(null);
    setSwapPick(null); setSwapReason(''); setEarlyReason(''); setDayOffReason(''); dayOffRef.current = '';
  }, []);

  const finish = useCallback((text: string, wasOut = false, warn: string | null = null) => {
    reset();
    setCode(null);
    setMessage(text);
    setWarning(warn);
    // Absen terkirim: antrean berantai boleh muncul (TAM-22 butir 2). Sesudah Pulang masih ada Laporan Pulang,
    // jadi antrean menunggu sampai layar Absen ditinggalkan.
    if (!wasOut) queueAfterClockIn();
    // Sesudah foto Pulang langsung ke Laporan Pulang (spec L3d §3).
    router.replace(wasOut ? '/clock-in?laporan=1' : '/clock-in');
    router.refresh();
  }, [reset, router, queueAfterClockIn]);

  async function locate(useCode: string, useKind: AttendanceKind, chosen: number | null, assist: boolean) {
    setStep('locate');
    setError(null);
    setBusy(true);
    const coords = await readLocation();
    const result = await postJson('/api/attendance/check', {
      action: 'locate', code: useCode, kind: useKind, assist, shiftId: chosen,
      latitude: coords?.latitude ?? null, longitude: coords?.longitude ?? null, accuracy: coords?.accuracy ?? null,
    });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Belum terkirim. Coba lagi.');
    setLocated(result.data as unknown as Located);
  }

  async function afterScan(useCode: string, useKind: AttendanceKind) {
    setCode(useCode);
    setError(null);
    setBusy(true);
    const result = await postJson('/api/attendance/check', { action: 'scan', code: useCode, kind: useKind, dayOffWork: Boolean(dayOffRef.current) });
    setBusy(false);
    if (!result.ok) {
      setError(result.error ?? 'Belum terkirim. Coba lagi.');
      setCode(null);
      setStep('idle');
      return;
    }
    const data = result.data as unknown as ScanData;
    setScan(data);
    if (data.needsAssist) return setStep('assist');
    await locate(useCode, useKind, null, false);
  }

  /** Tanpa QR, langkah 2: lokasi yang sama dipakai lagi; server menghitung jarak ke cabang yang dipilih. */
  async function locateBranch(next: Target, useKind: AttendanceKind, here: Coords) {
    setTarget(next);
    setStep('locate');
    setError(null);
    setLocated(null);
    setBusy(true);
    const result = await postJson('/api/attendance/check', { action: 'locate_branch', kind: useKind, ...next, ...here, dayOffWork: Boolean(dayOffRef.current) });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Belum terkirim. Coba lagi.');
    setLocated(result.data as unknown as Located);
  }

  function toQr(note: string | null) {
    setQrNote(note);
    setStep('scan');
  }

  /** Tanpa QR, langkah 1: GPS menentukan cabang. QR hanya bila cabangnya wajib QR. */
  async function findBranch(useKind: AttendanceKind) {
    setStep('find');
    setError(null);
    setBusy(true);
    const here = coordsOf(await readLocation());
    setCoords(here);
    const result = await postJson('/api/attendance/check', { action: 'find', kind: useKind, ...here, dayOffWork: Boolean(dayOffRef.current) });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Belum terkirim. Coba lagi.');
    const data = result.data as unknown as Found;
    setFound(data);
    if (data.mode === 'QR') return toQr(`${data.branchName} wajib pindai QR.`);
    if (data.mode === 'GO') return void locateBranch({ branchId: data.branchId, assist: false, shiftId: null }, useKind, here);
    setChoiceId(data.choices.length === 1 ? data.choices[0].branchId : null);
    setStep('ask');
  }

  function begin(nextKind: AttendanceKind) {
    setKind(nextKind);
    setError(null);
    setMessage(null);
    setWarning(null);
    // Cabang dua shift: tanya dulu shift yang dijalani hari ini (owner 4 Des 2026).
    if (nextKind === 'IN' && swap) {
      const scheduledOpen = !swap.options.find((row) => row.id === swap.scheduledId)?.opensAt;
      setSwapPick(scheduledOpen ? swap.scheduledId : null);
      setSwapReason('');
      return setStep('shift');
    }
    go(nextKind);
  }

  function go(nextKind: AttendanceKind) {
    if (code) return void afterScan(code, nextKind);
    void findBranch(nextKind);
  }

  const swapped = Boolean(swap && swapPick != null && swapPick !== swap.scheduledId);
  const swapReady = swapPick != null && (!swapped || swapReason.trim().replace(/\s+/g, ' ').length >= SWAP_REASON_MIN);

  const choice = found?.mode === 'ASK' ? found.choices.find((row) => row.branchId === choiceId) ?? null : null;
  const needsShift = Boolean(choice && !choice.matchedShift && choice.shiftOptions.length > 0);

  function confirmAssist() {
    if (!choice || !coords) return;
    if (choice.qrRequired) return toQr(`${choice.branchName} wajib pindai QR.`);
    void locateBranch({ branchId: choice.branchId, assist: true, shiftId: shiftId ? Number(shiftId) : null }, kind, coords);
  }

  function notAssist() {
    if (found?.mode !== 'ASK' || !coords) return;
    void locateBranch({ branchId: found.homeBranchId, assist: false, shiftId: null }, kind, coords);
  }

  function retryLocate() {
    if (target) {
      // Lokasi dibaca ulang: barangkali tadi belum akurat.
      void (async () => {
        const here = coordsOf(await readLocation());
        setCoords(here);
        await locateBranch(target, kind, here);
      })();
      return;
    }
    void locate(code!, kind, shiftId ? Number(shiftId) : null, Boolean(scan?.needsAssist));
  }

  async function takeBreak() {
    setError(null);
    setMessage(null);
    setBusy(true);
    const coords = await readLocation();
    const result = await postJson('/api/attendance/check', {
      action: 'break', latitude: coords?.latitude ?? null, longitude: coords?.longitude ?? null, accuracy: coords?.accuracy ?? null,
    });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Belum terkirim. Coba lagi.');
    setMessage(String(result.data?.message ?? ''));
    router.refresh();
  }

  async function wrongScan() {
    if (code) await postJson('/api/attendance/check', { action: 'wrong_scan', code });
    reset();
    setCode(null);
    router.replace('/clock-in');
  }

  /** Tombol Pulang: belum Selesai Istirahat / belum Masuk ditanya dulu, lalu server memeriksa pulang cepat. */
  async function startOut(breakConfirmed = false) {
    setError(null);
    setMessage(null);
    if (state.status === 'ON_BREAK' && !breakConfirmed) return setConfirmOut(true);
    if (!times.IN) return setConfirmNoIn(true);
    setBusy(true);
    const result = await postJson('/api/attendance/check', { action: 'early_leave' });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Belum terkirim. Coba lagi.');
    const found = (result.data?.early ?? null) as EarlyLeave | null;
    if (found) {
      setEarlyDraft('');
      return setEarly(found);
    }
    setEarlyReason('');
    begin('OUT');
  }

  async function send() {
    if (!photo || !located) return;
    setError(null);
    setBusy(true);
    const form = new FormData();
    form.set('attemptId', String(located.attemptId));
    form.set('kind', kind);
    form.set('photo', new File([photo], 'absen.jpg', { type: 'image/jpeg' }));
    if (kind === 'OUT' && earlyReason) form.set('earlyReason', earlyReason);
    if (kind === 'IN' && dayOffReason) form.set('dayOffReason', dayOffReason);
    if (kind === 'IN' && swapped && swapPick != null) {
      form.set('swapShiftId', String(swapPick));
      form.set('swapReason', swapReason);
    }
    const result = await postJson('/api/attendance/submit', form);
    setBusy(false);
    if (!result.ok) {
      const text = result.error ?? '';
      return setError(text.includes('jaringan') ? 'Belum terkirim. Coba lagi.' : text);
    }
    finish(String(result.data?.message ?? 'Absen tercatat.'), kind === 'OUT', result.data?.warning ? String(result.data.warning) : null);
  }

  if (step !== 'idle') {
    const stepNumber = step === 'shift' || step === 'find' || step === 'ask' || step === 'scan' || step === 'assist' ? 1 : step === 'locate' ? 2 : step === 'photo' ? 3 : 4;
    const scheduled = swap?.options.find((row) => row.id === swap.scheduledId) ?? null;
    const picked = swap?.options.find((row) => row.id === swapPick) ?? null;
    return (
      <div className="mx-auto max-w-md space-y-4" data-required-scope>
        <p className="text-sm text-ink-muted">{KIND_LABELS[kind]} · Langkah {stepNumber} dari 4</p>
        {error && <Alert tone="danger">{error}</Alert>}

        {step === 'shift' && swap && (
          <Card className="space-y-3">
            <h2 className="font-semibold">Hari ini Anda masuk shift apa?</h2>
            <p className="text-sm">Jadwal Anda hari ini: <b>{scheduled?.name} ({scheduled?.hours})</b></p>
            <div className="space-y-2" data-required data-filled={swapPick != null ? 'true' : 'false'} data-required-message="Pilih shift Anda hari ini.">
              {swap.options.map((row) => (
                <Button
                  key={row.id} block className="min-h-12" variant={swapPick === row.id ? 'primary' : 'secondary'} disabled={Boolean(row.opensAt)}
                  onClick={() => setSwapPick(row.id)}
                >
                  {row.name} ({row.hours}){row.id === swap.scheduledId ? ' · sesuai jadwal' : ' · beda jadwal'}
                  {row.opensAt ? ` · dibuka ${row.opensAt}` : ''}
                </Button>
              ))}
            </div>
            {swapped && (
              <Field
                id="swap-reason" label={`Kenapa Anda masuk shift ${picked?.name}, bukan ${scheduled?.name}? (wajib)`}
                hint={`Paling sedikit ${SWAP_REASON_MIN} huruf. Alasan dikirim ke kepala cabang & HR; telat dihitung dari jam shift yang Anda pilih.`}
                required
              >
                <Textarea
                  id="swap-reason" rows={3} maxLength={500} value={swapReason} onChange={(event) => setSwapReason(event.target.value)}
                  required minLength={SWAP_REASON_MIN}
                  placeholder="Contoh: tukar shift dengan rekan karena ..."
                />
              </Field>
            )}
            <Button
              block className="min-h-12" data-check-required
              onClick={() => (swapReady ? go(kind) : setError(`Alasan paling sedikit ${SWAP_REASON_MIN} huruf.`))}
            >
              Lanjut
            </Button>
            <Button block variant="secondary" onClick={reset}>Batal</Button>
          </Card>
        )}

        {step === 'find' && (
          <Card className="space-y-3">
            <h2 className="font-semibold">Mencari cabang</h2>
            {busy && <p className="text-sm text-ink-muted">Sedang membaca lokasi Anda…</p>}
            {!busy && error && <Button block className="min-h-12" onClick={() => void findBranch(kind)}>Coba lagi</Button>}
          </Card>
        )}

        {step === 'ask' && found?.mode === 'ASK' && (
          <Card className="space-y-3">
            {found.choices.length === 1 ? (
              <h2 className="font-semibold">Anda di {found.choices[0].branchName}, sedang perbantuan?</h2>
            ) : (
              <>
                <h2 className="font-semibold">Anda dekat beberapa cabang. Sedang perbantuan di mana?</h2>
                <div className="space-y-2" data-required data-filled={choice ? 'true' : 'false'} data-required-message="Pilih cabang tempat Anda perbantuan.">
                  {found.choices.map((row) => (
                    <Button
                      key={row.branchId} block variant={row.branchId === choiceId ? 'primary' : 'secondary'}
                      onClick={() => { setChoiceId(row.branchId); setShiftId(''); }}
                    >
                      {row.branchName} ({row.distanceM} m)
                    </Button>
                  ))}
                </div>
              </>
            )}
            <p className="text-sm text-ink-muted">Cabang Anda: {found.homeName}.</p>
            {choice && needsShift && (
              <Field id="assist-shift-gps" label={`Shift di ${choice.branchName}`} required>
                <Select id="assist-shift-gps" value={shiftId} onChange={(event) => setShiftId(event.target.value)} required>
                  <option value="">Pilih shift</option>
                  {choice.shiftOptions.map((shift) => <option key={shift.id} value={shift.id}>{shift.name} ({shift.hours})</option>)}
                </Select>
              </Field>
            )}
            {choice?.matchedShift && <p className="text-sm">Shift yang dipakai: {choice.matchedShift}</p>}
            <Button block className="min-h-12" disabled={busy} data-check-required onClick={confirmAssist}>
              {choice ? `Ya, perbantuan di ${choice.branchName}` : 'Pilih cabang dulu'}
            </Button>
            <Button block variant="secondary" className="min-h-12" disabled={busy} onClick={notAssist}>
              Bukan, saya tidak perbantuan
            </Button>
            <p className="text-xs text-ink-muted">Bukan perbantuan: absen dicatat di {found.homeName} dan ditandai untuk diperiksa HR.</p>
          </Card>
        )}

        {step === 'scan' && (
          <Card className="space-y-3">
            <h2 className="font-semibold">Pindai QR cabang</h2>
            {qrNote && <p className="text-sm text-ink-muted">{qrNote}</p>}
            <QrScanner onCode={(found) => void afterScan(found, kind)} onError={setError} />
          </Card>
        )}

        {step === 'assist' && scan && (
          <Card className="space-y-3">
            <h2 className="font-semibold">QR ini milik {scan.branchName}</h2>
            <p className="text-sm text-ink-muted">Anda sedang perbantuan di sini, atau salah scan?</p>
            {!scan.matchedShift && scan.shiftOptions.length > 0 && (
              <Field id="assist-shift" label="Shift di cabang ini" required>
                <Select id="assist-shift" value={shiftId} onChange={(event) => setShiftId(event.target.value)} required>
                  <option value="">Pilih shift</option>
                  {scan.shiftOptions.map((shift) => <option key={shift.id} value={shift.id}>{shift.name} ({shift.hours})</option>)}
                </Select>
              </Field>
            )}
            {scan.matchedShift && <p className="text-sm">Shift yang dipakai: {scan.matchedShift}</p>}
            <Button
              block className="min-h-12" data-check-required
              onClick={() => void locate(code!, kind, shiftId ? Number(shiftId) : null, true)}
            >
              Sedang perbantuan
            </Button>
            <Button block variant="secondary" className="min-h-12" onClick={() => void wrongScan()}>Salah scan</Button>
          </Card>
        )}

        {step === 'locate' && (
          <Card className="space-y-3">
            <h2 className="font-semibold">Lokasi</h2>
            {busy && <p className="text-sm text-ink-muted">Sedang memeriksa lokasi…</p>}
            {located?.inside && <Alert tone="ok">Lokasi sesuai ({located.distanceM} m dari titik {located.branchName}).</Alert>}
            {located && !located.inside && (
              <Alert tone="warn">Anda di luar titik absen ({located.distanceM} m). Absen tetap dicatat dan akan ditinjau HR.</Alert>
            )}
            {located && <Button block className="min-h-12" onClick={() => setStep('photo')}>Lanjut ke foto</Button>}
            {!busy && !located && <Button block className="min-h-12" onClick={retryLocate}>Coba lagi</Button>}
          </Card>
        )}

        {step === 'photo' && (
          <Card className="space-y-3">
            <h2 className="font-semibold">Foto diri</h2>
            <SelfieCamera onPhoto={(blob) => { setPhoto(blob); setStep('confirm'); }} onError={setError} />
          </Card>
        )}

        {step === 'confirm' && located && (
          <Card className="space-y-3">
            <h2 className="font-semibold">Periksa lalu kirim</h2>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {photoUrl && <img src={photoUrl} alt="Foto absen" className="w-full rounded-lg" />}
            <dl className="space-y-1 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-ink-muted">Jenis</dt><dd>{KIND_LABELS[kind]}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-ink-muted">Cabang</dt><dd>{located.branchName}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-ink-muted">Jam</dt><dd>Jam server saat dikirim</dd></div>
            </dl>
            <Button block className="min-h-12" loading={busy} onClick={() => void send()}>Kirim</Button>
            <Button block variant="secondary" disabled={busy} onClick={() => { setPhoto(null); setStep('photo'); }}>Foto ulang</Button>
          </Card>
        )}

        <div className="flex gap-2">
          <Button variant="ghost" disabled={busy} onClick={() => {
            setError(null);
            if (step === 'confirm') { setPhoto(null); setStep('photo'); } else if (step === 'photo') setStep('locate'); else reset();
          }}>Kembali</Button>
          <Button variant="ghost" disabled={busy} onClick={() => { setError(null); reset(); }}>Ulangi dari awal</Button>
        </div>
      </div>
    );
  }

  const rows = dayRows(props);
  const overText = breakOverMinutes != null && breakOverMinutes > 0 ? `Istirahat Anda tadi lewat batas ${breakOverMinutes} menit. ${TEGURAN}` : null;
  return (
    <div className="mx-auto max-w-md space-y-4">
      {message && <Alert tone="ok">{message}</Alert>}
      {warning && <Alert tone="danger">{warning}</Alert>}
      {error && <Alert tone="danger">{error}</Alert>}
      {breakLate && (
        <Alert tone="danger">Istirahat Anda sudah lewat batas{breakUntil ? ` (sampai ${breakUntil})` : ''}. {TEGURAN} Segera tekan Selesai Istirahat.</Alert>
      )}
      {!warning && overText && <Alert tone="warn">{overText}</Alert>}
      <Card className="space-y-2">
        <p className="font-semibold">{branchName}</p>
        <p className="text-sm text-ink-muted">{shiftName ? `${shiftName}${hours ? ` · ${hours}` : ''}` : 'Shift belum ditentukan'}</p>
        <p className="text-sm"><Badge tone={state.status === 'NOT_IN' || state.status === 'IN' || state.status === 'OUT' ? 'info' : 'warn'}>{STATUS_TEXT(state, times, breakUntil)}</Badge></p>
      </Card>
      <Card className="space-y-3">
        {rows.map((row) => (
          <div key={row.kind} className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-medium">{row.done ? '✅ ' : ''}{KIND_LABELS[row.kind]}</p>
              {row.done && <p className="text-sm text-ink-muted">Tercatat {row.done}</p>}
              {!row.done && row.note && <p className={row.tone === 'danger' ? 'text-sm font-medium text-danger-fg' : 'text-sm text-ink-muted'}>{row.note}</p>}
            </div>
            {row.active && (
              <Button
                className="min-h-12 shrink-0" variant={row.kind === 'OUT' && (state.status === 'ON_BREAK' || !times.IN) ? 'secondary' : 'primary'}
                loading={busy && (row.kind === 'BREAK' || row.kind === 'OUT')} disabled={busy || row.locked}
                onClick={() => {
                  if (row.kind === 'BREAK') return void takeBreak();
                  if (row.kind === 'OUT') return void startOut();
                  begin(row.kind);
                }}
              >
                {KIND_LABELS[row.kind]}
              </Button>
            )}
          </div>
        ))}
        {state.status === 'DAY_OFF' && (
          <div className="space-y-2 border-t border-line pt-3">
            <div className="flex items-center gap-2">
              <p className="text-sm">Ternyata hari ini Anda masuk kerja?</p>
              <NewBadge feature="fitur/masuk-di-hari-libur" />
            </div>
            <Button block className="min-h-12" variant="secondary" disabled={busy} onClick={() => { setDayOffDraft(''); setError(null); setDayOffAsk(true); }}>
              Saya tetap masuk hari ini
            </Button>
          </div>
        )}
      </Card>
      <Dialog
        open={dayOffAsk}
        onClose={() => setDayOffAsk(false)}
        dismissible={false}
        title="Hari ini jadwal libur Anda"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setDayOffAsk(false)}>Batal, tetap libur</Button>
            <Button
              data-check-required
              onClick={() => {
                if (cleanLength(dayOffDraft) < SWAP_REASON_MIN) return setError(`Alasan paling sedikit ${SWAP_REASON_MIN} huruf.`);
                dayOffRef.current = dayOffDraft.trim(); setDayOffReason(dayOffRef.current); setDayOffAsk(false); begin('IN');
              }}
            >
              Tetap masuk
            </Button>
          </>
        )}
      >
        <div className="space-y-3">
          <p className="text-sm">
            Bila Anda absen Masuk hari ini, <b>libur hari ini hangus</b> (tidak bisa dipindah ke tanggal lain).
            Sebagai gantinya, masuk hari ini dihitung <b>Kompensasi libur</b> di slip gaji Anda.
          </p>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field
            id="day-off-reason" label="Kenapa Anda masuk di hari libur? (wajib)"
            hint={`Paling sedikit ${SWAP_REASON_MIN} huruf. Alasan dikirim ke kepala cabang & HR.`}
            required
          >
            <Textarea
              id="day-off-reason" rows={3} maxLength={500} value={dayOffDraft} onChange={(event) => setDayOffDraft(event.target.value)}
              required minLength={SWAP_REASON_MIN}
              placeholder="Contoh: acara keluarga batal, toko sedang ramai"
            />
          </Field>
        </div>
      </Dialog>
      <Dialog
        open={confirmOut}
        onClose={() => setConfirmOut(false)}
        title="Belum Selesai Istirahat"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setConfirmOut(false)}>Kembali</Button>
            <Button variant="danger" onClick={() => { setConfirmOut(false); void startOut(true); }}>Tetap pulang</Button>
          </>
        )}
      >
        <p className="text-sm">
          Anda belum absen Selesai Istirahat. Bila tetap pulang, besok muncul di Perlu Dijelaskan sebagai lupa Selesai Istirahat. {TEGURAN}
        </p>
      </Dialog>
      <Dialog
        open={confirmNoIn}
        onClose={() => setConfirmNoIn(false)}
        title="Belum absen Masuk"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setConfirmNoIn(false)}>Kembali</Button>
            <Button variant="danger" onClick={() => { setConfirmNoIn(false); begin('OUT'); }}>Tetap pulang</Button>
          </>
        )}
      >
        <p className="text-sm">
          Hari ini Anda belum absen Masuk. Jam pulang tetap dicatat, lalu hari ini muncul di Perlu Dijelaskan: pilih Lupa absen dan
          isi jam masuk Anda yang sebenarnya. Tanpa penjelasan, hari ini dihitung alpha. Lupa absen masuk dikenai denda sesuai aturan. {TEGURAN}
        </p>
        <p className="mt-2 text-sm text-ink-muted">Pulang tanpa absen Masuk dicatat di cabang Anda sendiri.</p>
      </Dialog>
      <Dialog
        open={early != null}
        onClose={() => setEarly(null)}
        dismissible={false}
        title="Pulang sebelum shift selesai"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setEarly(null)}>Batal, lanjut bekerja</Button>
            <Button
              variant="danger" disabled={!early} data-check-required
              onClick={() => {
                if (!early || cleanLength(earlyDraft) < early.reasonMin) return setError(`Alasan paling sedikit ${early?.reasonMin ?? 0} huruf.`);
                setEarlyReason(earlyDraft.trim()); setEarly(null); begin('OUT');
              }}
            >
              Tetap pulang
            </Button>
          </>
        )}
      >
        {early && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <NewBadge feature="fitur/alasan-pulang-cepat-saat-absen" />
            </div>
            <p className="text-sm">
              Shift Anda selesai pukul <b>{early.endTime}</b>. Bila pulang sekarang, Anda pulang cepat <b>{durationText(early.minutes)}</b>.
            </p>
            {early.shortHours > 0 ? (
              <Alert tone="warn">
                Jam kerja terhitung {hoursText(Math.max(early.workMinutes - early.shortHours * 60, 0))} dari {hoursText(early.workMinutes)} jam.
                Upah hari ini tidak penuh: dipotong {early.shortHours} jam{early.amountText ? ` (sekitar ${early.amountText})` : ''}, kecuali HR menyetujui alasan Anda.
              </Alert>
            ) : (
              <Alert tone="info">Istirahat belum diambil, jadi jam kerja tidak kurang dan tidak ada potongan. Alasan tetap wajib diisi.</Alert>
            )}
            <Field
              id="early-reason" label="Alasan pulang cepat (wajib)"
              hint={`Paling sedikit ${early.reasonMin} huruf. Alasan langsung dikirim ke HR. Bila HR menyetujui, upah hari ini dihitung penuh.`}
              required
            >
              <Textarea
                id="early-reason" rows={3} maxLength={500} value={earlyDraft} onChange={(event) => setEarlyDraft(event.target.value)}
                required minLength={early.reasonMin}
                placeholder="Contoh: sakit kepala, sudah izin ke kepala cabang"
              />
            </Field>
          </div>
        )}
      </Dialog>
    </div>
  );
}
