'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert, Card } from '@/components/ui/surface';
import { postJson } from '@/lib/post-json';
import {
  SECTION_RULES, TEST_SECTIONS, expectedAnswer, tierAt, type Answer, type Question, type QuestionPool, type TestSection,
} from '../rules/math-test';

type Phase = 'intro' | 'example' | 'example-done' | 'loading' | 'countdown' | 'running' | 'sending' | 'error';

const EXAMPLES: Record<TestSection, Question> = { ADD: { a: 3, b: 4 }, SUBTRACT: { a: 9, b: 5 }, MULTIPLY: { a: 6, b: 5 } };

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
 * Tidak ada tanda benar/salah dan nilai tidak ditampilkan ke pelamar.
 */
export function MathTestScreen({ token, onDone }: { token: string; onDone: () => void }) {
  const [sectionIndex, setSectionIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('intro');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [count, setCount] = useState(3);
  const [left, setLeft] = useState(0);
  const [question, setQuestion] = useState<{ tier: number; index: number } | null>(null);
  const pool = useRef<QuestionPool>([]);
  const pointers = useRef<number[]>([]);
  const answers = useRef<Answer[]>([]);
  const startedAt = useRef(0);
  const section = TEST_SECTIONS[sectionIndex];
  const rule = SECTION_RULES[section];

  const nextQuestion = useCallback((ms: number) => {
    const tier = tierAt(section, ms);
    const index = pointers.current[tier] ?? 0;
    pointers.current[tier] = index + 1;
    if (!pool.current[tier]?.[index]) return setQuestion(null);
    setQuestion({ tier, index });
  }, [section]);

  const finish = useCallback(async () => {
    setPhase('sending');
    const result = await postJson('/api/apply/test', { action: 'finish', token, section, answers: answers.current });
    if (!result.ok) {
      setError(result.error ?? 'Jawaban gagal dikirim.');
      return setPhase('error');
    }
    setValue('');
    if (sectionIndex + 1 >= TEST_SECTIONS.length) return onDone();
    setSectionIndex(sectionIndex + 1);
    setPhase('intro');
  }, [onDone, section, sectionIndex, token]);

  async function begin() {
    setPhase('loading');
    const result = await postJson('/api/apply/test', { action: 'start', token, section });
    if (!result.ok) {
      setError(result.error ?? 'Tes gagal dibuka.');
      return setPhase('error');
    }
    pool.current = (result.data?.pool ?? []) as QuestionPool;
    pointers.current = pool.current.map(() => 0);
    answers.current = [];
    setValue('');
    setCount(3);
    setPhase('countdown');
  }

  // Hitung mundur 3-2-1, lalu jam bagian mulai.
  useEffect(() => {
    if (phase !== 'countdown') return;
    if (count === 0) {
      startedAt.current = performance.now();
      setLeft(rule.seconds);
      nextQuestion(0);
      setPhase('running');
      return;
    }
    const timer = setTimeout(() => setCount(count - 1), 1000);
    return () => clearTimeout(timer);
  }, [phase, count, rule.seconds, nextQuestion]);

  useEffect(() => {
    if (phase !== 'running') return;
    const timer = setInterval(() => {
      const ms = performance.now() - startedAt.current;
      const remaining = Math.max(0, Math.ceil(rule.seconds - ms / 1000));
      setLeft(remaining);
      if (ms >= rule.seconds * 1000) {
        clearInterval(timer);
        void finish();
      }
    }, 200);
    return () => clearInterval(timer);
  }, [phase, rule.seconds, finish]);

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

  const header = (
    <p className="text-sm text-ink-muted">Tes matematika · bagian {sectionIndex + 1} dari {TEST_SECTIONS.length}: {rule.label}</p>
  );

  if (phase === 'error') {
    return (
      <div className="space-y-4">
        <Alert tone="danger">{error}</Alert>
        <p>Lamaran Anda tetap tersimpan.</p>
        <Button type="button" onClick={onDone}>Lanjut</Button>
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
                {sectionIndex === 0 && <p>Lamaran Anda sudah terkirim. Sekarang ada tes singkat matematika dasar, 3 bagian, total 3 menit.</p>}
                <p>Jawab soal sebanyak mungkin dalam {rule.seconds} detik. Tekan angka, lalu tekan <span className="font-semibold">OK</span> untuk soal berikutnya.</p>
                {section !== 'MULTIPLY' && <p>Soal awal mudah, makin lama makin sulit.</p>}
                <p className="text-sm text-ink-muted">Tes hanya satu kali. Jangan menutup atau memuat ulang halaman sampai selesai.</p>
              </>
            ) : (
              <p>Contoh selesai. Jawaban yang benar: {example.a} {rule.symbol} {example.b} = {expectedAnswer(section, example)}. Siap?</p>
            )}
          </div>
        </Card>
        {phase === 'intro'
          ? <Button type="button" block onClick={() => { setValue(''); setPhase('example'); }}>Coba 1 contoh soal</Button>
          : <Button type="button" block onClick={begin}>Mulai {rule.label} ({rule.seconds} detik)</Button>}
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

  if (phase === 'loading' || phase === 'sending') {
    return <p className="py-10 text-center">{phase === 'loading' ? 'Menyiapkan soal…' : 'Mengirim jawaban…'}</p>;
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
