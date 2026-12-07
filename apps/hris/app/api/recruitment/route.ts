import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkMutation, currentHrisSession } from '@/lib/auth';
import { actorForSession } from '@/lib/authz';
import { bulkUpdateApplications, createHireLink, savePosting, updateApplication } from '@/modules/recruitment';

export const dynamic = 'force-dynamic';

const schema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('hire_link'), id: z.number().int().positive() }),
  z.object({
    kind: z.literal('bulk'), ids: z.array(z.number().int().positive()).min(1).max(200), status: z.string(),
    interviewDate: z.string().max(20).optional(), interviewTime: z.string().max(10).optional(), interviewPlace: z.string().max(500).optional(),
  }),
  z.object({
    kind: z.literal('update'), id: z.number().int().positive(), status: z.string(),
    interviewDate: z.string().max(20).optional(), interviewTime: z.string().max(10).optional(), interviewPlace: z.string().max(500).optional(),
    applicantNote: z.string().max(5000).optional(), internalNote: z.string().max(5000).optional(),
  }),
  z.object({
    kind: z.literal('posting'), opensOn: z.string().max(20), closesOn: z.string().max(20), positions: z.array(z.string().max(200)).max(50),
    operatingHours: z.string().max(500), trainingMonths: z.number(), trainingWages: z.array(z.union([z.string().max(20), z.number()])).max(50),
    trainingBonus: z.union([z.string().max(20), z.number()]), notes: z.string().max(5000), genderPreference: z.string().max(10).optional(),
  }),
]);

/** Alamat HRIS dari permintaan, supaya link di staging dan produksi benar sendiri. */
function origin(req: Request): string {
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  const proto = req.headers.get('x-forwarded-proto') ?? 'https';
  return `${proto}://${host}`;
}

// Pelamar Kerja (Owner/GM): ubah status/jadwal interview/catatan (satu atau beberapa sekaligus), simpan Pengaturan Lowongan, atau buat link data karyawan.
export async function POST(req: Request) {
  const rejected = await checkMutation(req);
  if (rejected) return NextResponse.json({ error: rejected }, { status: 403 });
  const session = await currentHrisSession();
  if (!session.ok) return NextResponse.json({ error: session.error, code: session.code }, { status: 401 });
  const actor = await actorForSession(session.accountId, session.localUserId);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Permintaan tidak valid.' }, { status: 400 });
  if (parsed.data.kind === 'hire_link') {
    const made = await createHireLink(actor, parsed.data.id);
    if (!made.ok) return NextResponse.json({ error: made.error }, { status: made.status });
    return NextResponse.json({ url: `${origin(req)}/register?hire=${made.data.token}`, expiresAt: made.data.expiresAt });
  }
  if (parsed.data.kind === 'bulk') {
    const done = await bulkUpdateApplications(actor, parsed.data);
    return done.ok ? NextResponse.json(done.data) : NextResponse.json({ error: done.error }, { status: done.status });
  }
  const { kind, ...body } = parsed.data;
  const result = kind === 'update'
    ? await updateApplication(actor, body as Parameters<typeof updateApplication>[1])
    : await savePosting(actor, body);
  return result.ok ? NextResponse.json(result.data) : NextResponse.json({ error: result.error }, { status: result.status });
}
