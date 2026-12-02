import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkMutation, currentHrisSession } from '@/lib/auth';
import { actorForSession } from '@/lib/authz';
import type { ServiceResult } from '@/modules/access';
import { moveGuidePage, restoreGuideVersion, saveGuidePage, setGuidePageHidden } from '@/modules/guides';

export const dynamic = 'force-dynamic';

const id = z.number().int().positive();
const bodySchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('save'), id: id.nullable(), title: z.string().max(500), note: z.string().max(1000).nullable(),
    audiencePositionIds: z.array(id).max(200), blocks: z.array(z.unknown()).max(200),
  }),
  z.object({ kind: z.literal('hidden'), id, hidden: z.boolean() }),
  z.object({ kind: z.literal('move'), id, direction: z.enum(['up', 'down']) }),
  z.object({ kind: z.literal('restore'), id, version: id }),
]);

function respond<T>(result: ServiceResult<T>) {
  return result.ok ? NextResponse.json({ ok: true, ...result.data }) : NextResponse.json({ error: result.error }, { status: result.status });
}

// Ubah Panduan Karyawan (spec F3-5 §3.2). Hak diperiksa di layanan (guide.manage); isi blok diperiksa di aturan modul.
export async function POST(req: Request) {
  const rejected = await checkMutation(req);
  if (rejected) return NextResponse.json({ error: rejected }, { status: 403 });
  const session = await currentHrisSession();
  if (!session.ok) return NextResponse.json({ error: session.error, code: session.code }, { status: 401 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
  const actor = await actorForSession(session.accountId, session.localUserId);
  const body = parsed.data;
  switch (body.kind) {
    case 'save': return respond(await saveGuidePage(actor, body.id, {
      title: body.title, note: body.note, audiencePositionIds: body.audiencePositionIds, blocks: body.blocks,
    }));
    case 'hidden': return respond(await setGuidePageHidden(actor, body.id, body.hidden));
    case 'move': return respond(await moveGuidePage(actor, body.id, body.direction));
    case 'restore': return respond(await restoreGuideVersion(actor, body.id, body.version));
  }
}
