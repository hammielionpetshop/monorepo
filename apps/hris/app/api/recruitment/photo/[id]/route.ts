import { NextResponse } from 'next/server';
import { getRequestActor } from '@/lib/authz';
import { isFileId, readStoredFile } from '@/modules/files';
import { applicationPhotoAllowed } from '@/modules/recruitment';

export const dynamic = 'force-dynamic';

// Foto pelamar: hanya Owner/GM. Selain itu 404.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const notFound = () => new NextResponse('Tidak ditemukan', { status: 404 });
  if (!isFileId(id)) return notFound();
  const { actor } = await getRequestActor();
  if (!(await applicationPhotoAllowed(actor, id))) return notFound();
  const stored = await readStoredFile(id);
  if (!stored) return notFound();
  return new NextResponse(new Uint8Array(stored.bytes), {
    headers: {
      'Content-Type': stored.mime, 'Content-Disposition': 'inline', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
    },
  });
}
