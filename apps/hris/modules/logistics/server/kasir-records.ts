import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { rupiah } from '../rules/rates';
import {
  groupMoneyIns, matchDepositIns, matchKasirRecords, type DepositInWant, type KasirEntry, type KasirMoneyRow, type RecordHint, type RecordWant,
} from '../rules/kasir-records';
import { isUniqueViolation } from './data';

// Tahap 3a "catat kasir otomatis" (owner 2026-12-09): "Perlu dicatat di kasir" dicentang sendiri bila catatan kasirnya
// sudah ada. Kasir hanya dibaca lewat view logistics.pos_* (migrasi logistics 0022, 0023). Tombol manual tetap ada.
// Tahap 3b: titipan masuk yang sudah diperiksa dicentang bila Isi Deposit Pelanggan bernominal sama ditemukan di kasir.

const ids = (values: number[]) => sql.join((values.length ? values : [-1]).map((v) => sql`${v}`), sql`, `);

/** Potong nota / Retur BO yang berlaku dan belum dicatat, serta Pakai titipan yang belum dicatat, beserta id nota kasir. */
async function waitingWants(): Promise<RecordWant[]> {
  const [decisions, uses] = await Promise.all([
    // Potong nota: `drop` = nominal saat dikirim − nominal kasir sekarang − potongan lain yang sudah dicatat bukan lewat Putihkan.
    db.execute<{
      id: number; decision: 'CUT' | 'RETURN_BO'; transaction_id: number | null; number: string | null; amount: number | null; decided_at: string;
      drop: number | null;
    }>(sql`
      with base as (
        select d.id, d.decision, d.amount, d.decided_at, d.note_id,
          coalesce(d.transaction_id, case when n.kind = 'SALE' then n.doc_id end) as transaction_id,
          case when d.note_id is not null then n.amount_at_trip
            else (select max(x.amount_at_start) from logistics.self_trip_stops x where x.transaction_id = d.transaction_id) end as at_trip,
          case when d.note_id is not null then (select s.payable_amount from logistics.pos_truck_sales s where n.kind = 'SALE' and s.id = n.doc_id)
            else (select s.payable_amount from logistics.pos_courier_sales s where s.id = d.transaction_id) end as now_amount,
          case when d.note_id is not null then n.number
            else (select max(x.trx_number) from logistics.self_trip_stops x where x.transaction_id = d.transaction_id) end as number
        from logistics.report_decisions d left join logistics.delivery_notes n on n.id = d.note_id
        where d.replaced_at is null and d.recorded_at is null and d.decision in ('CUT', 'RETURN_BO')
      )
      select b.id, b.decision, b.transaction_id, b.number, b.amount, b.decided_at,
        case when b.decision = 'CUT' and b.at_trip is not null and b.now_amount is not null then
          (b.at_trip - b.now_amount - coalesce((select sum(o.amount) from logistics.report_decisions o
            where o.decision = 'CUT' and o.replaced_at is null and o.recorded_at is not null
              and (o.recorded_kasir_key is null or o.recorded_kasir_key not like 'WO:%')
              and ((b.note_id is not null and o.note_id = b.note_id) or (b.note_id is null and o.transaction_id = b.transaction_id))), 0))::int
        end as drop
      from base b`),
    db.execute<{ id: number; transaction_id: number; amount: number; created_at: string }>(sql`
      select id, transaction_id, amount, created_at from logistics.store_deposits
      where kind = 'USE' and voided_at is null and recorded_at is null`),
  ]);
  const wants: RecordWant[] = [];
  for (const d of decisions) {
    if (d.transaction_id == null) continue;
    wants.push({
      id: Number(d.id), kind: d.decision, transactionId: Number(d.transaction_id), number: d.number ?? undefined,
      amount: d.decision === 'CUT' ? Number(d.amount) : null, since: new Date(d.decided_at), drop: d.drop == null ? null : Number(d.drop),
    });
  }
  for (const u of uses) {
    wants.push({ id: Number(u.id), kind: 'USE', transactionId: Number(u.transaction_id), amount: Number(u.amount), since: new Date(u.created_at) });
  }
  return wants;
}

/** Catatan kasir yang masih berlaku untuk nota-nota itu, dan catatan yang sudah dipakai baris lain. */
async function kasirEntries(transactionIds: number[]): Promise<{ entries: KasirEntry[]; used: Set<string> }> {
  if (!transactionIds.length) return { entries: [], used: new Set() };
  const [writeOffs, returns, payments, usedRows] = await Promise.all([
    db.execute<{ id: number; transaction_id: number; trx_number: string; amount: number; created_at: string }>(sql`
      select id, transaction_id, trx_number, amount, created_at from logistics.pos_debt_write_offs
      where kind = 'WRITE_OFF' and not voided and transaction_id in (${ids(transactionIds)})`),
    db.execute<{ return_number: string; transaction_id: number; total_refund_amount: number; created_at: string }>(sql`
      select return_number, transaction_id, total_refund_amount, (created_at at time zone 'UTC') as created_at
      from logistics.pos_sale_returns where not cancelled and transaction_id in (${ids(transactionIds)})`),
    db.execute<{ id: number; transaction_id: number; trx_number: string; amount: number; created_at: string }>(sql`
      select id, transaction_id, trx_number, amount, created_at from logistics.pos_debt_payments
      where not voided and transaction_id in (${ids(transactionIds)})`),
    db.execute<{ key: string }>(sql`
      select recorded_kasir_key as key from logistics.report_decisions where recorded_kasir_key is not null
      union all select 'RET:' || upper(trim(recorded_ref)) from logistics.report_decisions
        where decision = 'RETURN_BO' and replaced_at is null and recorded_at is not null
      union all select recorded_kasir_key from logistics.store_deposits where recorded_kasir_key is not null`),
  ]);
  const entries: KasirEntry[] = [
    ...writeOffs.map((w) => ({
      key: `WO:${w.id}`, kind: 'WRITE_OFF' as const, transactionId: Number(w.transaction_id), amount: Number(w.amount), at: new Date(w.created_at), number: w.trx_number,
    })),
    ...returns.map((r) => ({
      key: `RET:${r.return_number.trim().toUpperCase()}`, kind: 'RETURN' as const, transactionId: Number(r.transaction_id),
      amount: Number(r.total_refund_amount), at: new Date(r.created_at), number: r.return_number,
    })),
    ...payments.map((p) => ({
      key: `PAY:${p.id}`, kind: 'PAYMENT' as const, transactionId: Number(p.transaction_id), amount: Number(p.amount), at: new Date(p.created_at), number: p.trx_number,
    })),
  ];
  return { entries, used: new Set(usedRows.map((r) => r.key)) };
}

/** Tahap 3b: titipan masuk yang sudah diperiksa (uang diterima > 0) dan belum dicatat sebagai Isi Deposit di kasir. */
async function waitingDepositIns(): Promise<DepositInWant[]> {
  const rows = await db.execute<{ id: number; customer_id: number; actual_amount: number; checked_at: string }>(sql`
    select id, customer_id, actual_amount, checked_at from logistics.store_deposits
    where kind = 'IN' and checked_at is not null and actual_amount > 0 and recorded_at is null`);
  return rows.map((r) => ({ id: Number(r.id), customerId: Number(r.customer_id), amount: Number(r.actual_amount), since: new Date(r.checked_at) }));
}

/** Uang masuk kasir (pelunasan + sisa Isi Deposit) toko-toko itu sejak titipan tertua diperiksa. */
async function kasirMoneyRows(wants: DepositInWant[]): Promise<KasirMoneyRow[]> {
  if (!wants.length) return [];
  const customerIds = [...new Set(wants.map((w) => w.customerId))];
  const since = new Date(Math.min(...wants.map((w) => w.since.getTime()))).toISOString();
  const [payments, topUps] = await Promise.all([
    db.execute<{ id: number; customer_id: number; created_by: number | null; created_at: string; amount: number; note: string | null }>(sql`
      select id, customer_id, created_by, created_at, amount, note from logistics.pos_debt_payments
      where not voided and customer_id in (${ids(customerIds)}) and created_at >= ${since}::timestamptz
        -- Pelunasan dari Uang Driver bukan pencatatan titipan cara lama.
        and coalesce(note, '') not like 'Uang Driver UD-%'`),
    db.execute<{ id: number; customer_id: number; created_by: number | null; created_at: string; amount: number }>(sql`
      select id, customer_id, created_by, created_at, amount from logistics.pos_customer_deposits
      where kind = 'TOPUP' and not voided and customer_id in (${ids(customerIds)}) and created_at >= ${since}::timestamptz`),
  ]);
  const at = (value: string) => new Date(value);
  return [
    ...payments.map((p) => ({
      key: `PAY:${p.id}`, kind: 'PAY' as const, customerId: Number(p.customer_id), createdBy: p.created_by == null ? null : Number(p.created_by),
      at: at(p.created_at), amount: Number(p.amount), note: p.note,
    })),
    ...topUps.map((t) => ({
      key: `TOP:${t.id}`, kind: 'TOPUP' as const, customerId: Number(t.customer_id), createdBy: t.created_by == null ? null : Number(t.created_by),
      at: at(t.created_at), amount: Number(t.amount), note: null,
    })),
  ];
}

async function matchWaiting() {
  const [wants, ins] = await Promise.all([waitingWants(), waitingDepositIns()]);
  const [{ entries, used }, money] = await Promise.all([kasirEntries([...new Set(wants.map((w) => w.transactionId))]), kasirMoneyRows(ins)]);
  const records = matchKasirRecords(wants, entries, used, rupiah);
  // Pelunasan yang baru dipakai Pakai titipan (lama) tidak boleh dihitung lagi sebagai Isi Deposit.
  const usedForIns = new Set([...used, ...records.matches.map((m) => m.key), ...await usedDepositKeys()]);
  return { ...records, deposits: matchDepositIns(ins, groupMoneyIns(money), usedForIns, rupiah) };
}

async function usedDepositKeys(): Promise<string[]> {
  const rows = await db.execute<{ key: string }>(sql`
    select recorded_kasir_key as key from logistics.store_deposits where recorded_kasir_key like 'DEPIN:%'`);
  return rows.map((r) => r.key);
}

/**
 * Pemeriksa berkala (ikut `logistics-kasir-check`, tiap 10 menit), aman diulang: baris yang catatan kasirnya ditemukan
 * ditandai Sudah dicatat otomatis (tanpa pencatat). Baris yang sudah dicatat orang lain di antara waktu baca dan tulis dilewati.
 */
export async function runKasirRecordCheck(now: Date = new Date()) {
  const { matches, hints, deposits } = await matchWaiting();
  let recorded = 0;
  for (const match of deposits.matches) {
    try {
      const rows = await db.execute(sql`
        update logistics.store_deposits set recorded_at = ${now.toISOString()}::timestamptz, recorded_auto = true, recorded_ref = ${match.ref},
          recorded_kasir_key = ${match.key}
        where id = ${match.id} and kind = 'IN' and checked_at is not null and recorded_at is null returning id`);
      recorded += rows.length;
    } catch (error) {
      if (isUniqueViolation(error, 'store_deposits_kasir_key')) continue;
      throw error;
    }
  }
  for (const match of matches) {
    const ref = match.ref;
    try {
      const rows = match.kind === 'USE'
        ? await db.execute(sql`
            update logistics.store_deposits set recorded_at = ${now.toISOString()}::timestamptz, recorded_auto = true, recorded_ref = ${ref},
              recorded_kasir_key = ${match.key}
            where id = ${match.id} and kind = 'USE' and voided_at is null and recorded_at is null returning id`)
        : await db.execute(sql`
            update logistics.report_decisions set recorded_at = ${now.toISOString()}::timestamptz, recorded_auto = true, recorded_ref = ${ref},
              recorded_kasir_key = ${match.key}
            where id = ${match.id} and replaced_at is null and recorded_at is null returning id`);
      recorded += rows.length;
    } catch (error) {
      if (isUniqueViolation(error, 'report_decisions_kasir_key') || isUniqueViolation(error, 'store_deposits_kasir_key')) continue;
      throw error;
    }
  }
  return { recorded, unmatched: hints.length + deposits.hints.length };
}

/** Tanda "Cocokkan" untuk layar Perlu dicatat di kasir: id keputusan / pemakaian titipan / titipan masuk → teks. */
export async function kasirRecordHints(): Promise<{ decisions: Map<number, string>; uses: Map<number, string>; ins: Map<number, string> }> {
  const { hints, deposits } = await matchWaiting();
  const pick = (want: (h: RecordHint) => boolean) => new Map(hints.filter(want).map((h) => [h.id, h.text]));
  return { decisions: pick((h) => h.kind !== 'USE'), uses: pick((h) => h.kind === 'USE'), ins: new Map(deposits.hints.map((h) => [h.id, h.text])) };
}
