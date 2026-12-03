import { NewBadge } from '@/components/ui/new-badge';
import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { MyProductsView, myProducts } from '@/modules/stock';

export const dynamic = 'force-dynamic';

// Saya › Produk Saya (spec Penjaga Produk §5.5): barang jagaan tanpa angka stok.
export default async function MyProductsPage() {
  const { actor } = await getRequestActor();
  const data = await myProducts(actor);
  if (!data) return <NoAccess />;
  return (
    <>
      <PageHeader title="Produk Saya" description="Barang yang Anda jaga dan hitung saat SO bulanan." actions={<NewBadge feature="/my-products" />} />
      <MyProductsView data={data} />
    </>
  );
}
