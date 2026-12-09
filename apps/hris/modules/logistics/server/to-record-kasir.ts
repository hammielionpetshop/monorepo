import { and, gte, isNull, sql } from 'drizzle-orm';
import { dropKasirKeeps, moneyChecks } from '@petshop/logistics';
import { db } from '@/lib/db';
import { can, type Actor, type ServiceResult } from '@/modules/access';
import { CHECK_RED_DAYS, POS_STATUS_LABELS, posStatusOf, type PosStatus } from '../rules/money-checks';
import { addDays, reasonProblem, wibDate, type IsoDate } from '../rules/trip';
import { FORBIDDEN, fail, isUniqueViolation } from './data';
import { posState } from './money-checks';

// Tahap 3b catat kasir otomatis (owner 2026-12-09): dua daftar baca-saja di "Perlu dicatat di kasir" yang hilang sendiri
// begitu kasir mencatatnya (tanpa centang manual, tanpa salinan data kasir):
//   1. Uang toko sudah diperiksa di Terima Uang tetapi belum (penuh) masuk Pelunasan Piutang kasir.
//   2. Kiriman "Batal kirim" yang notanya masih berlaku di kasir → batalkan nota di kasir. Jalan keluar: "Tidak perlu
//      dibatalkan" beralasan (logistics.drop_kasir_keeps), mis. toko ambil sendiri.

const PAGE = 'logistics.note_cut.decide';
const ids = (values: number[]) => sql.join((values.length ? values : [-1]).map((v) => sql`${v}`), sql`, `);
const daysBetween = (from: IsoDate, to: IsoDate) => Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000));
/** Uang toko yang diperiksa lebih lama dari ini tidak diikutkan (sama dengan tab Selisih Terima Uang). */
const MONEY_BACK_DAYS = 60;

export type MoneyToRecordRow = {
  key: string; source: 'TRUCK' | 'SELF'; number: string; store: string; expected: number; paid: number; status: PosStatus; label: string;
  checkedOn: IsoDate; days: number; red: boolean; href: string;
};

/** Uang toko yang sudah diperiksa tetapi Pelunasan Piutang kasirnya belum penuh (paling lama di atas). */
export async function moneyToRecord(): Promise<MoneyToRecordRow[]> {
  const today = wibDate(new Date());
  const checks = await db.select().from(moneyChecks)
    .where(and(isNull(moneyChecks.voidedAt), gte(moneyChecks.checkedAt, new Date(`${addDays(today, -MONEY_BACK_DAYS)}T00:00:00+07:00`))))
    .orderBy(moneyChecks.checkedAt);
  const live = checks.filter((c) => c.posExpectedAmount > 0);
  if (!live.length) return [];
  const transactionIds = [...new Set(live.map((c) => c.transactionId))];
  const [pos, stores] = await Promise.all([
    posState(transactionIds),
    db.execute<{ transaction_id: number; name: string }>(sql`
      select distinct on (d.transaction_id) d.transaction_id, c.name from logistics.pos_customer_debts d
      join logistics.pos_customers c on c.id = d.customer_id where d.transaction_id in (${ids(transactionIds)})`),
  ]);
  const storeOf = new Map(stores.map((s) => [Number(s.transaction_id), s.name]));
  const rows: MoneyToRecordRow[] = [];
  for (const c of live) {
    const state = posStatusOf({ expected: c.posExpectedAmount, bill: c.billAmount, debt: pos.debtOf(c.transactionId), recordedCuts: pos.cutsOf(c.transactionId) });
    if (state.status !== 'WAITING' && state.status !== 'PARTLY') continue;
    const checkedOn = wibDate(c.checkedAt);
    const days = daysBetween(checkedOn, today);
    rows.push({
      key: `money-${c.id}`, source: c.source as 'TRUCK' | 'SELF', number: c.noteNumber, store: storeOf.get(c.transactionId) ?? '-',
      expected: c.posExpectedAmount, paid: state.paid ?? 0, status: state.status, label: POS_STATUS_LABELS[state.status],
      checkedOn, days, red: days > CHECK_RED_DAYS,
      href: `/logistics/money-checks?tab=DONE&sumber=${c.source}`,
    });
  }
  return rows;
}

export type DroppedToRecordRow = {
  key: string; source: 'TRUCK' | 'SELF'; refId: number; transactionId: number; number: string; store: string; branch: string;
  reason: string | null; droppedOn: IsoDate; days: number; red: boolean; pendingVoid: boolean; href: string;
};

/** Batal kirim yang notanya masih berlaku di kasir dan belum ditandai "Tidak perlu dibatalkan" (paling lama di atas). */
export async function droppedToRecord(): Promise<DroppedToRecordRow[]> {
  const [trucks, selfs] = await Promise.all([
    db.execute<{ ref_id: number; transaction_id: number; number: string; store: string | null; branch: string; reason: string | null; at: string; status: string }>(sql`
      select e.id as ref_id, s.id as transaction_id, n.number, c.name as store, s.branch_name as branch, e.reason, e.at, s.status
      from logistics.delivery_notes n
      join lateral (select x.id, x.reason, x.at from logistics.delivery_note_events x
        where x.note_id = n.id and x.kind = 'DROPPED' order by x.id desc limit 1) e on true
      join logistics.pos_truck_sales s on s.id = n.doc_id
      left join logistics.pos_customers c on c.id = s.customer_id
      where n.kind = 'SALE' and n.status = 'CANCELLED' and s.status <> 'VOIDED'
        and not exists (select 1 from logistics.drop_kasir_keeps k where k.source = 'TRUCK' and k.ref_id = e.id)`),
    db.execute<{ ref_id: number; transaction_id: number; number: string; store: string | null; branch: string; reason: string | null; at: string; status: string }>(sql`
      select x.id as ref_id, x.transaction_id, x.trx_number as number, s.customer_name as store, s.branch_name as branch,
        x.decision_reason as reason, x.decided_at as at, s.status
      from logistics.self_trip_stops x
      join logistics.pos_courier_sales s on s.id = x.transaction_id
      where x.decision = 'DROP' and s.status <> 'VOIDED'
        and not exists (select 1 from logistics.self_trip_stops later where later.transaction_id = x.transaction_id and later.id > x.id)
        and not exists (select 1 from logistics.drop_kasir_keeps k where k.source = 'SELF' and k.ref_id = x.id)`),
  ]);
  const today = wibDate(new Date());
  const view = (source: 'TRUCK' | 'SELF') => (r: (typeof trucks)[number]): DroppedToRecordRow => {
    const droppedOn = wibDate(new Date(r.at));
    const days = daysBetween(droppedOn, today);
    return {
      key: `${source}-${r.ref_id}`, source, refId: Number(r.ref_id), transactionId: Number(r.transaction_id), number: r.number,
      store: r.store ?? '-', branch: r.branch, reason: r.reason, droppedOn, days, red: days > CHECK_RED_DAYS, pendingVoid: r.status === 'PENDING_VOID',
      href: source === 'TRUCK' ? `/logistics/delivery-notes?tab=DROPPED&cari=${encodeURIComponent(r.number)}` : '/logistics/self-delivery/office?tab=DONE',
    };
  };
  return [...trucks.map(view('TRUCK')), ...selfs.map(view('SELF'))].sort((a, b) => a.droppedOn.localeCompare(b.droppedOn) || a.refId - b.refId);
}

/** "Tidak perlu dibatalkan" untuk Batal kirim (mis. toko ambil sendiri): alasan wajib, tercatat, tidak bisa diubah. */
export async function keepDroppedNote(actor: Actor | null, input: { source: 'TRUCK' | 'SELF'; refId: number; reason: string }): Promise<ServiceResult> {
  if (!actor || !can(actor, PAGE)) return fail(403, FORBIDDEN);
  const reason = input.reason.replace(/\s+/g, ' ').trim();
  const problem = reasonProblem(reason);
  if (problem) return fail(400, problem);
  const row = (await droppedToRecord()).find((r) => r.source === input.source && r.refId === input.refId);
  if (!row) return fail(409, 'Nota ini sudah dibatalkan di kasir atau sudah ditandai. Muat ulang halaman.');
  try {
    await db.insert(dropKasirKeeps).values({
      source: input.source, refId: input.refId, transactionId: row.transactionId, reason: reason.slice(0, 300), byAccountId: actor.accountId,
    });
  } catch (error) {
    if (isUniqueViolation(error, 'drop_kasir_keeps_ref')) return fail(409, 'Nota ini sudah ditandai. Muat ulang halaman.');
    throw error;
  }
  return { ok: true, data: undefined };
}

/** Angka Beranda: Batal kirim yang notanya belum dibatalkan di kasir (uang belum masuk kasir sudah punya kartu Terima Uang). */
export async function droppedAttention(actor: Actor | null): Promise<{ waiting: number; red: number }> {
  if (!actor || !can(actor, PAGE)) return { waiting: 0, red: 0 };
  const rows = await droppedToRecord();
  return { waiting: rows.length, red: rows.filter((r) => r.red).length };
}
