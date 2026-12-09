import { and, desc, eq, gt, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { storeDeposits } from '@petshop/logistics';
import { db } from '@/lib/db';
import { can, type Actor, type ServiceResult } from '@/modules/access';
import { DEPOSIT_KIND_LABELS, cleanRecordedRef, type DepositKind } from '../rules/store-payments';
import { reasonProblem, wibClock, wibDate, type IsoDate } from '../rules/trip';
import { FORBIDDEN, fail, peopleNames } from './data';
import { kasirRecordHints } from './kasir-records';

// Titipan toko (A1, spec docs/work/specs/2026-11-08-titipan-toko-design.md §11 Tahap 3b). logistics.store_deposits hanya
// mencatat uang titipan yang dibawa awak (IN) dan pemeriksaannya di Terima Uang. Bukunya Deposit Pelanggan kasir (owner
// 2026-12-09, AGENTS.md "Tanpa data ganda HRIS–POS"): titipan yang sudah diperiksa dicatat Finance sebagai Isi Deposit di BO,
// saldo / pakai / kembalikan ada di BO; HRIS hanya membaca logistics.pos_customer_deposits. Baris USE / REFUND = data lama
// sebelum Tahap 3b (tidak dibuat lagi; yang belum dicatat tetap bisa dicatat atau dibatalkan).

const DO = 'logistics.money_check.do';
const ids = (values: number[]) => sql.join((values.length ? values : [-1]).map((v) => sql`${v}`), sql`, `);
const canSee = (actor: Actor) => can(actor, DO) || can(actor, 'logistics.store_payment.view');
type Row = typeof storeDeposits.$inferSelect;

/** Titipan masuk yang menunggu dicatat sebagai Isi Deposit di kasir: sudah diperiksa, uang diterima > 0, belum dicatat. */
const IN_TO_RECORD = and(eq(storeDeposits.kind, 'IN'), isNotNull(storeDeposits.checkedAt), gt(storeDeposits.actualAmount, 0), isNull(storeDeposits.recordedAt));
const USE_TO_RECORD = and(eq(storeDeposits.kind, 'USE'), isNull(storeDeposits.voidedAt), isNull(storeDeposits.recordedAt));

/** Periksa uang titipan (Finance, Terima Uang): Cocok = dilaporkan; selain itu catatan wajib. Trip harus sudah Menuju Garasi. */
export async function checkDeposit(actor: Actor | null, id: number, input: { actual?: number | null; note?: string | null }): Promise<ServiceResult> {
  if (!actor || !can(actor, DO)) return fail(403, FORBIDDEN);
  const actual = input.actual;
  if (actual == null || !Number.isInteger(actual) || actual < 0) return fail(400, 'Isi uang titipan yang diterima (rupiah).');
  const note = (input.note ?? '').replace(/\s+/g, ' ').trim().slice(0, 300) || null;
  const [row] = await db.select().from(storeDeposits).where(eq(storeDeposits.id, id)).limit(1);
  if (!row || row.kind !== 'IN') return fail(404, 'Titipan tidak ditemukan.');
  if (actual !== row.amount && (!note || note.length < 5)) return fail(400, 'Uang tidak sama dengan laporan: tulis catatan paling sedikit 5 huruf.');
  const [trip] = await db.execute<{ ready: boolean }>(sql`
    select (heading_home_at is not null or status <> 'RUNNING') as ready from logistics.trips where id = ${row.tripId}`);
  if (!trip?.ready) return fail(409, 'Trip belum Menuju Garasi. Titipan diperiksa sesudah uangnya diserahkan.');
  const [done] = await db.update(storeDeposits).set({ actualAmount: actual, checkNote: note, checkedByAccountId: actor.accountId, checkedAt: new Date() })
    .where(and(eq(storeDeposits.id, id), isNull(storeDeposits.checkedAt))).returning({ id: storeDeposits.id });
  return done ? { ok: true, data: undefined } : fail(409, 'Titipan ini sudah diperiksa.');
}

/** Data lama: batalkan pemakaian (belum dicatat di kasir) atau pengembalian; alasan wajib. Titipan masuk tidak dibatalkan. */
export async function voidDeposit(actor: Actor | null, id: number, reason: string): Promise<ServiceResult> {
  if (!actor || !can(actor, DO)) return fail(403, FORBIDDEN);
  const problem = reasonProblem(reason);
  if (problem) return fail(400, problem);
  const [row] = await db.update(storeDeposits).set({ voidedAt: new Date(), voidedByAccountId: actor.accountId, voidReason: reason.trim().slice(0, 300) })
    .where(and(eq(storeDeposits.id, id), inArray(storeDeposits.kind, ['USE', 'REFUND']), isNull(storeDeposits.voidedAt), isNull(storeDeposits.recordedAt)))
    .returning({ id: storeDeposits.id });
  return row ? { ok: true, data: undefined } : fail(409, 'Hanya pemakaian yang belum dicatat di kasir atau pengembalian yang bisa dibatalkan.');
}

/**
 * Sudah dicatat di kasir: titipan masuk → Isi Deposit Pelanggan (Tahap 3b); pemakaian lama → Pelunasan Piutang. Nomor /
 * keterangan wajib; sesudahnya terkunci. Pemeriksa berkala mencentang sendiri bila catatan kasirnya ditemukan.
 */
export async function recordDeposit(actor: Actor | null, id: number, ref: string): Promise<ServiceResult> {
  if (!actor || !can(actor, DO)) return fail(403, FORBIDDEN);
  const clean = cleanRecordedRef(ref);
  if (!clean.ok) return fail(400, clean.error);
  const [row] = await db.update(storeDeposits).set({ recordedAt: new Date(), recordedByAccountId: actor.accountId, recordedRef: clean.ref })
    .where(and(eq(storeDeposits.id, id), or(IN_TO_RECORD, USE_TO_RECORD)))
    .returning({ id: storeDeposits.id });
  return row ? { ok: true, data: undefined } : fail(409, 'Titipan ini sudah dicatat, dibatalkan, atau belum diperiksa.');
}

export type DepositEntryView = {
  id: number; kind: DepositKind; label: string; amount: number; actual: number | null; checked: boolean; note: string | null; checkNote: string | null;
  trxNumber: string | null; tripId: number | null; tripNumber: string | null; by: string; on: IsoDate; at: string;
  recorded: { ref: string; on: IsoDate; auto: boolean } | null; voided: { reason: string } | null;
};
/** Saldo Deposit Pelanggan kasir per cabang (baca saja). */
export type KasirDepositBalance = { branchId: number; branch: string; balance: number };
export type DepositStoreView = {
  customerId: number; store: string; kasir: KasirDepositBalance[]; waitingCheck: number; waitingRecord: number; entries: DepositEntryView[];
};

async function entryViews(rows: Row[]) {
  const tripIds = [...new Set(rows.map((r) => r.tripId).filter((id): id is number => id != null))];
  const [tripRows, accounts, names] = await Promise.all([
    tripIds.length ? db.execute<{ id: number; number: string }>(sql`select id, number from logistics.trips where id in (${ids(tripIds)})`) : [],
    db.execute<{ account_id: number; name: string }>(sql`
      select l.account_id, e.name from auth.account_links l join hris.employees e on e.id = l.local_user_id where l.app_code = 'hris'`),
    peopleNames(),
  ]);
  const tripOf = new Map(tripRows.map((t) => [Number(t.id), t.number]));
  const accountName = new Map(accounts.map((a) => [Number(a.account_id), a.name]));
  return (r: Row): DepositEntryView => ({
    id: r.id, kind: r.kind as DepositKind, label: DEPOSIT_KIND_LABELS[r.kind as DepositKind], amount: r.amount, actual: r.actualAmount,
    checked: !!r.checkedAt, note: r.note, checkNote: r.checkNote, trxNumber: r.trxNumber, tripId: r.tripId,
    tripNumber: r.tripId ? tripOf.get(r.tripId) ?? null : null,
    by: (r.createdByEmployeeId != null ? names.get(r.createdByEmployeeId) : null) ?? accountName.get(r.createdByAccountId) ?? '-',
    on: wibDate(r.createdAt), at: wibClock(r.createdAt),
    recorded: r.recordedAt ? { ref: r.recordedRef ?? '-', on: wibDate(r.recordedAt), auto: r.recordedAuto } : null,
    voided: r.voidedAt ? { reason: r.voidReason ?? '-' } : null,
  });
}

/** Halaman Titipan Toko: toko yang pernah menitip, saldo Deposit Pelanggan kasir per cabang, menunggu diperiksa / dicatat. */
export async function depositsScreen(actor: Actor | null) {
  if (!actor || !canSee(actor)) return null;
  const rows = await db.select().from(storeDeposits).orderBy(desc(storeDeposits.id)).limit(2000);
  const customerIds = [...new Set(rows.map((r) => r.customerId))];
  const [customers, balances, view] = await Promise.all([
    customerIds.length ? db.execute<{ id: number; name: string }>(sql`select id, name from logistics.pos_customers where id in (${ids(customerIds)})`) : [],
    customerIds.length ? db.execute<{ customer_id: number; branch_id: number; branch_name: string; balance: number }>(sql`
      select customer_id, branch_id, max(branch_name) as branch_name, sum(amount)::int as balance from logistics.pos_customer_deposits
      where not voided and customer_id in (${ids(customerIds)}) group by customer_id, branch_id having sum(amount) <> 0 order by 3`) : [],
    entryViews(rows),
  ]);
  const nameOf = new Map(customers.map((c) => [Number(c.id), c.name]));
  const stores: DepositStoreView[] = customerIds.map((customerId) => {
    const mine = rows.filter((r) => r.customerId === customerId);
    return {
      customerId, store: nameOf.get(customerId) ?? `Pelanggan #${customerId}`,
      kasir: balances.filter((b) => Number(b.customer_id) === customerId)
        .map((b) => ({ branchId: Number(b.branch_id), branch: b.branch_name, balance: Number(b.balance) })),
      waitingCheck: mine.filter((r) => r.kind === 'IN' && !r.checkedAt).reduce((s, r) => s + r.amount, 0),
      waitingRecord: mine.filter((r) => r.kind === 'IN' && r.checkedAt && (r.actualAmount ?? 0) > 0 && !r.recordedAt).reduce((s, r) => s + (r.actualAmount ?? 0), 0),
      entries: mine.map(view),
    };
  }).sort((a, b) => b.waitingCheck + b.waitingRecord - (a.waitingCheck + a.waitingRecord) || a.store.localeCompare(b.store));
  return { stores, canAct: can(actor, DO) };
}

export type PendingDepositView = DepositEntryView & { customerId: number; store: string; ready: boolean };

/** Titipan menunggu diperiksa (Terima Uang): `ready` = trip sudah Menuju Garasi / selesai. */
export async function pendingDeposits(actor: Actor | null): Promise<{ rows: PendingDepositView[]; canCheck: boolean } | null> {
  if (!actor || !canSee(actor)) return null;
  const rows = await db.select().from(storeDeposits).where(and(eq(storeDeposits.kind, 'IN'), isNull(storeDeposits.checkedAt))).orderBy(storeDeposits.id);
  if (!rows.length) return { rows: [], canCheck: can(actor, DO) };
  const [view, customers, ready] = await Promise.all([
    entryViews(rows),
    db.execute<{ id: number; name: string }>(sql`select id, name from logistics.pos_customers where id in (${ids([...new Set(rows.map((r) => r.customerId))])})`),
    db.execute<{ id: number }>(sql`select id from logistics.trips where id in (${ids(rows.map((r) => r.tripId!))}) and (heading_home_at is not null or status <> 'RUNNING')`),
  ]);
  const nameOf = new Map(customers.map((c) => [Number(c.id), c.name]));
  const readySet = new Set(ready.map((t) => Number(t.id)));
  return {
    rows: rows.map((r) => ({ ...view(r), customerId: r.customerId, store: nameOf.get(r.customerId) ?? '-', ready: readySet.has(r.tripId!) })),
    canCheck: can(actor, DO),
  };
}

export type DepositUseView = DepositEntryView & { customerId: number; store: string; hint: string | null };

/**
 * Perlu dicatat di kasir › Titipan toko: titipan masuk yang sudah diperiksa → Isi Deposit di kasir (Tahap 3b), dan pemakaian
 * lama → Pelunasan Piutang; yang belum dicatat, dan 30 terakhir yang sudah dicatat.
 */
export async function depositsToRecord(actor: Actor | null): Promise<{ waiting: DepositUseView[]; done: DepositUseView[] } | null> {
  if (!actor || !can(actor, DO)) return null;
  const [waiting, done] = await Promise.all([
    db.select().from(storeDeposits).where(or(IN_TO_RECORD, USE_TO_RECORD)).orderBy(storeDeposits.checkedAt, storeDeposits.id),
    db.select().from(storeDeposits).where(and(inArray(storeDeposits.kind, ['IN', 'USE']), isNotNull(storeDeposits.recordedAt)))
      .orderBy(desc(storeDeposits.recordedAt)).limit(30),
  ]);
  const all = [...waiting, ...done];
  if (!all.length) return { waiting: [], done: [] };
  const [view, hints, customers] = await Promise.all([
    entryViews(all),
    waiting.length ? kasirRecordHints() : null,
    db.execute<{ id: number; name: string }>(sql`select id, name from logistics.pos_customers where id in (${ids([...new Set(all.map((r) => r.customerId))])})`),
  ]);
  const nameOf = new Map(customers.map((c) => [Number(c.id), c.name]));
  const map = (r: Row): DepositUseView => ({
    ...view(r), customerId: r.customerId, store: nameOf.get(r.customerId) ?? '-',
    hint: r.recordedAt ? null : (r.kind === 'IN' ? hints?.ins.get(r.id) : hints?.uses.get(r.id)) ?? null,
  });
  return { waiting: waiting.map(map), done: done.map(map) };
}

/** Angka Beranda Finance: titipan menunggu diperiksa + titipan / pemakaian lama belum dicatat di kasir. */
export async function depositAttention(actor: Actor | null): Promise<{ toCheck: number; toRecord: number }> {
  if (!actor || !can(actor, DO)) return { toCheck: 0, toRecord: 0 };
  const [row] = await db.execute<{ to_check: number; to_record: number }>(sql`
    select count(*) filter (where kind = 'IN' and checked_at is null)::int as to_check,
      count(*) filter (where recorded_at is null and ((kind = 'USE' and voided_at is null) or (kind = 'IN' and checked_at is not null and actual_amount > 0)))::int as to_record
    from logistics.store_deposits`);
  return { toCheck: Number(row?.to_check ?? 0), toRecord: Number(row?.to_record ?? 0) };
}

/** Titipan yang dicatat bersama Terkirim kunjungan ini (ringkasan kartu kunjungan). */
export async function visitDeposits(visitIds: number[]): Promise<Map<number, number>> {
  if (!visitIds.length) return new Map();
  const rows = await db.select({ visitId: storeDeposits.visitId, amount: storeDeposits.amount }).from(storeDeposits)
    .where(and(eq(storeDeposits.kind, 'IN'), inArray(storeDeposits.visitId, visitIds)));
  return new Map(rows.map((r) => [r.visitId!, r.amount]));
}
