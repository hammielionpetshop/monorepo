'use client'

import { useEffect, useState, type ReactNode } from 'react'

/**
 * Panduan per halaman/jendela, salinan pola Panduan web Finance (apps/finance/components/guide.tsx) supaya
 * tampilannya sama: tombol "Panduan" membuka jendela langkah 1/n, tiap langkah menyorot satu bagian TAMPILAN
 * CONTOH (tiruan layar asli, angka karangan) dengan nomor, lalu menjelaskan cara isi dan kaitannya.
 * Jendela hanya tertutup lewat tombol Tutup/Selesai (preferensi owner). Selama terbuka, tombol Esc ditahan
 * supaya tidak ikut menutup formulir di belakangnya (isian bisa hilang).
 */
export type GuideStep = {
  /** Bagian contoh yang disorot (cocok dengan `id` pada <Spot>). */
  focus: string
  title: string
  body: ReactNode
}

export function Guide({
  title, steps, example, label = 'Panduan',
}: {
  title: string
  steps: GuideStep[]
  /** Tampilan contoh; menerima id bagian yang sedang disorot dan nomornya. */
  example: (focus: string, n: number) => ReactNode
  label?: string
}) {
  const [open, setOpen] = useState(false)
  const [i, setI] = useState(0)
  const step = steps[i]
  const last = i === steps.length - 1

  useEffect(() => {
    if (!open) return
    const hold = (e: KeyboardEvent) => {
      if (e.key === 'Escape') e.stopImmediatePropagation()
    }
    document.addEventListener('keydown', hold, true)
    return () => document.removeEventListener('keydown', hold, true)
  }, [open])

  return (
    <>
      <button
        type="button"
        onClick={() => { setI(0); setOpen(true) }}
        className="inline-flex items-center gap-1.5 rounded-md border border-primary/40 bg-primary/5 px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/10"
      >
        <span aria-hidden className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">?</span>
        {label}
      </button>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/40 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label={`Panduan ${title}`}>
          <div className="w-full max-w-5xl rounded-lg bg-background shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
              <div>
                <div className="text-xs text-muted-foreground">Panduan · Langkah {i + 1} dari {steps.length}</div>
                <h2 className="text-base font-semibold text-foreground">{title}</h2>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="rounded-md border border-border px-3 py-1 text-sm hover:bg-muted">
                Tutup
              </button>
            </div>

            <div className="px-4 pt-3">
              <div className="mb-1 text-xs font-medium text-amber-800">
                CONTOH — angka karangan untuk belajar, bukan angka toko. Bagian bernomor yang dijelaskan di bawah.
              </div>
              <div className="rounded-md border border-dashed border-amber-300 bg-muted/30 p-3">{example(step.focus, i + 1)}</div>
            </div>

            <div className="flex gap-3 px-4 py-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-500 text-sm font-bold text-white">{i + 1}</span>
              <div className="min-w-0 text-sm leading-relaxed text-foreground">
                <h3 className="font-semibold">{step.title}</h3>
                <div className="mt-1 space-y-2">{step.body}</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3">
              <div className="flex flex-wrap gap-1">
                {steps.map((s, k) => (
                  <button
                    key={s.focus + k}
                    type="button"
                    onClick={() => setI(k)}
                    title={s.title}
                    className={`h-7 w-7 rounded-full text-xs font-medium ${k === i ? 'bg-amber-500 text-white' : 'bg-muted text-muted-foreground hover:bg-muted/70'}`}
                  >
                    {k + 1}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={i === 0}
                  onClick={() => setI(i - 1)}
                  className="rounded-md border border-border px-3 py-1.5 text-sm disabled:opacity-40"
                >
                  ← Sebelumnya
                </button>
                <button
                  type="button"
                  onClick={() => (last ? setOpen(false) : setI(i + 1))}
                  className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
                >
                  {last ? 'Selesai' : 'Berikutnya →'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

/**
 * Satu bagian tampilan contoh yang bisa disorot. Saat `id === focus`: diberi bingkai kuning + nomor langkah;
 * bagian lain diredupkan supaya mata langsung ke bagian yang dijelaskan.
 */
export function Spot({
  id, focus, n, children, className = '', as: Tag = 'span',
}: {
  id: string
  focus: string
  n: number
  children: ReactNode
  className?: string
  as?: 'span' | 'div'
}) {
  const on = id === focus
  return (
    <Tag className={`relative ${Tag === 'span' ? 'inline-block' : 'block'} rounded transition ${on ? 'bg-amber-100 ring-2 ring-amber-500' : 'opacity-50'} ${className}`}>
      {on && (
        <span className="absolute -left-2.5 -top-2.5 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-amber-500 text-[11px] font-bold text-white shadow">
          {n}
        </span>
      )}
      {children}
    </Tag>
  )
}

/** Penulisan rupiah untuk angka contoh. */
export function rp(n: number): string {
  return `${n < 0 ? '−' : ''}Rp ${Math.abs(n).toLocaleString('id-ID')}`
}

/** Penunjuk menu, mis. <Menu>Shift › Setoran</Menu>. */
export function Menu({ children }: { children: ReactNode }) {
  return <span className="whitespace-nowrap rounded bg-muted px-1.5 py-0.5 text-xs font-medium">{children}</span>
}
