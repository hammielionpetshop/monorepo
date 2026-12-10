'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import type { HeadingKind } from '../rules/trip-heading';
import type { HeadingHistoryItem, HeadingNow } from '../server/trip-heading';

// Tujuan berikutnya (Logistik Tahap B, owner 10 Des 2026): tombol "Menuju ke sini", tanda tujuan yang sedang dituju,
// dan riwayat tujuan. Tombol hasil (Terkirim, Barang sudah diambil, Diambil, Belanja selesai) hanya muncul di tujuan aktif.

export type HeadTo = (kind: HeadingKind, targetId: number, label: string) => void;

export const isHeading = (heading: HeadingNow | null | undefined, kind: HeadingKind, targetId: number) =>
  !!heading && heading.kind === kind && heading.targetId === targetId;

/** Tanda di tujuan yang sedang dituju (awak dan kantor). */
export function HeadingMark({ heading }: { heading: HeadingNow }) {
  return <Badge tone="warn">Sedang dituju sejak {heading.since}</Badge>;
}

/** Tombol "Menuju ke sini" di tujuan yang belum dituju (awak, trip Berjalan). */
export function HeadToButton({ onClick }: { onClick: () => void }) {
  return <Button block variant="secondary" className="min-h-11" onClick={onClick}>Menuju ke sini</Button>;
}

/** Riwayat tujuan trip: jam menuju dan jam pindah (pindah tujuan boleh, tercatat). */
export function HeadingHistory({ items }: { items: HeadingHistoryItem[] }) {
  if (!items.length) return null;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-medium">Riwayat tujuan ({items.length})</summary>
      <ol className="mt-1 space-y-0.5 pl-4">
        {items.map((h, i) => (
          <li key={i} className="list-decimal">
            <span className="tabular-nums">{h.at}</span> menuju {h.label}
            {h.switchedAt && <span className="text-ink-muted"> · pindah tujuan {h.switchedAt}</span>}
          </li>
        ))}
      </ol>
    </details>
  );
}

/**
 * Pengendali "Menuju ke sini" untuk Trip Saya: langsung simpan bila belum ada tujuan aktif; bila sedang menuju tempat
 * lain yang belum selesai, tanya dulu "Pindah tujuan?" (pindah boleh, kantor melihat jam pindahnya).
 * `forTrip(tripId, heading)` memberi fungsi HeadTo untuk satu trip; `dialog` dipasang sekali di layar.
 */
export function useHeadTo() {
  const router = useRouter();
  const toast = useToast();
  const [asking, setAsking] = useState<{ tripId: number; from: HeadingNow; kind: HeadingKind; targetId: number; label: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(tripId: number, kind: HeadingKind, targetId: number) {
    setBusy(true);
    const result = await postJson('/api/logistics', { action: 'head_to', tripId, kind, targetId });
    setBusy(false);
    setAsking(null);
    if (!result.ok) return toast(result.error ?? 'Gagal menyimpan.', 'danger');
    toast(`Menuju ${String(result.data?.label ?? '')}. Kantor bisa melihatnya.`, 'ok');
    router.refresh();
  }

  const forTrip = (tripId: number, heading: HeadingNow | null): HeadTo => (kind, targetId, label) => {
    if (busy) return;
    if (heading && !isHeading(heading, kind, targetId)) setAsking({ tripId, from: heading, kind, targetId, label });
    else void send(tripId, kind, targetId);
  };

  const dialog = (
    <Dialog open={!!asking} onClose={() => setAsking(null)} title="Pindah tujuan?" footer={(
      <>
        <Button variant="secondary" disabled={busy} onClick={() => setAsking(null)}>Batal</Button>
        <Button loading={busy} onClick={() => asking && send(asking.tripId, asking.kind, asking.targetId)}>Ya, pindah</Button>
      </>
    )}>
      <p>Sekarang Anda menuju <b>{asking?.from.label}</b> (sejak {asking?.from.since}), belum dicatat hasilnya.</p>
      <p className="mt-2">Pindah ke <b>{asking?.label}</b>? Kantor melihat jam pindahnya. Tujuan lama tetap di daftar dan bisa dituju lagi nanti.</p>
    </Dialog>
  );

  return { forTrip, dialog };
}
