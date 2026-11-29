import { NewBadge } from '@/components/ui/new-badge';
import { PageHeader } from '@/components/ui/surface';
import { requirePageAnyAction } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { BonusApprovalScreen, bonusApprovalScreen } from '@/modules/payroll';
import { measuredEvidence } from '@/modules/performance';
import { PromoReviewTab, promoReviewScreen } from '@/modules/promo';

export const dynamic = 'force-dynamic';

const TABS = ['grooming', 'delivery', 'measured', 'promo', 'free', 'changes', 'held', 'unpaired'] as const;

// GAJ-L20 Persetujuan Bonus (spec L4d §3.3, §4).
export default async function BonusApprovalPage({ searchParams }: { searchParams: Promise<{ periode?: string; tab?: string }> }) {
  const actor = await requirePageAnyAction(['bonus.view']);
  if (!actor) return <NoAccess />;
  const q = await searchParams;
  const data = await bonusApprovalScreen(actor, { period: q.periode ?? null });
  if (!data) return <NoAccess />;
  // Bukti Bonus Terukur (angka + rincian hari) dari modul Kinerja (spec F4-4 §6).
  const evidence = await measuredEvidence(data.measured.flatMap((g) => g.entries.map((e) => e.resultId).filter((id): id is number => id != null)));
  const measured = data.measured.map((g) => ({ ...g, entries: g.entries.map((e) => ({ ...e, ...(e.resultId != null ? evidence.get(e.resultId) ?? {} : {}) })) }));
  // Tab Promo (spec F4-5 §6): kartu laporan dari modul Penjualan Promo; hanya pemegang `promo.review`.
  const promo = await promoReviewScreen(actor, { period: data.period.start });
  const tab = TABS.find((t) => t === q.tab) ?? (q.tab === 'perubahan' ? 'changes' : 'grooming');
  return (
    <>
      <PageHeader title="Persetujuan Bonus" description="Satu tempat memutuskan bonus grooming dan ongkir sebelum slip ditutup." actions={<NewBadge feature="/bonuses/approvals" />} />
      <BonusApprovalScreen {...data} measured={measured} initialTab={tab}
        promo={promo ? { node: <><NewBadge feature="fitur/promo-periksa" /><PromoReviewTab screen={promo} /></>, count: promo.waiting.length } : null} />
    </>
  );
}
