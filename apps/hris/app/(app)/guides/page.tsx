import { redirect } from 'next/navigation';
import { NewBadge } from '@/components/ui/new-badge';
import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { GuideListView, guideListScreen } from '@/modules/guides';

export const dynamic = 'force-dynamic';

// BER-L10 Panduan Karyawan (spec F3-5 §3.2): semua akun HRIS.
export default async function GuidesPage() {
  const { session, actor } = await getRequestActor();
  if (!session.ok) redirect('/login');
  if (!actor) return <NoAccess />;
  const data = await guideListScreen(actor);
  return (
    <>
      <PageHeader title="Panduan Karyawan" description="Cara memakai HRIS dan menjalankan aturan kerja sehari-hari." actions={<NewBadge feature="/guides" />} />
      <GuideListView mine={data.mine} others={data.others} canManage={data.canManage} />
    </>
  );
}
