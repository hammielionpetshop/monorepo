import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { productGuards, stockCountPeriods, stockCounts, stockRecounts } from '@petshop/hris-db/schema/stock';
import { db } from '@/lib/db';
import { can, recordAudit, type Actor, type ServiceResult } from '@/modules/access';
import { callBackofficeInternal } from '@/modules/accounts';
import { listPeopleForModules, todayWib } from '@/modules/employees';
import { isSoBaseline, periodStartOf } from '@/modules/payroll';
import { baseQtyOf, countDeadline, type CountLine } from '../rules/counts';
import { counterAllowed, helperAssignments, liveTaskItems } from './help';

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
  /** Barcode barang (utama + tambahan) untuk dicari lewat ketik/alat scan/kamera. Bukan angka stok. */
  barcodes: string[];
  /** Barang Tugas Hitung Bantuan (orang ini helper-nya, SO-5). */
  help: boolean;
  status: 'NONE' | 'SENDING' | 'SENT' | 'FAILED'; error: string | null;
  /** Isian yang sudah dikirim (angka hitungan orang itu sendiri, bukan stok sistem). */
  lines: CountLine[] | null;
  /** Hitung Ulang yang diminta kantor (SO-3). WANTED = diminta, belum dikirim. Null = tidak diminta. */
  recount: { status: 'WANTED' | 'SENDING' | 'SENT' | 'FAILED'; dueOn: string | null; note: string | null; error: string | null } | null;
  /** Ada Laporan Barang Rusak menunggu keputusan untuk barang ini (SO-6): barang rusaknya ikut dihitung. Tanpa angka. */
  damagedPending: boolean;
};
export type CountBranch = {
  branchId: number; branch: string; open: boolean; soNumber: string | null; products: CountProduct[];
  /** Permintaan hitung ulang tidak bisa dibaca dari kasir (sambungan gagal) — tampilkan peringatan. */
  recountUnknown: boolean;
};
export type CountScreen = {
  periodStart: string; deadline: string; today: string;
  /** SO Dasar (keputusan owner 2026-12-07): angka disepakati jadi stok awal, tanpa potongan. */
  baseline: boolean;
  branches: CountBranch[];
};

async function barcodesOf(productIds: number[]): Promise<Map<number, string[]>> {
  const out = new Map<number, string[]>();
  if (!productIds.length) return out;
  const rows = await db.execute<{ product_id: number; barcode: string }>(sql`
    select product_id, barcode from hris.pos_product_barcodes
    where product_id in (${sql.join(productIds.map((id) => sql`${id}`), sql`, `)})`);
  for (const r of rows) out.set(Number(r.product_id), [...(out.get(Number(r.product_id)) ?? []), r.barcode.trim()]);
  return out;
}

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

type RecountWanted = Map<number, { dueOn: string | null; note: string | null }>;
type KasirProgress = { wanted: RecountWanted; damagedPending: Set<number> };

/**
 * Dari kasir (tanpa angka stok): barang yang diminta Hitung Ulang (SO-3) dan barang yang laporan barang rusaknya masih
 * menunggu (SO-6). Null bila kasir tidak bisa dihubungi.
 */
async function kasirProgress(kasirBranchId: number, periodStart: string): Promise<KasirProgress | null> {
  const called = await callBackofficeInternal<{
    open: boolean; damagedPendingProductIds?: number[];
    items?: { productId: number; recountWanted: boolean; recountDueOn: string | null; recountNote: string | null }[];
  }>('/api/internal/hris/so-monthly/progress', { branchId: kasirBranchId, periodStart }, `so-progress-${kasirBranchId}-${periodStart}-${Date.now()}`);
  if (!called.ok) return null;
  const wanted: RecountWanted = new Map();
  for (const i of called.data.items ?? []) if (i.recountWanted) wanted.set(i.productId, { dueOn: i.recountDueOn, note: i.recountNote });
  return { wanted, damagedPending: new Set(called.data.damagedPendingProductIds ?? []) };
}

/** Layar Hitung SO (karyawan, HP): barang jagaan per cabang dengan status kirimnya. Tanpa angka stok. */
export async function myCountScreen(actor: Actor | null): Promise<CountScreen | null> {
  if (!actor) return null;
  const periodStart = currentCountPeriod();
  const guards = await db.select({ branchId: productGuards.branchId, posProductId: productGuards.posProductId })
    .from(productGuards).where(and(eq(productGuards.employeeId, actor.personId), isNull(productGuards.endedAt)));
  // Barang Tugas Hitung Bantuan yang dipegang orang ini sebagai helper (SO-5).
  const helping = await helperAssignments(actor.personId);
  const branchIds = [...new Set([...guards.map((g) => g.branchId), ...helping.keys()])];
  const branches: CountBranch[] = [];
  for (const branchId of branchIds) {
    const branch = await kasirBranch(branchId);
    if (!branch) continue;
    const period = await periodRow(branchId, periodStart);
    // Barang jagaan yang sedang/sudah ditugaskan ke helper tidak dihitung penjaganya.
    const tasked = period ? await liveTaskItems(period.id) : new Map();
    const helpIds = new Set(helping.get(branchId) ?? []);
    const ids = [...new Set([...guards.filter((g) => g.branchId === branchId && !tasked.has(g.posProductId)).map((g) => g.posProductId), ...helpIds])];
    if (!ids.length) {
      branches.push({ branchId, branch: branch.name, open: !!period, soNumber: period?.soNumber ?? null, recountUnknown: false, products: [] });
      continue;
    }
    const [rows, units, counts, barcodes] = await Promise.all([
      db.execute<{ id: number; sku: string | null; name: string; category: string | null }>(sql`
        select p.id, p.sku, p.name, bp.category from hris.pos_products p
        left join hris.pos_branch_products bp on bp.product_id = p.id and bp.kasir_branch_id = ${branch.kasirBranchId}
        where p.id in (${sql.join(ids.map((id) => sql`${id}`), sql`, `)}) order by bp.category nulls last, p.name`),
      unitsOf(ids),
      period ? db.select().from(stockCounts).where(and(eq(stockCounts.periodId, period.id), inArray(stockCounts.posProductId, ids))) : Promise.resolve([]),
      barcodesOf(ids),
    ]);
    const countOf = new Map(counts.map((c) => [c.posProductId, c]));
    const sentIds = counts.filter((c) => c.status === 'SENT').map((c) => c.id);
    const recounts = sentIds.length ? await db.select().from(stockRecounts).where(inArray(stockRecounts.countId, sentIds)) : [];
    const recountOf = new Map(recounts.map((r) => [r.countId, r]));
    // Kasir ditanya selama SO dibuka: permintaan hitung ulang + tanda laporan barang rusak menunggu (SO-6).
    const progress = period ? await kasirProgress(branch.kasirBranchId, periodStart) : { wanted: new Map(), damagedPending: new Set<number>() } as KasirProgress;
    const wanted = progress?.wanted ?? null;
    branches.push({
      branchId, branch: branch.name, open: !!period, soNumber: period?.soNumber ?? null, recountUnknown: progress === null && sentIds.length > 0,
      products: rows.map((r) => {
        const c = countOf.get(Number(r.id));
        const rc = c ? recountOf.get(c.id) : undefined;
        const want = wanted?.get(Number(r.id));
        const recount: CountProduct['recount'] = rc
          ? { status: rc.status as 'SENDING' | 'SENT' | 'FAILED', dueOn: want?.dueOn ?? null, note: want?.note ?? null, error: rc.error }
          : want ? { status: 'WANTED', dueOn: want.dueOn, note: want.note, error: null } : null;
        return {
          productId: Number(r.id), sku: r.sku, name: r.name, category: r.category, units: units.get(Number(r.id)) ?? [], barcodes: barcodes.get(Number(r.id)) ?? [], help: helpIds.has(Number(r.id)),
          status: (c?.status as CountProduct['status']) ?? 'NONE', error: c?.error ?? null,
          lines: c && c.employeeId === actor.personId ? (c.lines as CountLine[]) : null,
          recount,
          damagedPending: progress?.damagedPending.has(Number(r.id)) ?? false,
        };
      }),
    });
  }
  return { periodStart, deadline: countDeadline(periodStart), today: todayWib(), baseline: isSoBaseline(periodStart), branches };
}

/**
 * Kirim hitungan satu barang (K6): hanya penjaga aktif barang itu (atau helper tugasnya, SO-5), periode sudah dibuka, belum terkirim. Disimpan dulu
 * (SENDING), lalu dikirim ke kasir; gagal → FAILED dan boleh dikirim ulang.
 */
export async function submitCount(actor: Actor | null, input: { branchId: number; productId: number; lines: { uomId: number; qty: number }[] }): Promise<ServiceResult<{ message: string }>> {
  if (!actor) return fail(403, 'Anda tidak berhak.');
  const branch = await kasirBranch(input.branchId);
  if (!branch) return fail(404, 'Cabang tidak ditemukan.');
  const periodStart = currentCountPeriod();
  const period = await periodRow(branch.id, periodStart);
  if (!period) return fail(409, 'SO Bulanan periode ini belum dibuka kantor.');
  // Penjaga aktif barang itu, atau helper Tugas Hitung Bantuan yang memuatnya (SO-5).
  const refused = await counterAllowed(actor.personId, branch.id, period.id, input.productId);
  if (refused) return fail(403, refused);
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

/**
 * Kirim hitungan ke-2 (Hitung Ulang diminta kantor, SO-3/K7): penjaga aktif barang itu, hitungan pertama sudah terkirim,
 * belum pernah dihitung ulang. Kasir yang memastikan kantor memang memintanya; hitungan ke-2 adalah yang terakhir.
 */
export async function submitRecount(actor: Actor | null, input: { branchId: number; productId: number; lines: { uomId: number; qty: number }[] }): Promise<ServiceResult<{ message: string }>> {
  if (!actor) return fail(403, 'Anda tidak berhak.');
  const branch = await kasirBranch(input.branchId);
  if (!branch) return fail(404, 'Cabang tidak ditemukan.');
  const periodStart = currentCountPeriod();
  const period = await periodRow(branch.id, periodStart);
  if (!period) return fail(409, 'SO Bulanan periode ini belum dibuka kantor.');
  // Penjaga aktif barang itu, atau helper Tugas Hitung Bantuan yang memuatnya (SO-5).
  const refused = await counterAllowed(actor.personId, branch.id, period.id, input.productId);
  if (refused) return fail(403, refused);
  const [count] = await db.select().from(stockCounts).where(and(eq(stockCounts.periodId, period.id), eq(stockCounts.posProductId, input.productId)));
  if (count?.status !== 'SENT') return fail(409, 'Barang ini belum punya hitungan pertama yang terkirim.');
  const units = (await unitsOf([input.productId])).get(input.productId) ?? [];
  const computed = baseQtyOf(input.lines, units);
  if (!computed.ok) return fail(400, computed.error);

  const [existing] = await db.select().from(stockRecounts).where(eq(stockRecounts.countId, count.id));
  if (existing?.status === 'SENT') return fail(409, 'Hitungan ulang barang ini sudah terkirim. Hitungan ke-2 adalah yang terakhir.');
  if (existing?.status === 'SENDING') return fail(409, 'Hitungan ulang sedang dikirim. Tunggu sebentar lalu buka lagi.');
  const values = { employeeId: actor.personId, lines: computed.lines, qtyBase: computed.qtyBase, status: 'SENDING', error: null };
  const recountId = existing
    ? (await db.update(stockRecounts).set(values).where(eq(stockRecounts.id, existing.id)).returning({ id: stockRecounts.id }))[0].id
    : (await db.insert(stockRecounts).values({ countId: count.id, ...values }).returning({ id: stockRecounts.id }))[0].id;

  const people = await listPeopleForModules();
  const name = people.find((p) => p.id === actor.personId)?.name ?? `Karyawan #${actor.personId}`;
  const called = await callBackofficeInternal<{ itemId: number }>('/api/internal/hris/so-monthly/recount', {
    branchId: branch.kasirBranchId, periodStart, productId: input.productId, physicalBaseQty: computed.qtyBase, employeeId: actor.personId, employeeName: name,
  }, `so-recount-${recountId}-${computed.qtyBase}`);
  if (!called.ok) {
    await db.update(stockRecounts).set({ status: 'FAILED', error: called.error.slice(0, 500) }).where(eq(stockRecounts.id, recountId));
    return fail(502, `Hitungan ulang tersimpan tetapi gagal dikirim ke kasir: ${called.error} Tekan Kirim lagi.`);
  }
  await db.transaction(async (tx) => {
    await tx.update(stockRecounts).set({ status: 'SENT', error: null, sentAt: new Date() }).where(eq(stockRecounts.id, recountId));
    await recordAudit(tx, { actorAccountId: actor.accountId, entity: 'stock_recount', entityId: recountId, action: 'SENT', after: { productId: input.productId, qtyBase: computed.qtyBase } });
  });
  return { ok: true, data: { message: 'Hitungan ulang terkirim.' } };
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
