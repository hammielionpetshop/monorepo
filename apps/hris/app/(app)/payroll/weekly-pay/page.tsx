import { PageHeader } from '@/components/ui/surface';
import { requirePageAnyAction } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { SettingsGuideButton } from '@/modules/guides';
import { WeeklyPayScreen, weeklyPayScreen } from '@/modules/payroll';

export const dynamic = 'force-dynamic';

// Gaji 2 jenis tahap 2 (spec docs/work/specs/2026-12-05-hris-gaji-mingguan-design.md): bayar uang mingguan staf tiap Selasa.
export default async function WeeklyPayPage({ searchParams }: { searchParams: Promise<{ minggu?: string }> }) {
  const actor = await requirePageAnyAction(['weekly_pay.pay']);
  if (!actor) return <NoAccess />;
  const q = await searchParams;
  const data = await weeklyPayScreen(actor, q.minggu ?? null);
  if (!data) return <NoAccess />;
  return (
    <>
      <PageHeader
        title="Uang Mingguan"
        description="Uang mingguan = tarif harian × hari Hadir, minggu Selasa–Senin, dibayar Selasa sesudahnya. Sisanya dibayar sebagai gaji bulanan tanggal 1."
        actions={<SettingsGuideButton guideKey="/payroll/weekly-pay" />}
      />
      <WeeklyPayScreen {...data} />
    </>
  );
}
