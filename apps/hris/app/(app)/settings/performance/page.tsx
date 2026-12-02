import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { CriteriaView, criteriaScreen } from '@/modules/performance';
import { SettingsGuideButton } from '@/modules/guides';

export const dynamic = 'force-dynamic';

// KIN-L06/L07 Kriteria Rapor (spec F4-3 §5).
export default async function CriteriaPage() {
  const { actor } = await getRequestActor();
  const screen = await criteriaScreen(actor);
  if (!screen) return <NoAccess />;
  return (
    <>
      <PageHeader title="Kriteria Rapor" description="Ukuran dan bobot rapor per jabatan per cabang." actions={<SettingsGuideButton guideKey="/settings/performance" />} />
      <CriteriaView screen={screen} />
    </>
  );
}
