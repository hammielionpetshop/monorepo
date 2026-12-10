import Link from 'next/link';
import { NewBadge } from '@/components/ui/new-badge';
import { Badge } from '@/components/ui/surface';
import { rupiah } from '../rules/rates';

// Upah ritase sendiri di Trip Saya (Perbaikan Logistik Tahap 6, P8). Datanya dari modul Gaji (Buku Upah), disusun halaman;
// bentuknya ditulis di sini supaya modul Logistik tidak mengimpor modul Gaji.

export type TripWageLineView = {
  key: string; tripId: number | null; tripNumber: string | null; dateLabel: string; label: string;
  amount: number | null; unrated: boolean; note: string | null;
};
export type TripWagesView = {
  label: string; ritase: number; shopping: number; total: number; unrated: number; counting: number;
  lines: TripWageLineView[]; byTrip: Record<number, TripWageLineView[]>; slipHref: string | null;
};

function Amount({ line }: { line: TripWageLineView }) {
  if (line.amount == null) return <Badge tone="info">Sedang dihitung</Badge>;
  if (line.unrated) return <Badge tone="warn">Belum bertarif</Badge>;
  return <span className="font-semibold tabular-nums">{rupiah(line.amount)}</span>;
}

/** Kotak "Upah minggu ini": jumlah ritase/belanja, total Rupiah, dan rincian per trip (dibuka bila perlu). */
export function WeekWagesCard({ wages }: { wages: TripWagesView }) {
  return (
    <div className="mt-2 space-y-1 border-t border-line pt-2 text-sm">
      <p className="flex items-center gap-2 text-ink-muted">Upah minggu ini ({wages.label}) <NewBadge feature="fitur/trip-saya-upah" /></p>
      <p>
        {wages.ritase} ritase, {wages.shopping} belanja = <b className="tabular-nums">{rupiah(wages.total)}</b>
      </p>
      {wages.unrated > 0 && <p className="text-xs text-warn-fg">{wages.unrated} upah belum bertarif: angkanya Rp0 dulu, nanti dihitung ulang otomatis sesudah kantor mengisi tarif.</p>}
      {wages.counting > 0 && <p className="text-xs text-ink-muted">{wages.counting} upah sedang dihitung (biasanya beberapa menit sesudah trip selesai).</p>}
      {wages.lines.length > 0 && (
        <details>
          <summary className="cursor-pointer text-xs underline">Lihat rincian per trip</summary>
          <ul className="mt-1 divide-y divide-line">
            {wages.lines.map((l) => (
              <li key={l.key} className="flex flex-wrap items-baseline justify-between gap-2 py-1.5">
                <span>
                  <span className="text-ink-muted">{l.dateLabel}</span>{l.tripNumber ? ` · ${l.tripNumber}` : ''}<br />{l.label}
                  {l.note && !l.unrated ? <span className="block text-xs text-ink-muted">{l.note}</span> : null}
                </span>
                <Amount line={l} />
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="text-xs text-ink-muted">
        Upah dibayar lewat slip mingguan.{' '}
        {wages.slipHref ? <Link href={wages.slipHref} className="underline">Buka slip minggu ini di Gaji Saya</Link> : 'Slipnya muncul di Gaji Saya.'}
      </p>
    </div>
  );
}

/** Baris upah di kartu satu trip: sebelum Selesai belum ada angka. */
export function TripWageLines({ lines, done }: { lines: TripWageLineView[] | undefined; done: boolean }) {
  if (!lines?.length) {
    return <p className="text-sm text-ink-muted">Upah Anda di trip ini: {done ? 'sedang dihitung.' : 'dihitung sesudah Sampai Garasi.'}</p>;
  }
  return (
    <div className="rounded-lg bg-canvas p-2 text-sm">
      <p className="text-ink-muted">Upah Anda di trip ini:</p>
      <ul>
        {lines.map((l) => (
          <li key={l.key} className="flex items-baseline justify-between gap-2"><span>{l.label}</span><Amount line={l} /></li>
        ))}
      </ul>
    </div>
  );
}
