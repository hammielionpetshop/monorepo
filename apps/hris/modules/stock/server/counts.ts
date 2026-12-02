import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { productGuards, stockCountPeriods, stockCounts } from '@petshop/hris-db/schema/stock';
import { db } from '@/lib/db';
import { can, recordAudit, type Actor, type ServiceResult } from '@/modules/access';
import { callBackofficeInternal } from '@/modules/accounts';
import { listPeopleForModules, todayWib } from '@/modules/employees';
import { periodStartOf } from '@/modules/payroll';
import { baseQtyOf, countDeadline, type CountLine } from '../rules/counts';

// SO Bulanan — hitung buta di HRIS (spec Penjaga Produk §3 tahap SO-2, K6). HRIS menyimpan hitungan lalu mengirimnya ke
// kasir lewat pintu internal; stok sistem dan selisih TIDAK pernah dibaca atau ditampilkan di sini.

type Fail = { ok: false; status: 400 | 403 | 404 | 409 | 502; error: string };
const fail = (status: Fail['status'], error: string): Fail => ({ ok: false, status, error });

type BranchRow = { id: number; name: string; kasirBranchId: number };

async function kasirBranch(branchId: number): Promise<BranchRow | null> {
  const rows = await db.execute<{ id: number; name: string; kasir_branch_id: number }>(sql`
    select id, name, kasir_branch_id from hris.branches where id = ${branchId} and active and kasir_branch_id is not null`);
  return rows[0] ? { id: Number(rows[0].id), name: rows[0].name, kasirBranchId: Number(rows[0].kasir_branch_id) } : null;
}

async function periodRow(branchId: number, periodStart: string) {
  const [row] = await db.select().from(stockCountPeriods).where(and(eq(stockCountPeriods.branchId, branchId), eq(stockCountPeriods.periodStart, periodStart)));
  return row ?? null;
}

export const currentCountPeriod = (today = todayWib()) => periodStartOf(today);

/** Kantor membuka SO Bulanan cabang untuk periode berjalan (dokumen SOB di kasir). Idempoten. */
export async function openCountPeriod(actor: Actor | null, input: { branchId: number }): Promise<ServiceResult<{ soNumber: string }>> {
  if (!actor || !(can(actor, 'product_guard.manage', { branchId: input.branchId }) || can(actor, 'product_guard.split'))) {
    return fail(403, 'Anda tidak berhak membuka SO Bulanan.');
  }
  const branch = await kasirBranch(input.branchId);
  if (!branch) return fail(404, 'Cabang tidak ditemukan atau tidak punya kasir.');
  const periodStart = currentCountPeriod();
  const existing = await periodRow(branch.id, periodStart);
  if (existing) return { ok: true, data: { soNumber: existing.soNumber } };
  const called = await callBackofficeInternal<{ soId: number; soNumber: string }>(
    '/api/internal/hris/so-monthly/open', { branchId: branch.kasirBranchId, periodStart }, `so-open-${branch.id}-${periodStart}`,
  );
  if (!called.ok) return fail(502, called.error);
  await db.transaction(async (tx) => {
    const [row] = await tx.insert(stockCountPeriods).values({
      branchId: branch.id, periodStart, kasirSoId: called.data.soId, soNumber: called.data.soNumber, openedByAccountId: actor.accountId,
    }).onConflictDoNothing().returning({ id: stockCountPeriods.id });
    if (row) {
      await recordAudit(tx, { actorAccountId: actor.accountId, entity: 'stock_count_period', entityId: row.id, action: 'OPEN', after: { branchId: branch.id, periodStart, soNumber: called.data.soNumber } });
    }
  });
  return { ok: true, data: { soNumber: called.data.soNumber } };
}

export type CountUnit = { uomId: number; name: string; ratio: number };
export type CountProduct = {
  productId: number; sku: string | null; name: string; category: string | null; units: CountUnit[];
  status: 'NONE' | 'SENDING' | 'SENT' | 'FAILED'; error: string | null;
  /** Isian yang sudah dikirim (angka hitungan orang itu sendiri, bukan stok sistem). */
  lines: CountLine[] | null;
};
export type CountBranch = { branchId: number; branch: string; open: boolean; soNumber: string | null; products: CountProduct[] };
export type CountScreen = { periodStart: string; deadline: string; branches: CountBranch[] };

async function unitsOf(productIds: number[]): Promise<Map<number, CountUnit[]>> {
  const out = new Map<number, CountUnit[]>();
  if (!productIds.length) return out;
  const rows = await db.execute<{ product_id: number; uom_id: number; uom_name: string; ratio: number }>(sql`
    select product_id, uom_id, uom_name, ratio from hris.pos_product_unit_ratios
    where product_id in (${sql.join(productIds.map((id) => sql`${id}`), sql`, `)}) order by product_id, ratio desc`);
  for (const r of rows) {
    out.set(Number(r.product_id), [...(out.get(Number(r.product_id)) ?? []), { uomId: Number(r.uom_id), name: r.uom_name, ratio: Number(r.ratio) }]);
  }
  return out;
}

/** Layar Hitung SO (karyawan, HP): barang jagaan per cabang dengan status kirimnya. Tanpa angka stok. */
export async function myCountScreen(actor: Actor | null): Promise<CountScreen | null> {
  if (!actor) return null;
  const periodStart = currentCountPeriod();
  const guards = await db.select({ branchId: productGuards.branchId, posProductId: productGuards.posProductId })
    .from(productGuards).where(and(eq(productGuards.employeeId, actor.personId), isNull(productGuards.endedAt)));
  const branchIds = [...new Set(guards.map((g) => g.branchId))];
  const branches: CountBranch[] = [];
  for (const branchId of branchIds) {
    const branch = await kasirBranch(branchId);
    if (!branch) continue;
    const period = await periodRow(branchId, periodStart);
    const ids = guards.filter((g) => g.branchId === branchId).map((g) => g.posProductId);
    const [rows, units, counts] = await Promise.all([
      db.execute<{ id: number; sku: string | null; name: string; category: string | null }>(sql`
        select p.id, p.sku, p.name, bp.category from hris.pos_products p
        left join hris.pos_branch_products bp on bp.product_id = p.id and bp.kasir_branch_id = ${branch.kasirBranchId}
        where p.id in (${sql.join(ids.map((id) => sql`${id}`), sql`, `)}) order by bp.category nulls last, p.name`),
      unitsOf(ids),
      period ? db.select().from(stockCounts).where(and(eq(stockCounts.periodId, period.id), inArray(stockCounts.posProductId, ids))) : Promise.resolve([]),
    ]);
    const countOf = new Map(counts.map((c) => [c.posProductId, c]));
    branches.push({
      branchId, branch: branch.name, open: !!period, soNumber: period?.soNumber ?? null,
      products: rows.map((r) => {
        const c = countOf.get(Number(r.id));
        return {
          productId: Number(r.id), sku: r.sku, name: r.name, category: r.category, units: units.get(Number(r.id)) ?? [],
          status: (c?.status as CountProduct['status']) ?? 'NONE', error: c?.error ?? null,
          lines: c && c.employeeId === actor.personId ? (c.lines as CountLine[]) : null,
        };
      }),
    });
  }
  return { periodStart, deadline: countDeadline(periodStart), branches };
}

/**
 * Kirim hitungan satu barang (K6): hanya penjaga aktif barang itu, periode sudah dibuka, belum terkirim. Disimpan dulu
 * (SENDING), lalu dikirim ke kasir; gagal → FAILED dan boleh dikirim ulang.
 */
export async function submitCount(actor: Actor | null, input: { branchId: number; productId: number; lines: { uomId: number; qty: number }[] }): Promise<ServiceResult<{ message: string }>> {
  if (!actor) return fail(403, 'Anda tidak berhak.');
  const branch = await kasirBranch(input.branchId);
  if (!branch) return fail(404, 'Cabang tidak ditemukan.');
  const periodStart = currentCountPeriod();
  const period = await periodRow(branch.id, periodStart);
  if (!period) return fail(409, 'SO Bulanan periode ini belum dibuka kantor.');
  const [guard] = await db.select({ id: productGuards.id }).from(productGuards)
    .where(and(eq(productGuards.branchId, branch.id), eq(productGuards.posProductId, input.productId), eq(productGuards.employeeId, actor.personId), isNull(productGuards.endedAt)));
  if (!guard) return fail(403, 'Anda bukan penjaga barang ini.');
  const units = (await unitsOf([input.productId])).get(input.productId) ?? [];
  const computed = baseQtyOf(input.lines, units);
  if (!computed.ok) return fail(400, computed.error);

  const [existing] = await db.select().from(stockCounts).where(and(eq(stockCounts.periodId, period.id), eq(stockCounts.posProductId, input.productId)));
  if (existing?.status === 'SENT') return fail(409, 'Barang ini sudah terkirim. Hitung ulang hanya bila kantor memintanya.');
  if (existing?.status === 'SENDING') return fail(409, 'Hitungan barang ini sedang dikirim. Tunggu sebentar lalu buka lagi.');
  const values = { employeeId: actor.personId, lines: computed.lines, qtyBase: computed.qtyBase, status: 'SENDING', error: null };
  const countId = existing
    ? (await db.update(stockCounts).set(values).where(eq(stockCounts.id, existing.id)).returning({ id: stockCounts.id }))[0].id
    : (await db.insert(stockCounts).values({ periodId: period.id, posProductId: input.productId, ...values }).returning({ id: stockCounts.id }))[0].id;

  const people = await listPeopleForModules();
  const name = people.find((p) => p.id === actor.personId)?.name ?? `Karyawan #${actor.personId}`;
  const called = await callBackofficeInternal<{ itemId: number }>('/api/internal/hris/so-monthly/count', {
    branchId: branch.kasirBranchId, periodStart, productId: input.productId, physicalBaseQty: computed.qtyBase, employeeId: actor.personId, employeeName: name,
  }, `so-count-${countId}-${computed.qtyBase}`);
  if (!called.ok) {
    await db.update(stockCounts).set({ status: 'FAILED', error: called.error.slice(0, 500) }).where(eq(stockCounts.id, countId));
    return fail(502, `Hitungan tersimpan tetapi gagal dikirim ke kasir: ${called.error} Tekan Kirim lagi.`);
  }
  await db.transaction(async (tx) => {
    await tx.update(stockCounts).set({ status: 'SENT', error: null, kasirItemId: called.data.itemId, sentAt: new Date() }).where(eq(stockCounts.id, countId));
    await recordAudit(tx, { actorAccountId: actor.accountId, entity: 'stock_count', entityId: countId, action: 'SENT', after: { productId: input.productId, qtyBase: computed.qtyBase } });
  });
  return { ok: true, data: { message: 'Hitungan terkirim.' } };
}

export type CountProgress = { open: boolean; soNumber: string | null; periodStart: string; byKeeper: Map<number, { sent: number; failed: number }> };

/** Kemajuan SO Bulanan cabang untuk layar kantor Penjaga Produk: jumlah barang terkirim per penjaga. */
export async function countProgress(branchId: number): Promise<CountProgress> {
  const periodStart = currentCountPeriod();
  const period = await periodRow(branchId, periodStart);
  const byKeeper = new Map<number, { sent: number; failed: number }>();
  if (period) {
    const rows = await db.select({ employeeId: stockCounts.employeeId, status: stockCounts.status }).from(stockCounts).where(eq(stockCounts.periodId, period.id));
    for (const r of rows) {
      const cur = byKeeper.get(r.employeeId) ?? { sent: 0, failed: 0 };
      if (r.status === 'SENT') cur.sent += 1;
      if (r.status === 'FAILED') cur.failed += 1;
      byKeeper.set(r.employeeId, cur);
    }
  }
  return { open: !!period, soNumber: period?.soNumber ?? null, periodStart, byKeeper };
}
