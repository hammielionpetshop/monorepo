import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { FinalizeView, finalizePageScreen } from '@/modules/performance';

export const dynamic = 'force-dynamic';

// KIN-L04 Tetapkan Rapor (spec F4-3 §6): HR/Pemilik/GM, mulai tanggal 29 sesudah periode berakhir.
export default async function FinalizePage({ searchParams }: { searchParams: Promise<{ period?: string; branch?: string }> }) {
  const { period, branch } = await searchParams;
  const { actor } = await getRequestActor();
  const page = await finalizePageScreen(actor, { period: period ?? null, branchId: branch && /^\d+$/.test(branch) ? Number(branch) : null });
  if (!page) return <NoAccess />;
  return (
    <>
      <PageHeader title="Tetapkan Rapor" description={`Periode ${page.screen.periodLabel}. Rapor bertanda tidak ikut; buka dan tetapkan satu per satu.`} />
      <FinalizeView page={page} />
    </>
  );
}
