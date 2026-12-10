import { NewBadge } from '@/components/ui/new-badge';
import { PageHeader } from '@/components/ui/surface';
import { SettingsGuideButton } from '@/modules/guides';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { MessageGate, MyTripsScreen, myTripsScreen } from '@/modules/logistics';
import { myTripWages } from '@/modules/payroll';

export const dynamic = 'force-dynamic';

// Trip Saya (spec L6 §4, KEH-L18): driver dan kenek. Hanya trip yang menugaskan dirinya (dicek server).
export default async function MyTripsPage() {
  const { actor } = await getRequestActor();
  // Upah ritase sendiri (Perbaikan Logistik Tahap 6) dibaca dari modul Gaji; modul Logistik tidak mengimpor modul Gaji.
  const [data, wages] = await Promise.all([myTripsScreen(actor), myTripWages(actor)]);
  if (!data) return <NoAccess />;
  return (
    <>
      <PageHeader title="Trip Saya" description="Berangkat = absen masuk, Sampai Garasi = absen pulang." actions={<><NewBadge feature="/my-trips" /><SettingsGuideButton guideKey="/my-trips" /></>} />
      <MyTripsScreen {...data} wages={wages} />
      <MessageGate initial={data.unread} />
    </>
  );
}
