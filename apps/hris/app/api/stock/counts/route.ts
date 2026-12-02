import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkMutation, currentHrisSession } from '@/lib/auth';
import { actorForSession } from '@/lib/authz';
import type { ServiceResult } from '@/modules/access';
import { openCountPeriod, submitCount, submitRecount } from '@/modules/stock';

export const dynamic = 'force-dynamic';

const id = z.number().int().positive();
const bodySchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('open'), branchId: id }),
  z.object({ kind: z.literal('submit'), branchId: id, productId: id, lines: z.array(z.object({ uomId: id, qty: z.number().int().min(0) })).min(1).max(10) }),
  z.object({ kind: z.literal('recount'), branchId: id, productId: id, lines: z.array(z.object({ uomId: id, qty: z.number().int().min(0) })).min(1).max(10) }),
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
  }
}
