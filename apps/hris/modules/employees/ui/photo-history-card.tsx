'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert } from '@/components/ui/surface';
import type { PhotoHistoryEntry } from '../server/photo';
import { PhotoDialog } from './profile-photo';
import { useMutation } from './shared';

const ACTION_LABELS: Record<PhotoHistoryEntry['action'], string> = {
  photo_change_own: 'Diganti sendiri oleh',
  photo_restore: 'Foto lama dipakai lagi oleh',
};

const when = (iso: string) => new Intl.DateTimeFormat('id-ID', {
  day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta',
}).format(new Date(iso));

/**
 * Riwayat foto profil di halaman orang (Tahap 2 foto profil, owner 12 Des 2026). Hanya untuk yang berhak
 * mengubah data orang itu (HR/Pemilik/GM). Tiap baris menampilkan foto yang dipakai SEBELUM perubahan itu;
 * foto lama bisa dibuka besar dan dipakai lagi (langsung berlaku, ikut tercatat di riwayat).
 */
export function PhotoHistoryCard({ employeeId, entries }: { employeeId: number; entries: PhotoHistoryEntry[] }) {
  const { busy, error, setError, send } = useMutation(`/api/employees/${employeeId}/photo/restore`);
  const [zoom, setZoom] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const srcOf = (fileId: string) => `/api/employees/${employeeId}/photo?v=${fileId}`;

  async function restore() {
    if (!confirm) return;
    if (await send({ fileId: confirm }, 'Foto lama dipakai lagi.')) setConfirm(null);
  }

  return (
    <section className="space-y-2 rounded-card border border-line bg-surface p-4">
      <h2 className="flex items-center gap-2 font-semibold">Riwayat foto profil <NewBadge feature="fitur/ganti-foto-sendiri" /></h2>
      {!entries.length && <p className="text-sm text-ink-muted">Foto profil orang ini belum pernah diganti.</p>}
      <ul className="divide-y divide-line">
        {entries.map((entry, index) => (
          <li key={index} className="flex items-center gap-3 py-2 text-sm">
            {entry.previousFileId ? (
              <button type="button" onClick={() => setZoom(entry.previousFileId)} aria-label="Perbesar foto lama"
                className="h-12 w-12 shrink-0 cursor-zoom-in overflow-hidden rounded-full border border-line bg-canvas">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={srcOf(entry.previousFileId)} alt="Foto lama" className="h-full w-full object-cover" />
              </button>
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-line bg-canvas text-xs text-ink-muted">
                Tanpa foto
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p>{when(entry.at)}</p>
              <p className="text-ink-muted">{ACTION_LABELS[entry.action]} {entry.byName}. Kiri: foto sebelum perubahan ini.</p>
            </div>
            {entry.canRestore && entry.previousFileId && (
              <Button size="sm" variant="secondary" onClick={() => { setError(null); setConfirm(entry.previousFileId); }}>Pakai lagi</Button>
            )}
          </li>
        ))}
      </ul>
      {zoom && <PhotoDialog src={srcOf(zoom)} alt="Foto lama" onClose={() => setZoom(null)} />}
      <Dialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title="Pakai foto lama ini lagi?"
        footer={(
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)}>Batal</Button>
            <Button onClick={restore} loading={busy}>Ya, pakai foto ini</Button>
          </>
        )}
      >
        <div className="space-y-3">
          {confirm && (
            <div className="flex justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={srcOf(confirm)} alt="Foto lama" className="h-40 w-40 rounded-full border border-line object-cover" />
            </div>
          )}
          <p>Foto ini langsung menjadi foto profil. Foto yang sekarang tetap tersimpan di riwayat.</p>
          {error && <Alert tone="danger">{error}</Alert>}
        </div>
      </Dialog>
    </section>
  );
}
