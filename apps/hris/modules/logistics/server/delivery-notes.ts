import { asc, eq, sql } from 'drizzle-orm';
import { routes, stores } from '@petshop/logistics';
import { db } from '@/lib/db';
import { can, type Actor, type ServiceResult } from '@/modules/access';
import { settingOn } from '@/modules/settings';
import {
  GO_LIVE_TABS, HRIS_TAB_STATUS, NEWEST_FIRST, QUEUE_LABELS, QUEUE_STATUSES, TRANSFER_QUEUE_STATUSES, ageDays, backofficeLink, cleanStoreNote, compareQueue,
  paidFlag, queueOf, saleQueueStatus, type NoteKind, type PayState, type QueueStatus,
} from '../rules/delivery-notes';
import { reopenOpen } from '../rules/driver-trip';
import { wibClock, wibDate, type IsoDate } from '../rules/trip';
import { FORBIDDEN, fail } from './data';
import { goLiveConfig, preLiveSql } from './go-live';
import { prepStates, transferPrepStates } from './load-reports';
import type { PrepState } from '../rules/load-reports';

// Surat Jalan + Data Toko (spec LT1 §12). Kasir hanya dibaca lewat view logistics.pos_* (migrasi logistics 0003).
const LIST_LIMIT = 300;
const backofficeBase = () => process.env.BACKOFFICE_PUBLIC_URL ?? null;

async function deliveryFrom(today: IsoDate): Promise<IsoDate> {
  return String(await settingOn<string>('logistics.delivery_from', today));
}

async function deliveryRoutes() {
  return db.select({ id: routes.id, name: routes.name, active: routes.active }).from(routes).where(eq(routes.kind, 'DELIVERY')).orderBy(asc(routes.name));
}

const SALE_STATUSES: Record<QueueStatus, string[]> = {
  TO_CHECK: ['COMPLETED'], PRE_LIVE: ['COMPLETED'], WAITING: ['COMPLETED'], ON_TRIP: ['COMPLETED'], NEEDS_DECISION: ['COMPLETED'], DELIVERED: ['COMPLETED'], RECEIVED: [],
  CANCELLED: ['VOIDED', 'PENDING_VOID'], DROPPED: ['COMPLETED'],
};
const TRANSFER_STATUSES: Record<QueueStatus, string[]> = {
  TO_CHECK: TRANSFER_QUEUE_STATUSES, PRE_LIVE: [], WAITING: TRANSFER_QUEUE_STATUSES, ON_TRIP: TRANSFER_QUEUE_STATUSES,
  NEEDS_DECISION: TRANSFER_QUEUE_STATUSES, DELIVERED: TRANSFER_QUEUE_STATUSES,
  RECEIVED: ['PARTIALLY_RECEIVED', 'FULLY_RECEIVED'], CANCELLED: ['CANCELLED'], DROPPED: TRANSFER_QUEUE_STATUSES,
};
const inList = (values: string[]) => (values.length ? sql.join(values.map((v) => sql`${v}`), sql`, `) : sql`null`);
/** Status HRIS per tab: Menunggu = belum pernah disentuh atau kembali menunggu; tab HRIS lain = status surat jalannya. */
const hrisFilter = (tab: QueueStatus) => {
  if (tab === 'WAITING' || GO_LIVE_TABS.includes(tab)) return sql`coalesce(dn.status, 'WAITING') = 'WAITING'`;
  const status = HRIS_TAB_STATUS[tab];
  return status ? sql`dn.status = ${status}` : sql`true`;
};
/**
 * Pembayaran nota di kasir (spec LT1 §12.4) dari piutang kasir: tanpa piutang atau sisa 0 = lunas, sudah ada bayaran = dicicil,
 * selain itu belum dibayar. Butuh alias nota `s`.
 */
const payJoin = sql`left join lateral (
  select count(*)::int as n, coalesce(sum(d.paid_amount), 0)::bigint as paid, coalesce(sum(d.remaining_amount), 0)::bigint as remaining
  from logistics.pos_customer_debts d where d.transaction_id = s.id and d.status <> 'VOIDED') pd on true`;
const PAY_STATE = sql`(case when pd.n = 0 or pd.remaining <= 0 then 'FULL' when pd.paid > 0 then 'PART' else 'NONE' end)`;
/** Saringan masa peralihan per tab (Menunggu tanpa nota lama yang belum dicek). */
function cutoverFilter(tab: QueueStatus, pre: ReturnType<typeof sql>, pay: ReturnType<typeof sql> | null) {
  if (tab === 'WAITING') return sql`not ${pre}`;
  if (tab === 'TO_CHECK') return pay ? sql`${pre} and ${pay} = 'NONE'` : pre;
  if (tab === 'PRE_LIVE') return pay ? sql`${pre} and ${pay} <> 'NONE'` : sql`false`;
  return sql`true`;
}
/** Kejadian HRIS terakhir surat jalan (alasan Gagal / Batal, trip-nya, jam). */
const lastEvent = sql`left join lateral (
  select e.kind, e.reason, e.at, et.number as trip_number, et.id as trip_id from logistics.delivery_note_events e
  left join logistics.trips et on et.id = e.trip_id where e.note_id = dn.id order by e.id desc limit 1) ev on true`;
const EVENT_COLUMNS = sql`dn.id as note_id, ev.kind as ev_kind, ev.reason as ev_reason, ev.at as ev_at, ev.trip_number as ev_trip_number, ev.trip_id as ev_trip_id`;
type EventColumns = { note_id: number | null; ev_kind: string | null; ev_reason: string | null; ev_at: string | null; ev_trip_number: string | null; ev_trip_id: number | null };
/** Trip yang sedang membawa surat jalan ini. */
const onTrip = sql`left join lateral (
  select t.id, t.number from logistics.trip_visit_notes l join logistics.trip_visits v on v.id = l.visit_id join logistics.trips t on t.id = v.trip_id
  where l.note_id = dn.id and l.active limit 1) tr on true`;

export type NoteRow = {
  key: string; kind: NoteKind; id: number; number: string; on: IsoDate; age: number; status: QueueStatus; pendingVoid: boolean;
  originId: number; origin: string; destination: string; customerId: number | null; routeId: number | null; route: string | null;
  amount: number | null; revised: boolean; link: string | null; trip: { id: number; number: string } | null; tomorrowCount: number;
  /** Id surat jalan HRIS (untuk keputusan) dan kejadian terakhirnya (LT1b-2a). */
  noteId: number | null; event: { kind: string; reason: string | null; at: string; on: IsoDate; trip: { id: number; number: string } | null } | null;
  canReopen: boolean;
  /** Foto Laporan Muat nota cabang ber-Laporan Muat (butir C); PO Internal dibaca dari notanya; null = cabang tanpa Laporan Muat. */
  load: PrepState | null;
  /** PO Internal sudah dibawa truk, tetapi kasir belum tercatat Dalam perjalanan (dicoba lagi otomatis tiap 10 menit). */
  kasirLate: boolean;
  /** Sesudah mulai pakai (spec LT1 §12.4): nota lunas di kasir, atau lunas tapi lama belum terkirim. */
  paid: 'PAID' | 'PAID_LATE' | null;
  /** Bisa dikembalikan dari tanda masa peralihan (Sudah dikirim di luar sistem / Belum dikirim). */
  canUndoCutover: boolean;
};

export type NotesFilter = { tab: QueueStatus; originId: number | null; routeId: number | null; q: string };

/** Layar Surat Jalan (spec LT1 §12): tab per status dengan angka, saringan cabang asal / rute bawaan / cari. */
export async function deliveryNotesScreen(actor: Actor | null, filter: NotesFilter) {
  if (!actor || !can(actor, 'logistics.delivery_note.view')) return null;
  const today = wibDate(new Date());
  const from = await deliveryFrom(today);
  const goLive = await goLiveConfig();
  const salePre = preLiveSql(goLive.goLiveOn, sql`s.trx_on`);
  const transferPre = preLiveSql(goLive.goLiveOn, sql`p.created_on`);
  const base = backofficeBase();
  const now = new Date();
  const [routeList, reopenDays] = await Promise.all([deliveryRoutes(), settingOn<number>('logistics.reopen_days', today)]);
  const order = NEWEST_FIRST.includes(filter.tab) ? sql`desc` : sql`asc`;
  const routeName = new Map(routeList.map((r) => [r.id, r.name]));
  // Saringan cabang asal / rute / cari dijalankan di SQL SEBELUM batas 300 baris (perbaikan Logistik Tahap 1, bug 9 Des 2026:
  // dulu disaring sesudah mengambil 300 nota terlama, sehingga nota baru tidak pernah ketemu).
  const q = filter.q.trim();
  const like = `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
  const saleWhere = sql.join([
    filter.originId == null ? sql`true` : sql`s.branch_id = ${filter.originId}`,
    filter.routeId == null ? sql`true` : sql`st.default_route_id = ${filter.routeId}`,
    q ? sql`(s.trx_number ilike ${like} or c.name ilike ${like})` : sql`true`,
  ], sql` and `);
  // PO Internal tidak punya rute bawaan: saringan rute = tanpa PO Internal (sama seperti sebelumnya).
  const transferWhere = sql.join([
    filter.originId == null ? sql`true` : sql`p.source_branch_id = ${filter.originId}`,
    filter.routeId == null ? sql`true` : sql`false`,
    q ? sql`(p.ibt_number ilike ${like} or p.destination_branch_name ilike ${like})` : sql`true`,
  ], sql` and `);

  const [sales, transfers, counts, origins] = await Promise.all([
    db.execute<{
      id: number; trx_number: string; branch_id: number; branch_name: string; customer_id: number | null; customer_name: string | null;
      payable_amount: number; status: string; revision: number; trx_on: string; default_route_id: number | null;
      hris_status: string | null; tomorrow_count: number | null; trip_id: number | null; trip_number: string | null; pay: PayState; pre: boolean;
    } & EventColumns>(sql`
      select s.id, s.trx_number, s.branch_id, s.branch_name, s.customer_id, c.name as customer_name, s.payable_amount, s.status, s.revision,
        s.trx_on::text as trx_on, st.default_route_id, dn.status as hris_status, dn.tomorrow_count, tr.id as trip_id, tr.number as trip_number, ${EVENT_COLUMNS},
        ${PAY_STATE} as pay, ${salePre} as pre
      from logistics.pos_truck_sales s
      left join logistics.pos_customers c on c.id = s.customer_id
      left join logistics.stores st on st.customer_id = s.customer_id
      left join logistics.delivery_notes dn on dn.kind = 'SALE' and dn.doc_id = s.id
      ${payJoin}
      ${onTrip}
      ${lastEvent}
      where s.trx_on >= ${from}::date and s.status in (${inList(SALE_STATUSES[filter.tab])}) and ${hrisFilter(filter.tab)}
        and ${cutoverFilter(filter.tab, salePre, PAY_STATE)} and ${saleWhere}
      order by s.trx_on ${order}, s.trx_number ${order} limit ${LIST_LIMIT}`),
    db.execute<{
      id: number; ibt_number: string; source_branch_id: number; source_branch_name: string; destination_branch_name: string; flow_status: string; created_on: string; kasir_late: boolean;
      hris_status: string | null; tomorrow_count: number | null; trip_id: number | null; trip_number: string | null; pre: boolean;
    } & EventColumns>(sql`
      select p.id, p.ibt_number, p.source_branch_id, p.source_branch_name, p.destination_branch_name, p.flow_status, p.created_on::text as created_on,
        exists (select 1 from logistics.bo_transfer_departures x where x.transfer_id = p.id) as kasir_late,
        dn.status as hris_status, dn.tomorrow_count, tr.id as trip_id, tr.number as trip_number, ${EVENT_COLUMNS}, ${transferPre} as pre
      from logistics.pos_truck_transfers p
      left join logistics.delivery_notes dn on dn.kind = 'TRANSFER' and dn.doc_id = p.id
      ${onTrip}
      ${lastEvent}
      where p.created_on >= ${from}::date and p.flow_status in (${inList(TRANSFER_STATUSES[filter.tab])}) and ${hrisFilter(filter.tab)}
        and ${cutoverFilter(filter.tab, transferPre, null)} and ${transferWhere}
      order by p.created_on ${order}, p.ibt_number ${order} limit ${LIST_LIMIT}`),
    db.execute<{ kind: NoteKind; status: string; hris_status: string | null; pre: boolean; pay: PayState; n: number }>(sql`
      select 'SALE' as kind, s.status, dn.status as hris_status, ${salePre} as pre, ${PAY_STATE} as pay, count(*)::int as n from logistics.pos_truck_sales s
        left join logistics.delivery_notes dn on dn.kind = 'SALE' and dn.doc_id = s.id
        ${payJoin}
        where s.trx_on >= ${from}::date group by 1, 2, 3, 4, 5
      union all
      select 'TRANSFER' as kind, p.flow_status, dn.status as hris_status, ${transferPre} as pre, 'NONE' as pay, count(*)::int as n from logistics.pos_truck_transfers p
        left join logistics.delivery_notes dn on dn.kind = 'TRANSFER' and dn.doc_id = p.id
        where p.created_on >= ${from}::date group by 1, 2, 3, 4, 5`),
    db.execute<{ id: number; name: string }>(sql`
      select distinct branch_id as id, branch_name as name from logistics.pos_truck_sales where trx_on >= ${from}::date
      union
      select distinct source_branch_id, source_branch_name from logistics.pos_truck_transfers where created_on >= ${from}::date
      order by name`),
  ]);

  const tabCounts = Object.fromEntries(QUEUE_STATUSES.map((s) => [s, 0])) as Record<QueueStatus, number>;
  for (const c of counts) {
    const queue = queueOf(c.kind, c.status, c.hris_status, { preLive: !!c.pre, checked: false, pay: c.pay });
    if (queue) tabCounts[queue.status] += Number(c.n);
  }
  const canDecide = can(actor, 'logistics.delivery_note.decide');
  const tripOf = (r: { trip_id: number | null; trip_number: string | null }) => (r.trip_id && r.trip_number ? { id: Number(r.trip_id), number: r.trip_number } : null);
  const eventOf = (r: EventColumns, status: QueueStatus) => {
    const at = r.ev_kind && r.ev_at ? new Date(r.ev_at) : null;
    return {
      noteId: r.note_id == null ? null : Number(r.note_id),
      event: at ? {
        kind: r.ev_kind!, reason: r.ev_reason, at: wibClock(at), on: wibDate(at),
        trip: r.ev_trip_id && r.ev_trip_number ? { id: Number(r.ev_trip_id), number: r.ev_trip_number } : null,
      } : null,
      canReopen: status === 'DROPPED' && actor.fullAccess && r.ev_kind === 'DROPPED' && !!at && reopenOpen(at, now, Number(reopenDays)),
      canUndoCutover: canDecide && r.note_id != null && ((status === 'DELIVERED' && r.ev_kind === 'OUTSIDE_DELIVERED') || (status === 'WAITING' && r.ev_kind === 'CUTOVER_WAITING')),
    };
  };

  let rows: NoteRow[] = [
    ...sales.map((s): NoteRow => {
      const queue = queueOf('SALE', s.status, s.hris_status, { preLive: !!s.pre, checked: false, pay: s.pay }) ?? { status: filter.tab, pendingVoid: false };
      const age = ageDays(s.trx_on, today);
      const live = goLive.goLiveOn != null && ['WAITING', 'ON_TRIP', 'NEEDS_DECISION'].includes(queue.status);
      const routeId = s.default_route_id == null ? null : Number(s.default_route_id);
      return {
        key: `S${s.id}`, kind: 'SALE', id: Number(s.id), number: s.trx_number, on: s.trx_on, age,
        status: queue.status, pendingVoid: queue.pendingVoid, originId: Number(s.branch_id), origin: s.branch_name,
        destination: s.customer_name ?? 'Pelanggan tidak ditemukan', customerId: s.customer_id == null ? null : Number(s.customer_id),
        routeId, route: routeId ? routeName.get(routeId) ?? null : null, amount: Number(s.payable_amount), revised: Number(s.revision) > 1,
        link: backofficeLink(base, 'SALE', { number: s.trx_number, id: Number(s.id) }), trip: tripOf(s), tomorrowCount: Number(s.tomorrow_count ?? 0),
        ...eventOf(s, queue.status), load: null, kasirLate: false, paid: live ? paidFlag(s.pay, age, goLive.paidLateDays) : null,
      };
    }),
    ...transfers.map((t): NoteRow => {
      const status = queueOf('TRANSFER', t.flow_status, t.hris_status, { preLive: !!t.pre, checked: false, pay: 'NONE' })?.status ?? filter.tab;
      return {
        key: `T${t.id}`, kind: 'TRANSFER', id: Number(t.id), number: t.ibt_number, on: t.created_on, age: ageDays(t.created_on, today),
        status, pendingVoid: false, originId: Number(t.source_branch_id), origin: t.source_branch_name,
        destination: t.destination_branch_name, customerId: null, routeId: null, route: null, amount: null, revised: false,
        link: backofficeLink(base, 'TRANSFER', { number: t.ibt_number, id: Number(t.id) }), trip: tripOf(t), tomorrowCount: Number(t.tomorrow_count ?? 0),
        ...eventOf(t, status), load: null, kasirLate: !!t.kasir_late, paid: null,
      };
    }),
  ];
  const [loads, transferLoads] = await Promise.all([
    prepStates(rows.filter((r) => r.kind === 'SALE').map((r) => ({ transactionId: r.id, originBranchId: r.originId }))),
    transferPrepStates(rows.filter((r) => r.kind === 'TRANSFER').map((r) => r.id)),
  ]);
  rows = rows.map((r) => ({ ...r, load: (r.kind === 'SALE' ? loads : transferLoads).get(r.id) ?? null }));
  rows = rows.sort(NEWEST_FIRST.includes(filter.tab) ? (a, b) => compareQueue(b, a) : compareQueue);

  return {
    tab: filter.tab,
    tabs: QUEUE_STATUSES.filter((s) => goLive.goLiveOn != null || !GO_LIVE_TABS.includes(s) || tabCounts[s] > 0)
      .map((s) => ({ status: s, label: QUEUE_LABELS[s], count: tabCounts[s] })),
    goLive: { on: goLive.goLiveOn, paidLateDays: goLive.paidLateDays, by: goLive.byName, at: goLive.at, canSet: actor.fullAccess },
    rows, truncated: sales.length >= LIST_LIMIT || transfers.length >= LIST_LIMIT, from, today, hasBackoffice: !!backofficeLink(base, 'SALE', { number: 'x', id: 1 }),
    origins: origins.map((o) => ({ id: Number(o.id), name: o.name })), routes: routeList.filter((r) => r.active).map((r) => ({ id: r.id, name: r.name })),
    filter, canStores: can(actor, 'logistics.store.view'), canDecide, reopenDays: Number(reopenDays),
  };
}

export type StoreRow = {
  customerId: number; code: string | null; name: string; phone: string | null; address: string | null; active: boolean;
  route: string | null; note: string | null; truckNotes: number; waiting: number; lastOn: IsoDate | null;
  /** Titik toko (spec LT1 §13.4): ada titik Disetujui / usulan Menunggu. */
  hasPoint: boolean; pointPending: boolean;
};

/**
 * Daftar Data Toko (spec LT1 §12, keputusan owner F): pelanggan bukan internal yang pernah dikirimi truk (sejak
 * `logistics.delivery_from`) atau sudah diberi data pengiriman. Kata cari ≥ 2 huruf mencari semua pelanggan bukan internal.
 */
export async function storesScreen(actor: Actor | null, query: string) {
  if (!actor || !can(actor, 'logistics.store.view')) return null;
  const today = wibDate(new Date());
  const from = await deliveryFrom(today);
  const { goLiveOn } = await goLiveConfig();
  const q = query.trim();
  const searching = q.length >= 2;
  const like = `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
  const rows = await db.execute<{
    id: number; code: string | null; name: string; phone: string | null; address: string | null; active: boolean;
    route_name: string | null; delivery_note: string | null; truck_notes: number; waiting: number; last_on: string | null;
    has_point: boolean; point_pending: boolean;
  }>(sql`
    with truck as (
      select s.customer_id, count(*)::int as truck_notes,
        count(*) filter (where s.status = 'COMPLETED' and coalesce(dn.status, 'WAITING') = 'WAITING' and not ${preLiveSql(goLiveOn, sql`s.trx_on`)})::int as waiting, max(s.trx_on)::text as last_on
      from logistics.pos_truck_sales s left join logistics.delivery_notes dn on dn.kind = 'SALE' and dn.doc_id = s.id
      where s.trx_on >= ${from}::date and s.customer_id is not null group by s.customer_id
    )
    select c.id, c.code, c.name, c.phone, c.address, c.active, r.name as route_name, st.delivery_note,
      coalesce(t.truck_notes, 0) as truck_notes, coalesce(t.waiting, 0) as waiting, t.last_on,
      exists (select 1 from logistics.store_points p where p.customer_id = c.id and p.status = 'APPROVED') as has_point,
      exists (select 1 from logistics.store_points p where p.customer_id = c.id and p.status = 'PENDING') as point_pending
    from logistics.pos_customers c
    left join truck t on t.customer_id = c.id
    left join logistics.stores st on st.customer_id = c.id
    left join logistics.routes r on r.id = st.default_route_id
    where not c.is_internal_branch
      and ${searching
        ? sql`(c.name ilike ${like} or c.code ilike ${like} or c.phone ilike ${like})`
        : sql`(t.customer_id is not null or (st.id is not null and (st.default_route_id is not null or st.delivery_note is not null))
          or exists (select 1 from logistics.store_points p where p.customer_id = c.id and p.status in ('APPROVED', 'PENDING')))`}
    order by t.last_on desc nulls last, c.name
    limit ${LIST_LIMIT}`);
  const list: StoreRow[] = rows.map((r) => ({
    customerId: Number(r.id), code: r.code, name: r.name, phone: r.phone, address: r.address, active: r.active, route: r.route_name,
    note: r.delivery_note, truckNotes: Number(r.truck_notes), waiting: Number(r.waiting), lastOn: r.last_on,
    hasPoint: !!r.has_point, pointPending: !!r.point_pending,
  }));
  const [pending] = await db.execute<{ n: number }>(sql`select count(*)::int as n from logistics.store_points where status = 'PENDING'`);
  return { stores: list, query: q, searching, truncated: list.length >= LIST_LIMIT, from, pendingPoints: Number(pending?.n ?? 0) };
}

/** Rincian toko: data kasir (baca saja), data pengiriman, nota truk terakhir. */
export async function storeDetailScreen(actor: Actor | null, customerId: number) {
  if (!actor || !can(actor, 'logistics.store.view')) return null;
  const today = wibDate(new Date());
  const base = backofficeBase();
  const [customer] = await db.execute<{
    id: number; code: string | null; name: string; phone: string | null; address: string | null; active: boolean; is_internal_branch: boolean;
  }>(sql`select id, code, name, phone, address, active, is_internal_branch from logistics.pos_customers where id = ${customerId}`);
  if (!customer || customer.is_internal_branch) return { notFound: true as const };
  const [[store], routeList, notes] = await Promise.all([
    db.select().from(stores).where(eq(stores.customerId, customerId)).limit(1),
    deliveryRoutes(),
    db.execute<{ id: number; trx_number: string; branch_name: string; payable_amount: number; status: string; trx_on: string; hris_status: string | null }>(sql`
      select s.id, s.trx_number, s.branch_name, s.payable_amount, s.status, s.trx_on::text as trx_on, dn.status as hris_status
      from logistics.pos_truck_sales s left join logistics.delivery_notes dn on dn.kind = 'SALE' and dn.doc_id = s.id
      where s.customer_id = ${customerId} order by s.created_at desc limit 20`),
  ]);
  const routeId = store?.defaultRouteId ?? null;
  return {
    notFound: false as const,
    store: {
      customerId: Number(customer.id), code: customer.code, name: customer.name, phone: customer.phone, address: customer.address, active: customer.active,
      routeId, route: routeId ? routeList.find((r) => r.id === routeId)?.name ?? null : null, note: store?.deliveryNote ?? null,
    },
    routes: routeList.filter((r) => r.active || r.id === routeId).map((r) => ({ id: r.id, name: r.name })),
    notes: notes.map((n) => {
      const queue = queueOf('SALE', n.status, n.hris_status) ?? saleQueueStatus(n.status);
      return {
        id: Number(n.id), number: n.trx_number, origin: n.branch_name, amount: Number(n.payable_amount), on: n.trx_on, age: ageDays(n.trx_on, today),
        status: QUEUE_LABELS[queue.status], pendingVoid: queue.pendingVoid, link: backofficeLink(base, 'SALE', { number: n.trx_number, id: Number(n.id) }),
      };
    }),
    canManage: can(actor, 'logistics.store.manage'),
  };
}

/** Simpan rute bawaan + catatan pengiriman toko (spec LT1 §3.8, §12). Nama, HP, alamat tetap diubah di kasir. */
export async function saveStore(
  actor: Actor | null, input: { customerId: number; defaultRouteId: number | null; deliveryNote: string | null },
): Promise<ServiceResult<{ customerId: number }>> {
  if (!actor || !can(actor, 'logistics.store.manage')) return fail(403, FORBIDDEN);
  const note = cleanStoreNote(input.deliveryNote);
  if (!note.ok) return fail(400, note.error);
  const [customer] = await db.execute<{ is_internal_branch: boolean }>(sql`
    select is_internal_branch from logistics.pos_customers where id = ${input.customerId}`);
  if (!customer) return fail(404, 'Pelanggan tidak ditemukan di kasir.');
  if (customer.is_internal_branch) return fail(400, 'Pelanggan internal (cabang) bukan toko; kiriman ke cabang lewat PO Internal.');
  const [current] = await db.select().from(stores).where(eq(stores.customerId, input.customerId)).limit(1);
  if (input.defaultRouteId != null) {
    const [route] = await db.select().from(routes).where(eq(routes.id, input.defaultRouteId)).limit(1);
    if (!route || route.kind !== 'DELIVERY') return fail(400, 'Pilih rute kirim.');
    if (!route.active && current?.defaultRouteId !== route.id) return fail(400, `Rute ${route.name} sudah nonaktif.`);
  }
  const now = new Date();
  await db.insert(stores).values({
    customerId: input.customerId, defaultRouteId: input.defaultRouteId, deliveryNote: note.value, createdByAccountId: actor.accountId,
  }).onConflictDoUpdate({
    target: stores.customerId,
    set: { defaultRouteId: input.defaultRouteId, deliveryNote: note.value, updatedByAccountId: actor.accountId, updatedAt: now },
  });
  return { ok: true, data: { customerId: input.customerId } };
}
