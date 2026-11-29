import { NextResponse } from 'next/server';
import { currentHrisSession } from '@/lib/auth';
import { actorForSession } from '@/lib/authz';
import { isFileId, readStoredFile } from '@/modules/files';
import { canOpenTaskPhoto, taskPhotoPurged } from '@/modules/tasks';

export const dynamic = 'force-dynamic';

const PURGED_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320"><rect width="320" height="320" fill="#e5e7eb"/><text x="160" y="150" font-family="sans-serif" font-size="20" text-anchor="middle" fill="#374151">Foto sudah dibuang</text><text x="160" y="180" font-family="sans-serif" font-size="16" text-anchor="middle" fill="#6b7280">(masa simpan)</text></svg>';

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
  if (!stored) {
    // Isi foto dibuang karena masa simpan sesudah rapor ditetapkan (spec F4-3 §7): tampilkan keterangan, bukan gambar rusak.
    if (await taskPhotoPurged(id)) {
      return new NextResponse(PURGED_SVG, { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
    }
    return notFound();
  }
  return new NextResponse(new Uint8Array(stored.bytes), {
    headers: { 'Content-Type': stored.mime, 'Content-Disposition': 'inline', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}
