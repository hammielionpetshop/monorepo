import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/ui/surface';
import { getRequestActor } from '@/lib/authz';
import { NoteDetailView, noteDetail } from '@/modules/meetings';

export const dynamic = 'force-dynamic';

// KIN-L34 Rincian Catatan Rapat (spec F4-6 §6). Bukan sasaran dan bukan pengelola = 404.
export default async function MeetingNotePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ v?: string }> }) {
  const [{ id }, { v }] = await Promise.all([params, searchParams]);
  if (!/^[1-9]\d{0,8}$/.test(id)) notFound();
  const { actor } = await getRequestActor();
  const note = await noteDetail(actor, Number(id), v && /^[1-9]\d{0,5}$/.test(v) ? Number(v) : null);
  if (!note) notFound();
  return (
    <>
      <PageHeader title={note.title} description="Catatan Rapat" />
      <NoteDetailView note={note} />
    </>
  );
}
