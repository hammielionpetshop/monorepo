import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { BonusRulesView, rulesScreen } from '@/modules/performance';
import { SettingsGuideButton } from '@/modules/guides';

export const dynamic = 'force-dynamic';

// KIN-L10 Aturan Bonus Terukur + KIN-L11 Aturan Baru / Ubah (spec F4-4 §5).
export default async function BonusRulesPage() {
  const { actor } = await getRequestActor();
  const screen = await rulesScreen(actor);
  if (!screen) return <NoAccess />;
  return (
    <>
      <PageHeader title="Bonus Terukur" description="Aturan bonus yang dinilai mesin dari data: angka, syarat, rentang, nominal, penerima, dan sumber dana." actions={<SettingsGuideButton guideKey="/settings/performance/bonus" />} />
      <BonusRulesView screen={screen} />
    </>
  );
}
