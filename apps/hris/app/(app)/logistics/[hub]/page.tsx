import { notFound, redirect } from 'next/navigation';
import { getRequestActor } from '@/lib/authz';
import { hubByHref, hubLanding, visibleHubs } from '@/lib/menu-hubs';
import { NoAccess, hasAction } from '@/modules/access';

export const dynamic = 'force-dynamic';

// Logistik › menu bertab (permintaan owner 2026-12-09, Logistik tahap 5): menu samping meneruskan ke tab pertama yang boleh dibuka.
// Halaman tujuan tetap memeriksa haknya sendiri.
export default async function LogisticsHubPage({ params }: { params: Promise<{ hub: string }> }) {
  const { hub: slug } = await params;
  const hub = hubByHref(`/logistics/${slug}`);
  if (!hub) notFound();
  const { session, actor } = await getRequestActor();
  if (!session.ok) redirect('/login');
  if (!actor) return <NoAccess />;
  const [allowed] = visibleHubs((action) => hasAction(actor, action), [hub]);
  const target = allowed ? hubLanding(allowed) : null;
  if (!target) return <NoAccess />;
  redirect(target);
}
