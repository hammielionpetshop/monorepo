'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

/**
 * Panduan per halaman, pola yang sama dengan apps/backoffice/components/guide.tsx: jendela langkah 1/n, tiap langkah menyorot satu
 * bagian TAMPILAN CONTOH (angka karangan) lalu menjelaskannya. Hanya ditutup lewat tombol Tutup/Selesai (preferensi owner).
 */
export type GuideStep = { /** Bagian contoh yang disorot (cocok dengan `id` pada <Spot>). */ focus: string; title: string; body: ReactNode };

export function Guide({ title, steps, example }: { title: string; steps: GuideStep[]; example: (focus: string, n: number) => ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const step = steps[i];
  const last = i === steps.length - 1;

  useEffect(() => {
    const el = ref.current;
    if (open && el && !el.open) el.showModal();
    if (!open && el?.open) el.close();
  }, [open]);

  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => { setI(0); setOpen(true); }}>📖 Panduan</Button>
      <dialog ref={ref} aria-label={`Panduan ${title}`} onClose={() => setOpen(false)} onCancel={(event) => event.preventDefault()}
        className="m-auto w-[calc(100%-1.5rem)] max-w-3xl rounded-card bg-surface p-0 text-left text-ink backdrop:bg-black/40">
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            <p className="text-xs text-ink-muted">Panduan · Langkah {i + 1} dari {steps.length}</p>
            <h2 className="text-base font-semibold">{title}</h2>
          </div>
          <Button size="sm" variant="secondary" onClick={() => setOpen(false)}>Tutup</Button>
        </div>
        <div className="px-4 pt-3">
          <p className="mb-1 text-xs font-medium text-warn-fg">CONTOH: nama dan angka karangan untuk belajar. Bagian bernomor dijelaskan di bawah.</p>
          <div className="rounded-lg border border-dashed border-warn-fg bg-canvas p-3 text-sm">{example(step.focus, i + 1)}</div>
        </div>
        <div className="flex gap-3 px-4 py-4">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-warn-fg text-sm font-bold text-surface">{i + 1}</span>
          <div className="min-w-0 text-sm leading-relaxed">
            <h3 className="font-semibold">{step.title}</h3>
            <div className="mt-1 space-y-2">{step.body}</div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
          <div className="flex flex-wrap gap-1">
            {steps.map((s, k) => (
              <button key={s.title} type="button" onClick={() => setI(k)} aria-label={`Langkah ${k + 1}: ${s.title}`}
                className={cn('h-7 w-7 rounded-full text-xs font-medium', k === i ? 'bg-warn-fg text-surface' : 'bg-canvas text-ink-muted')}>{k + 1}</button>
            ))}
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" disabled={i === 0} onClick={() => setI(i - 1)}>← Sebelumnya</Button>
            <Button size="sm" onClick={() => (last ? setOpen(false) : setI(i + 1))}>{last ? 'Selesai' : 'Berikutnya →'}</Button>
          </div>
        </div>
      </dialog>
    </>
  );
}

/** Satu bagian contoh yang bisa disorot: berbingkai dan bernomor saat dijelaskan, diredupkan saat tidak. */
export function Spot({ id, focus, n, children, className }: { id: string; focus: string; n: number; children: ReactNode; className?: string }) {
  const on = id === focus;
  return (
    <div className={cn('relative rounded p-1', on ? 'bg-warn-bg ring-2 ring-warn-fg' : 'opacity-50', className)}>
      {on && <span className="absolute -left-2.5 -top-2.5 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-warn-fg text-[11px] font-bold text-surface">{n}</span>}
      {children}
    </div>
  );
}

/** Penunjuk letak menu, mis. <Menu>HRIS › Laporan Bongkaran</Menu>. */
export function Menu({ children }: { children: ReactNode }) {
  return <span className="rounded bg-canvas px-1.5 py-0.5 text-xs font-medium">{children}</span>;
}
