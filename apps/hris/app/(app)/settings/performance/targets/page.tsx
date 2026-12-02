import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { TargetsView, targetsScreen } from '@/modules/performance';
import { SettingsGuideButton } from '@/modules/guides';

export const dynamic = 'force-dynamic';

// KIN-L08 Target Omzet Cabang (spec F4-3 §5).
export default async function TargetsPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const { period } = await searchParams;
  const { actor } = await getRequestActor();
  const screen = await targetsScreen(actor, period ?? null);
  if (!screen) return <NoAccess />;
  return (
    <>
      <PageHeader title="Target Omzet Cabang" description="Target omzet per cabang per periode 26–25 untuk ukuran Target omzet." actions={<SettingsGuideButton guideKey="/settings/performance/targets" />} />
      <TargetsView screen={screen} />
    </>
  );
}
