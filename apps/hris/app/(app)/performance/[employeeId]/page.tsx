import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { PersonReportView, personReportScreen } from '@/modules/performance';

export const dynamic = 'force-dynamic';

// KIN-L03 Rapor Seseorang (spec F4-3 §5).
export default async function PersonReportPage({ params, searchParams }: { params: Promise<{ employeeId: string }>; searchParams: Promise<{ period?: string; version?: string }> }) {
  const [{ employeeId }, { period, version }] = await Promise.all([params, searchParams]);
  if (!/^\d+$/.test(employeeId)) return <NoAccess />;
  const { actor } = await getRequestActor();
  const screen = await personReportScreen(actor, Number(employeeId), period ?? null, version && /^\d+$/.test(version) ? Number(version) : null);
  if (!screen) return <NoAccess />;
  return (
    <>
      <PageHeader title={`Rapor ${screen.report.name}`} description={`Periode ${screen.period.label}.`} />
      <PersonReportView screen={screen} />
    </>
  );
}
