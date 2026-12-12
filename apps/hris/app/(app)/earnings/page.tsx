import { NewBadge } from '@/components/ui/new-badge';
import { Card, EmptyState, PageHeader } from '@/components/ui/surface';
import { getRequestActor, requirePageAction } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { SettingsGuideButton } from '@/modules/guides';
import { MY_PAY_TABS, MyPayScreen, MyUnloadingCard, myPayScreen, myUnloadingScreen, type MyPayTab } from '@/modules/payroll';

export const dynamic = 'force-dynamic';

// GAJ-L39 Pendapatan Saya (spec L4g-1 §3.1). Hanya data orangnya sendiri.
export default async function MyPayPage({ searchParams }: { searchParams: Promise<{ periode?: string; tab?: string }> }) {
  // Data milik sendiri: target = diri sendiri, supaya hak "Lihat profil" lingkup diri sendiri lolos.
  const { actor: me } = await getRequestActor();
  const actor = await requirePageAction('profile.view', { personId: me?.personId });
  if (!actor) return <NoAccess />;
  const q = await searchParams;
  const tab = (MY_PAY_TABS.some((t) => t.key === q.tab) ? q.tab : 'ringkasan') as MyPayTab;
  const [data, unloading] = await Promise.all([myPayScreen(actor, q.periode ?? null), myUnloadingScreen(actor)]);
  return (
    <>
      <PageHeader title="Pendapatan Saya" description={data ? `Periode ${data.period.label}` : undefined} actions={<><NewBadge feature="/earnings" /><SettingsGuideButton guideKey="/earnings" /></>} />
      {data ? <MyPayScreen data={data} tab={tab} /> : !unloading?.rows.length && <Card><EmptyState title="Belum ada pendapatan di periode ini." /></Card>}
      {unloading && unloading.rows.length > 0 && <div className="mt-4"><MyUnloadingCard {...unloading} /></div>}
    </>
  );
}
