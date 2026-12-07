import { NextResponse } from 'next/server';
import { checkMutation } from '@/lib/auth';
import { submitApplication } from '@/modules/recruitment';
import { clientKey } from './client-key';

export const dynamic = 'force-dynamic';

// Kirim lamaran kerja (tanpa sesi; multipart: `data` JSON, `photo`). Permintaan owner 2026-12-07.
export async function POST(req: Request) {
  const rejected = await checkMutation(req);
  if (rejected) return NextResponse.json({ error: rejected }, { status: 403 });
  const form = await req.formData().catch(() => null);
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(String(form?.get('data') ?? '{}'));
  } catch {
    data = {};
  }
  const photo = form?.get('photo');
  const result = await submitApplication({
    data, photo: photo instanceof File && photo.size > 0 ? photo : null, clientKey: clientKey(req),
  });
  return result.ok ? NextResponse.json(result.data) : NextResponse.json({ error: result.error }, { status: result.status });
}
