import { NextResponse } from 'next/server';
import { checkMutation } from '@/lib/auth';
import { finishTestSection, startTestSection } from '@/modules/recruitment';

export const dynamic = 'force-dynamic';

// Tes kecepatan matematika pelamar (tanpa sesi; kunci tes dari lamaran yang baru terkirim). Owner 2026-12-07.
export async function POST(req: Request) {
  const rejected = await checkMutation(req);
  if (rejected) return NextResponse.json({ error: rejected }, { status: 403 });
  const body = (await req.json().catch(() => null)) as { action?: unknown; token?: unknown; section?: unknown; answers?: unknown } | null;
  const result = body?.action === 'start'
    ? await startTestSection({ token: body.token, section: body.section })
    : body?.action === 'finish'
      ? await finishTestSection({ token: body.token, section: body.section, answers: body.answers })
      : { ok: false as const, status: 400 as const, error: 'Permintaan tidak valid.' };
  return result.ok ? NextResponse.json(result.data) : NextResponse.json({ error: result.error }, { status: result.status });
}
