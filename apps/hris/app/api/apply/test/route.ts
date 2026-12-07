import { NextResponse } from 'next/server';
import { checkMutation } from '@/lib/auth';
import { nextTestStep, saveTestAnswers, startTestSection } from '@/modules/recruitment';

export const dynamic = 'force-dynamic';

// Tes kecepatan matematika pelamar (tanpa sesi; kunci tes dari lamaran atau Cek status). Owner 2026-12-07.
// action: next (bagian berikutnya), start (mulai/lanjutkan bagian), save (simpan berkala), finish (bagian selesai).
export async function POST(req: Request) {
  const rejected = await checkMutation(req);
  if (rejected) return NextResponse.json({ error: rejected }, { status: 403 });
  const body = (await req.json().catch(() => null)) as { action?: unknown; token?: unknown; section?: unknown; answers?: unknown } | null;
  const action = body?.action;
  const result = action === 'next'
    ? await nextTestStep({ token: body?.token })
    : action === 'start'
      ? await startTestSection({ token: body?.token, section: body?.section })
      : action === 'save' || action === 'finish'
        ? await saveTestAnswers({ token: body?.token, section: body?.section, answers: body?.answers, finish: action === 'finish' })
        : { ok: false as const, status: 400 as const, error: 'Permintaan tidak valid.' };
  return result.ok ? NextResponse.json(result.data) : NextResponse.json({ error: result.error }, { status: result.status });
}
