import { PageHeader } from '@/components/ui/surface';
import { requirePageAnyAction } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { SettingsGuideButton } from '@/modules/guides';
import { WeeklySetupScreen, weeklySetupScreen } from '@/modules/payroll';

export const dynamic = 'force-dynamic';

// Gaji 2 jenis tahap 1 (spec docs/work/specs/2026-12-05-hris-gaji-mingguan-design.md): gaji total + tarif harian di satu tempat.
export default async function WeeklySetupPage() {
  const actor = await requirePageAnyAction(['salary.view', 'salary.change']);
  if (!actor) return <NoAccess />;
  const data = await weeklySetupScreen(actor);
  return (
    <>
      <PageHeader title="Gaji & Uang Mingguan" description="Isi gaji total dan tarif harian uang mingguan semua orang di satu tempat. Hanya Pemilik atau GM yang bisa mengubah." actions={<SettingsGuideButton guideKey="/payroll/weekly-rates" />} />
      <WeeklySetupScreen {...data} />
    </>
  );
}
