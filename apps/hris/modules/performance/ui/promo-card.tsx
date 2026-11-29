'use client';

import Link from 'next/link';
import { NewBadge } from '@/components/ui/new-badge';
import { Badge, Card } from '@/components/ui/surface';
import type { MyPromoCard } from '@/modules/promo';

const rp = (n: number) => `Rp${n.toLocaleString('id-ID')}`;

/** Kinerja Saya › Penjualan Promo (spec F4-5 §7): kemajuan cabang, pcs saya, perkiraan dua tarif / nominal resmi. */
export function PromoCard({ card }: { card: MyPromoCard }) {
  return (
    <Card>
      <div className="font-medium">Penjualan Promo <NewBadge feature="fitur/pastikan-capaian-promo" /></div>
      <p className="mt-1 text-sm text-ink-muted">Periode {card.periodText}. <Link className="underline" href="/promo-reports">Laporan Promo saya</Link></p>
      <ul className="mt-3 space-y-3 text-sm">
        {card.items.map((i) => (
          <li key={`${i.product}|${i.branch}`} className="rounded-md border border-line p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{i.product}</span>
              {i.confirmed ? <Badge tone={i.met ? 'ok' : 'info'}>{i.met ? 'Target tercapai' : 'Target belum tercapai'} · dipastikan</Badge> : i.met ? <Badge tone="ok">Target sudah tercapai</Badge> : null}
            </div>
            <div className="mt-1">Cabang {i.branch} {i.branchPcs} dari {i.targetPcs} {i.unit}</div>
            <div>Disetujui milik saya: {i.myPcs} {i.unit}{i.myPendingPcs > 0 ? ` (+${i.myPendingPcs} menunggu diperiksa)` : ''}</div>
            <div className="mt-1">
              {i.official != null
                ? <>Bonus promo resmi: <span className="font-medium tabular-nums">{rp(i.official)}</span></>
                : <>Perkiraan bonus: <span className="tabular-nums">{rp(i.estimateMet)}</span> bila target cabang tercapai, <span className="tabular-nums">{rp(i.estimateUnmet)}</span> bila belum</>}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
