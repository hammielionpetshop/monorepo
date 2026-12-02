import { NextResponse } from 'next/server';
import { checkMutation } from '@/lib/auth';
import { onboardingAccountId } from '@/lib/onboarding-session';
import { submitOnboarding } from '@/modules/employees';

export const dynamic = 'force-dynamic';

// Kirim formulir data karyawan wajib (multipart: `data` JSON + `photo`). Hanya sesi formulir (belum bertaut HRIS).
export async function POST(req: Request) {
  const rejected = await checkMutation(req);
  if (rejected) return NextResponse.json({ error: rejected }, { status: 403 });
  const accountId = await onboardingAccountId();
  if (!accountId) return NextResponse.json({ error: 'Sesi tidak valid, silakan login kembali.' }, { status: 401 });
  const form = await req.formData().catch(() => null);
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(String(form?.get('data') ?? '{}'));
  } catch {
    data = {};
  }
  const photo = form?.get('photo');
  const result = await submitOnboarding(accountId, data, photo instanceof File && photo.size > 0 ? photo : null);
  return result.ok ? NextResponse.json(result.data) : NextResponse.json({ error: result.error }, { status: result.status });
}
