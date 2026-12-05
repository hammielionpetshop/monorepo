import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkMutation, currentHrisSession } from '@/lib/auth';
import { actorForSession } from '@/lib/authz';
import type { ServiceResult } from '@/modules/access';
import { autoSplit, moveProducts, setGuardMode, settleBranchNow } from '@/modules/stock';

export const dynamic = 'force-dynamic';

const id = z.number().int().positive();
const reason = z.string().max(500);
const bodySchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('split'), branchId: id, reason, confirm: z.boolean() }),
  z.object({ kind: z.literal('move'), branchId: id, productIds: z.array(id).min(1).max(5000), toEmployeeId: id, reason }),
  z.object({ kind: z.literal('mode'), branchId: id, mode: z.enum(['ALL_STAFF', 'SINGLE']), employeeId: id.nullable(), reason }),
  z.object({ kind: z.literal('settle'), branchId: id, joinersNow: z.boolean() }),
]);

function respond<T>(result: ServiceResult<T>) {
  return result.ok ? NextResponse.json({ ok: true, ...result.data }) : NextResponse.json({ error: result.error }, { status: result.status });
}

// Penjaga Produk (spec Penjaga Produk §5.4): bagi otomatis, pindah manual, mode cabang, bagikan sekarang. Hak di layanan.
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
    case 'split': return respond(await autoSplit(actor, { branchId: body.branchId, reason: body.reason, confirm: body.confirm }));
    case 'move': return respond(await moveProducts(actor, { branchId: body.branchId, productIds: body.productIds, toEmployeeId: body.toEmployeeId, reason: body.reason }));
    case 'mode': return respond(await setGuardMode(actor, { branchId: body.branchId, mode: body.mode, employeeId: body.employeeId, reason: body.reason }));
    case 'settle': return respond(await settleBranchNow(actor, { branchId: body.branchId, joinersNow: body.joinersNow }));
  }
}
