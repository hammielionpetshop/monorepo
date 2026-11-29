import { NextResponse } from 'next/server';
import { currentHrisSession } from '@/lib/auth';
import { actorForSession } from '@/lib/authz';
import { rackPeriodReports } from '@/modules/tasks';

export const dynamic = 'force-dynamic';

// Laporan satu rak (opsional satu orang) dalam satu periode (Kerapian Display, spec F4-2 §5).
export async function GET(req: Request) {
  const session = await currentHrisSession();
  if (!session.ok) return NextResponse.json({ error: session.error }, { status: 401 });
  const url = new URL(req.url);
  const rackId = Number(url.searchParams.get('rackId'));
  const rawEmployee = url.searchParams.get('employeeId');
  const employeeId = rawEmployee ? Number(rawEmployee) : null;
  const period = url.searchParams.get('period') ?? '';
  if (!Number.isInteger(rackId) || (employeeId != null && !Number.isInteger(employeeId)) || !/^\d{4}-\d{2}-\d{2}$/.test(period)) {
    return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
  }
  const actor = await actorForSession(session.accountId, session.localUserId);
  const result = await rackPeriodReports(actor, rackId, employeeId, period);
  return result.ok ? NextResponse.json(result.data) : NextResponse.json({ error: result.error }, { status: result.status });
}
