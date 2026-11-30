import { NextResponse } from 'next/server';
import { checkMutation, currentHrisSession } from '@/lib/auth';
import { actorForSession } from '@/lib/authz';
import { uploadNoteFile } from '@/modules/meetings';

export const dynamic = 'force-dynamic';

// Lampiran Catatan Rapat (spec F4-6 §3): satu foto atau PDF per permintaan, hanya pengelola catatan.
export async function POST(req: Request) {
  const rejected = await checkMutation(req);
  if (rejected) return NextResponse.json({ error: rejected }, { status: 403 });
  const session = await currentHrisSession();
  if (!session.ok) return NextResponse.json({ error: session.error, code: session.code }, { status: 401 });
  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  const actor = await actorForSession(session.accountId, session.localUserId);
  const result = await uploadNoteFile(actor, file instanceof File ? file : null);
  return result.ok ? NextResponse.json(result.data) : NextResponse.json({ error: result.error }, { status: result.status });
}
