import { NextResponse } from 'next/server';
import { checkMutation, deviceLabel } from '@/lib/auth';
import { submitRegistration } from '@/modules/employees';

export const dynamic = 'force-dynamic';

/** Kunci batas percobaan: alamat jaringan + perangkat (satu WiFi toko dipakai banyak orang, jadi perangkat ikut dihitung). */
function clientKey(req: Request): string {
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0]?.trim() || 'tanpa-alamat';
  return `${ip}|${deviceLabel(req)}`;
}

// Pendaftaran lewat link (tanpa sesi; multipart: `code`, `data` JSON, `password`, `photo`). Keputusan owner 2026-12-02.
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
  const result = await submitRegistration({
    code: form?.get('code'), data, password: form?.get('password'),
    photo: photo instanceof File && photo.size > 0 ? photo : null, clientKey: clientKey(req),
  });
  return result.ok ? NextResponse.json(result.data) : NextResponse.json({ error: result.error }, { status: result.status });
}
