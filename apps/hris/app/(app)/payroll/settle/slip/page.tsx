import { redirect } from 'next/navigation';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { SettlementSlipView, settlementSlip } from '@/modules/payroll';

export const dynamic = 'force-dynamic';

// Slip pelunasan gaji (tampil & cetak): Pemilik/GM, atau orangnya sendiri (diperiksa di layanan).
export default async function SettlementSlipPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { session, actor } = await getRequestActor();
  if (!session.ok) redirect('/login');
  if (!actor) return <NoAccess />;
  const q = await searchParams;
  const data = /^\d+$/.test(q.id ?? '') ? await settlementSlip(actor, Number(q.id)) : null;
  if (!data) return <NoAccess />;
  const own = !actor.fullAccess;
  return <SettlementSlipView {...data} back={own ? { href: '/earnings', label: 'Pendapatan Saya' } : undefined} />;
}
