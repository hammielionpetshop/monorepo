import { NextResponse } from 'next/server';
import { checkMutation, currentHrisSession } from '@/lib/auth';
import { actorForSession } from '@/lib/authz';
import { REQUEST_HANDLERS } from '@/lib/request-handlers';
import { submitAttendance } from '@/modules/attendance';
import { submitRequest } from '@/modules/requests';

export const dynamic = 'force-dynamic';

// Kirim absen beserta foto (KEH-L07 langkah 4). Jam = jam server saat permintaan ini diterima.
export async function POST(req: Request) {
  const rejected = await checkMutation(req);
  if (rejected) return NextResponse.json({ error: rejected }, { status: 403 });
  const session = await currentHrisSession();
  if (!session.ok) return NextResponse.json({ error: session.error, code: session.code }, { status: 401 });
  const form = await req.formData().catch(() => null);
  const attemptId = Number(form?.get('attemptId'));
  const kind = form?.get('kind');
  const photo = form?.get('photo');
  if (!Number.isInteger(attemptId) || attemptId <= 0 || (kind !== 'IN' && kind !== 'RETURN' && kind !== 'OUT')) {
    return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
  }
  const actor = await actorForSession(session.accountId, session.localUserId);
  // Tukar shift (owner 4 Des 2026): shift lain di cabang asal + alasan wajib.
  const swapRaw = form?.get('swapShiftId');
  const swapShiftId = typeof swapRaw === 'string' && /^\d+$/.test(swapRaw) ? Number(swapRaw) : null;
  const swapReason = form?.get('swapReason');
  // Pulang cepat (owner 4 Des 2026, Tahap 2): alasan wajib; sesudah Pulang tercatat langsung jadi penjelasan untuk HR.
  const earlyReason = form?.get('earlyReason');
  const dayOffReason = form?.get('dayOffReason');
  const result = await submitAttendance(actor, {
    attemptId, kind, photo: photo instanceof File ? photo : null, swapShiftId, swapReason: typeof swapReason === 'string' ? swapReason : null,
    earlyReason: typeof earlyReason === 'string' ? earlyReason : null,
    dayOffReason: typeof dayOffReason === 'string' ? dayOffReason : null,
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  const { earlyLeave, ...data } = result.data;
  if (!earlyLeave) return NextResponse.json({ ok: true, ...data });
  const filed = await submitRequest(actor, 'clarification', REQUEST_HANDLERS.clarification, {
    fields: { earlyLeaveToday: true, workDate: earlyLeave.workDate, cause: 'REASON', reason: earlyLeave.reason }, attachmentIds: [],
  }).catch((error: unknown) => {
    console.error('earlyLeave clarification', error);
    return null;
  });
  const note = filed?.ok
    ? 'Alasan pulang cepat Anda terkirim ke HR. Bila disetujui, upah hari ini dihitung penuh.'
    : `Alasan pulang cepat belum tersimpan${filed && !filed.ok ? ` (${filed.error})` : ''}. Jelaskan besok di menu Perlu Dijelaskan.`;
  return NextResponse.json({ ok: true, ...data, ...(filed?.ok ? { message: `${data.message} ${note}` } : { warning: data.warning ? `${data.warning} ${note}` : note }) });
}
