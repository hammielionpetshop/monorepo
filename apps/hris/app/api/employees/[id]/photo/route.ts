import { NextResponse } from 'next/server';
import { getRequestActor } from '@/lib/authz';
import { employeePhotoFileId, oldPhotoFileId } from '@/modules/employees';
import { readStoredFile } from '@/modules/files';

export const dynamic = 'force-dynamic';

// Foto profil karyawan (owner 12 Des 2026): diri sendiri, atau atasan/HR yang berhak lihat profilnya. Selain itu 404.
// `?v=<id berkas>` = foto lama dari riwayat (Tahap 2), hanya untuk HR yang berhak mengubah data orangnya.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const notFound = () => new NextResponse('Tidak ditemukan', { status: 404 });
  if (!/^\d+$/.test(id)) return notFound();
  const { session, actor } = await getRequestActor();
  if (!session.ok) return new NextResponse('Perlu masuk', { status: 401 });
  const old = new URL(req.url).searchParams.get('v');
  const fileId = old ? await oldPhotoFileId(actor, Number(id), old) : await employeePhotoFileId(actor, Number(id));
  if (!fileId) return notFound();
  const stored = await readStoredFile(fileId);
  if (!stored) return notFound();
  return new NextResponse(new Uint8Array(stored.bytes), {
    headers: {
      'Content-Type': stored.mime, 'Content-Disposition': 'inline', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
    },
  });
}
