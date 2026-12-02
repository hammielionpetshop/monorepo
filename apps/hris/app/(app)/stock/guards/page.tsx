import { NewBadge } from '@/components/ui/new-badge';
import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { GuardsView, guardScreen } from '@/modules/stock';

export const dynamic = 'force-dynamic';

// Kantor › Penjaga Produk (spec Penjaga Produk §5.5, SO-1).
export default async function ProductGuardsPage({ searchParams }: { searchParams: Promise<{ branch?: string }> }) {
  const { actor } = await getRequestActor();
  const { branch } = await searchParams;
  const screen = await guardScreen(actor, { branchId: branch ? Number(branch) : null });
  if (!screen) return <NoAccess />;
  return (
    <>
      <PageHeader title="Penjaga Produk" description="Setiap barang cabang punya satu penjaga yang menghitungnya saat SO bulanan." actions={<NewBadge feature="/stock/guards" />} />
      <GuardsView screen={screen} />
    </>
  );
}
