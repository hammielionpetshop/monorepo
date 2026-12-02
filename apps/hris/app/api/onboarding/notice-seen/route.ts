import { NextResponse } from 'next/server';
import { checkMutation } from '@/lib/auth';
import { sessionAccountId } from '@/lib/onboarding-session';
import { markEmailNoticeSeen } from '@/modules/employees';

export const dynamic = 'force-dynamic';

// Pop-up "Email login Anda sekarang …" sudah dibaca (sesudah disetujui).
export async function POST(req: Request) {
  const rejected = await checkMutation(req);
  if (rejected) return NextResponse.json({ error: rejected }, { status: 403 });
  const accountId = await sessionAccountId();
  if (!accountId) return NextResponse.json({ error: 'Sesi tidak valid, silakan login kembali.' }, { status: 401 });
  await markEmailNoticeSeen(accountId);
  return NextResponse.json({ ok: true });
}
