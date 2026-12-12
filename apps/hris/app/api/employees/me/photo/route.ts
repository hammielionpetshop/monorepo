import { NextResponse } from 'next/server';
import { currentHrisSession } from '@/lib/auth';
import { requireMutationAction } from '@/lib/authz';
import { changeOwnPhoto } from '@/modules/employees';

export const dynamic = 'force-dynamic';

// Ganti foto profil sendiri (Tahap 2 foto profil, owner 12 Des 2026): kamera/galeri, langsung berlaku.
export async function POST(req: Request) {
  const session = await currentHrisSession();
  if (!session.ok) return NextResponse.json({ error: session.error, code: session.code }, { status: 401 });
  const guard = await requireMutationAction(req, 'contact.update_own', { personId: session.localUserId });
  if (!guard.ok) return guard.response;
  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  const result = await changeOwnPhoto(guard.actor, file instanceof File ? file : null);
  return result.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: result.error }, { status: result.status });
}
