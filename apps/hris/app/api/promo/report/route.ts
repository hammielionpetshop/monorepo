import { NextResponse } from 'next/server';
import { checkMutation, currentHrisSession } from '@/lib/auth';
import { actorForSession } from '@/lib/authz';
import { submitPromoReport } from '@/modules/promo';

export const dynamic = 'force-dynamic';

// Lapor Penjualan Promo (spec F4-5 §5, KIN-L16): isian + foto struk pilihan.
export async function POST(req: Request) {
  const rejected = await checkMutation(req);
  if (rejected) return NextResponse.json({ error: rejected }, { status: 403 });
  const session = await currentHrisSession();
  if (!session.ok) return NextResponse.json({ error: session.error, code: session.code }, { status: 401 });
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
  const promoProductId = Number(form.get('promoProductId'));
  const qty = Number(form.get('qty'));
  const receiptOn = String(form.get('receiptOn') ?? '');
  const receiptNo = String(form.get('receiptNo') ?? '');
  if (!Number.isInteger(promoProductId) || promoProductId <= 0 || !Number.isFinite(qty)) return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
  const photo = form.get('photo');
  const actor = await actorForSession(session.accountId, session.localUserId);
  const result = await submitPromoReport(actor, { receiptOn, promoProductId, receiptNo, qty, photo: photo instanceof File ? photo : null });
  return result.ok ? NextResponse.json({ ok: true, ...result.data }) : NextResponse.json({ error: result.error }, { status: result.status });
}
