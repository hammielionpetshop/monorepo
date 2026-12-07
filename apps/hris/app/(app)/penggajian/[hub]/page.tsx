import { notFound, redirect } from 'next/navigation';
import { requirePageAnyAction } from '@/lib/authz';
import { PAYROLL_HUBS, hubActions, hubLanding, visibleHubs } from '@/lib/menu-hubs';
import { NoAccess, hasAction } from '@/modules/access';

export const dynamic = 'force-dynamic';

// Kantor › Penggajian (permintaan owner 2026-12-08): menu samping meneruskan ke tab pertama yang boleh dibuka.
export default async function PayrollHubPage({ params }: { params: Promise<{ hub: string }> }) {
  const { hub: slug } = await params;
  const hub = PAYROLL_HUBS.find((h) => h.href === `/penggajian/${slug}`);
  if (!hub) notFound();
  const actor = await requirePageAnyAction(hubActions(hub));
  if (!actor) return <NoAccess />;
  const [allowed] = visibleHubs((action) => hasAction(actor, action), [hub]);
  const target = allowed ? hubLanding(allowed) : null;
  if (!target) return <NoAccess />;
  redirect(target);
}
