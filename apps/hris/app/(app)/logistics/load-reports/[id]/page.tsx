import { PageHeader } from '@/components/ui/surface';
import { SettingsGuideButton } from '@/modules/guides';
import { requirePageAnyAction } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { LoadReportDetailScreen, loadReportDetail } from '@/modules/logistics';

export const dynamic = 'force-dynamic';

// Rincian Siapkan Kiriman (spec LT1 §15.1 butir 3–5, 8; owner 11 Des 2026).
export default async function LoadReportPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePageAnyAction(['logistics.load_report.create', 'logistics.load_report.view', 'logistics.load_report.close', 'attendance.self.check']);
  if (!actor) return <NoAccess />;
  const { id } = await params;
  const report = /^\d+$/.test(id) ? await loadReportDetail(actor, Number(id)) : null;
  if (!report) return <NoAccess />;
  return (
    <>
      <PageHeader title={`Siapkan Kiriman ${report.store}`} description={`${report.branch} · mulai ${report.createdAt}`} actions={<SettingsGuideButton guideKey="/logistics/load-reports" />} />
      <LoadReportDetailScreen report={report} />
    </>
  );
}
