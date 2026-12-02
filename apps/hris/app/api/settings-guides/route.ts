import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkMutation, currentHrisSession } from '@/lib/auth';
import { guideSeen, markGuideSeen } from '@/modules/guides';

export const dynamic = 'force-dynamic';

// Buku Panduan Pengaturan: pop-up "pertama kali buka" per akun per halaman (owner 3 Des 2026).
export async function GET(req: Request) {
  const session = await currentHrisSession();
  if (!session.ok) return NextResponse.json({ error: session.error, code: session.code }, { status: 401 });
  const key = new URL(req.url).searchParams.get('key') ?? '';
  return NextResponse.json({ seen: await guideSeen(session.accountId, key) });
}

const bodySchema = z.object({ key: z.string().min(1).max(120) });

export async function POST(req: Request) {
  const rejected = await checkMutation(req);
  if (rejected) return NextResponse.json({ error: rejected }, { status: 403 });
  const session = await currentHrisSession();
  if (!session.ok) return NextResponse.json({ error: session.error, code: session.code }, { status: 401 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
  return (await markGuideSeen(session.accountId, parsed.data.key))
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: 'Panduan tidak dikenal.' }, { status: 404 });
}
