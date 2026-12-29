'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { LiveCamera } from './live-camera';

/** Sisi terpanjang foto yang dikirim: cukup besar supaya tulisan surat jalan terbaca, cukup kecil untuk sinyal gudang. */
const MAX_SIDE = 1920;

/** Perkecil dan jadikan JPG di perangkat. Gagal dibaca (jenis berkas tidak didukung browser) → error. */
async function toJpeg(file: File, index: number): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  if (!blob) throw new Error('foto');
  return new File([blob], `foto-${Date.now()}-${index}.jpg`, { type: 'image/jpeg' });
}

/**
 * Beberapa foto dari kamera atau galeri. HP memakai aplikasi kamera bawaan (tajam); PC membuka kamera langsung di layar,
 * karena tombol kamera bawaan browser PC hanya membuka pemilih berkas.
 */
export function PhotoPicker({ label, hint, photos, onChange, onError, max, required }: {
  label: ReactNode; hint?: string; photos: File[]; onChange: (update: (list: File[]) => File[]) => void;
  /** Dipanggil dengan null saat foto berubah, supaya pesan lama hilang. */
  onError: (message: string | null) => void; max: number; required?: boolean;
}) {
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const urls = useMemo(() => photos.map((p) => URL.createObjectURL(p)), [photos]);
  useEffect(() => () => urls.forEach((url) => URL.revokeObjectURL(url)), [urls]);
  const full = photos.length >= max;

  async function add(files: File[]) {
    if (!files.length) return;
    onError(null);
    setBusy(true);
    const ready: File[] = [];
    let unreadable = 0;
    for (const [index, file] of files.slice(0, max - photos.length).entries()) {
      try { ready.push(await toJpeg(file, index)); } catch { unreadable += 1; }
    }
    setBusy(false);
    if (ready.length) onChange((list) => [...list, ...ready].slice(0, max));
    if (unreadable) onError(`${unreadable} foto tidak bisa dibaca. Pilih foto lain (JPG, PNG, atau WebP).`);
    else if (files.length > max - photos.length) onError(`Paling banyak ${max} foto. Sisanya tidak ikut.`);
  }

  function openCamera() {
    onError(null);
    if (window.matchMedia('(pointer: coarse)').matches || !navigator.mediaDevices) cameraInput.current?.click();
    else setLive(true);
  }

  return (
    <div
      className="space-y-2"
      {...(required ? { 'data-required': true, 'data-filled': photos.length ? 'true' : 'false', 'data-required-message': 'Ambil atau pilih paling sedikit 1 foto.' } : {})}
    >
      <p className="text-sm font-medium">{label}{required && <span className="ml-0.5 text-danger-fg" aria-hidden="true">*</span>}</p>
      {photos.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {urls.map((url, i) => (
            <li key={url}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`Foto ${i + 1}`} className="aspect-square w-full rounded-lg border border-line object-cover" />
              <Button size="sm" variant="ghost" className="mt-1 w-full" onClick={() => { onError(null); onChange((list) => list.filter((_, j) => j !== i)); }}>Buang</Button>
            </li>
          ))}
        </ul>
      )}
      {live && !full && (
        <div className="max-w-md space-y-2">
          <LiveCamera onPhoto={(blob) => { onError(null); onChange((list) => [...list, new File([blob], `foto-${Date.now()}.jpg`, { type: 'image/jpeg' })].slice(0, max)); setLive(false); }} onError={(message) => { setLive(false); onError(message); }} />
          <Button size="sm" variant="ghost" onClick={() => setLive(false)}>Tutup kamera</Button>
        </div>
      )}
      {!live && !full && (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" disabled={busy} className="min-h-11" onClick={openCamera}>Ambil dari kamera</Button>
          <Button variant="secondary" loading={busy} className="min-h-11" onClick={() => galleryInput.current?.click()}>Pilih dari galeri</Button>
        </div>
      )}
      <input ref={cameraInput} className="hidden" type="file" accept="image/*" capture="environment" aria-label="Ambil dari kamera"
        onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ''; void add(files); }} />
      <input ref={galleryInput} className="hidden" type="file" accept="image/*" multiple aria-label="Pilih dari galeri"
        onChange={(e) => { const files = Array.from(e.target.files ?? []); e.target.value = ''; void add(files); }} />
      <p className="text-xs text-ink-muted">{photos.length} dari {max} foto. {hint}</p>
    </div>
  );
}
