import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { MeasuresView, measuresScreen } from '@/modules/performance';
import { SettingsGuideButton } from '@/modules/guides';

export const dynamic = 'force-dynamic';

// KIN-L09 Daftar Ukuran (spec F4-3 §5): baca saja.
export default async function MeasuresPage() {
  const { actor } = await getRequestActor();
  const measures = await measuresScreen(actor);
  if (!measures) return <NoAccess />;
  return (
    <>
      <PageHeader title="Daftar Ukuran" description="Ukuran yang bisa dipakai kriteria rapor dan rumus persennya." actions={<SettingsGuideButton guideKey="/settings/performance/measures" />} />
      <MeasuresView measures={measures} />
    </>
  );
}
