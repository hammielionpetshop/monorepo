import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkMutation, currentHrisSession } from '@/lib/auth';
import { actorForSession } from '@/lib/authz';
import type { ServiceResult } from '@/modules/access';
import { addHelpItems, cancelHelpTask, changeHelper, createHelpTask, openCountPeriod, submitCount, submitRecount } from '@/modules/stock';

export const dynamic = 'force-dynamic';

const id = z.number().int().positive();
const bodySchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('open'), branchId: id }),
  z.object({ kind: z.literal('submit'), branchId: id, productId: id, lines: z.array(z.object({ uomId: id, qty: z.number().int().min(0) })).min(1).max(10) }),
  z.object({ kind: z.literal('recount'), branchId: id, productId: id, lines: z.array(z.object({ uomId: id, qty: z.number().int().min(0) })).min(1).max(10) }),
  // Tugas Hitung Bantuan gudang (SO-5).
  z.object({ kind: z.literal('help-create'), branchId: id, helperId: id, productIds: z.array(id).min(1).max(5000) }),
  z.object({ kind: z.literal('help-add'), taskId: id, productIds: z.array(id).min(1).max(5000) }),
  z.object({ kind: z.literal('help-cancel'), taskId: id, reason: z.string().max(500) }),
  z.object({ kind: z.literal('help-change'), taskId: id, toEmployeeId: id, reason: z.string().max(500) }),
]);

function respond<T>(result: ServiceResult<T>) {
  return result.ok ? NextResponse.json({ ok: true, ...result.data }) : NextResponse.json({ error: result.error }, { status: result.status });
}

// SO Bulanan (spec Penjaga Produk SO-2): kantor membuka periode, penjaga mengirim hitungan buta. Hak di layanan.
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
    case 'open': return respond(await openCountPeriod(actor, { branchId: body.branchId }));
    case 'submit': return respond(await submitCount(actor, { branchId: body.branchId, productId: body.productId, lines: body.lines }));
    case 'recount': return respond(await submitRecount(actor, { branchId: body.branchId, productId: body.productId, lines: body.lines }));
    case 'help-create': return respond(await createHelpTask(actor, { branchId: body.branchId, helperId: body.helperId, productIds: body.productIds }));
    case 'help-add': return respond(await addHelpItems(actor, { taskId: body.taskId, productIds: body.productIds }));
    case 'help-cancel': return respond(await cancelHelpTask(actor, { taskId: body.taskId, reason: body.reason }));
    case 'help-change': return respond(await changeHelper(actor, { taskId: body.taskId, toEmployeeId: body.toEmployeeId, reason: body.reason }));
  }
}
