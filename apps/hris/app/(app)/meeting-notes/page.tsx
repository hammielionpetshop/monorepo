import { NewBadge } from '@/components/ui/new-badge';
import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { MyNotesView, myNotes } from '@/modules/meetings';

export const dynamic = 'force-dynamic';

// Saya › Catatan Rapat (spec F4-6 §6).
export default async function MyMeetingNotesPage() {
  const { actor } = await getRequestActor();
  const rows = await myNotes(actor);
  if (!rows) return <NoAccess />;
  return (
    <>
      <PageHeader title="Catatan Rapat" description="Hasil rapat yang ditujukan kepadamu." actions={<NewBadge feature="/meeting-notes" />} />
      <MyNotesView rows={rows} />
    </>
  );
}
