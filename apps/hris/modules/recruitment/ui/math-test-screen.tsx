'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert, Card } from '@/components/ui/surface';
import { postJson } from '@/lib/post-json';
import {
  SECTION_RULES, TEST_SECTIONS, expectedAnswer, tierAt, type Answer, type GradedAnswer, type Question, type QuestionPool,
  type TestSection,
} from '../rules/math-test';

type Phase = 'checking' | 'intro' | 'example' | 'example-done' | 'countdown' | 'loading' | 'running' | 'sending' | 'error';
type Step = { done: true } | { done: false; section: TestSection; seconds: number; resumeLeftSeconds: number | null };

const EXAMPLES: Record<TestSection, Question> = { ADD: { a: 3, b: 4 }, SUBTRACT: { a: 9, b: 5 }, MULTIPLY: { a: 6, b: 5 } };
/** Jawaban dikirim ke server tiap sekian detik, supaya tidak hilang bila HP terputus. */
const AUTOSAVE_MS = 10_000;
/** Kunci tes disimpan di HP supaya memuat ulang halaman langsung kembali ke tes. */
export const TEST_TOKEN_STORAGE = 'hml-lamaran-tes';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Kirim dengan beberapa kali coba (sinyal putus-sambung). */
async function postRetry(body: unknown, tries = 3) {
  let result = await postJson('/api/apply/test', body);
  for (let i = 1; i < tries && !result.ok && !result.error?.includes('Cek status'); i += 1) {
    await wait(2000);
    result = await postJson('/api/apply/test', body);
  }
  return result;
}

function Keypad({ value, onChange, onSubmit }: { value: string; onChange: (v: string) => void; onSubmit: () => void }) {
  const press = (d: string) => onChange(value.length < 4 ? value + d : value);
  const key = 'min-h-14 rounded-xl border border-line bg-surface text-2xl font-semibold active:bg-canvas';
  return (
    <div className="grid grid-cols-3 gap-2">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
        <button key={d} type="button" className={key} onClick={() => press(d)}>{d}</button>
      ))}
      <button type="button" className={key} onClick={() => onChange(value.slice(0, -1))} aria-label="Hapus">⌫</button>
      <button type="button" className={key} onClick={() => press('0')}>0</button>
      <button type="button" className={`${key} bg-brand-600 text-white`} onClick={onSubmit}>OK</button>
    </div>
  );
}

function QuestionView({ section, q, value }: { section: TestSection; q: Question; value: string }) {
  return (
    <div className="py-4 text-center">
      <p className="text-5xl font-bold tabular-nums">{q.a} {SECTION_RULES[section].symbol} {q.b} =</p>
      <p className="mt-3 min-h-14 text-5xl font-bold tabular-nums text-brand-700">{value || ' '}</p>
    </div>
  );
}

/**
 * Tes kecepatan matematika sesudah lamaran terkirim (owner 2026-12-07): Penambahan 70 dtk, Pengurangan 70 dtk,
 * Perkalian 40 dtk. Tiap bagian: penjelasan → 1 contoh soal (tidak dinilai) → hitung mundur → soal sebanyak mungkin.
 * Bagian berikutnya ditentukan server, jadi tes yang terputus dilanjutkan dari tempatnya (lewat muat ulang atau Cek status).
 * Tidak ada tanda benar/salah dan nilai tidak ditampilkan ke pelamar.
 */
export function MathTestScreen({ token, onDone }: { token: string; onDone: () => void }) {
  const [step, setStep] = useState<Extract<Step, { done: false }> | null>(null);
  const [phase, setPhase] = useState<Phase>('checking');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [count, setCount] = useState(3);
  const [left, setLeft] = useState(0);
  const [question, setQuestion] = useState<{ tier: number; index: number } | null>(null);
  const pool = useRef<QuestionPool>([]);
  const pointers = useRef<number[]>([]);
  const answers = useRef<Answer[]>([]);
  const startedAt = useRef(0);
  const finishing = useRef(false);
  // Fungsi dari induk bisa berganti tiap render; disimpan di ref supaya pemeriksaan awal tidak berulang.
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const section = step?.section ?? 'ADD';
  const rule = SECTION_RULES[section];

  const loadNext = useCallback(async () => {
    setPhase('checking');
    const result = await postRetry({ action: 'next', token });
    if (!result.ok) {
      if (result.error?.includes('Cek status')) window.localStorage.removeItem(TEST_TOKEN_STORAGE);
      setError(result.error ?? 'Tes gagal dibuka.');
      return setPhase('error');
    }
    const next = result.data as unknown as Step;
    if (next.done) {
      window.localStorage.removeItem(TEST_TOKEN_STORAGE);
      return onDoneRef.current();
    }
    setStep(next);
    setValue('');
    setPhase('intro');
  }, [token]);

  useEffect(() => {
    window.localStorage.setItem(TEST_TOKEN_STORAGE, token);
    void loadNext();
  }, [token, loadNext]);

  const nextQuestion = useCallback((ms: number) => {
    const tier = tierAt(section, ms);
    const index = pointers.current[tier] ?? 0;
    pointers.current[tier] = index + 1;
    setQuestion(pool.current[tier]?.[index] ? { tier, index } : null);
  }, [section]);

  const finish = useCallback(async () => {
    if (finishing.current) return;
    finishing.current = true;
    setPhase('sending');
    const result = await postRetry({ action: 'finish', token, section, answers: answers.current });
    finishing.current = false;
    if (!result.ok) {
      setError('Jawaban belum terkirim karena sinyal. Jawaban yang sudah tersimpan tetap dinilai. Tekan Coba lagi, atau buka Cek status lamaran nanti.');
      return setPhase('error');
    }
    await loadNext();
  }, [loadNext, section, token]);

  /** Mulai (atau lanjutkan) bagian: soal dari server; bagian yang dilanjutkan memakai sisa waktunya. */
  const start = useCallback(async () => {
    setPhase('loading');
    const result = await postRetry({ action: 'start', token, section });
    if (!result.ok) {
      setError(result.error ?? 'Tes gagal dibuka.');
      return setPhase('error');
    }
    const data = result.data as { pool: QuestionPool; elapsedMs: number; saved: GradedAnswer[] };
    pool.current = data.pool;
    pointers.current = data.pool.map(() => 0);
    answers.current = data.saved.map(({ tier, index, value: v, ms }) => ({ tier, index, value: v, ms }));
    for (const a of answers.current) pointers.current[a.tier] = Math.max(pointers.current[a.tier], a.index + 1);
    startedAt.current = performance.now() - data.elapsedMs;
    setValue('');
    setLeft(Math.max(0, Math.ceil(rule.seconds - data.elapsedMs / 1000)));
    nextQuestion(data.elapsedMs);
    setPhase('running');
  }, [nextQuestion, rule.seconds, section, token]);

  // Hitung mundur 3-2-1 sebelum bagian baru; waktu baru berjalan di server saat soal diminta.
  useEffect(() => {
    if (phase !== 'countdown') return;
    if (count === 0) {
      void start();
      return;
    }
    const timer = setTimeout(() => setCount(count - 1), 1000);
    return () => clearTimeout(timer);
  }, [phase, count, start]);

  useEffect(() => {
    if (phase !== 'running') return;
    const tick = setInterval(() => {
      const ms = performance.now() - startedAt.current;
      setLeft(Math.max(0, Math.ceil(rule.seconds - ms / 1000)));
      if (ms >= rule.seconds * 1000) {
        clearInterval(tick);
        void finish();
      }
    }, 200);
    const save = setInterval(() => {
      void postJson('/api/apply/test', { action: 'save', token, section, answers: answers.current });
    }, AUTOSAVE_MS);
    return () => {
      clearInterval(tick);
      clearInterval(save);
    };
  }, [phase, rule.seconds, finish, section, token]);

  const submitAnswer = useCallback(() => {
    if (phase === 'example') {
      if (value) setPhase('example-done');
      return;
    }
    if (phase !== 'running' || !question || value === '') return;
    const ms = Math.round(performance.now() - startedAt.current);
    if (ms > rule.seconds * 1000) return;
    answers.current.push({ tier: question.tier, index: question.index, value: Number(value), ms });
    setValue('');
    nextQuestion(ms);
  }, [phase, question, value, rule.seconds, nextQuestion]);

  // Papan ketik komputer juga bisa dipakai (angka, Backspace, Enter).
  useEffect(() => {
    if (phase !== 'running' && phase !== 'example') return;
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) setValue((v) => (v.length < 4 ? v + e.key : v));
      else if (e.key === 'Backspace') setValue((v) => v.slice(0, -1));
      else if (e.key === 'Enter') submitAnswer();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, submitAnswer]);

  const sectionNo = TEST_SECTIONS.indexOf(section) + 1;
  const header = <p className="text-sm text-ink-muted">Tes matematika · bagian {sectionNo} dari {TEST_SECTIONS.length}: {rule.label}</p>;

  if (phase === 'error') {
    return (
      <div className="space-y-4">
        <Alert tone="danger">{error}</Alert>
        <p>Lamaran Anda tetap tersimpan.</p>
        <div className="flex gap-2">
          <Button type="button" onClick={() => { setError(null); void (step && answers.current.length ? finish() : loadNext()); }}>Coba lagi</Button>
          <Button type="button" variant="secondary" onClick={onDone}>Lewati</Button>
        </div>
      </div>
    );
  }

  if (phase === 'checking' || phase === 'loading' || phase === 'sending') {
    return <p className="py-10 text-center">{phase === 'sending' ? 'Mengirim jawaban…' : 'Menyiapkan soal…'}</p>;
  }

  if (step && step.resumeLeftSeconds !== null && phase === 'intro') {
    return (
      <div className="space-y-4">
        {header}
        <Alert tone="warn" title="Tes Anda tadi terputus">
          Bagian {rule.label} dilanjutkan. Sisa waktu sekitar {step.resumeLeftSeconds} detik. Jawaban yang tadi sudah tersimpan tetap dihitung.
        </Alert>
        <Button type="button" block onClick={() => void start()}>Lanjutkan {rule.label}</Button>
      </div>
    );
  }

  if (phase === 'intro' || phase === 'example-done') {
    const example = EXAMPLES[section];
    return (
      <div className="space-y-4">
        {header}
        <h1 className="text-xl font-semibold">{rule.label} — {rule.seconds} detik</h1>
        <Card>
          <div className="space-y-2">
            {phase === 'intro' ? (
              <>
                {sectionNo === 1 && <p>Lamaran Anda sudah terkirim. Sekarang ada tes singkat matematika dasar, 3 bagian, total 3 menit.</p>}
                <p>Jawab soal sebanyak mungkin dalam {rule.seconds} detik. Tekan angka, lalu tekan <span className="font-semibold">OK</span> untuk soal berikutnya.</p>
                {section !== 'MULTIPLY' && <p>Soal awal mudah, makin lama makin sulit.</p>}
                <p className="text-sm text-ink-muted">Tes hanya satu kali. Bila sinyal putus, buka lagi halaman ini atau Cek status lamaran untuk melanjutkan.</p>
              </>
            ) : (
              <p>Contoh selesai. Jawaban yang benar: {example.a} {rule.symbol} {example.b} = {expectedAnswer(section, example)}. Siap?</p>
            )}
          </div>
        </Card>
        {phase === 'intro'
          ? <Button type="button" block onClick={() => { setValue(''); setPhase('example'); }}>Coba 1 contoh soal</Button>
          : <Button type="button" block onClick={() => { setCount(3); setPhase('countdown'); }}>Mulai {rule.label} ({rule.seconds} detik)</Button>}
      </div>
    );
  }

  if (phase === 'example') {
    return (
      <div className="space-y-4">
        {header}
        <p className="font-semibold">Contoh soal (tidak dinilai)</p>
        <QuestionView section={section} q={EXAMPLES[section]} value={value} />
        <Keypad value={value} onChange={setValue} onSubmit={submitAnswer} />
      </div>
    );
  }

  if (phase === 'countdown') {
    return (
      <div className="space-y-4 text-center">
        {header}
        <p className="py-10 text-7xl font-bold">{count}</p>
      </div>
    );
  }

  const q = question ? pool.current[question.tier][question.index] : null;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        {header}
        <p className="text-2xl font-bold tabular-nums">{left} dtk</p>
      </div>
      {q ? <QuestionView section={section} q={q} value={value} /> : <p className="py-10 text-center">Soal habis. Tunggu waktu selesai.</p>}
      <Keypad value={value} onChange={setValue} onSubmit={submitAnswer} />
    </div>
  );
}
