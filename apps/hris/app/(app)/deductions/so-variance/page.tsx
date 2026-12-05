import { NewBadge } from '@/components/ui/new-badge';
import { PageHeader } from '@/components/ui/surface';
import { requirePageAnyAction } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { SoVarianceScreen, soVarianceScreen } from '@/modules/payroll';

export const dynamic = 'force-dynamic';

// SO-4 Selisih SO Bulanan (spec Penjaga Produk §10): siapa menanggung berapa per cabang per periode. Hanya baca.
export default async function SoVariancePage({ searchParams }: { searchParams: Promise<{ periode?: string }> }) {
  const actor = await requirePageAnyAction(['inventory_loss.view', 'deduction.approve']);
  if (!actor) return <NoAccess />;
  const q = await searchParams;
  const data = await soVarianceScreen(actor, { period: q.periode ?? null });
  if (!data) return <NoAccess />;
  return (
    <>
      <PageHeader title="Selisih SO" description="Selisih SO Bulanan yang disetujui kantor dan potongannya di slip, per cabang." actions={<NewBadge feature="/deductions/so-variance" />} />
      <SoVarianceScreen {...data} />
    </>
  );
}
