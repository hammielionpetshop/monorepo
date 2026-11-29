import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { BonusResultsView, bonusResultsScreen } from '@/modules/performance';

export const dynamic = 'force-dynamic';

// KIN-L12 Rapor › Hasil Penilaian Bonus Terukur (spec F4-4 §6): HR dan Pemilik/GM.
export default async function BonusResultsPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const { period } = await searchParams;
  const { actor } = await getRequestActor();
  const screen = await bonusResultsScreen(actor, period ?? null);
  if (!screen) return <NoAccess />;
  return (
    <>
      <PageHeader title="Hasil Penilaian Bonus Terukur" description="Hasil resmi tiap aturan Bonus Terukur per periode, dinilai saat rapor ditetapkan." />
      <BonusResultsView screen={screen} />
    </>
  );
}
