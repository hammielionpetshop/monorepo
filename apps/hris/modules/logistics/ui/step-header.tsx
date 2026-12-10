'use client';

/**
 * Kepala layar langkah driver (Perbaikan Logistik Tahap 4, P9): tempat ("Terkirim · Toko Maju"), "Langkah x dari y",
 * judul tugas layar ini, dan apa yang harus difoto. Tanpa `step`/`total` = layar satu langkah.
 */
export function StepHeader({ place, step, total, title, shoot }: {
  place: string; step?: number; total?: number; title: string; shoot?: string | null;
}) {
  return (
    <div className="space-y-1">
      <p className="text-sm text-ink-muted">
        {place}
        {step != null && total != null && total > 1 && <> · <b className="text-ink">Langkah {step} dari {total}</b></>}
      </p>
      <h2 className="text-lg font-semibold leading-tight">{title}</h2>
      {shoot && <p className="rounded-lg bg-brand-50 p-2 text-sm"><b>Yang difoto:</b> {shoot}</p>}
    </div>
  );
}
