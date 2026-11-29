import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { buttonClass } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { GuidePageScreen, canManageGuides, guidePageView } from '@/modules/guides';

export const dynamic = 'force-dynamic';

// Satu halaman Panduan Karyawan (spec F3-5 §3.2). Halaman tersembunyi hanya untuk pengubah panduan.
export default async function GuidePage({ params }: { params: Promise<{ id: string }> }) {
  const { session, actor } = await getRequestActor();
  if (!session.ok) redirect('/login');
  if (!actor) return <NoAccess />;
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const result = await guidePageView(actor, Number(id));
  if (!result) notFound();
  if ('redirect' in result) redirect(result.redirect);
  return (
    <>
      <PageHeader
        title={result.view.title}
        actions={canManageGuides(actor) ? <Link href={`/guides/manage/${id}`} className={buttonClass({ variant: 'secondary' })}>Ubah</Link> : undefined}
      />
      <GuidePageScreen view={result.view} />
    </>
  );
}
