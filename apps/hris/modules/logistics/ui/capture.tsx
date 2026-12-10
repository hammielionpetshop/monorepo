'use client';

// Kamera langsung dipindah ke `components/live-camera.tsx` (dipakai Logistik dan Tugas, spec F4-1 §10).
// Logistik membungkusnya (Perbaikan Logistik Tahap 7): bila kamera gagal SELAMA mode uji coba dan layar berada di trip,
// awak boleh memilih foto dari galeri; pemakaian galeri dicatat untuk dicek kantor. Di luar mode uji coba tetap kamera langsung.
import { useState } from 'react';
import { LiveCamera as BaseCamera } from '@/components/live-camera';
import { Alert } from '@/components/ui/surface';
import { sendWayOut, shrinkImage, useWayOut } from './way-outs';

export { photoForm, readLocation } from '@/components/live-camera';

export function LiveCamera({ onPhoto, onError, label = 'Ambil foto' }: { onPhoto: (photo: Blob, gray9x8: number[]) => void; onError: (message: string) => void; label?: string }) {
  const { trial, tripId } = useWayOut();
  const [failed, setFailed] = useState(false);
  const gallery = trial.active && tripId != null && failed;

  async function pick(file: File | undefined) {
    if (!file || tripId == null) return;
    try {
      const photo = await shrinkImage(file);
      onPhoto(photo, []);
      // Catatan ke kantor tidak menahan awak: gagal dicatat pun foto tetap dipakai.
      void sendWayOut({ kind: 'GALLERY', tripId, step: label, problem: 'Kamera tidak bisa dibuka', note: `Foto dari galeri: ${label}` });
    } catch {
      onError('Foto dari galeri tidak bisa dibaca. Pilih foto lain.');
    }
  }

  return (
    <div className="space-y-2">
      <BaseCamera onPhoto={onPhoto} label={label} onError={(message) => { setFailed(true); onError(message); }} />
      {gallery && (
        <Alert tone="warn" title="Kamera tidak bisa dibuka">
          <span className="block">Mode uji coba menyala: boleh pilih foto dari galeri HP. Tercatat untuk dicek Kepala Gudang.</span>
          <label className="mt-2 inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-line bg-surface px-3 font-medium">
            Pilih foto dari galeri
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
        </Alert>
      )}
    </div>
  );
}
