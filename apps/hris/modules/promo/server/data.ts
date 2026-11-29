import { asc, inArray, sql } from 'drizzle-orm';
import { promoProducts, promoProductVersions, promoRateVersions, promoVersionTargets } from '@petshop/hris-db/schema/promo';
import { db } from '@/lib/db';
import { placementHistory, placementOn } from '@/modules/employees';
import type { IsoDate, LoadedProduct, ReceiptLine } from '../rules/promo';

// Pembacaan bersama modul Penjualan Promo (spec F4-5): produk berversi, nota POS lewat view, cabang kasir, nama.

type Fail = { ok: false; status: 400 | 403 | 404 | 409; error: string };
export const fail = (status: Fail['status'], error: string): Fail => ({ ok: false, status, error });

export type ProductRow = LoadedProduct & {
  createdAt: Date;
  versionsInfo: { id: number; reason: string; createdAt: Date }[];
  ratesInfo: { id: number; reason: string; announcementDraftId: number | null; createdAt: Date }[];
};

export async function loadProducts(ids?: number[]): Promise<ProductRow[]> {
  const where = ids ? inArray(promoProducts.id, ids.length ? ids : [-1]) : undefined;
  const products = await db.select().from(promoProducts).where(where).orderBy(asc(promoProducts.name));
  if (!products.length) return [];
  const productIds = products.map((p) => p.id);
  const [versions, rates] = await Promise.all([
    db.select().from(promoProductVersions).where(inArray(promoProductVersions.promoProductId, productIds)),
    db.select().from(promoRateVersions).where(inArray(promoRateVersions.promoProductId, productIds)),
  ]);
  const targets = versions.length
    ? await db.select().from(promoVersionTargets).where(inArray(promoVersionTargets.versionId, versions.map((v) => v.id)))
    : [];
  return products.map((p) => {
    const own = versions.filter((v) => v.promoProductId === p.id);
    const ownRates = rates.filter((r) => r.promoProductId === p.id);
    return {
      id: p.id, posProductId: p.posProductId, name: p.name, createdAt: p.createdAt,
      versions: own.map((v) => ({
        id: v.id, fromPeriod: v.fromPeriod, active: v.active, positionIds: v.positionIds,
        targets: targets.filter((t) => t.versionId === v.id).map((t) => ({ branchId: t.branchId, targetPcs: t.targetPcs })),
      })),
      rates: ownRates.map((r) => ({ id: r.id, fromPeriod: r.fromPeriod, rateMet: r.rateMet, rateUnmet: r.rateUnmet })),
      versionsInfo: own.map((v) => ({ id: v.id, reason: v.reason, createdAt: v.createdAt })),
      ratesInfo: ownRates.map((r) => ({ id: r.id, reason: r.reason, announcementDraftId: r.announcementDraftId, createdAt: r.createdAt })),
    };
  });
}

/** Cabang HRIS → cabang kasir (POS). */
export async function kasirBranchMap(): Promise<Map<number, number>> {
  const rows = await db.execute<{ id: number; kasir_branch_id: number | null }>(sql`select id, kasir_branch_id from hris.branches`);
  const out = new Map<number, number>();
  for (const row of rows) if (row.kasir_branch_id != null) out.set(Number(row.id), Number(row.kasir_branch_id));
  return out;
}

export type PosProduct = { id: number; sku: string | null; name: string; active: boolean; unit: string | null };

export async function posProducts(ids: number[]): Promise<Map<number, PosProduct>> {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map();
  const rows = await db.execute<{ id: number; sku: string | null; name: string; active: boolean; unit: string | null }>(sql`
    select p.id, p.sku, p.name, p.active, u.uom_name as unit
    from hris.pos_products p
    left join hris.pos_product_units u on u.product_id = p.id and u.is_base
    where p.id in (${sql.join(unique.map((id) => sql`${id}`), sql`, `)})`);
  return new Map(rows.map((r) => [Number(r.id), { id: Number(r.id), sku: r.sku, name: r.name, active: r.active, unit: r.unit }]));
}

/** Cari produk POS (barang) untuk Produk Promo Baru: nama atau SKU. */
export async function searchPosProducts(query: string): Promise<PosProduct[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const like = `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
  const rows = await db.execute<{ id: number; sku: string | null; name: string; active: boolean; unit: string | null }>(sql`
    select p.id, p.sku, p.name, p.active, u.uom_name as unit
    from hris.pos_products p
    left join hris.pos_product_units u on u.product_id = p.id and u.is_base
    where p.active and (p.name ilike ${like} or p.sku ilike ${like})
    order by p.name limit 20`);
  return rows.map((r) => ({ id: Number(r.id), sku: r.sku, name: r.name, active: r.active, unit: r.unit }));
}

/** Produk POS yang sedang termasuk promo diskon POS pada rentang tanggal itu (keterangan saja, spec F4-5 §2). */
export async function discountPromoProducts(ids: number[], from: IsoDate, to: IsoDate): Promise<Set<number>> {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Set();
  const rows = await db.execute<{ product_id: number }>(sql`
    select distinct product_id from hris.pos_active_discount_promos
    where starts_on <= ${to}::date and ends_on >= ${from}::date
      and product_id in (${sql.join(unique.map((id) => sql`${id}`), sql`, `)})`);
  return new Set(rows.map((r) => Number(r.product_id)));
}

type LineRow = { transaction_id: number; trx_number: string; kasir_branch_id: number; sale_on: string; created_at: Date; status: string; product_id: number; qty_base: number; returned_base: number };

const asLine = (r: LineRow): ReceiptLine & { trxNumber: string; createdAt: Date } => ({
  transactionId: Number(r.transaction_id), trxNumber: r.trx_number, kasirBranchId: Number(r.kasir_branch_id), saleOn: r.sale_on, status: r.status,
  productId: Number(r.product_id), qtyBase: Number(r.qty_base), returnedBase: Number(r.returned_base), createdAt: new Date(r.created_at),
});

/** Semua baris nota bernomor itu (huruf besar), per nomor. */
export async function receiptLinesByNo(numbers: string[]): Promise<Map<string, (ReceiptLine & { trxNumber: string; createdAt: Date })[]>> {
  const unique = [...new Set(numbers)];
  const out = new Map<string, (ReceiptLine & { trxNumber: string; createdAt: Date })[]>();
  if (!unique.length) return out;
  const rows = await db.execute<LineRow>(sql`
    select transaction_id, trx_number, kasir_branch_id, sale_on::text as sale_on, created_at, status, product_id, qty_base, returned_base
    from hris.pos_receipt_lines
    where upper(trx_number) in (${sql.join(unique.map((n) => sql`${n}`), sql`, `)})`);
  for (const row of rows) {
    const key = row.trx_number.toUpperCase();
    out.set(key, [...(out.get(key) ?? []), asLine(row)]);
  }
  return out;
}

/**
 * Nota POS satu cabang kasir pada satu tanggal WIB yang memuat produk itu (Lapor langkah 2). Disaring lewat `created_at`
 * (UTC tersimpan tanpa zona) supaya indeks cabang + waktu terpakai.
 */
export async function receiptsOn(kasirBranchId: number, on: IsoDate, posProductId: number) {
  const from = new Date(`${on}T00:00:00+07:00`);
  const to = new Date(from.getTime() + 86_400_000);
  const fromUtc = from.toISOString().slice(0, 19).replace('T', ' ');
  const toUtc = to.toISOString().slice(0, 19).replace('T', ' ');
  const rows = await db.execute<LineRow>(sql`
    select transaction_id, trx_number, kasir_branch_id, sale_on::text as sale_on, created_at, status, product_id, qty_base, returned_base
    from hris.pos_receipt_lines
    where kasir_branch_id = ${kasirBranchId} and created_at >= ${fromUtc}::timestamp and created_at < ${toUtc}::timestamp
      and product_id = ${posProductId}
    order by created_at desc limit 300`);
  return rows.map(asLine);
}

export async function employeeNames(ids: number[]): Promise<Map<number, string>> {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map();
  const rows = await db.execute<{ id: number; name: string }>(
    sql`select id, name from hris.employees where id in (${sql.join(unique.map((id) => sql`${id}`), sql`, `)})`,
  );
  return new Map(rows.map((row) => [Number(row.id), row.name]));
}

export async function accountsOfEmployees(employeeIds: number[]): Promise<number[]> {
  const unique = [...new Set(employeeIds)];
  if (!unique.length) return [];
  const rows = await db.execute<{ account_id: number }>(sql`
    select account_id from auth.account_links
    where app_code = 'hris' and local_user_id in (${sql.join(unique.map((id) => sql`${id}`), sql`, `)})`);
  return rows.map((row) => Number(row.account_id));
}

/** Penempatan (cabang + jabatan) seseorang pada tanggal itu. */
export async function placementOfOn(employeeId: number, on: IsoDate): Promise<{ branchId: number; positionId: number } | null> {
  const history = (await placementHistory([employeeId])).get(employeeId) ?? [];
  const placement = placementOn(history, on);
  return placement ? { branchId: placement.branchId, positionId: placement.positionId } : null;
}
