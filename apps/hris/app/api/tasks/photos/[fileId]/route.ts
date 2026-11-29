import { NextResponse } from 'next/server';
import { currentHrisSession } from '@/lib/auth';
import { actorForSession } from '@/lib/authz';
import { isFileId, readStoredFile } from '@/modules/files';
import { canOpenTaskPhoto } from '@/modules/tasks';

export const dynamic = 'force-dynamic';

// Foto laporan tugas (spec F4-1 §4): pelapor, atau pemegang Kemajuan Tim untuk cabang laporan itu. Selain itu 404.
export async function GET(_req: Request, { params }: { params: Promise<{ fileId: string }> }) {
  const { fileId } = await params;
  const notFound = () => new NextResponse('Tidak ditemukan', { status: 404 });
  const id = fileId.toLowerCase();
  if (!isFileId(id)) return notFound();
  const session = await currentHrisSession();
  if (!session.ok) return new NextResponse('Perlu masuk', { status: 401 });
  const actor = await actorForSession(session.accountId, session.localUserId);
  if (!(await canOpenTaskPhoto(actor, id))) return notFound();
  const stored = await readStoredFile(id);
  if (!stored) return notFound();
  return new NextResponse(new Uint8Array(stored.bytes), {
    headers: { 'Content-Type': stored.mime, 'Content-Disposition': 'inline', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}
