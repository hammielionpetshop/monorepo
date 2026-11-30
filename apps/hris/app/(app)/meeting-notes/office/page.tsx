import Link from 'next/link';
import { buttonClass } from '@/components/ui/button';
import { NewBadge } from '@/components/ui/new-badge';
import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { MeetingOfficeView, OFFICE_TABS, officeScreen } from '@/modules/meetings';

export const dynamic = 'force-dynamic';

// KIN-L32 Catatan Rapat kantor (spec F4-6 §6).
export default async function MeetingOfficePage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const { actor } = await getRequestActor();
  const screen = await officeScreen(actor, OFFICE_TABS.find((t) => t === tab) ?? 'published');
  if (!screen) return <NoAccess />;
  return (
    <>
      <PageHeader title="Catatan Rapat" description="Arsip hasil rapat dan tugas tindak lanjutnya. Aturan dan SOP ditulis di Papan Perubahan Aturan."
        actions={<><NewBadge feature="/meeting-notes/office" /><Link href="/meeting-notes/office/new" className={buttonClass()}>Tulis catatan</Link></>} />
      <MeetingOfficeView key={screen.tab} screen={screen} />
    </>
  );
}
