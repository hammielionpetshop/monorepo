import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkMutation, currentHrisSession } from '@/lib/auth';
import { actorForSession } from '@/lib/authz';
import type { ServiceResult } from '@/modules/access';
import { DECISIONS, cancelRackReport, cancelReport, decideReport, changeDue, changeRack, createRack, stopRack, changePic, createOnceTask, createTask, newTaskVersion, reviewFinal, saveTitle, setInReport, setTitleActive, stopTask } from '@/modules/tasks';

export const dynamic = 'force-dynamic';

const id = z.number().int().positive();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const bodySchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('cancel'), reportId: id }),
  z.object({ kind: z.literal('title.save'), id: id.nullable(), name: z.string().max(500), photoNeed: z.string(), howTo: z.string().max(2000).nullable() }),
  z.object({ kind: z.literal('title.active'), id, active: z.boolean() }),
  z.object({
    kind: z.literal('task.create'), titleId: id, taskKind: z.string(), mode: z.string(), photoNeed: z.string(), startsOn: date, inReport: z.boolean(),
    targets: z.array(z.object({ branchId: id, positionId: id })).max(200),
    pics: z.array(z.object({ branchId: id, employeeId: id })).max(100),
  }),
  z.object({ kind: z.literal('task.stop'), id, from: date, reason: z.string().max(1000) }),
  z.object({ kind: z.literal('task.version'), id, titleId: id, photoNeed: z.string(), effectiveFrom: date }),
  z.object({ kind: z.literal('task.in_report'), id, value: z.boolean() }),
  z.object({ kind: z.literal('task.pic'), id, branchId: id, employeeId: id, from: date }),
  z.object({
    kind: z.literal('task.create_once'), titleId: id, mode: z.string(), photoNeed: z.string(), startsOn: date, dueDate: date,
    targets: z.array(z.object({ branchId: id, positionId: id })).max(200),
    people: z.array(id).max(200),
    pics: z.array(z.object({ branchId: id, employeeId: id })).max(100),
  }),
  z.object({ kind: z.literal('task.due'), id, dueDate: date, reason: z.string().max(1000) }),
  z.object({ kind: z.literal('rack.cancel'), reportId: id }),
  z.object({
    kind: z.literal('rack.create'), branchId: id, name: z.string().max(500), schedule: z.string(), perWeek: z.number().int().nullable(),
    picEmployeeId: id.nullable(), effectiveFrom: date,
  }),
  z.object({
    kind: z.literal('rack.change'), id, schedule: z.string(), perWeek: z.number().int().nullable(), picEmployeeId: id.nullable(), effectiveFrom: date,
    reason: z.string().max(1000),
  }),
  z.object({ kind: z.literal('rack.stop'), id, from: date, reason: z.string().max(1000) }),
  z.object({ kind: z.literal('report.decide'), reportKind: z.enum(['TASK', 'RACK']), reportId: id, decision: z.enum(DECISIONS), reason: z.string().max(2000).nullable(), correction: z.boolean().optional() }),
  z.object({ kind: z.literal('final.review'), reportId: id, decision: z.enum(['APPROVED', 'REVISION']), note: z.string().max(2000).nullable() }),
]);

function respond<T>(result: ServiceResult<T>) {
  return result.ok ? NextResponse.json({ ok: true, ...result.data }) : NextResponse.json({ error: result.error }, { status: result.status });
}

// Tugas (spec F4-1 §5): Master Judul, buat/hentikan/versi/masuk rapor/PIC, batalkan laporan sendiri. Hak diperiksa di layanan.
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
    case 'cancel': return respond(await cancelReport(actor, body.reportId));
    case 'title.save': return respond(await saveTitle(actor, body.id, { name: body.name, photoNeed: body.photoNeed, howTo: body.howTo }));
    case 'title.active': return respond(await setTitleActive(actor, body.id, body.active));
    case 'task.create': return respond(await createTask(actor, {
      titleId: body.titleId, kind: body.taskKind, mode: body.mode, photoNeed: body.photoNeed, startsOn: body.startsOn, inReport: body.inReport,
      targets: body.targets, pics: body.pics,
    }));
    case 'task.stop': return respond(await stopTask(actor, body.id, body.from, body.reason));
    case 'task.version': return respond(await newTaskVersion(actor, body.id, { titleId: body.titleId, photoNeed: body.photoNeed, effectiveFrom: body.effectiveFrom }));
    case 'task.in_report': return respond(await setInReport(actor, body.id, body.value));
    case 'task.pic': return respond(await changePic(actor, body.id, body.branchId, body.employeeId, body.from));
    case 'task.create_once': return respond(await createOnceTask(actor, {
      titleId: body.titleId, mode: body.mode, photoNeed: body.photoNeed, startsOn: body.startsOn, dueDate: body.dueDate,
      targets: body.targets, people: body.people, pics: body.pics,
    }));
    case 'task.due': return respond(await changeDue(actor, body.id, body.dueDate, body.reason));
    case 'rack.cancel': return respond(await cancelRackReport(actor, body.reportId));
    case 'rack.create': return respond(await createRack(actor, body.branchId, {
      name: body.name, schedule: body.schedule, perWeek: body.perWeek, picEmployeeId: body.picEmployeeId, effectiveFrom: body.effectiveFrom,
    }));
    case 'rack.change': return respond(await changeRack(actor, body.id, {
      name: '', schedule: body.schedule, perWeek: body.perWeek, picEmployeeId: body.picEmployeeId, effectiveFrom: body.effectiveFrom, reason: body.reason,
    }));
    case 'rack.stop': return respond(await stopRack(actor, body.id, body.from, body.reason));
    case 'final.review': return respond(await reviewFinal(actor, body.reportId, body.decision, body.note));
    case 'report.decide': return respond(await decideReport(actor, { reportKind: body.reportKind, reportId: body.reportId, decision: body.decision, reason: body.reason, correction: body.correction === true }));
  }
}
