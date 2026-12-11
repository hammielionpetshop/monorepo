import { NewBadge } from '@/components/ui/new-badge';
import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { SettingsGuideButton } from '@/modules/guides';
import { MoneyCheckScreen, moneyCheckScreen, type CheckSource } from '@/modules/logistics';

export const dynamic = 'force-dynamic';

const SOURCES: ('ALL' | CheckSource)[] = ['ALL', 'TRUCK', 'SELF'];

// Kurang Serah Uang Driver (Uang Driver tahap 4, keputusan owner 2026-12-11): uang trip diterima Finance di Back Office ›
// Shift › Setoran › Uang Driver; di sini hanya tindak lanjut kurang serah (dulu tab Selisih Terima Uang, spec LT1 §16.1).
export default async function MoneyCheckPage({ searchParams }: { searchParams: Promise<{ sumber?: string }> }) {
  const { actor } = await getRequestActor();
  const q = await searchParams;
  const source = SOURCES.includes(q.sumber as CheckSource) ? (q.sumber as 'ALL' | CheckSource) : 'ALL';
  const data = await moneyCheckScreen(actor, 'DIFF', source);
  if (!data) return <NoAccess />;
  return (
    <>
      <PageHeader
        title="Kurang Serah Uang Driver"
        description="Uang trip diterima Finance di Back Office › Shift › Setoran › Uang Driver. Tunai yang kurang dari bagian toko tercatat atas nama pembawa dan ditindaklanjuti di sini."
        actions={<><NewBadge feature="/logistics/money-checks" /><SettingsGuideButton guideKey="/logistics/money-checks" /></>}
      />
      <MoneyCheckScreen {...data} onlyDiff />
    </>
  );
}
