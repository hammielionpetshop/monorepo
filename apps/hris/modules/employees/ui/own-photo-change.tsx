'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';

/** Sisi terpanjang foto yang dikirim. Foto HP (3–8 MB) diperkecil dulu supaya cepat terkirim di sinyal lemah. */
const MAX_SIDE = 1280;

/**
 * Perkecil dan jadikan JPG di HP sebelum dikirim. Sekaligus mengubah foto iPhone (HEIC) yang dibuka browser
 * menjadi JPG. Bila browser tidak sanggup, foto asli yang dikirim (server tetap memeriksa jenis & ukurannya).
 */
async function shrink(file: File): Promise<File> {
  try {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    await img.decode();
    URL.revokeObjectURL(url);
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    return blob ? new File([blob], 'foto-profil.jpg', { type: 'image/jpeg' }) : file;
  } catch {
    return file;
  }
}

/**
 * Tombol "Ganti foto" di Profil Saya (Tahap 2 foto profil, owner 12 Des 2026): ambil dari kamera atau pilih
 * dari galeri, lihat dulu, lalu simpan. Langsung berlaku; foto lama tersimpan di riwayat yang dilihat HR.
 */
export function OwnPhotoChange({ hasPhoto }: { hasPhoto: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function close() {
    setOpen(false);
    setFile(null);
    setPreview(null);
    setError(null);
  }

  async function pick(chosen: File | null) {
    if (!chosen) return;
    setError(null);
    const small = await shrink(chosen);
    setFile(small);
    setPreview(URL.createObjectURL(small));
  }

  async function save() {
    if (!file) return setError('Ambil atau pilih foto dulu.');
    setBusy(true);
    const body = new FormData();
    body.append('file', file);
    const result = await postJson('/api/employees/me/photo', body);
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Foto gagal disimpan.');
    toast('Foto profil sudah diganti.', 'ok');
    close();
    router.refresh();
  }

  const input = 'hidden';
  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        {hasPhoto ? 'Ganti foto' : 'Pasang foto'}
        <NewBadge feature="fitur/ganti-foto-sendiri" className="ml-2" />
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title={hasPhoto ? 'Ganti foto profil' : 'Pasang foto profil'}
        footer={(
          <>
            <Button variant="ghost" onClick={close}>Batal</Button>
            <Button onClick={save} loading={busy}>Simpan foto</Button>
          </>
        )}
      >
        <div className="space-y-3">
          <p>Pakai foto wajah Anda sendiri yang terlihat jelas. Foto langsung berlaku; atasan dan HR bisa melihatnya.</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => cameraRef.current?.click()}>Ambil dari kamera</Button>
            <Button variant="secondary" onClick={() => galleryRef.current?.click()}>Pilih dari galeri</Button>
          </div>
          <input ref={cameraRef} className={input} type="file" accept="image/*" capture="user"
            onChange={(e) => { void pick(e.target.files?.[0] ?? null); e.target.value = ''; }} />
          <input ref={galleryRef} className={input} type="file" accept="image/*"
            onChange={(e) => { void pick(e.target.files?.[0] ?? null); e.target.value = ''; }} />
          {preview && (
            <div className="flex justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview} alt="Foto baru" className="h-40 w-40 rounded-full border border-line object-cover" />
            </div>
          )}
          {!preview && <p className="text-ink-muted">Belum ada foto dipilih.</p>}
          {error && <Alert tone="danger">{error}</Alert>}
        </div>
      </Dialog>
    </>
  );
}
