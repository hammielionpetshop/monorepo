import { PageHeader } from '@/components/ui/surface';
import { requirePageAction } from '@/lib/authz';
import { NoAccess, hasAction } from '@/modules/access';
import { GuidesManageScreen, guidesManageScreen } from '@/modules/guides';

export const dynamic = 'force-dynamic';

// BER-L26 Ubah Panduan Karyawan (spec F3-5 §3.2): HR, Admin HR, Pemilik, GM (guide.manage).
export default async function GuidesManagePage() {
  const actor = await requirePageAction('guide.manage');
  const rows = await guidesManageScreen(actor);
  if (!actor || !rows) return <NoAccess />;
  return (
    <>
      <PageHeader title="Ubah Panduan Karyawan" description="Tambah, ubah, urutkan, atau sembunyikan halaman. Tiap simpan menjadi versi baru." />
      <GuidesManageScreen rows={rows} canDraftRule={hasAction(actor, 'announcement.rule.draft')} />
    </>
  );
}
