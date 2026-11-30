import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { NoteEditorView, noteEditor } from '@/modules/meetings';

export const dynamic = 'force-dynamic';

// KIN-L33 lanjutkan draf / ubah catatan terbit (versi baru).
export default async function EditMeetingNotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { actor } = await getRequestActor();
  const editor = /^[1-9]\d{0,8}$/.test(id) ? await noteEditor(actor, Number(id)) : null;
  if (!editor) return <NoAccess />;
  return (
    <>
      <PageHeader title={editor.baseVersion ? 'Ubah Catatan Rapat' : 'Lanjutkan draf Catatan Rapat'} />
      <NoteEditorView editor={editor} />
    </>
  );
}
