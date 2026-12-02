import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { FlaggedView, flaggedScreen } from '@/modules/tasks';

export const dynamic = 'force-dynamic';

// KIN-L27 Laporan Bertanda (spec F4-2 §7): kepala cabang timnya; HR/Pemilik/GM semua.
export default async function FlaggedPage({ searchParams }: { searchParams: Promise<{ branch?: string; status?: string; flag?: string }> }) {
  const { branch, status, flag } = await searchParams;
  const { actor } = await getRequestActor();
  const screen = await flaggedScreen(actor, { branchId: branch && /^\d+$/.test(branch) ? Number(branch) : null, status: status ?? null, flag: flag ?? null });
  if (!screen) return <NoAccess />;
  return (
    <>
      <PageHeader title="Laporan Bertanda" description="Laporan tugas dan rak dengan tanda janggal, serta keputusan Sah / Tidak sah." />
      <FlaggedView screen={screen} />
    </>
  );
}
