'use client';

import { Button } from '@/components/ui/button';

/** Membuka jendela cetak browser; `fileName` sementara menjadi judul halaman, yaitu nama berkas PDF-nya. */
export function PrintSlipButton({ fileName, label = 'Cetak / Simpan PDF' }: { fileName?: string; label?: string }) {
  function download() {
    if (fileName) {
      const title = document.title;
      document.title = fileName;
      window.addEventListener('afterprint', () => { document.title = title; }, { once: true });
    }
    window.print();
  }
  return <Button onClick={download}>{label}</Button>;
}
