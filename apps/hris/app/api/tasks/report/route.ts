import { NextResponse } from 'next/server';
import { checkMutation, currentHrisSession } from '@/lib/auth';
import { actorForSession } from '@/lib/authz';
import { DHASH_PATTERN, PHOTOS_MAX, submitRackReport, submitReport, type ReportInput } from '@/modules/tasks';

export const dynamic = 'force-dynamic';

const STEPS = ['BEFORE', 'ONE', 'NONE', 'AFTER'] as const;
const STAGES = ['PROGRESS', 'FINAL'] as const;

function num(value: FormDataEntryValue | null): number | null {
  if (typeof value !== 'string' || value.trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

// Lapor Tugas (spec F4-1 §4, KIN-L21): foto kamera + cap jam ambil per foto; penjaga foto diperiksa di layanan.
export async function POST(req: Request) {
  const rejected = await checkMutation(req);
  if (rejected) return NextResponse.json({ error: rejected }, { status: 403 });
  const session = await currentHrisSession();
  if (!session.ok) return NextResponse.json({ error: session.error, code: session.code }, { status: 401 });
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
  const step = String(form.get('step') ?? '') as ReportInput['step'];
  const taskId = num(form.get('taskId'));
  const rackId = num(form.get('rackId'));
  if (!STEPS.includes(step) || (taskId == null && rackId == null)) return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
  const rawStage = form.get('stage');
  const stage = typeof rawStage === 'string' && rawStage ? rawStage as (typeof STAGES)[number] : null;
  if (stage && !STAGES.includes(stage)) return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
  const photos: ReportInput['photos'] = [];
  for (let n = 0; n <= PHOTOS_MAX; n++) {
    const file = form.get(`photo${n}`);
    if (!(file instanceof File)) break;
    const takenAt = new Date(String(form.get(`takenAt${n}`) ?? ''));
    if (Number.isNaN(takenAt.getTime())) return NextResponse.json({ error: 'Jam foto tidak terbaca. Ambil ulang.' }, { status: 400 });
    // Sidik gambar dari kamera HP (spec F4-2 §6); bentuk salah = dianggap tidak ada.
    const dhash = String(form.get(`dhash${n}`) ?? '');
    photos.push({ file, takenAt, dhash: DHASH_PATTERN.test(dhash) ? dhash : null });
  }
  const latitude = num(form.get('latitude'));
  const longitude = num(form.get('longitude'));
  const location = latitude != null && longitude != null && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
    ? { latitude, longitude, accuracy: num(form.get('accuracy')) } : null;
  const note = form.get('note');
  const actor = await actorForSession(session.accountId, session.localUserId);
  // Lapor Rak (spec F4-2 §4): selalu foto sebelum lalu sesudah, penjaga foto yang sama.
  if (rackId != null) {
    if (step !== 'BEFORE' && step !== 'AFTER') return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
    const rack = await submitRackReport(actor, { rackId, step, reportId: num(form.get('reportId')), note: typeof note === 'string' ? note : null, photos, location });
    return rack.ok ? NextResponse.json({ ok: true, ...rack.data }) : NextResponse.json({ error: rack.error }, { status: rack.status });
  }
  if (taskId == null) return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
  const result = await submitReport(actor, {
    taskId, step, reportId: num(form.get('reportId')), note: typeof note === 'string' ? note : null, photos, location, stage,
  });
  return result.ok ? NextResponse.json({ ok: true, ...result.data }) : NextResponse.json({ error: result.error }, { status: result.status });
}
