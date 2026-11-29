import { PageHeader } from '@/components/ui/surface';
import { requirePageAction } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { GuideEditScreen, guideEditor } from '@/modules/guides';

export const dynamic = 'force-dynamic';

// Tambah halaman Panduan Karyawan (spec F3-5 §3.2).
export default async function NewGuidePage() {
  const actor = await requirePageAction('guide.manage');
  const data = await guideEditor(actor, null);
  if (!data) return <NoAccess />;
  return (
    <>
      <PageHeader title="Tambah halaman panduan" />
      <GuideEditScreen {...data} />
    </>
  );
}
