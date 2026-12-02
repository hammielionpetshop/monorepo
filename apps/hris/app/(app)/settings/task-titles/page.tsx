import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { TitlesView, titlesScreen } from '@/modules/tasks';
import { SettingsGuideButton } from '@/modules/guides';

export const dynamic = 'force-dynamic';

// KIN-L24 Master Judul (spec F4-1 §5): HR/Pemilik/GM mengubah; kepala cabang membaca.
export default async function TaskTitlesPage() {
  const { actor } = await getRequestActor();
  const screen = await titlesScreen(actor);
  if (!screen) return <NoAccess />;
  return (
    <>
      <PageHeader title="Judul Tugas" description="Master Judul tugas dan kebutuhan foto bawaannya." actions={<SettingsGuideButton guideKey="/settings/task-titles" />} />
      <TitlesView screen={screen} />
    </>
  );
}
