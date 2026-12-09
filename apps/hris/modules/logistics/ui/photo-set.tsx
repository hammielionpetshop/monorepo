'use client';

import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { photoCounter, type PhotoLimit } from '../rules/trip-photos';
import { LiveCamera } from './capture';

/**
 * Kumpulan foto satu langkah driver (Perbaikan Logistik Tahap 3): foto yang sudah diambil tampil kecil berurutan, tiap foto
 * bisa dihapus, kamera tetap terbuka untuk menambah sampai batas. Kotak wajib: kurang dari `min` → penjaga menandai merah.
 */
export function PhotoSet({ photos, onChange, limit, label, onError, requiredMessage }: {
  photos: Blob[]; onChange: (photos: Blob[]) => void; limit: PhotoLimit; label: string; onError: (message: string) => void;
  requiredMessage?: string;
}) {
  const urls = useMemo(() => photos.map((p) => URL.createObjectURL(p)), [photos]);
  const full = photos.length >= limit.max;
  return (
    <div
      className="space-y-2 rounded-lg p-1"
      data-required
      data-filled={photos.length >= limit.min ? 'true' : 'false'}
      data-required-message={requiredMessage ?? `Ambil paling sedikit ${limit.min} ${limit.noun}.`}
    >
      {photos.length > 0 && (
        <ul className="grid grid-cols-3 gap-2">
          {urls.map((url, i) => (
            <li key={url} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`Foto ${i + 1}`} className="aspect-square w-full rounded-lg object-cover" />
              <span className="absolute left-1 top-1 rounded bg-black/60 px-1.5 text-xs text-white">{i + 1}</span>
              <Button size="sm" variant="secondary" className="mt-1 w-full" onClick={() => onChange(photos.filter((_, j) => j !== i))}>Hapus</Button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm font-medium">{photoCounter(photos.length, limit)}</p>
      {!full && <LiveCamera onPhoto={(p) => onChange([...photos, p])} onError={onError} label={photos.length ? 'Tambah foto' : label} />}
    </div>
  );
}
