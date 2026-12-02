import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { MyPerformanceView, myPerformanceScreen } from '@/modules/performance';

export const dynamic = 'force-dynamic';

// KIN-L01 Kinerja Saya (spec F4-3 §5): rapor sendiri beserta angka di balik tiap persen.
export default async function MyPerformancePage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const { period } = await searchParams;
  const { actor } = await getRequestActor();
  const screen = await myPerformanceScreen(actor, period ?? null);
  if (!screen) return <NoAccess />;
  return (
    <>
      <PageHeader title="Kinerja Saya" description={`Rapor periode ${screen.period.label}, dihitung dari absen, tugas, rak, dan kasir.`} />
      <MyPerformanceView screen={screen} />
    </>
  );
}
