import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { RackDisplayView, rackDisplayScreen } from '@/modules/tasks';

export const dynamic = 'force-dynamic';

// KIN-L31 Kerapian Display (spec F4-2 §5): kepala cabang timnya; HR/Pemilik/GM semua.
export default async function RackDisplayPage({ searchParams }: { searchParams: Promise<{ period?: string; branch?: string }> }) {
  const { period, branch } = await searchParams;
  const { actor } = await getRequestActor();
  const screen = await rackDisplayScreen(actor, { period: period ?? null, branchId: branch && /^\d+$/.test(branch) ? Number(branch) : null });
  if (!screen) return <NoAccess />;
  return (
    <>
      <PageHeader title="Kerapian Display" description="Jatah rak yang dirapikan sesuai jadwal per periode 26–25." />
      <RackDisplayView screen={screen} />
    </>
  );
}
