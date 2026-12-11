import Link from 'next/link';
import { NewBadge } from '@/components/ui/new-badge';
import { Badge } from '@/components/ui/surface';
import { prepStateLabel, type PrepState } from '../rules/load-reports';

const TONES = { WAITING: 'warn', PREPARING: 'info', READY: 'ok' } as const;

/**
 * Status Siapkan Kiriman sebuah nota (owner 11 Des 2026): Belum disiapkan / Sedang disiapkan · nama / Sudah siap. Hanya
 * keterangan: tidak menahan trip atau driver. Tautan membuka rincian kiriman (foto nota dan barang).
 */
export function LoadPhotoBadge({ load }: { load: PrepState | null }) {
  if (!load) return null;
  const badge = <Badge tone={TONES[load.state]}>{load.state === 'READY' ? '📦 ' : ''}{prepStateLabel(load)}</Badge>;
  return (
    <span className="inline-flex items-center gap-1">
      {load.state === 'WAITING' ? badge : <Link href={`/logistics/load-reports/${load.reportId}`} className="hover:underline">{badge}</Link>}
      <NewBadge feature="fitur/status-siapkan-kiriman" />
    </span>
  );
}
