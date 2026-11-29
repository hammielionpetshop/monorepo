import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { PromoOfficeView, officeScreen } from '@/modules/promo';

export const dynamic = 'force-dynamic';

// KIN-L13 Produk Promo + KIN-L19 Capaian per Cabang (spec F4-5 §2, §6).
export default async function PromoOfficePage({ searchParams }: { searchParams: Promise<{ periode?: string }> }) {
  const { actor } = await getRequestActor();
  const q = await searchParams;
  const screen = await officeScreen(actor, { period: q.periode ?? null });
  if (!screen) return <NoAccess />;
  return (
    <>
      <PageHeader title="Penjualan Promo" description="Produk promo untuk bonus karyawan per pcs: target per cabang, tarif, dan capaiannya. Terpisah dari promo diskon kasir." />
      <PromoOfficeView screen={screen} />
    </>
  );
}
