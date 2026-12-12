import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkMutation, currentHrisSession } from '@/lib/auth';
import { type ServiceResult } from '@/modules/access';
import { actorForSession } from '@/lib/authz';
import { checkLocation, checkLocationAtBranch, earlyLeaveCheck, findBranch, reportWrongScan, scanQr, startBreak } from '@/modules/attendance';
import { earlyLeaveEstimate, rupiah } from '@/modules/payroll';

export const dynamic = 'force-dynamic';

const code = z.string().min(1).max(200);
const kind = z.enum(['IN', 'RETURN', 'OUT']);
/** Karyawan menyatakan tetap masuk di hari liburnya (owner 12 Des 2026); alasan dikirim saat foto. */
const dayOffWork = z.boolean().optional();
const point = { latitude: z.number().nullable(), longitude: z.number().nullable(), accuracy: z.number().nullable() };

const bodySchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('scan'), code, kind, dayOffWork }),
  z.object({ action: z.literal('wrong_scan'), code }),
  z.object({ action: z.literal('locate'), code, kind, assist: z.boolean(), shiftId: z.number().int().positive().nullable(), ...point }),
  z.object({ action: z.literal('break'), ...point }),
  // Tanpa QR: cabang dikenali dari GPS (owner 2 Des 2026).
  z.object({ action: z.literal('find'), kind, dayOffWork, ...point }),
  // Pulang sebelum shift selesai: jendela peringatan + perkiraan potongan (owner 4 Des 2026, Tahap 2).
  z.object({ action: z.literal('early_leave') }),
  z.object({ action: z.literal('locate_branch'), kind, branchId: z.number().int().positive(), assist: z.boolean(), shiftId: z.number().int().positive().nullable(), dayOffWork, ...point }),
]);

function respond<T>(result: ServiceResult<T>) {
  return result.ok ? NextResponse.json({ ok: true, ...result.data }) : NextResponse.json({ error: result.error }, { status: result.status });
}

// Langkah absen di server (spec L3b §3). Jam selalu jam server; tidak ada jam dari HP.
export async function POST(req: Request) {
  const rejected = await checkMutation(req);
  if (rejected) return NextResponse.json({ error: rejected }, { status: 403 });
  const session = await currentHrisSession();
  if (!session.ok) return NextResponse.json({ error: session.error, code: session.code }, { status: 401 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
  const actor = await actorForSession(session.accountId, session.localUserId);
  const body = parsed.data;
  switch (body.action) {
    case 'scan': return respond(await scanQr(actor, body));
    case 'wrong_scan': return respond(await reportWrongScan(actor, body.code));
    case 'locate': return respond(await checkLocation(actor, body));
    case 'break': return respond(await startBreak(actor, body));
    case 'find': return respond(await findBranch(actor, body));
    case 'locate_branch': return respond(await checkLocationAtBranch(actor, body));
    case 'early_leave': {
      const result = await earlyLeaveCheck(actor);
      if (!result.ok || !result.data.early) return respond(result);
      const early = result.data.early;
      const amount = await earlyLeaveEstimate(actor.personId, early.workDate, early.workMinutes, early.shortHours).catch(() => null);
      return respond({ ok: true, data: { early: { ...early, amountText: amount != null && amount > 0 ? rupiah(amount) : null } } });
    }
  }
}
