'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Alert } from '@/components/ui/surface';

const HOLD = 'hrisHoldBack';
/** Pop yang dipicu penahan sendiri saat dilepas (bukan tombol Kembali awak). */
let ownPops = 0;

/**
 * Tahan tombol Kembali HP selama langkah berfoto terbuka (Siapkan Kiriman Tahap 2, owner 11 Des 2026): Kembali tidak
 * langsung menutup langkah, tetapi bertanya dulu. Foto yang sudah dijepret tetap tersimpan di HP (lib/photo-drafts),
 * jadi Keluar pun aman. Kembalikan elemen jendela tanya; pasang di layar langkah.
 */
export function useHoldBack(active: boolean, onLeave: () => void) {
  const [asking, setAsking] = useState(false);
  const leave = useRef(onLeave);
  leave.current = onLeave;

  useEffect(() => {
    if (!active) return;
    // Entri riwayat tambahan dengan state Next.js yang sama, supaya router tidak memuat ulang halaman.
    const push = () => window.history.pushState({ ...window.history.state, [HOLD]: true }, '');
    push();
    function onPop() {
      if (ownPops > 0) {
        ownPops -= 1;
        return;
      }
      push();
      setAsking(true);
    }
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      setAsking(false);
      // Langkah ditutup lewat tombol layar: buang entri tambahan supaya Kembali berikutnya berjalan biasa.
      if (window.history.state?.[HOLD]) {
        ownPops += 1;
        window.history.back();
      }
    };
  }, [active]);

  return (
    <Dialog
      open={asking} onClose={() => setAsking(false)} title="Keluar dari langkah ini?"
      footer={<><Button variant="secondary" onClick={() => { setAsking(false); leave.current(); }}>Keluar</Button><Button onClick={() => setAsking(false)}>Tetap di sini</Button></>}
    >
      <p>Langkah ini belum disimpan. Foto yang sudah dijepret tetap tersimpan di HP ini: buka langkah ini lagi untuk melanjutkan tanpa memotret ulang.</p>
    </Dialog>
  );
}

/** Pesan singkat saat foto langkah ini dipulihkan dari HP. */
export function RestoredPhotos({ count }: { count: number }) {
  if (count <= 0) return null;
  return <Alert tone="info">{count} foto yang sudah dijepret tadi dipulihkan dari HP. Periksa, lalu lanjutkan.</Alert>;
}
