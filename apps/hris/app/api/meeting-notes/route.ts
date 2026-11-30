import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkMutation, currentHrisSession } from '@/lib/auth';
import { actorForSession } from '@/lib/authz';
import type { ServiceResult } from '@/modules/access';
import { discardNoteDraft, previewNote, publishNote, reviseNote, saveNoteDraft, startRuleDraft, withdrawNote } from '@/modules/meetings';

export const dynamic = 'force-dynamic';

const id = z.number().int().positive();
const ids = z.array(id).max(1000);
const target = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('ALL') }),
  z.object({ kind: z.literal('OFFICE') }),
  z.object({ kind: z.literal('GROUP'), branchIds: ids, positionIds: ids }),
  z.object({ kind: z.literal('PEOPLE'), employeeIds: ids }),
]);
const followUp = z.object({
  titleId: id, photoNeed: z.string().max(20), dueDate: z.string().max(10), people: ids,
  targets: z.array(z.object({ branchId: id, positionId: id })).max(200),
});
const input = z.object({
  title: z.string().max(500), metOn: z.string().max(10), body: z.string().max(40_000), target,
  fileIds: z.array(z.string().uuid()).max(20), followUps: z.array(followUp).max(50),
});
const bodySchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('draft.save'), noteId: id.nullable(), input }),
  z.object({ kind: z.literal('draft.discard'), noteId: id }),
  z.object({ kind: z.literal('publish'), noteId: id }),
  z.object({ kind: z.literal('revise'), noteId: id, baseVersion: id, input, summary: z.string().max(1000) }),
  z.object({ kind: z.literal('withdraw'), noteId: id, reason: z.string().max(2000) }),
  z.object({ kind: z.literal('rule.start'), noteId: id }),
  z.object({ kind: z.literal('preview'), target, followUps: z.array(followUp.pick({ targets: true, people: true })).max(50) }),
]);

function respond<T>(result: ServiceResult<T>) {
  return result.ok ? NextResponse.json({ ok: true, ...result.data }) : NextResponse.json({ error: result.error }, { status: result.status });
}

// Catatan Rapat (spec F4-6): tulis, terbit, ubah, tarik. Hak diperiksa di layanan.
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
    case 'draft.save': return respond(await saveNoteDraft(actor, body.noteId, body.input));
    case 'draft.discard': return respond(await discardNoteDraft(actor, body.noteId));
    case 'publish': return respond(await publishNote(actor, body.noteId));
    case 'revise': return respond(await reviseNote(actor, body.noteId, body.baseVersion, body.input, body.summary));
    case 'withdraw': return respond(await withdrawNote(actor, body.noteId, body.reason));
    case 'rule.start': return respond(await startRuleDraft(actor, body.noteId));
    case 'preview': return respond(await previewNote(actor, body.target, body.followUps));
  }
}
