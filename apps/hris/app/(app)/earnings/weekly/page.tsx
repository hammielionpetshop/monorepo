import { requirePageAction } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { WeeklyPaySlipView, myWeeklyPaySlip } from '@/modules/payroll';

export const dynamic = 'force-dynamic';

// Gaji 2 jenis tahap 4: slip uang mingguan milik sendiri (dibuka dari Pendapatan Saya atau notifikasi bayar). Hanya data orangnya sendiri.
export default async function MyWeeklyPaySlipPage({ searchParams }: { searchParams: Promise<{ minggu?: string }> }) {
  const actor = await requirePageAction('profile.view');
  if (!actor) return <NoAccess />;
  const q = await searchParams;
  const data = await myWeeklyPaySlip(actor, q.minggu ?? '');
  if (!data) return <NoAccess />;
  return <WeeklyPaySlipView {...data} back={{ href: '/earnings', label: 'Pendapatan Saya' }} />;
}
