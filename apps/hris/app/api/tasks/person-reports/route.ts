import { NextResponse } from 'next/server';
import { currentHrisSession } from '@/lib/auth';
import { actorForSession } from '@/lib/authz';
import { personReports } from '@/modules/tasks';

export const dynamic = 'force-dynamic';

// Laporan satu orang untuk satu tugas dalam satu periode (Kemajuan Tim, spec F4-1 §5).
export async function GET(req: Request) {
  const session = await currentHrisSession();
  if (!session.ok) return NextResponse.json({ error: session.error }, { status: 401 });
  const url = new URL(req.url);
  const taskId = Number(url.searchParams.get('taskId'));
  const employeeId = Number(url.searchParams.get('employeeId'));
  const period = url.searchParams.get('period') ?? '';
  if (!Number.isInteger(taskId) || !Number.isInteger(employeeId) || !/^\d{4}-\d{2}-\d{2}$/.test(period)) {
    return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
  }
  const actor = await actorForSession(session.accountId, session.localUserId);
  const result = await personReports(actor, taskId, employeeId, period);
  return result.ok ? NextResponse.json(result.data) : NextResponse.json({ error: result.error }, { status: result.status });
}
