import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkMutation, currentHrisSession } from '@/lib/auth';
import { actorForSession } from '@/lib/authz';
import type { ServiceResult } from '@/modules/access';
import { CORRECTION_CAUSES, confirmPromo, finalizeReports, saveCorrection, saveCriteria, saveRule, saveTarget, stopCriteria, stopRule } from '@/modules/performance';

export const dynamic = 'force-dynamic';

const id = z.number().int().positive();
const period = z.string().regex(/^\d{4}-\d{2}-26$/);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const bodySchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('criteria.save'), positionId: id, branchId: id.nullable(), fromPeriod: period, reason: z.string().max(1000).nullable(),
    items: z.array(z.object({ measureCode: z.string().max(40), weight: z.number().int() })).max(20),
  }),
  z.object({ kind: z.literal('criteria.stop'), id, fromPeriod: period, reason: z.string().max(1000) }),
  z.object({ kind: z.literal('target.save'), branchId: id, periodStart: period, amount: z.number().int(), reason: z.string().max(1000).nullable() }),
  z.object({ kind: z.literal('promo.confirm'), periodStart: period, branchIds: z.array(id).min(1).max(200) }),
  z.object({ kind: z.literal('report.finalize'), periodStart: period, employeeIds: z.array(id).min(1).max(1000), mode: z.enum(['ONE', 'READY']) }),
  z.object({
    kind: z.literal('bonus_rule.save'), ruleId: id.nullable(), name: z.string().max(200), metricCode: z.string().max(40), comparator: z.string().max(10),
    threshold: z.number(), span: z.string().max(10), streakPeriods: z.number().int().nullable(), amount: z.number().int(), fund: z.string().max(20),
    positionIds: z.array(id).max(100), branchId: id.nullable(), fromDate: date, reason: z.string().max(1000),
  }),
  z.object({ kind: z.literal('bonus_rule.stop'), id, fromDate: date, reason: z.string().max(1000) }),
  z.object({ kind: z.literal('correction.save'), employeeId: id, periodStart: period, cause: z.enum(CORRECTION_CAUSES), reason: z.string().max(1000) }),
]);

function respond<T>(result: ServiceResult<T>) {
  return result.ok ? NextResponse.json({ ok: true, ...result.data }) : NextResponse.json({ error: result.error }, { status: result.status });
}

// Kinerja › Rapor (spec F4-3 §5–§7, F4-4 §5): kriteria, nonaktif, target omzet, Tetapkan, Catatan Koreksi, aturan Bonus Terukur. Hak diperiksa di layanan.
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
    case 'criteria.save': return respond(await saveCriteria(actor, {
      positionId: body.positionId, branchId: body.branchId, fromPeriod: body.fromPeriod, items: body.items, reason: body.reason,
    }));
    case 'criteria.stop': return respond(await stopCriteria(actor, body.id, body.fromPeriod, body.reason));
    case 'target.save': return respond(await saveTarget(actor, { branchId: body.branchId, periodStart: body.periodStart, amount: body.amount, reason: body.reason }));
    case 'promo.confirm': return respond(await confirmPromo(actor, { periodStart: body.periodStart, branchIds: body.branchIds }));
    case 'report.finalize': return respond(await finalizeReports(actor, { periodStart: body.periodStart, employeeIds: body.employeeIds, mode: body.mode }));
    case 'bonus_rule.save': {
      const { kind: _kind, ...input } = body;
      void _kind;
      return respond(await saveRule(actor, input));
    }
    case 'bonus_rule.stop': return respond(await stopRule(actor, body.id, body.fromDate, body.reason));
    case 'correction.save': return respond(await saveCorrection(actor, { employeeId: body.employeeId, periodStart: body.periodStart, cause: body.cause, reason: body.reason }));
  }
}
