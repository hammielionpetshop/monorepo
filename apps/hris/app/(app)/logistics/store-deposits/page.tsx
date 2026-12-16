import { NewBadge } from '@/components/ui/new-badge';
import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { DepositsScreen, depositsScreen } from '@/modules/logistics';
import { SettingsGuideButton } from '@/modules/guides';

export const dynamic = 'force-dynamic';

// Titipan Toko (A1, spec docs/work/specs/2026-11-08-titipan-toko-design.md): Finance; pemegang Uang dari Toko melihat.
export default async function DepositsPage() {
  const { actor } = await getRequestActor();
  const data = await depositsScreen(actor);
  if (!data) return <NoAccess />;
  return (
    <>
      <PageHeader
        title="Titipan Toko"
        description="Uang yang dititip toko ke driver untuk membayar nota lama. Diterima Finance di Back Office; halaman ini untuk melihat hasilnya."
        actions={<><NewBadge feature="/logistics/store-deposits" /><SettingsGuideButton guideKey="/logistics/store-deposits" /></>}
      />
      <DepositsScreen {...data} />
    </>
  );
}
