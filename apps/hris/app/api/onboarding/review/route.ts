import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkMutation, currentHrisSession } from '@/lib/auth';
import { actorForSession } from '@/lib/authz';
import {
  WORK_STATUSES, approveOnboarding, completeOnboarding, correctOnboarding, markOnboardingNeedsFix, rejectRegistration,
} from '@/modules/employees';

export const dynamic = 'force-dynamic';

const jsonSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('approve'), id: z.number().int().positive(), positionId: z.number().int().positive(),
    branchId: z.number().int().positive(), workStatus: z.enum(WORK_STATUSES), joinedOn: z.string(),
  }),
  z.object({ kind: z.literal('needs_fix'), id: z.number().int().positive(), note: z.string().max(500) }),
  z.object({ kind: z.literal('complete'), id: z.number().int().positive() }),
  z.object({ kind: z.literal('reject'), id: z.number().int().positive(), reason: z.string().max(500) }),
]);

// Halaman periksa formulir: Setuju / Tandai salah / Tolak pendaftaran / Selesaikan (JSON), atau Perbaiki oleh HR (multipart).
export async function POST(req: Request) {
  const rejected = await checkMutation(req);
  if (rejected) return NextResponse.json({ error: rejected }, { status: 403 });
  const session = await currentHrisSession();
  if (!session.ok) return NextResponse.json({ error: session.error, code: session.code }, { status: 401 });
  const actor = await actorForSession(session.accountId, session.localUserId);

  if ((req.headers.get('content-type') ?? '').startsWith('multipart/form-data')) {
    const form = await req.formData().catch(() => null);
    const id = Number(form?.get('id'));
    if (!Number.isSafeInteger(id) || id <= 0) return NextResponse.json({ error: 'Formulir tidak valid.' }, { status: 400 });
    let data: Record<string, unknown> = {};
    try {
      data = JSON.parse(String(form?.get('data') ?? '{}'));
    } catch {
      data = {};
    }
    const photo = form?.get('photo');
    const result = await correctOnboarding(actor, id, data, photo instanceof File && photo.size > 0 ? photo : null);
    return result.ok ? NextResponse.json(result.data) : NextResponse.json({ error: result.error }, { status: result.status });
  }

  const parsed = jsonSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Permintaan tidak valid.' }, { status: 400 });
  const body = parsed.data;
  const result = body.kind === 'approve'
    ? await approveOnboarding(actor, body.id, body)
    : body.kind === 'needs_fix'
      ? await markOnboardingNeedsFix(actor, body.id, body.note)
      : body.kind === 'reject'
        ? await rejectRegistration(actor, body.id, body.reason)
        : await completeOnboarding(actor, body.id);
  return result.ok ? NextResponse.json(result.data) : NextResponse.json({ error: result.error }, { status: result.status });
}
