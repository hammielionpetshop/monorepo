import { NextResponse } from 'next/server';
import { currentHrisSession } from '@/lib/auth';
import { actorForSession } from '@/lib/authz';
import { isFileId, readStoredFile } from '@/modules/files';
import { canOpenNoteFile, noteFileName } from '@/modules/meetings';

export const dynamic = 'force-dynamic';

// Lampiran Catatan Rapat: pengelola, atau penerima yang boleh membaca versi yang memuatnya. Selain itu 404 (H10).
// Tanpa CSP `sandbox`: Chrome menolak menampilkan PDF di dalamnya; jenis berkas dikunci dari isinya + `nosniff`.
export async function GET(_req: Request, { params }: { params: Promise<{ fileId: string }> }) {
  const { fileId } = await params;
  const notFound = () => new NextResponse('Tidak ditemukan', { status: 404 });
  const id = fileId.toLowerCase();
  if (!isFileId(id)) return notFound();
  const session = await currentHrisSession();
  if (!session.ok) return new NextResponse('Perlu masuk', { status: 401 });
  const actor = await actorForSession(session.accountId, session.localUserId);
  if (!(await canOpenNoteFile(actor, id))) return notFound();
  const stored = await readStoredFile(id);
  if (!stored) return notFound();
  const name = encodeURIComponent(await noteFileName(id)).replace(/['()]/g, (c) => `%${c.charCodeAt(0).toString(16)}`);
  return new NextResponse(new Uint8Array(stored.bytes), {
    headers: {
      'Content-Type': stored.mime, 'Content-Disposition': `inline; filename*=UTF-8''${name}`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
    },
  });
}
