import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { CorrectionView, correctionScreen } from '@/modules/performance';
import { ReportList } from '@/modules/tasks';

export const dynamic = 'force-dynamic';

// KIN-L05 Catatan Koreksi (spec F4-3 §7): versi baru rapor yang sudah ditetapkan; bukan rapor sendiri.
export default async function CorrectionPage({ params, searchParams }: { params: Promise<{ employeeId: string }>; searchParams: Promise<{ period?: string }> }) {
  const [{ employeeId }, { period }] = await Promise.all([params, searchParams]);
  if (!/^\d+$/.test(employeeId)) return <NoAccess />;
  const { actor } = await getRequestActor();
  const screen = await correctionScreen(actor, Number(employeeId), period ?? null);
  if (!screen) return <NoAccess />;
  return (
    <>
      <PageHeader title={`Catatan Koreksi ${screen.preview.before.name}`} description={`Rapor periode ${screen.period.label}.`} />
      <CorrectionView
        screen={screen}
        reports={<ReportList items={screen.reports.map((r) => ({ ...r.item, title: r.title }))} showTitle office correction />}
      />
    </>
  );
}
