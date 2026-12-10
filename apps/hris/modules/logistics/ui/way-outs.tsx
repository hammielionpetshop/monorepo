'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Textarea } from '@/components/ui/field';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert } from '@/components/ui/surface';
import { postJson } from '@/lib/post-json';
import { WAY_OUT_NOTE_MIN } from '../rules/way-outs';

// Jalan keluar driver (Perbaikan Logistik Tahap 7, owner 9 Des 2026): driver tidak boleh menunggu. Konteks berisi mode uji coba
// dan trip yang sedang dikerjakan di layar, dipakai kamera (foto galeri) dan kotak salah (Lanjut tanpa sistem).

export type TrialView = { active: boolean; until: string | null };
type Scope = { trial: TrialView; tripId: number | null; setTripId: (id: number | null) => void };

const WayOutContext = createContext<Scope>({ trial: { active: false, until: null }, tripId: null, setTripId: () => {} });

export function WayOutProvider({ trial, children }: { trial: TrialView; children: ReactNode }) {
  const [tripId, setTripId] = useState<number | null>(null);
  return <WayOutContext.Provider value={{ trial, tripId, setTripId }}>{children}</WayOutContext.Provider>;
}

export function useWayOut() {
  return useContext(WayOutContext);
}

/** Pengumuman di Trip Saya selama mode uji coba menyala. */
export function TrialBanner({ trial }: { trial: TrialView }) {
  if (!trial.active) return null;
  return (
    <Alert tone="warn" title={`Mode uji coba Logistik menyala sampai ${trial.until}`}>
      <span className="block">Kamera tidak bisa dibuka? Boleh pilih foto dari galeri. GPS mati saat Sampai Garasi? Tulis alasannya lalu lanjut.</span>
      <span className="block">Semua dicatat untuk dicek Kepala Gudang. <NewBadge feature="fitur/logistik-jalan-keluar" /></span>
    </Alert>
  );
}

/** Catat jalan keluar ke kantor; mengembalikan pesan salah atau null. */
export async function sendWayOut(input: { kind: 'OFFLINE' | 'GALLERY'; tripId: number; step: string; problem?: string | null; note: string }) {
  const result = await postJson('/api/logistics', { action: 'way_out', ...input });
  return result.ok ? null : result.error ?? 'Gagal menyimpan.';
}

/**
 * Kotak salah di layar awak + "Lanjut tanpa sistem": awak menulis apa yang terjadi / apa yang sudah dikerjakan, tercatat untuk
 * kantor, lalu kembali ke Trip Saya dan lanjut bekerja. Bila mencatat pun gagal (sistem mati): lapor lewat WA, tetap lanjut.
 */
export function StepError({ error, step, tripId, onLeave }: { error: string | null; step: string; tripId: number; onLeave: () => void }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<'SAVED' | 'DOWN' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  if (!error && !state) return null;

  async function save() {
    if (note.trim().length < WAY_OUT_NOTE_MIN) return;
    setBusy(true);
    setProblem(null);
    const failed = await sendWayOut({ kind: 'OFFLINE', tripId, step, problem: error, note });
    setBusy(false);
    if (!failed) return setState('SAVED');
    // Penolakan isian (mis. catatan terlalu pendek) ditampilkan; gangguan sistem → jalan keluar WA.
    if (/huruf/.test(failed)) return setProblem(failed);
    setState('DOWN');
  }

  if (state === 'SAVED') {
    return (
      <Alert tone="ok" title="Tercatat untuk kantor">
        <span className="block">Lanjutkan pekerjaan. Kepala Gudang akan membetulkan langkah ini di sistem.</span>
        <Button size="sm" className="mt-2 min-h-11" onClick={onLeave}>Kembali ke Trip Saya</Button>
      </Alert>
    );
  }
  if (state === 'DOWN') {
    return (
      <Alert tone="warn" title="Sistem sedang gangguan">
        <span className="block">Jangan menunggu. Kirim WA ke Kepala Gudang: nomor trip, langkah &quot;{step}&quot;, dan apa yang terjadi.</span>
        <span className="block">Foto pakai kamera HP biasa lalu kirim lewat WA. Lanjutkan pekerjaan.</span>
        <Button size="sm" className="mt-2 min-h-11" onClick={onLeave}>Kembali ke Trip Saya</Button>
      </Alert>
    );
  }
  return (
    <div className="space-y-2">
      <Alert tone="danger">{error}</Alert>
      {!open ? (
        <Button variant="secondary" block className="min-h-11" onClick={() => setOpen(true)}>Tidak bisa lanjut? Lanjut tanpa sistem</Button>
      ) : (
        <div className="space-y-2 rounded-lg border border-line p-3">
          <p className="text-sm">Coba sekali lagi dulu. Masih gagal? Tulis apa yang terjadi dan apa yang sudah Anda kerjakan, lalu lanjutkan pekerjaan.</p>
          {problem && <Alert tone="danger">{problem}</Alert>}
          <Field id="way-out-note" label="Apa yang terjadi" required>
            <Textarea
              id="way-out-note" required minLength={WAY_OUT_NOTE_MIN} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)}
              placeholder="Contoh: barang sudah diturunkan di Toko A, uang Rp500.000 tunai diterima, tombol Simpan gagal terus"
            />
          </Field>
          <div className="flex gap-2">
            <Button block loading={busy} data-check-required onClick={save} className="min-h-11">Catat dan lanjut</Button>
            <Button variant="ghost" disabled={busy} onClick={() => setOpen(false)}>Tutup</Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Foto galeri diperkecil seperti foto kamera langsung (sisi terpanjang 1280 px, JPEG 0.75). */
export async function shrinkImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('foto'))), 'image/jpeg', 0.75));
}
