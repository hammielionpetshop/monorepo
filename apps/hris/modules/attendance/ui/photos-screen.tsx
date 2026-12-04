'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Field, Input, Select } from '@/components/ui/field';
import { NewBadge } from '@/components/ui/new-badge';
import { Badge, Card, EmptyState } from '@/components/ui/surface';
import { KIND_LABELS, type AttendanceKind } from '../rules/attendance';

type Row = {
  id: number; name: string; kind: AttendanceKind; clock: string; branch: string; latitude: number | null; longitude: number | null;
  accuracyM: number | null; distanceM: number | null; needsReview: boolean; available: boolean;
  /** Pulang tanpa absen Masuk hari itu. */
  noIn: boolean;
};

function Caption({ row }: { row: Row }) {
  return (
    <>
      <p>{row.name} · {KIND_LABELS[row.kind]} {row.clock}</p>
      <p>{row.branch}</p>
      {row.latitude != null && <p>{row.latitude.toFixed(6)}, {row.longitude?.toFixed(6)} · {row.distanceM} m</p>}
    </>
  );
}

/**
 * Foto diperbesar (owner 3 Des 2026): klik foto → tampil besar dengan keterangannya. Tutup lewat ×, klik di luar foto, atau Esc;
 * ‹ › (atau panah kiri/kanan) pindah ke foto berikutnya. Tetap tanpa unduh/klik kanan.
 */
function PhotoViewer({ rows, index, onIndex, onClose }: { rows: Row[]; index: number; onIndex: (next: number) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const row = rows[index];
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft' && index > 0) onIndex(index - 1);
      if (event.key === 'ArrowRight' && index < rows.length - 1) onIndex(index + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, rows.length, onIndex]);
  const nav = 'absolute top-1/2 -translate-y-1/2 rounded-full bg-black/60 px-3 py-2 text-2xl leading-none text-white disabled:opacity-30';
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className="m-auto max-h-[95vh] w-[min(95vw,720px)] overflow-hidden rounded-card bg-black p-0 backdrop:bg-black/80"
      aria-label={`Foto absen ${row.name}`}
    >
      <div className="relative">
        {row.available
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={`/api/attendance/photos/${row.id}`} alt={`Foto absen ${row.name}`} className="max-h-[80vh] w-full object-contain" onContextMenu={(event) => event.preventDefault()} draggable={false} />
          : <div className="flex aspect-square items-center justify-center p-4 text-center text-sm text-white">Foto sudah dihapus; jam dan jarak tetap tercatat</div>}
        <button type="button" aria-label="Tutup" onClick={onClose} className="absolute right-2 top-2 rounded-full bg-black/60 px-3 py-1 text-2xl leading-none text-white">×</button>
        <button type="button" aria-label="Foto sebelumnya" disabled={index === 0} onClick={() => onIndex(index - 1)} className={`${nav} left-2`}>‹</button>
        <button type="button" aria-label="Foto berikutnya" disabled={index === rows.length - 1} onClick={() => onIndex(index + 1)} className={`${nav} right-2`}>›</button>
      </div>
      <div className="space-y-1 p-3 text-sm text-white">
        <Caption row={row} />
        <div className="flex flex-wrap items-center gap-2 text-xs text-white/80">
          {row.needsReview && <Badge tone="warn">Perlu ditinjau</Badge>}
          {row.noIn && <Badge tone="danger">Tanpa absen Masuk</Badge>}
          {row.accuracyM != null && <span>Akurasi GPS ±{row.accuracyM} m</span>}
          <span className="ml-auto">{index + 1} dari {rows.length}</span>
        </div>
      </div>
    </dialog>
  );
}

/** KEH-L14. Hanya melihat; stempel ditampilkan dari data absen (spec L3b §9 butir 4). */
export function PhotosScreen({ today, date, earliest, branchId, branches, rows }: {
  today: string; date: string; earliest: string; branchId: number | null; branches: { id: number; name: string }[]; rows: Row[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState<number | null>(null);
  const go = (next: { date?: string; branch?: string }) => {
    const params = new URLSearchParams();
    const nextDate = next.date ?? date;
    const nextBranch = next.branch ?? (branchId ? String(branchId) : '');
    if (nextDate !== today) params.set('date', nextDate);
    if (nextBranch) params.set('branch', nextBranch);
    router.push(`/attendance/todays-photos${params.size ? `?${params}` : ''}`);
  };
  return (
    <div className="space-y-4">
      <div className="grid max-w-lg gap-3 sm:grid-cols-2">
        <Field id="photo-date" label="Tanggal" hint="Paling jauh sepanjang masa simpan foto.">
          <div className="flex items-center gap-2">
            <Input id="photo-date" type="date" min={earliest} max={today} value={date} onChange={(event) => event.target.value && go({ date: event.target.value })} />
            <NewBadge feature="fitur/foto-absen-pilih-tanggal" />
            <NewBadge feature="fitur/foto-absen-perbesar" />
          </div>
        </Field>
        <Field id="photo-branch" label="Cabang">
          <Select id="photo-branch" value={branchId ?? ''} onChange={(event) => go({ branch: event.target.value })}>
            <option value="">Semua yang boleh dilihat</option>
            {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
          </Select>
        </Field>
      </div>
      {!rows.length && <EmptyState title={date === today ? 'Belum ada yang absen di cabang ini hari ini.' : 'Tidak ada foto absen pada tanggal ini.'}>Tanggal {date}.</EmptyState>}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {rows.map((row, index) => (
          <li key={row.id}>
            <Card className="space-y-2">
              <button type="button" onClick={() => setOpen(index)} aria-label={`Perbesar foto ${row.name}`} className="relative block w-full cursor-zoom-in overflow-hidden rounded-lg bg-canvas text-left">
                {row.available
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={`/api/attendance/photos/${row.id}`} alt={`Foto absen ${row.name}`} loading="lazy" className="aspect-square w-full object-cover" onContextMenu={(event) => event.preventDefault()} draggable={false} />
                  : <div className="flex aspect-square items-center justify-center p-4 text-center text-sm text-ink-muted">Foto sudah dihapus; jam dan jarak tetap tercatat</div>}
                <div className="absolute inset-x-0 bottom-0 bg-black/60 p-2 text-xs text-white">
                  <Caption row={row} />
                </div>
              </button>
              <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                {row.needsReview && <Badge tone="warn">Perlu ditinjau</Badge>}
                {row.noIn && <Badge tone="danger">Tanpa absen Masuk</Badge>}
                {row.accuracyM != null && <span>Akurasi GPS ±{row.accuracyM} m</span>}
              </div>
            </Card>
          </li>
        ))}
      </ul>
      {open !== null && rows[open] && <PhotoViewer rows={rows} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />}
    </div>
  );
}
