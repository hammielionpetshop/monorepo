import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { RacksView, racksScreen } from '@/modules/tasks';
import { SettingsGuideButton } from '@/modules/guides';

export const dynamic = 'force-dynamic';

// KIN-L29 Daftar Rak (spec F4-2 §5): HR/Pemilik/GM mengubah; kepala cabang melihat.
export default async function RacksPage({ searchParams }: { searchParams: Promise<{ branch?: string }> }) {
  const { branch } = await searchParams;
  const { actor } = await getRequestActor();
  const screen = await racksScreen(actor, { branchId: branch && /^\d+$/.test(branch) ? Number(branch) : null });
  if (!screen) return <NoAccess />;
  return (
    <>
      <PageHeader title="Daftar Rak" description="Rak per cabang, penanggung jawab, dan jadwal kerapiannya." actions={<SettingsGuideButton guideKey="/settings/racks" />} />
      <RacksView screen={screen} />
    </>
  );
}
