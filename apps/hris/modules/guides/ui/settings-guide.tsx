'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { NewBadge } from '@/components/ui/new-badge';
import { cn } from '@/lib/cn';
import { postJson } from '@/lib/post-json';
import { settingsGuide } from '../rules/settings-guides';

const PAGES = ['Untuk apa menu ini?', 'Perumpamaannya', 'Contoh', 'Cara pakai, langkah demi langkah', 'Hati-hati'] as const;

/**
 * Tombol "Buku Panduan" di kepala halaman Pengaturan (owner 3 Des 2026). Pertama kali akun membuka halaman itu,
 * muncul jendela wajib pilih yang menunjukkan letak tombol ini. Isi panduan dibaca per halaman (tutorial 5 langkah).
 */
export function SettingsGuideButton({ guideKey }: { guideKey: string }) {
  const guide = settingsGuide(guideKey);
  const [intro, setIntro] = useState(false);
  const [reading, setReading] = useState(false);
  const [page, setPage] = useState(0);
  const [highlight, setHighlight] = useState(false);

  useEffect(() => {
    if (!guide) return;
    let alive = true;
    fetch(`/api/settings-guides?key=${encodeURIComponent(guideKey)}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : { seen: true }))
      .then((data: { seen?: boolean }) => {
        if (alive && !data.seen) { setIntro(true); setHighlight(true); }
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [guide, guideKey]);

  if (!guide) return null;

  const markSeen = () => { void postJson('/api/settings-guides', { key: guideKey }); };
  const open = () => { setPage(0); setReading(true); setHighlight(false); };

  const body = [
    <p key="purpose" className="text-base leading-relaxed">{guide.purpose}</p>,
    <p key="analogy" className="text-base leading-relaxed">💡 {guide.analogy}</p>,
    <p key="example" className="text-base leading-relaxed">🧾 {guide.example}</p>,
    <ol key="steps" className="list-decimal space-y-2 pl-5 text-base leading-relaxed">{guide.steps.map((s) => <li key={s}>{s}</li>)}</ol>,
    <ul key="mistakes" className="list-disc space-y-2 pl-5 text-base leading-relaxed">{guide.mistakes.map((s) => <li key={s}>{s}</li>)}</ul>,
  ];
  const last = page === PAGES.length - 1;

  return (
    <>
      <span className="inline-flex items-center gap-2">
        <NewBadge feature="fitur/buku-panduan-pengaturan" />
        <Button
          size="sm"
          variant="secondary"
          onClick={open}
          className={cn(highlight && 'animate-pulse ring-2 ring-brand-600 ring-offset-2')}
          aria-label={`Buku Panduan ${guide.title}`}
        >
          📖 Buku Panduan
        </Button>
      </span>

      <Dialog
        open={intro}
        onClose={() => setIntro(false)}
        dismissible={false}
        title="Baru pertama membuka menu ini?"
        footer={(
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setIntro(false)}>Nanti saja</Button>
            <Button variant="secondary" onClick={() => { markSeen(); setIntro(false); setHighlight(false); }}>Sudah paham, jangan tampilkan lagi</Button>
            <Button onClick={() => { markSeen(); setIntro(false); open(); }}>Baca panduan sekarang</Button>
          </div>
        )}
      >
        <div className="space-y-2 text-base leading-relaxed">
          <p>Menu <b>{guide.title}</b> punya <b>Buku Panduan</b>: cara pakai dengan bahasa sederhana, perumpamaan, dan contoh.</p>
          <p>Bila bingung, baca dulu sebelum mengubah apa pun. Panduan bisa dibuka kapan saja lewat tombol <b>📖 Buku Panduan</b> di <b>kanan atas halaman ini</b>, di samping judul (tombolnya sedang berkedip).</p>
          <p className="text-ink-muted">&quot;Nanti saja&quot; = jendela ini muncul lagi saat menu ini dibuka berikutnya.</p>
        </div>
      </Dialog>

      <Dialog
        open={reading}
        onClose={() => setReading(false)}
        title={`📖 ${guide.title}`}
        footer={(
          <>
            {page > 0 ? <Button variant="secondary" onClick={() => setPage(page - 1)}>Kembali</Button> : <Button variant="secondary" onClick={() => setReading(false)}>Tutup</Button>}
            {last ? <Button onClick={() => setReading(false)}>Selesai, saya paham</Button> : <Button onClick={() => setPage(page + 1)}>Lanjut</Button>}
          </>
        )}
      >
        <div className="space-y-4">
          <div className="flex items-center gap-1.5" aria-label={`Langkah ${page + 1} dari ${PAGES.length}`}>
            {PAGES.map((label, index) => (
              <button
                key={label}
                type="button"
                onClick={() => setPage(index)}
                aria-label={label}
                className={cn('h-2 flex-1 rounded-full', index <= page ? 'bg-brand-600' : 'bg-line')}
              />
            ))}
          </div>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Langkah {page + 1} dari {PAGES.length}</p>
          <h3 className="text-lg font-semibold">{PAGES[page]}</h3>
          {body[page]}
        </div>
      </Dialog>
    </>
  );
}
