import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkMutation, currentHrisSession } from '@/lib/auth';
import { actorForSession } from '@/lib/authz';
import { openAttendanceLock } from '@/modules/attendance';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  employeeId: z.number().int().positive(), lockId: z.number().int().positive(), note: z.string().max(500),
});

// Buka kunci absen 7 hari tidak masuk dari Data Karyawan (owner 12 Des 2026): Pemilik & GM, catatan wajib.
export async function POST(req: Request) {
  const rejected = await checkMutation(req);
  if (rejected) return NextResponse.json({ error: rejected }, { status: 403 });
  const session = await currentHrisSession();
  if (!session.ok) return NextResponse.json({ error: session.error, code: session.code }, { status: 401 });
  const actor = await actorForSession(session.accountId, session.localUserId);
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
  const result = await openAttendanceLock(actor, parsed.data);
  return result.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: result.error }, { status: result.status });
}
