import { requirePageAnyAction } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { WeeklyPaySlipView, weeklyPaySlip } from '@/modules/payroll';

export const dynamic = 'force-dynamic';

// Slip uang mingguan satu orang satu minggu (tampil & cetak).
export default async function WeeklyPaySlipPage({ searchParams }: { searchParams: Promise<{ orang?: string; minggu?: string }> }) {
  const actor = await requirePageAnyAction(['weekly_pay.pay']);
  if (!actor) return <NoAccess />;
  const q = await searchParams;
  const data = /^\d+$/.test(q.orang ?? '') ? await weeklyPaySlip(actor, Number(q.orang), q.minggu ?? '') : null;
  if (!data) return <NoAccess />;
  return <WeeklyPaySlipView {...data} />;
}
