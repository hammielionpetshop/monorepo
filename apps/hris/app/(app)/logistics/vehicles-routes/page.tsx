import { NewBadge } from '@/components/ui/new-badge';
import { PageHeader } from '@/components/ui/surface';
import { SettingsGuideButton } from '@/modules/guides';
import { requirePageAnyAction } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { FleetScreen, TrialPanel, VehicleRentalPanel, countOpenWayOuts, fleetScreen, trialState, vehicleRentalSettings, wibDate } from '@/modules/logistics';

export const dynamic = 'force-dynamic';

// Mobil & Rute (spec L6 §3.1): tidak dihapus, hanya dinonaktifkan. Titik garasi dan pagar uji untuk Pemilik/GM.
export default async function FleetPage() {
  const actor = await requirePageAnyAction(['logistics.fleet.manage', 'logistics.trip.view']);
  if (!actor) return <NoAccess />;
  const data = await fleetScreen(actor);
  if (!data) return <NoAccess />;
  const [rental, trial, open] = await Promise.all([vehicleRentalSettings(actor), trialState(), countOpenWayOuts()]);
  return (
    <>
      <PageHeader title="Mobil & Rute" description="Rute belanja = nama supplier. Supplier baru cukup ditambah sebagai rute belanja." actions={<><NewBadge feature="/logistics/vehicles-routes" /><SettingsGuideButton guideKey="/logistics/vehicles-routes" /></>} />
      <FleetScreen {...data} />
      <div className="mt-4"><TrialPanel trial={trial} canSet={actor.fullAccess} today={wibDate(new Date())} open={open} /></div>
      <div className="mt-4"><VehicleRentalPanel {...rental} vehicles={data.vehicles} today={wibDate(new Date())} /></div>
    </>
  );
}
