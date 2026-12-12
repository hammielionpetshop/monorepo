'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Foto profil karyawan (owner 12 Des 2026): bulat kecil di kepala halaman, klik → jendela foto besar.
 * Tanpa foto (mis. karyawan dari sistem lama) → huruf awal nama. Tutup lewat ×, klik di luar foto, atau Esc.
 */
export function ProfilePhoto({ employeeId, name, hasPhoto, version }: { employeeId: number; name: string; hasPhoto: boolean; version?: string | null }) {
  const [open, setOpen] = useState(false);
  const src = `/api/employees/${employeeId}/photo${version ? `?k=${version}` : ''}`;
  // Foto yang gagal dimuat dicatat per alamat: sesudah foto diganti (versi baru) dicoba lagi.
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  const broken = brokenSrc === src;
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]?.toUpperCase()).join('') || '?';
  const box = 'flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-canvas sm:h-20 sm:w-20';

  if (!hasPhoto || broken) {
    return (
      <div className={`${box} text-lg font-semibold text-ink-muted`} title={hasPhoto ? 'Foto tidak bisa dimuat' : 'Belum ada foto'} aria-label="Belum ada foto">
        {initials}
      </div>
    );
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`Perbesar foto ${name}`} className={`${box} cursor-zoom-in`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={`Foto ${name}`} onError={() => setBrokenSrc(src)} className="h-full w-full object-cover" />
      </button>
      {open && <PhotoDialog src={src} alt={`Foto ${name}`} onClose={() => setOpen(false)} />}
    </>
  );
}

export function PhotoDialog({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className="m-auto max-h-[95vh] w-[min(95vw,640px)] overflow-hidden rounded-card bg-black p-0 backdrop:bg-black/80"
      aria-label={alt}
    >
      <div className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} className="max-h-[85vh] w-full object-contain" />
        <button type="button" onClick={onClose} aria-label="Tutup foto"
          className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-2xl leading-none text-white">
          ×
        </button>
      </div>
    </dialog>
  );
}
