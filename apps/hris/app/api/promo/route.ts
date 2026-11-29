import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkMutation, currentHrisSession } from '@/lib/auth';
import { actorForSession } from '@/lib/authz';
import type { ServiceResult } from '@/modules/access';
import {
  DECISIONS, cancelPromoReport, decidePromoReport, hasPromoSearch, receiptChoices, reportOptions, saveProduct, saveRate, searchPosProducts,
} from '@/modules/promo';

export const dynamic = 'force-dynamic';

const id = z.number().int().positive();
const period = z.string().regex(/^\d{4}-\d{2}-26$/);
const bodySchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('product.save'), promoProductId: id.nullable(), posProductId: id.nullable(), fromPeriod: period, active: z.boolean(),
    positionIds: z.array(id).max(100), targets: z.array(z.object({ branchId: id, targetPcs: z.number().int() })).max(100), reason: z.string().max(1000),
  }),
  z.object({ kind: z.literal('rate.save'), promoProductId: id, fromPeriod: period, rateMet: z.number().int(), rateUnmet: z.number().int(), reason: z.string().max(1000) }),
  z.object({ kind: z.literal('report.cancel'), reportId: id }),
  z.object({ kind: z.literal('report.decide'), reportId: id, decision: z.enum(DECISIONS), qty: z.number().int().nullable(), reason: z.string().max(1000).nullable() }),
]);

function respond<T>(result: ServiceResult<T>) {
  return result.ok ? NextResponse.json({ ok: true, ...result.data }) : NextResponse.json({ error: result.error }, { status: result.status });
}

// Penjualan Promo (spec F4-5 §2–§6): bacaan untuk Lapor (produk, nota) dan cari produk kasir. Hak diperiksa di layanan.
export async function GET(req: Request) {
  const session = await currentHrisSession();
  if (!session.ok) return NextResponse.json({ error: session.error }, { status: 401 });
  const actor = await actorForSession(session.accountId, session.localUserId);
  const url = new URL(req.url);
  const kind = url.searchParams.get('kind');
  const date = url.searchParams.get('date') ?? '';
  if (kind === 'options') return respond(await reportOptions(actor, date));
  if (kind === 'receipts') {
    const productId = Number(url.searchParams.get('productId'));
    if (!Number.isInteger(productId) || productId <= 0) return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
    return respond(await receiptChoices(actor, date, productId));
  }
  if (kind === 'products') {
    if (!hasPromoSearch(actor)) return NextResponse.json({ error: 'Anda tidak berhak.' }, { status: 403 });
    return NextResponse.json({ products: await searchPosProducts(url.searchParams.get('q') ?? '') });
  }
  return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
}

export async function POST(req: Request) {
  const rejected = await checkMutation(req);
  if (rejected) return NextResponse.json({ error: rejected }, { status: 403 });
  const session = await currentHrisSession();
  if (!session.ok) return NextResponse.json({ error: session.error, code: session.code }, { status: 401 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
  const actor = await actorForSession(session.accountId, session.localUserId);
  const body = parsed.data;
  switch (body.kind) {
    case 'product.save': {
      const { kind: _kind, ...input } = body;
      void _kind;
      return respond(await saveProduct(actor, input));
    }
    case 'rate.save': {
      const { kind: _kind, ...input } = body;
      void _kind;
      return respond(await saveRate(actor, input));
    }
    case 'report.cancel': return respond(await cancelPromoReport(actor, body.reportId));
    case 'report.decide': return respond(await decidePromoReport(actor, { reportId: body.reportId, decision: body.decision, qty: body.qty, reason: body.reason }));
  }
}
