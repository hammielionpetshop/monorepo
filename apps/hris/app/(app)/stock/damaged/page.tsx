import { NewBadge } from '@/components/ui/new-badge';
import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { DamagedView, damagedScreen } from '@/modules/stock';

export const dynamic = 'force-dynamic';

// Saya › Lapor Barang Rusak (spec Penjaga Produk SO-6): lapor lewat HP dengan foto; kantor memutuskan di Back Office.
export default async function StockDamagedPage() {
  const { actor } = await getRequestActor();
  const screen = await damagedScreen(actor);
  if (!screen) return <NoAccess />;
  return (
    <>
      <PageHeader title="Lapor Barang Rusak" description="Laporkan barang rusak atau kedaluwarsa dengan foto." actions={<NewBadge feature="/stock/damaged" />} />
      <DamagedView screen={screen} />
    </>
  );
}
