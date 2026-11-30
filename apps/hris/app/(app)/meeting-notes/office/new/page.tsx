import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { NoteEditorView, noteEditor } from '@/modules/meetings';

export const dynamic = 'force-dynamic';

// KIN-L33 Tulis Catatan Rapat.
export default async function NewMeetingNotePage() {
  const { actor } = await getRequestActor();
  const editor = await noteEditor(actor, null);
  if (!editor) return <NoAccess />;
  return (
    <>
      <PageHeader title="Tulis Catatan Rapat" />
      <NoteEditorView editor={editor} />
    </>
  );
}
