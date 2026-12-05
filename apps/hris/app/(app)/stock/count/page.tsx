import { NewBadge } from '@/components/ui/new-badge';
import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { CountView, HelpTasksView, myCountScreen, myHelpScreens } from '@/modules/stock';

export const dynamic = 'force-dynamic';

// Saya › Hitung SO (spec Penjaga Produk SO-2): hitung buta barang jagaan lewat HP.
export default async function StockCountPage() {
  const { actor } = await getRequestActor();
  const screen = await myCountScreen(actor);
  if (!screen) return <NoAccess />;
  // Kepala gudang (penanggung tunggal): Tugas Hitung Bantuan untuk helper (SO-5).
  const help = await myHelpScreens(actor);
  return (
    <>
      <PageHeader title="Hitung SO" description="Hitung barang jagaan Anda untuk SO bulanan." actions={<NewBadge feature="/stock/count" />} />
      <div className="space-y-4">
        <HelpTasksView screens={help} />
        <CountView screen={screen} />
      </div>
    </>
  );
}
