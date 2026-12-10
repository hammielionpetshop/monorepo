import { NewBadge } from '@/components/ui/new-badge';
import { PageHeader } from '@/components/ui/surface';
import { SettingsGuideButton } from '@/modules/guides';
import { requirePageAnyAction } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { TrialPanel, WayOutsScreen, wayOutsScreen, wibDate } from '@/modules/logistics';

export const dynamic = 'force-dynamic';

// Jalan keluar driver (Perbaikan Logistik Tahap 7): mode uji coba + langkah awak di luar aturan biasa, dicek kantor.
export default async function WayOutsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const actor = await requirePageAnyAction(['logistics.trip.manage', 'logistics.trip.view']);
  if (!actor) return <NoAccess />;
  const tab = (await searchParams).tab === 'DONE' ? 'DONE' : 'OPEN';
  const data = await wayOutsScreen(actor, tab);
  if (!data) return <NoAccess />;
  return (
    <>
      <PageHeader title="Jalan keluar driver" description="Langkah awak yang diselesaikan di luar aturan biasa: foto galeri, Sampai Garasi tanpa GPS, Lanjut tanpa sistem." actions={<><NewBadge feature="fitur/logistik-jalan-keluar" /><SettingsGuideButton guideKey="/logistics/way-outs" /></>} />
      <div className="space-y-4">
        <TrialPanel trial={data.trial} canSet={actor.fullAccess} today={wibDate(new Date())} open={data.open} />
        <WayOutsScreen tab={tab} rows={data.rows} canCheck={data.canCheck} />
      </div>
    </>
  );
}
