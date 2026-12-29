import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/ui/surface';
import { requirePageAnyAction } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { UnloadingDetailScreen, UnloadingGuide, UnloadingPaySection, UnloadingSlipCard, unloadingSlipScreen } from '@/modules/payroll';

export const dynamic = 'force-dynamic';

// DRV-L13 Rincian Laporan Bongkaran (spec L8 §4), Slip Upah Bongkaran paling atas (spec 2026-12-29).
export default async function UnloadingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePageAnyAction(['unloading.view', 'unloading.create', 'unloading.decide']);
  if (!actor) return <NoAccess />;
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const data = await unloadingSlipScreen(actor, Number(id));
  if (!data) notFound();
  const { detail, pay, slip } = data;
  return (
    <>
      <PageHeader title={`Laporan Bongkaran ${detail.number}`} actions={<UnloadingGuide />} />
      <div className="mb-4 space-y-4">
        <UnloadingSlipCard slip={slip} />
        <UnloadingPaySection reportId={detail.id} totalPay={detail.totalPay} data={pay} />
      </div>
      <UnloadingDetailScreen data={detail} />
    </>
  );
}
