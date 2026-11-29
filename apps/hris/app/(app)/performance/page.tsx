import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { ReportListView, reportListScreen } from '@/modules/performance';

export const dynamic = 'force-dynamic';

// KIN-L02 Rapor (spec F4-3 §5): HR/Pemilik/GM semua; kepala cabang timnya (baca).
export default async function ReportListPage({ searchParams }: { searchParams: Promise<{ period?: string; branch?: string }> }) {
  const { period, branch } = await searchParams;
  const { actor } = await getRequestActor();
  const screen = await reportListScreen(actor, { period: period ?? null, branchId: branch && /^\d+$/.test(branch) ? Number(branch) : null });
  if (!screen) return <NoAccess />;
  return (
    <>
      <PageHeader title="Rapor" description="Nilai tiap orang per periode 26–25, dihitung mesin dari data." />
      <ReportListView screen={screen} />
    </>
  );
}
