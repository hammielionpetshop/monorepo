'use client';

import { useState } from 'react';
import { Badge } from '@/components/ui/surface';
import type { ReportItem } from '../server/office';

export function when(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

export function dateLabel(date: string): string {
  return new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${date}T00:00:00Z`));
}

const TONE: Record<string, 'ok' | 'warn' | 'danger' | 'info'> = { DONE: 'ok', WAITING_AFTER: 'warn', FALLEN: 'danger', CANCELLED: 'info' };

/** Daftar laporan tugas beserta fotonya (Tugas Saya › Riwayat, Kemajuan Tim). Foto diklik = diperbesar. */
export function ReportList({ items, showTitle = false }: { items: (ReportItem & { title?: string })[]; showTitle?: boolean }) {
  const [zoom, setZoom] = useState<string | null>(null);
  if (!items.length) return <p className="text-sm text-ink-muted">Belum ada laporan.</p>;
  return (
    <>
      <ul className="space-y-2">
        {items.map((item) => (
          <li key={item.id} className="rounded-lg border border-line p-2 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              {showTitle && item.title && <span className="font-medium">{item.title}</span>}
              <span>{dateLabel(item.workDate)}</span>
              {item.stage && <Badge tone={item.stageCode === 'FINAL' ? 'ok' : 'info'}>{item.stage}</Badge>}
              <Badge tone={TONE[item.statusCode] ?? 'info'}>{item.status}</Badge>
              {item.team && <Badge>Laporan tim · {item.reporter}</Badge>}
              {item.doneAt && <span className="text-ink-muted">selesai {when(item.doneAt)}</span>}
              {!item.doneAt && item.beforeAt && <span className="text-ink-muted">foto sebelum {when(item.beforeAt)}</span>}
            </div>
            {item.note && <p className="mt-1">{item.note}</p>}
            {item.review && (
              <p className={`mt-1 ${item.review.decisionCode === 'REVISION' ? 'text-danger-fg' : 'text-ok-fg'}`}>
                {item.review.decision} {when(item.review.at)}{item.review.note ? `: ${item.review.note}` : ''}
              </p>
            )}
            {item.photos.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {item.photos.map((photo, n) => (
                  <button key={n} type="button" onClick={() => setZoom(photo.url)} className="text-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo.url} alt={photo.stage} className="h-20 w-20 rounded object-cover" loading="lazy" />
                    <span className="text-xs text-ink-muted">{photo.stage}</span>
                  </button>
                ))}
              </div>
            )}
            {item.location && <p className="mt-1 text-xs text-ink-muted">Lokasi: {item.location}</p>}
          </li>
        ))}
      </ul>
      {zoom && (
        <button type="button" className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setZoom(null)} aria-label="Tutup foto">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoom} alt="Foto laporan" className="max-h-full max-w-full rounded" />
        </button>
      )}
    </>
  );
}
