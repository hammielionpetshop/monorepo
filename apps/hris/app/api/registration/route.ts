import { NextResponse } from 'next/server';
import { checkMutation, deviceLabel } from '@/lib/auth';
import { submitHireRegistration, submitRegistration } from '@/modules/employees';
import { closeHireLink, hireLinkApplicant } from '@/modules/recruitment';

export const dynamic = 'force-dynamic';

/** Kunci batas percobaan: alamat jaringan + perangkat (satu WiFi toko dipakai banyak orang, jadi perangkat ikut dihitung). */
function clientKey(req: Request): string {
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0]?.trim() || 'tanpa-alamat';
  return `${ip}|${deviceLabel(req)}`;
}

// Pendaftaran lewat link (tanpa sesi; multipart: `code`, `data` JSON, `password`, `photo`). Keputusan owner 2026-12-02.
// Pelamar Diterima memakai `hire` (link pribadi, owner 2026-12-07) sebagai ganti `code`; foto boleh kosong = foto lamaran.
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
  const hire = form?.get('hire');
  if (hire != null) {
    const applicant = await hireLinkApplicant(hire);
    if (!applicant) {
      return NextResponse.json({ error: 'Link data karyawan tidak berlaku lagi. Minta link baru ke Owner/GM.' }, { status: 404 });
    }
    const sent = await submitHireRegistration({
      applicant, data, password: form?.get('password'),
      photo: photo instanceof File && photo.size > 0 ? photo : null, clientKey: clientKey(req),
    });
    if (!sent.ok) return NextResponse.json({ error: sent.error }, { status: sent.status });
    await closeHireLink(applicant.jobApplicationId);
    return NextResponse.json(sent.data);
  }
  const result = await submitRegistration({
    code: form?.get('code'), data, password: form?.get('password'),
    photo: photo instanceof File && photo.size > 0 ? photo : null, clientKey: clientKey(req),
  });
  return result.ok ? NextResponse.json(result.data) : NextResponse.json({ error: result.error }, { status: result.status });
}
