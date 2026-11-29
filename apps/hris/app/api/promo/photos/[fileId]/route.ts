import { NextResponse } from 'next/server';
import { currentHrisSession } from '@/lib/auth';
import { actorForSession } from '@/lib/authz';
import { isFileId, readStoredFile } from '@/modules/files';
import { canOpenPromoPhoto } from '@/modules/promo';

export const dynamic = 'force-dynamic';

// Foto struk laporan promo (spec F4-5 §5): pelapornya, atau pemeriksa / pengelola promo. Selain itu 404.
export async function GET(_req: Request, { params }: { params: Promise<{ fileId: string }> }) {
  const { fileId } = await params;
  const notFound = () => new NextResponse('Tidak ditemukan', { status: 404 });
  const id = fileId.toLowerCase();
  if (!isFileId(id)) return notFound();
  const session = await currentHrisSession();
  if (!session.ok) return new NextResponse('Perlu masuk', { status: 401 });
  const actor = await actorForSession(session.accountId, session.localUserId);
  if (!(await canOpenPromoPhoto(actor, id))) return notFound();
  const stored = await readStoredFile(id);
  if (!stored) return notFound();
  return new NextResponse(new Uint8Array(stored.bytes), {
    headers: { 'Content-Type': stored.mime, 'Content-Disposition': 'inline', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}
