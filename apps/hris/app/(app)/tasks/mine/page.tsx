import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { taskMeetingLinks } from '@/modules/meetings';
import { MyTasksView, myTasksScreen } from '@/modules/tasks';

export const dynamic = 'force-dynamic';

// KIN-L20 Tugas Saya (spec F4-1 §5): tugas yang mengenai saya hari ini, lapor berfoto, riwayat periode ini.
export default async function MyTasksPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const { actor } = await getRequestActor();
  const screen = await myTasksScreen(actor);
  if (!screen) return <NoAccess />;
  const meetings = await taskMeetingLinks(actor, screen.once.map((card) => card.taskId));
  return (
    <>
      <PageHeader title="Tugas Saya" description="Lapor tugas hari ini dengan foto dari kamera." />
      <MyTasksView screen={screen} meetings={meetings} initialTab={tab === 'once' ? 'once' : tab === 'history' ? 'history' : 'today'} />
    </>
  );
}
