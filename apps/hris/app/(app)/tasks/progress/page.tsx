import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { ProgressView, progressScreen } from '@/modules/tasks';

export const dynamic = 'force-dynamic';

// KIN-L26 Kemajuan Tim (spec F4-1 §5): kepala cabang timnya; HR/Pemilik/GM semua.
export default async function TaskProgressPage({ searchParams }: { searchParams: Promise<{ period?: string; branch?: string }> }) {
  const { period, branch } = await searchParams;
  const { actor } = await getRequestActor();
  const screen = await progressScreen(actor, { period: period ?? null, branchId: branch && /^\d+$/.test(branch) ? Number(branch) : null });
  if (!screen) return <NoAccess />;
  return (
    <>
      <PageHeader title="Kemajuan Tim" description="Jatah dan laporan tugas per orang per periode 26–25." />
      <ProgressView screen={screen} />
    </>
  );
}
