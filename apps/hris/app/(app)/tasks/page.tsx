import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { todayWib } from '@/modules/employees';
import { TasksOfficeView, tasksScreen } from '@/modules/tasks';

export const dynamic = 'force-dynamic';

// KIN-L22 Tugas (daftar kantor, spec F4-1 §5): HR/Pemilik/GM semua; kepala cabang tugas timnya.
export default async function TasksPage() {
  const { actor } = await getRequestActor();
  const screen = await tasksScreen(actor);
  if (!screen) return <NoAccess />;
  return (
    <>
      <PageHeader title="Tugas" description="Tugas rutin per jabatan per cabang dan tugas sekali jalan bertenggat. Tugas tidak dihapus; dihentikan mulai tanggal." />
      <TasksOfficeView screen={screen} today={todayWib()} />
    </>
  );
}
