import { NewBadge } from '@/components/ui/new-badge';
import { PageHeader } from '@/components/ui/surface';
import { SettingsGuideButton } from '@/modules/guides';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { MessageGate, MyTripsScreen, myTripsScreen } from '@/modules/logistics';
import { myTripWages } from '@/modules/payroll';

export const dynamic = 'force-dynamic';

// Trip Saya (spec L6 §4, KEH-L18): driver dan kenek. Hanya trip yang menugaskan dirinya (dicek server).
export default async function MyTripsPage({ searchParams }: { searchParams: Promise<{ tab?: string; trip?: string }> }) {
  const { actor } = await getRequestActor();
  // Tab Berjalan/Selesai dan trip selesai yang dibuka disimpan di alamat, jadi tetap di tempat sesudah layar dimuat ulang.
  const q = await searchParams;
  const tab = q.tab === 'done' ? 'done' : q.tab === 'running' ? 'running' : null;
  const openTripId = tab === 'done' && /^\d+$/.test(q.trip ?? '') ? Number(q.trip) : null;
  // Upah ritase sendiri (Perbaikan Logistik Tahap 6) dibaca dari modul Gaji; modul Logistik tidak mengimpor modul Gaji.
  const [data, wages] = await Promise.all([myTripsScreen(actor, openTripId), myTripWages(actor)]);
  if (!data) return <NoAccess />;
  return (
    <>
      <PageHeader title="Trip Saya" description="Berangkat = absen masuk, Sampai Garasi = absen pulang." actions={<><NewBadge feature="/my-trips" /><SettingsGuideButton guideKey="/my-trips" /></>} />
      <MyTripsScreen {...data} wages={wages} tab={tab} />
      <MessageGate initial={data.unread} />
    </>
  );
}
