import { notFound, redirect } from 'next/navigation';
import { getRequestActor } from '@/lib/authz';
import { hubByHref, hubLanding, visibleHubs } from '@/lib/menu-hubs';
import { NoAccess, hasAction } from '@/modules/access';

export const dynamic = 'force-dynamic';

// Kantor › menu bertab (permintaan owner 2026-12-08): menu samping meneruskan ke tab pertama yang boleh dibuka.
// Halaman tujuan tetap memeriksa haknya sendiri.
export default async function OfficeHubPage({ params }: { params: Promise<{ hub: string }> }) {
  const { hub: slug } = await params;
  const hub = hubByHref(`/kantor/${slug}`);
  if (!hub) notFound();
  const { session, actor } = await getRequestActor();
  if (!session.ok) redirect('/login');
  if (!actor) return <NoAccess />;
  const [allowed] = visibleHubs((action) => hasAction(actor, action), [hub]);
  const target = allowed ? hubLanding(allowed) : null;
  if (!target) return <NoAccess />;
  redirect(target);
}
