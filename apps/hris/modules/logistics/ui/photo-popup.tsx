'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Foto di layar Logistik (perbaikan Logistik Tahap 1, owner 9 Des 2026): foto langsung tampil kecil di halaman,
 * klik → jendela foto besar di halaman yang sama (bukan tab baru). Tutup lewat ×, klik di luar foto, atau Esc.
 * Foto gagal dimuat (mis. sudah dihapus masa simpan) → keterangan + tautan buka di tab baru sebagai jalan keluar.
 */
export function PhotoPopup({ src, alt, children, className }: { src: string; alt: string; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={(event) => { event.stopPropagation(); setOpen(true); }} aria-label={`Perbesar ${alt}`} className={`cursor-zoom-in text-left ${className ?? ''}`}>
        {children}
      </button>
      {open && <PhotoDialog src={src} alt={alt} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Tautan foto: gambar kecil + tulisan; klik membuka jendela foto. */
export function PhotoLink({ href, label, className }: { href: string; label: string; className?: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <PhotoPopup src={href} alt={label} className={`inline-flex items-center gap-1 align-middle underline ${className ?? ''}`}>
      {!broken && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={href} alt="" loading="lazy" onError={() => setBroken(true)} className="h-12 w-12 shrink-0 rounded border border-line bg-canvas object-cover" />
      )}
      <span>{label}</span>
    </PhotoPopup>
  );
}

function PhotoDialog({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(event) => { event.stopPropagation(); if (event.target === event.currentTarget) onClose(); }}
      className="m-auto max-h-[95vh] w-[min(95vw,900px)] overflow-hidden rounded-card bg-black p-0 backdrop:bg-black/80"
      aria-label={alt}
    >
      <div className="relative">
        {broken ? (
          <div className="flex aspect-[4/3] flex-col items-center justify-center gap-2 p-4 text-center text-sm text-white">
            <p>Foto tidak bisa ditampilkan (mungkin sudah dihapus karena lewat masa simpan, atau sambungan putus).</p>
            <a href={src} target="_blank" rel="noreferrer" className="underline">Coba buka di tab baru</a>
          </div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={alt} onError={() => setBroken(true)} className="max-h-[85vh] w-full object-contain" />
        )}
        <button type="button" aria-label="Tutup" onClick={onClose} className="absolute right-2 top-2 rounded-full bg-black/60 px-3 py-1 text-2xl leading-none text-white">×</button>
      </div>
      <p className="p-3 text-sm text-white">{alt}</p>
    </dialog>
  );
}
