import { NextResponse } from 'next/server';
import { getRequestActor } from '@/lib/authz';
import { sessionAccountId } from '@/lib/onboarding-session';
import { onboardingPhotoAllowed } from '@/modules/employees';
import { isFileId, readStoredFile } from '@/modules/files';

export const dynamic = 'force-dynamic';

// Foto wajah formulir: penyetuju/HR, atau pemilik formulirnya sendiri. Selain itu 404.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const notFound = () => new NextResponse('Tidak ditemukan', { status: 404 });
  if (!isFileId(id)) return notFound();
  const accountId = await sessionAccountId();
  if (!accountId) return new NextResponse('Perlu masuk', { status: 401 });
  const { actor } = await getRequestActor();
  if (!(await onboardingPhotoAllowed(actor, accountId, id))) return notFound();
  const stored = await readStoredFile(id);
  if (!stored) return notFound();
  return new NextResponse(new Uint8Array(stored.bytes), {
    headers: {
      'Content-Type': stored.mime, 'Content-Disposition': 'inline', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
    },
  });
}
