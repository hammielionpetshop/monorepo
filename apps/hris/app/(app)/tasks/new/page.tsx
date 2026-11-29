import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoAccess } from '@/modules/access';
import { TaskEditorView, taskEditor } from '@/modules/tasks';

export const dynamic = 'force-dynamic';

// KIN-L23 Tugas Baru / Versi baru (spec F4-1 §5). ?task=ID = versi baru + PIC untuk tugas yang ada.
export default async function NewTaskPage({ searchParams }: { searchParams: Promise<{ task?: string }> }) {
  const { task } = await searchParams;
  const { actor } = await getRequestActor();
  const editor = await taskEditor(actor, task && /^\d+$/.test(task) ? Number(task) : null);
  if (!editor) return <NoAccess />;
  return (
    <>
      <PageHeader title={editor.task ? 'Versi baru / PIC' : 'Tugas baru'} />
      <TaskEditorView editor={editor} />
    </>
  );
}
