import { NewBadge } from '@/components/ui/new-badge';
import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { PromoReportsView, myReportsScreen } from '@/modules/promo';

export const dynamic = 'force-dynamic';

// KIN-L16 Lapor Penjualan Promo + KIN-L17 Laporan Promo Saya (spec F4-5 §5).
export default async function PromoReportsPage() {
  const { actor } = await getRequestActor();
  const screen = await myReportsScreen(actor);
  if (!screen) return <NoAccess />;
  return (
    <>
      <PageHeader title="Laporan Promo" description="Laporkan penjualan produk promo dari nota kasir untuk bonus per pcs." actions={<NewBadge feature="/promo-reports" />} />
      <PromoReportsView screen={screen} />
    </>
  );
}
