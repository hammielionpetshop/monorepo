import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { selfTripEvents, selfTripPayments, selfTrips, selfTripStops, visitReports } from '@petshop/logistics';
import { db } from '@/lib/db';
import { can, hasAction, type Actor, type ServiceResult, type Tx } from '@/modules/access';
import { saveUpload } from '@/modules/files';
import { notify } from '@/modules/notifications';
import { settingOn } from '@/modules/settings';
import { VISIT_REASONS, visitReason, type VisitOutcome } from '../rules/driver-trip';
import { rupiah } from '../rules/rates';
import {
  GAP_REASONS, SELF_AUTO_CLOSE_REASON, SELF_STOP_LABELS, SELF_TRIP_LABELS, autoClosed, cashLate, cashOf, cleanGapReason, gapMinutes, isVoided, photoDeadlinePassed, selfTripNumber,
  stageWaitProblem, stopsProblem, type SelfStopStatus, type SelfTripStatus,
} from '../rules/self-delivery';
import { SELF_DECISION_LABELS, SELF_EVENT_LABELS, tripLate, type SelfDecision, type SelfEventKind } from '../rules/self-delivery-office';
import { PAYMENT_LABELS, REPORT_LABELS, billOf, cleanPayment, cleanPromise, leftToCollect, type PaymentMethod, type ReportKind } from '../rules/store-payments';
import { addDays, validPoint, wibClock, wibDate, type IsoDate } from '../rules/trip';
import { FORBIDDEN, accountsOf, fail, isUniqueViolation, peopleNames, type Executor } from './data';
import { noteItemsOf } from './note-items';
import type { NoteItemOption } from '../rules/report-items';
import { distanceFromPoint, pointsOf } from './store-points';

// Antar sendiri di HP pengantar (spec LT1 §15.2, LT3b). Tugas antar dibaca hidup dari nota kasir "Diantar kurir cabang"
// (view logistics.pos_courier_sales); perjalanan, tujuan, dan cara bayar milik HRIS. Bukan trip truk: tanpa ritase/upah.

const RUN = 'logistics.self_delivery.run';
/** Owner 12 Des 2026: semua karyawan yang bisa absen boleh mengantar nota kurir cabangnya (tanpa hak jabatan khusus). */
const STAFF = 'attendance.self.check';
const CASH = 'logistics.self_delivery.cash_receive';
const VIEW = 'logistics.self_delivery.view';
const MANAGE = 'logistics.self_delivery.manage';
/** Tujuan yang masih memegang nota (tidak bisa dibawa lagi): Belum, Terkirim, Gagal yang belum diputuskan Kirim ulang. */
export const LIVE_STOP = sql.raw(`(x.status in ('OPEN', 'DELIVERED') or (x.status = 'FAILED' and x.decision is distinct from 'RESEND'))`);
const ids = (values: number[]) => sql.join((values.length ? values : [-1]).map((v) => sql`${v}`), sql`, `);
const stamp = (at: Date | null) => (at ? `${wibDate(at)} ${wibClock(at)}` : null);

type Point = { latitude?: number | null; longitude?: number | null; accuracy?: number | null };
function cleanPoint(point: Point | null | undefined) {
  return point && validPoint(point.latitude, point.longitude)
    ? { latitude: point.latitude as number, longitude: point.longitude as number, accuracy: point.accuracy != null ? Math.round(point.accuracy) : null }
    : null;
}

class Rollback extends Error {
  constructor(readonly status: 400 | 403 | 404 | 409, message: string) { super(message); }
}

export type HomeBranch = { id: number; name: string; kasirBranchId: number };

/** Cabang HRIS penempatan pelaku yang punya cabang kasir. */
export async function homeBranch(actor: Actor): Promise<HomeBranch | null> {
  if (actor.branchId == null) return null;
  const [row] = await db.execute<{ id: number; name: string; kasir_branch_id: number | null }>(sql`
    select id, name, kasir_branch_id from hris.branches where id = ${actor.branchId}`);
  return row?.kasir_branch_id != null ? { id: Number(row.id), name: row.name, kasirBranchId: Number(row.kasir_branch_id) } : null;
}

export type DeliveryBranch = HomeBranch & { help: { since: string } | null };

/**
 * Cabang tempat pelaku mengantar sekarang (owner 12 Des 2026): cabang Perbantuan yang masih berlaku (hari ini, belum
 * diakhiri, masih absen Masuk; sama dengan Siapkan Kiriman), atau penempatannya. Tunai nota cabang itu masuk laci cabang itu.
 */
export async function deliveryBranch(actor: Actor, now: Date = new Date(), executor: Executor = db): Promise<DeliveryBranch | null> {
  const [help] = await executor.execute<{ id: number; name: string; kasir_branch_id: number; started_at: Date }>(sql`
    select b.id, b.name, b.kasir_branch_id, h.started_at from logistics.load_helps h join hris.branches b on b.id = h.branch_id
    where h.employee_id = ${actor.personId} and h.started_on = ${wibDate(now)}::date and h.ended_at is null and b.kasir_branch_id is not null
    limit 1`);
  if (help && await onDuty(actor.personId, now, executor)) {
    return { id: Number(help.id), name: help.name, kasirBranchId: Number(help.kasir_branch_id), help: { since: wibClock(new Date(help.started_at)) } };
  }
  const home = await homeBranch(actor);
  return home ? { ...home, help: null } : null;
}

/** Boleh mengantar nota kurir cabang ini: pemegang hak Antar Sendiri, atau karyawan yang bisa absen (owner 12 Des 2026). */
const mayRun = (actor: Actor, branchId: number) => can(actor, RUN, { branchId }) || hasAction(actor, STAFF);

/**
 * Cabang yang bisa dibantu (Perbantuan): cabang aktif yang punya kasir dan bukan penempatan sendiri. Dipakai Siapkan
 * Kiriman dan Antar Sendiri (owner 12 Des 2026: cabang A minta tolong karyawan cabang B mengantar).
 */
export async function helpableBranches(actor: Actor, executor: Executor = db): Promise<HomeBranch[]> {
  const rows = await executor.execute<{ id: number; name: string; kasir_branch_id: number }>(sql`
    select id, name, kasir_branch_id from hris.branches where active and kasir_branch_id is not null and merged_into_branch_id is null
      and id <> ${actor.branchId ?? -1} order by name`);
  return rows.map((r) => ({ id: Number(r.id), name: r.name, kasirBranchId: Number(r.kasir_branch_id) }));
}

/**
 * Pesan bila nota baru saja dibawa orang lain (dua orang menekan Mulai antar bersamaan): sebut siapa dan jam Foto 1-nya.
 * Kunci unik self_trip_stops_live tetap penjaganya.
 */
async function takenMessage(transactionIds: number[], executor: Executor = db): Promise<string | null> {
  const [row] = await executor.execute<{ trx_number: string; employee_id: number; started_at: Date }>(sql`
    select x.trx_number, t.employee_id, t.started_at from logistics.self_trip_stops x join logistics.self_trips t on t.id = x.trip_id
    where x.transaction_id in (${ids(transactionIds)}) and ${LIVE_STOP} order by x.id limit 1`);
  if (!row) return null;
  const who = (await peopleNames()).get(Number(row.employee_id)) ?? 'orang lain';
  return `Nota ${row.trx_number} sudah dibawa ${who} (Foto 1 pukul ${wibClock(new Date(row.started_at))}). Muat ulang daftar.`;
}

/**
 * Sudah absen masuk dan belum pulang (LOG-110). Hari kemarin yang belum pulang masih berlaku sampai batas absen pulang
 * (KEH-18), sama dengan hari aktif di modul Kehadiran.
 */
export async function onDuty(employeeId: number, now: Date, executor: Executor = db): Promise<boolean> {
  const today = wibDate(now);
  const rows = await executor.execute<{ work_date: string; has_in: boolean; has_out: boolean }>(sql`
    select d.work_date::text as work_date,
      exists (select 1 from hris.attendance_records r where r.day_id = d.id and r.kind = 'IN') as has_in,
      exists (select 1 from hris.attendance_records r where r.day_id = d.id and r.kind = 'OUT') as has_out
    from hris.attendance_days d
    where d.employee_id = ${employeeId} and d.work_date in (${today}::date, ${addDays(today, -1)}::date)
    order by d.work_date desc`);
  const todayRow = rows.find((r) => String(r.work_date).slice(0, 10) === today);
  if (todayRow) return todayRow.has_in && !todayRow.has_out;
  const previous = rows[0];
  if (!previous || !previous.has_in || previous.has_out) return false;
  const workDate = String(previous.work_date).slice(0, 10);
  const cutoff = Number(await settingOn<number>('attendance.out_cutoff_hour', workDate, {}, executor));
  return now < new Date(`${addDays(workDate, 1)}T${String(cutoff).padStart(2, '0')}:00:00+07:00`);
}

/** Nomor perjalanan antar sendiri yang masih berjalan milik orang ini (satu perjalanan berjalan per orang). */
export async function runningSelfTripNumber(employeeId: number, executor: Executor = db): Promise<string | null> {
  const [row] = await executor.select({ number: selfTrips.number }).from(selfTrips)
    .where(and(eq(selfTrips.employeeId, employeeId), eq(selfTrips.status, 'RUNNING'))).limit(1);
  return row?.number ?? null;
}

/**
 * Absen Pulang selama perjalanan antar sendiri belum Foto 3 (owner 9 Des 2026, mengganti penolakan LOG-110): Pulang
 * tetap dicatat. Semua tujuan sudah Foto 2 dan nota yang Terkirim lunas di kasir → perjalanan ditutup otomatis bertanda
 * lupa Foto 3 (tunai yang sudah dicatat tetap diterima laci). Selain itu perjalanan tetap berjalan dan pemegang hak
 * kantor cabang itu diberi tahu. Mengembalikan peringatan untuk layar absen, atau null bila tidak ada perjalanan.
 */
export async function selfTripAtClockOut(employeeId: number, accountId: number, tx: Tx): Promise<string | null> {
  const [trip] = await tx.select().from(selfTrips)
    .where(and(eq(selfTrips.employeeId, employeeId), eq(selfTrips.status, 'RUNNING'))).for('update').limit(1);
  if (!trip) return null;
  const stops = await tx.select().from(selfTripStops).where(eq(selfTripStops.tripId, trip.id));
  const open = stops.filter((s) => s.status === 'OPEN').length;
  const delivered = stops.filter((s) => s.status === 'DELIVERED').map((s) => s.transactionId);
  const bills = await billsOf(delivered, tx);
  const unpaid = delivered.filter((id) => (bills.get(id) ?? 0) > 0).length;
  const now = new Date();
  if (open || unpaid) {
    const why = [open ? `${open} tujuan belum Foto 2` : null, unpaid ? `${unpaid} nota belum lunas di kasir` : null].filter(Boolean).join(' dan ');
    await notify(tx, (await branchAccounts(trip.branchId, MANAGE)).filter((a) => a !== accountId), {
      kind: 'logistics.self_forgot', title: `Pengantar absen Pulang, perjalanan antar ${trip.number} belum Foto 3`,
      body: `${why}. Perjalanan tetap berjalan: minta PJ menyelesaikannya, atau Tutup perjalanan dengan alasan.`,
      link: '/logistics/self-delivery/office', entity: 'self_trip', entityId: trip.id,
    }, accountId);
    return `Perjalanan antar ${trip.number} belum Foto 3 (${why}). Perjalanan tetap berjalan: selesaikan di menu Antar Sendiri. Kepala Toko sudah diberi tahu.`;
  }
  const payments = await tx.select({ method: selfTripPayments.method, receivedAmount: selfTripPayments.receivedAmount })
    .from(selfTripPayments).where(and(eq(selfTripPayments.tripId, trip.id), isNull(selfTripPayments.replacedAt)));
  const cash = cashOf(payments);
  await tx.update(selfTrips).set({
    status: 'CLOSED', closedAt: now, closedByEmployeeId: employeeId, closedByAccountId: accountId, closeReason: SELF_AUTO_CLOSE_REASON, cashAmount: cash,
  }).where(eq(selfTrips.id, trip.id));
  await tx.insert(selfTripEvents).values({ tripId: trip.id, kind: 'CLOSED', reason: SELF_AUTO_CLOSE_REASON, byEmployeeId: employeeId, byAccountId: accountId, at: now });
  if (cash > 0) {
    await notify(tx, (await branchAccounts(trip.branchId, CASH)).filter((a) => a !== accountId), {
      kind: 'logistics.self_cash', title: `Terima tunai ${rupiah(cash)} dari antar ${trip.number}`,
      body: 'Pengantar lupa Foto 3; perjalanan ditutup otomatis saat absen Pulang. Hitung uangnya, masukkan ke laci, lalu tekan Sudah diterima.',
      link: '/logistics/self-delivery/office?tab=CASH', entity: 'self_trip', entityId: trip.id,
    }, accountId);
  }
  return `Anda lupa Foto 3 (kembali di cabang) untuk perjalanan antar ${trip.number}. Perjalanan ditutup otomatis.`
    + `${cash > 0 ? ` Serahkan tunai ${rupiah(cash)} ke laci cabang.` : ''} Lain kali ambil Foto 3 sebelum absen Pulang.`;
}

/**
 * Peringatan diulang saat absen Masuk (owner 9 Des 2026): perjalanan yang ditutup otomatis karena lupa Foto 3 sejak
 * absen Masuk sebelumnya, dan perjalanan yang masih berjalan. Dipanggil sebelum absen Masuk hari ini dicatat.
 */
export async function selfTripReminderAtClockIn(employeeId: number, tx: Tx): Promise<string | null> {
  const rows = await tx.execute<{ number: string; status: string }>(sql`
    select t.number, t.status from logistics.self_trips t
    where t.employee_id = ${employeeId} and (t.status = 'RUNNING' or (t.status = 'CLOSED' and t.closed_by_employee_id = t.employee_id
      and t.close_reason = ${SELF_AUTO_CLOSE_REASON} and t.closed_at > coalesce((
        select max(r.recorded_at) from hris.attendance_records r join hris.attendance_days d on d.id = r.day_id
        where d.employee_id = ${employeeId} and r.kind = 'IN'), '-infinity'::timestamptz)))
    order by t.started_at`);
  const running = rows.filter((r) => r.status === 'RUNNING').map((r) => r.number);
  const forgot = rows.filter((r) => r.status === 'CLOSED').map((r) => r.number);
  const parts = [
    forgot.length ? `Kemarin Anda lupa Foto 3 untuk perjalanan antar ${forgot.join(', ')} (ditutup otomatis). Ambil Foto 3 setiap kembali di cabang.` : null,
    running.length ? `Perjalanan antar ${running.join(', ')} masih berjalan (belum Foto 3). Selesaikan di menu Antar Sendiri.` : null,
  ];
  return parts.filter(Boolean).join(' ') || null;
}

/** Akun karyawan aktif di cabang ini yang jabatannya memegang hak itu (tanpa Pemilik/GM full_access, agar tidak ramai). */
export async function branchAccounts(branchId: number, action: string): Promise<number[]> {
  const rows = await db.execute<{ employee_id: number }>(sql`
    select distinct cp.employee_id from hris.current_placements cp
    join hris.positions p on p.id = cp.position_id and p.active
    join hris.position_grants g on g.position_id = p.id and g.action = ${action}
    where cp.active and cp.branch_id = ${branchId}`);
  return accountsOf(rows.map((r) => Number(r.employee_id)));
}

export type SaleRow = {
  id: number; trx_number: string; branch_id: number; customer_id: number | null; customer_name: string | null; customer_phone: string | null;
  address: string | null; payable_amount: number; status: string; courier_id: number | null; courier_name: string | null; trx_on: string;
  created_at: Date; courier_employee_id: number | null; courier_employee_name: string | null; tomorrow_count: number;
};

/** Nota kurir cabang yang belum dibawa / sudah Kirim Besok (tanpa tujuan berlaku), sejak tanggal mulai antar sendiri. */
export async function openSales(kasirBranchId: number | number[], executor: Executor, only: number[] | null = null): Promise<SaleRow[]> {
  const from = String(await settingOn<string>('logistics.self_delivery_from', wibDate(new Date()), {}, executor));
  return executor.execute<SaleRow>(sql`
    select s.id, s.trx_number, s.branch_id, s.customer_id, s.customer_name, s.customer_phone, s.address, s.payable_amount, s.status,
      s.courier_id, s.courier_name, s.trx_on::text as trx_on, s.created_at, l.employee_id as courier_employee_id, e.name as courier_employee_name,
      (select count(*)::int from logistics.self_trip_stops x where x.transaction_id = s.id and (x.status = 'TOMORROW' or x.decision = 'RESEND')) as tomorrow_count
    from logistics.pos_courier_sales s
    left join hris.pos_groomer_links l on l.pos_groomer_id = s.courier_id and l.released_at is null
    left join hris.employees e on e.id = l.employee_id
    where s.branch_id in (${ids(Array.isArray(kasirBranchId) ? kasirBranchId : [kasirBranchId])}) and s.trx_on >= ${from}::date
      and s.status not in ('VOIDED', 'PENDING_VOID')
      and not exists (select 1 from logistics.self_trip_stops x where x.transaction_id = s.id and ${LIVE_STOP})
      ${only ? sql`and s.id in (${ids(only)})` : sql``}
    order by s.created_at asc, s.id asc limit 200`);
}

export type SelfTask = {
  transactionId: number; trxNumber: string; destination: string; phone: string | null; address: string | null; amount: number;
  trxOn: IsoDate; at: string; courier: string; mine: boolean; tomorrowCount: number;
};

const destinationOf = (r: Pick<SaleRow, 'customer_name' | 'trx_number'>) => r.customer_name ?? `Umum (${r.trx_number})`;
const courierLabel = (r: SaleRow) => r.courier_employee_name ?? (r.courier_name ? `${r.courier_name} (belum dipasangkan)` : 'Tanpa pengantar');

/** Sisa piutang kasir per nota (belum PAID). Nota Umum / lunas = 0. */
async function billsOf(transactionIds: number[], executor: Executor): Promise<Map<number, number>> {
  const rows = transactionIds.length ? await executor.execute<{ transaction_id: number; remaining_amount: number }>(sql`
    select transaction_id, remaining_amount from logistics.pos_customer_debts where transaction_id in (${ids(transactionIds)}) and status <> 'PAID'`) : [];
  return new Map(transactionIds.map((id) => [id, billOf(rows.filter((r) => Number(r.transaction_id) === id).map((r) => Number(r.remaining_amount)))]));
}

/**
 * Mulai antar (Foto 1 ambil barang, LOG-43): PJ = pemotret. Nota cabang penempatan, atau cabang Perbantuan yang berlaku
 * (owner 12 Des 2026). Nota bukan milik pengantar ini bertanda "pengantar beda dengan kasir".
 */
export async function startSelfTrip(actor: Actor | null, input: { transactionIds: number[]; point?: Point | null }, photo: File | null): Promise<ServiceResult<{ id: number }>> {
  if (!actor) return fail(403, FORBIDDEN);
  const branch = await deliveryBranch(actor);
  if (!branch || !mayRun(actor, branch.id)) return fail(403, 'Anda tidak berhak mengantar sendiri di cabang ini.');
  const problem = stopsProblem(input.transactionIds);
  if (problem) return fail(400, problem);
  const now = new Date();
  if (!(await onDuty(actor.personId, now))) return fail(409, 'Mulai antar hanya bisa sesudah absen masuk dan sebelum absen pulang.');
  if (await runningSelfTripNumber(actor.personId)) return fail(409, 'Anda masih punya perjalanan antar yang berjalan. Selesaikan dulu (Foto 3).');
  const upload = await saveUpload(actor, photo);
  if (!upload.ok) return upload;
  const point = cleanPoint(input.point);
  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('logistics.self_trip'))`);
      const sales = await openSales(branch.kasirBranchId, tx, input.transactionIds);
      if (sales.length !== input.transactionIds.length) {
        const taken = await takenMessage(input.transactionIds.filter((id) => !sales.some((s) => Number(s.id) === id)), tx);
        return fail(409, taken ?? 'Ada nota yang dibatalkan di kasir, atau bukan nota kurir cabang ini. Muat ulang daftar.');
      }
      const today = wibDate(now);
      const [{ n }] = await tx.execute<{ n: number }>(sql`
        select count(*)::int as n from logistics.self_trips where (started_at at time zone 'Asia/Jakarta')::date = ${today}::date`);
      const [trip] = await tx.insert(selfTrips).values({
        number: selfTripNumber(today, Number(n) + 1), branchId: branch.id, kasirBranchId: branch.kasirBranchId, employeeId: actor.personId,
        accountId: actor.accountId, startedAt: now, pickupPhotoFileId: upload.data.id,
        startLatitude: point?.latitude ?? null, startLongitude: point?.longitude ?? null, startAccuracyM: point?.accuracy ?? null,
      }).returning({ id: selfTrips.id });
      await tx.insert(selfTripStops).values(sales.map((s) => ({
        tripId: trip.id, transactionId: Number(s.id), trxNumber: s.trx_number, customerId: s.customer_id != null ? Number(s.customer_id) : null,
        destinationName: destinationOf(s), amountAtStart: Number(s.payable_amount), addedAt: now,
        courierMismatch: s.courier_employee_id == null || Number(s.courier_employee_id) !== actor.personId,
      })));
      return { ok: true as const, data: { id: trip.id } };
    });
  } catch (error) {
    if (isUniqueViolation(error, 'self_trip_stops_live')) return fail(409, (await takenMessage(input.transactionIds)) ?? 'Ada nota yang baru saja dibawa orang lain. Muat ulang daftar.');
    if (isUniqueViolation(error, 'self_trips_one_running')) return fail(409, 'Anda masih punya perjalanan antar yang berjalan.');
    throw error;
  }
}

/** Perjalanan berjalan milik PJ ini, dikunci untuk diubah. */
async function lockedRunning(tx: Tx, actor: Actor, tripId: number) {
  const [trip] = await tx.select().from(selfTrips).where(eq(selfTrips.id, tripId)).for('update').limit(1);
  if (!trip) throw new Rollback(404, 'Perjalanan antar tidak ditemukan.');
  if (trip.employeeId !== actor.personId) throw new Rollback(403, 'Hanya PJ perjalanan ini yang bisa melakukannya.');
  if (trip.status !== 'RUNNING') throw new Rollback(409, 'Perjalanan ini sudah kembali (Foto 3).');
  return trip;
}

/** Jam tahap terakhir: Foto 1 atau tujuan terakhir yang selesai. */
async function lastStageAt(tx: Executor, trip: { id: number; startedAt: Date }): Promise<Date> {
  const [row] = await tx.execute<{ at: Date | null }>(sql`select max(done_at) as at from logistics.self_trip_stops where trip_id = ${trip.id}`);
  const last = row?.at ? new Date(row.at) : null;
  return last && last > trip.startedAt ? last : trip.startedAt;
}

export type SelfStopInput = {
  outcome: 'DELIVERED' | VisitOutcome; reasonCode?: string | null; note?: string | null; point?: Point | null;
  payment?: { method?: string | null; partialAmount?: number | null; promiseDate?: string | null } | null;
};

/**
 * Sampai di tujuan (Foto 2, LOG-43, 117): Terkirim + cara bayar (tagihan = sisa piutang kasir nota itu), Kirim Besok (nota kembali
 * ke daftar tugas), atau Gagal (menunggu keputusan cabang asal, LOG-56). Tiap tahap paling sedikit sekian menit.
 */
export async function selfStopOutcome(actor: Actor | null, tripId: number, stopId: number, input: SelfStopInput, photo: File | null, proof: File | null): Promise<ServiceResult> {
  if (!actor) return fail(403, FORBIDDEN);
  if (input.outcome !== 'DELIVERED' && !(input.outcome in VISIT_REASONS)) return fail(400, 'Pilih hasil kunjungan.');
  const reason = input.outcome === 'DELIVERED' ? null : visitReason(input.outcome, input.reasonCode ?? '', input.note);
  if (reason && !reason.ok) return fail(400, reason.error);
  const [peek] = await db.select().from(selfTrips).where(eq(selfTrips.id, tripId)).limit(1);
  if (!peek || peek.employeeId !== actor.personId) return fail(404, 'Perjalanan antar tidak ditemukan.');
  const now = new Date();
  const minMinutes = Number(await settingOn<number>('logistics.self_stage_min_minutes', wibDate(now)));
  const early = stageWaitProblem(await lastStageAt(db, peek), now, minMinutes);
  if (early) return fail(409, early);
  const upload = await saveUpload(actor, photo);
  if (!upload.ok) return upload;
  let proofId: string | null = null;
  if (input.outcome === 'DELIVERED' && input.payment?.method === 'TRANSFER') {
    const proofUpload = await saveUpload(actor, proof);
    if (!proofUpload.ok) return fail(400, proof ? proofUpload.error : 'Foto bukti transfer wajib.');
    proofId = proofUpload.data.id;
  }
  const point = cleanPoint(input.point);
  try {
    return await db.transaction(async (tx) => {
      const trip = await lockedRunning(tx, actor, tripId);
      const [stop] = await tx.select().from(selfTripStops).where(and(eq(selfTripStops.id, stopId), eq(selfTripStops.tripId, tripId))).for('update').limit(1);
      if (!stop) throw new Rollback(404, 'Tujuan tidak ditemukan di perjalanan ini.');
      if (stop.status !== 'OPEN') throw new Rollback(409, 'Tujuan ini sudah diproses.');
      const again = stageWaitProblem(await lastStageAt(tx, trip), now, minMinutes);
      if (again) throw new Rollback(409, again);
      let distanceM: number | null = null;
      if (input.outcome === 'DELIVERED') {
        const [sale] = await tx.execute<{ status: string }>(sql`select status from logistics.pos_courier_sales where id = ${stop.transactionId}`);
        if (!sale || isVoided(sale.status)) throw new Rollback(409, `Nota ${stop.trxNumber} dibatalkan di kasir. Pilih Gagal (Batal pesan) atau hubungi Kepala Toko.`);
        const bill = (await billsOf([stop.transactionId], tx)).get(stop.transactionId) ?? 0;
        const clean = cleanPayment(bill, input.payment?.method, input.payment?.partialAmount);
        if (!clean.ok) throw new Rollback(400, clean.error);
        if (clean.method === 'TRANSFER' && !proofId) throw new Rollback(400, 'Foto bukti transfer wajib.');
        const promise = cleanPromise(clean.method, input.payment?.promiseDate, wibDate(now));
        if (!promise.ok) throw new Rollback(400, promise.error);
        await tx.insert(selfTripPayments).values({
          stopId, tripId, transactionId: stop.transactionId, customerId: stop.customerId, method: clean.method, billAmount: bill,
          receivedAmount: clean.received, proofPhotoFileId: clean.method === 'TRANSFER' ? proofId : null, promiseDate: promise.date,
          recordedByEmployeeId: actor.personId, recordedByAccountId: actor.accountId, recordedAt: now,
        });
        distanceM = await distanceFromPoint(tx, stop.customerId, point);
      }
      await tx.update(selfTripStops).set({
        status: input.outcome, reasonCode: reason?.ok ? reason.code : null, reasonText: reason?.ok ? reason.text : null, photoFileId: upload.data.id,
        doneAt: now, doneByEmployeeId: actor.personId, latitude: point?.latitude ?? null, longitude: point?.longitude ?? null,
        accuracyM: point?.accuracy ?? null, distanceM,
      }).where(eq(selfTripStops.id, stopId));
      if (input.outcome === 'FAILED' && reason?.ok) {
        await notify(tx, await branchAccounts(trip.branchId, VIEW), {
          kind: 'logistics.self_failed', title: `Antar ${stop.trxNumber} ke ${stop.destinationName} gagal (${trip.number})`,
          body: `${reason.text}. Barang dibawa kembali ke cabang; keputusan kirim ulang atau batal menyusul.`,
          link: '/logistics/self-delivery/office?tab=FAILED', entity: 'self_trip_stop', entityId: stopId,
        }, actor.accountId);
      }
      return { ok: true as const, data: undefined };
    });
  } catch (error) {
    if (error instanceof Rollback) return fail(error.status, error.message);
    throw error;
  }
}

/**
 * Kembali di cabang (Foto 3, LOG-43, 128): semua tujuan sudah diproses, tiap tahap ≥ batas, selisih lama berangkat dan
 * kembali ≥ batas wajib alasan. Tunai dicatat untuk diterima laci cabang; penerima di cabang diberi tahu.
 */
export async function finishSelfTrip(actor: Actor | null, tripId: number, input: { gapReason?: string | null; gapNote?: string | null; point?: Point | null }, photo: File | null): Promise<ServiceResult<{ cash: number }>> {
  if (!actor) return fail(403, FORBIDDEN);
  const [peek] = await db.select().from(selfTrips).where(eq(selfTrips.id, tripId)).limit(1);
  if (!peek || peek.employeeId !== actor.personId) return fail(404, 'Perjalanan antar tidak ditemukan.');
  const stops = await db.select().from(selfTripStops).where(eq(selfTripStops.tripId, tripId));
  const open = stops.filter((s) => s.status === 'OPEN');
  if (open.length) return fail(409, `Masih ada ${open.length} tujuan. Pilih Terkirim, Kirim Besok, atau Gagal dulu.`);
  const now = new Date();
  const today = wibDate(now);
  const [minMinutes, limit] = await Promise.all([
    settingOn<number>('logistics.self_stage_min_minutes', today).then(Number), settingOn<number>('logistics.self_gap_minutes', today).then(Number),
  ]);
  const early = stageWaitProblem(await lastStageAt(db, peek), now, minMinutes);
  if (early) return fail(409, early);
  const done = stops.map((s) => s.doneAt!).sort((a, b) => a.getTime() - b.getTime());
  const gap = gapMinutes(peek.startedAt, done[0], done[done.length - 1], now);
  const gapReason = cleanGapReason(gap, limit, input.gapReason, input.gapNote);
  if (!gapReason.ok) return fail(400, gapReason.error);
  const upload = await saveUpload(actor, photo);
  if (!upload.ok) return upload;
  const point = cleanPoint(input.point);
  try {
    return await db.transaction(async (tx) => {
      const trip = await lockedRunning(tx, actor, tripId);
      const [left] = await tx.execute<{ n: number }>(sql`select count(*)::int as n from logistics.self_trip_stops where trip_id = ${tripId} and status = 'OPEN'`);
      if (Number(left.n)) throw new Rollback(409, 'Masih ada tujuan yang belum diproses.');
      const payments = await tx.select({ method: selfTripPayments.method, receivedAmount: selfTripPayments.receivedAmount })
        .from(selfTripPayments).where(and(eq(selfTripPayments.tripId, tripId), isNull(selfTripPayments.replacedAt)));
      const cash = cashOf(payments);
      await tx.update(selfTrips).set({
        status: 'DONE', returnedAt: now, returnPhotoFileId: upload.data.id, returnLatitude: point?.latitude ?? null,
        returnLongitude: point?.longitude ?? null, returnAccuracyM: point?.accuracy ?? null, gapReason: gapReason.text,
        gapMinutes: gap, cashAmount: cash,
      }).where(eq(selfTrips.id, tripId));
      if (cash > 0) {
        await notify(tx, await branchAccounts(trip.branchId, CASH), {
          kind: 'logistics.self_cash', title: `Terima tunai ${rupiah(cash)} dari antar ${trip.number}`,
          body: 'Hitung uangnya, masukkan ke laci, lalu tekan Sudah diterima di Antar Sendiri.',
          link: '/logistics/self-delivery', entity: 'self_trip', entityId: tripId,
        }, actor.accountId);
      }
      return { ok: true as const, data: { cash } };
    });
  } catch (error) {
    if (error instanceof Rollback) return fail(error.status, error.message);
    throw error;
  }
}

/** Tunai antar sendiri diterima laci cabang asal (LOG-128): karyawan cabang itu yang bertugas, bukan PJ. */
export async function receiveSelfCash(actor: Actor | null, tripId: number): Promise<ServiceResult> {
  if (!actor) return fail(403, FORBIDDEN);
  return db.transaction(async (tx) => {
    const [trip] = await tx.select().from(selfTrips).where(eq(selfTrips.id, tripId)).for('update').limit(1);
    if (!trip) return fail(404, 'Perjalanan antar tidak ditemukan.');
    if (!can(actor, CASH, { branchId: trip.branchId })) return fail(403, FORBIDDEN);
    if (trip.employeeId === actor.personId) return fail(403, 'Uang yang Anda bawa sendiri diterima rekan cabang.');
    if (trip.status === 'RUNNING' || trip.cashAmount <= 0) return fail(409, 'Perjalanan ini tidak membawa uang tunai.');
    if (trip.cashReceivedAt) return fail(409, 'Uang ini sudah diterima.');
    await tx.update(selfTrips).set({ cashReceivedAt: new Date(), cashReceivedByEmployeeId: actor.personId, cashReceivedByAccountId: actor.accountId })
      .where(eq(selfTrips.id, tripId));
    return { ok: true as const, data: undefined };
  });
}

export type SelfReportView = { id: number; label: string; note: string | null; photoUrl: string; closeNote: string | null; carriedBack: boolean };
export type SelfStopView = {
  id: number; trxNumber: string; destination: string; customerId: number | null; phone: string | null; address: string | null; amount: number;
  status: SelfStopStatus; statusLabel: string; reason: string | null; doneAt: string | null; courierMismatch: boolean; voided: boolean;
  bill: number;
  payment: {
    method: PaymentMethod; label: string; bill: number; received: number; left: number; promiseDate: string | null; correctionReason: string | null;
  } | null;
  /** Lapor masalah / retur dari tujuan ini (spec LT1 §15.4 butir 3). */
  reports: SelfReportView[];
  /** Isi nota tujuan Terkirim selama perjalanan berjalan: pilihan barang Lapor masalah (Logistik Tahap 4). */
  items: NoteItemOption[];
  officeClosed: boolean; decision: { kind: SelfDecision; label: string; reason: string | null; at: string } | null; backofficeUrl: string | null;
  distanceM: number | null; mapUrl: string | null; hasPoint: boolean; pointPending: boolean; photoUrl: string | null; proofUrl: string | null;
};
export type SelfTripView = {
  id: number; number: string; status: SelfTripStatus; statusLabel: string; branch: string; pj: string; employeeId: number;
  startedAt: string; returnedAt: string | null; gapReason: string | null; gapMinutes: number | null;
  cash: number; cashReceived: { by: string; at: string } | null; cashLate: boolean;
  closed: { by: string; at: string; reason: string; auto: boolean } | null; late: boolean; branchId: number;
  events: { kind: SelfEventKind; label: string; text: string; at: string }[];
  pickupUrl: string; returnUrl: string | null; stops: SelfStopView[];
};

export async function tripViews(rows: (typeof selfTrips.$inferSelect)[], executor: Executor = db): Promise<SelfTripView[]> {
  if (!rows.length) return [];
  const tripIds = rows.map((t) => t.id);
  const base = (process.env.BACKOFFICE_PUBLIC_URL ?? '').trim().replace(/\/+$/, '');
  const boRoot = /^https?:\/\/[^/\s]+$/.test(base) ? base : null;
  const [stops, payments, people, branches, events, reports] = await Promise.all([
    executor.select().from(selfTripStops).where(inArray(selfTripStops.tripId, tripIds)).orderBy(asc(selfTripStops.id)),
    executor.select().from(selfTripPayments).where(and(inArray(selfTripPayments.tripId, tripIds), isNull(selfTripPayments.replacedAt))),
    peopleNames(),
    executor.execute<{ id: number; name: string }>(sql`select id, name from hris.branches where id in (${ids([...new Set(rows.map((t) => t.branchId))])})`),
    executor.select().from(selfTripEvents).where(inArray(selfTripEvents.tripId, tripIds)).orderBy(asc(selfTripEvents.id)),
    executor.execute<{ id: number; self_stop_id: number; kind: string; note: string | null; close_note: string | null; carried_back: boolean }>(sql`
      select id, self_stop_id, kind, note, close_note, carried_back from logistics.visit_reports where self_trip_id in (${ids(tripIds)}) order by id`),
  ]);
  const txIds = stops.map((s) => s.transactionId);
  const running = new Set(rows.filter((t) => t.status === 'RUNNING').map((t) => t.id));
  const reportable = stops.filter((s) => running.has(s.tripId) && s.status === 'DELIVERED');
  const [sales, bills, points, noteItems] = await Promise.all([
    txIds.length ? executor.execute<{ id: number; status: string; customer_phone: string | null; address: string | null }>(sql`
      select id, status, customer_phone, address from logistics.pos_courier_sales where id in (${ids(txIds)})`) : [],
    billsOf(stops.filter((s) => s.status === 'OPEN').map((s) => s.transactionId), executor),
    pointsOf(stops.map((s) => s.customerId).filter((c): c is number => c != null), executor),
    noteItemsOf(reportable.map((s) => ({ kind: 'SALE' as const, docId: s.transactionId, number: s.trxNumber })), executor),
  ]);
  const sale = new Map(sales.map((s) => [Number(s.id), s]));
  const branchName = new Map(branches.map((b) => [Number(b.id), b.name]));
  const today = wibDate(new Date());
  return rows.map((t) => ({
    id: t.id, number: t.number, status: t.status as SelfTripStatus,
    statusLabel: autoClosed(t) ? 'Ditutup otomatis (lupa Foto 3)' : SELF_TRIP_LABELS[t.status as SelfTripStatus],
    branch: branchName.get(t.branchId) ?? '-', pj: people.get(t.employeeId) ?? `#${t.employeeId}`, employeeId: t.employeeId,
    startedAt: stamp(t.startedAt)!, returnedAt: stamp(t.returnedAt), gapReason: t.gapReason, gapMinutes: t.gapMinutes,
    cash: t.cashAmount,
    cashReceived: t.cashReceivedAt ? { by: people.get(t.cashReceivedByEmployeeId ?? 0) ?? '-', at: stamp(t.cashReceivedAt)! } : null,
    cashLate: t.cashAmount > 0 && !t.cashReceivedAt && !!(t.returnedAt ?? t.closedAt) && cashLate(wibDate((t.returnedAt ?? t.closedAt)!), today),
    closed: t.closedAt ? { by: people.get(t.closedByEmployeeId ?? 0) ?? '-', at: stamp(t.closedAt)!, reason: t.closeReason ?? '', auto: autoClosed(t) } : null,
    late: t.status === 'RUNNING' && tripLate(wibDate(t.startedAt), today), branchId: t.branchId,
    events: events.filter((e) => e.tripId === t.id).map((e) => {
      const who = people.get(e.byEmployeeId) ?? '-';
      const stop = e.stopId ? stops.find((s) => s.id === e.stopId) : undefined;
      const detail = e.kind === 'HANDOVER'
        ? `${people.get(e.fromEmployeeId ?? 0) ?? '-'} → ${people.get(e.toEmployeeId ?? 0) ?? '-'}`
        : stop ? `${stop.destinationName} (${stop.trxNumber})` : '';
      return {
        kind: e.kind as SelfEventKind, at: stamp(e.at)!,
        label: e.kind === 'CLOSED' && e.reason === SELF_AUTO_CLOSE_REASON && e.byEmployeeId === t.employeeId ? 'Ditutup otomatis' : SELF_EVENT_LABELS[e.kind as SelfEventKind],
        text: [detail, e.reason, `oleh ${who}`].filter(Boolean).join(' · '),
      };
    }),
    pickupUrl: `/api/logistics/self-photo?trip=${t.id}&kind=pickup`,
    returnUrl: t.returnPhotoFileId ? `/api/logistics/self-photo?trip=${t.id}&kind=return` : null,
    stops: stops.filter((s) => s.tripId === t.id).map((s) => {
      const p = payments.find((x) => x.stopId === s.id);
      const now = sale.get(s.transactionId);
      const approved = s.customerId != null ? points.approved.get(s.customerId) : undefined;
      return {
        id: s.id, trxNumber: s.trxNumber, destination: s.destinationName, customerId: s.customerId, phone: now?.customer_phone ?? null,
        address: now?.address ?? null, amount: s.amountAtStart, status: s.status as SelfStopStatus, statusLabel: SELF_STOP_LABELS[s.status as SelfStopStatus],
        reason: s.reasonText, doneAt: stamp(s.doneAt), courierMismatch: s.courierMismatch, voided: now ? isVoided(now.status) : false,
        bill: bills.get(s.transactionId) ?? 0,
        payment: p ? {
          method: p.method as PaymentMethod, label: PAYMENT_LABELS[p.method as PaymentMethod], bill: p.billAmount, received: p.receivedAmount,
          left: leftToCollect(p.method as PaymentMethod, p.billAmount, p.receivedAmount), promiseDate: p.promiseDate, correctionReason: p.correctionReason,
        } : null,
        reports: reports.filter((r) => Number(r.self_stop_id) === s.id).map((r) => ({
          id: Number(r.id), label: REPORT_LABELS[r.kind as ReportKind] ?? r.kind, note: r.note, closeNote: r.close_note, carriedBack: r.carried_back,
          photoUrl: `/api/logistics/self-photo?trip=${t.id}&kind=report&report=${r.id}`,
        })),
        items: reportable.includes(s) ? noteItems.filter((i) => i.docId === s.transactionId) : [],
        officeClosed: s.officeClosed,
        decision: s.decision ? {
          kind: s.decision as SelfDecision, label: SELF_DECISION_LABELS[s.decision as SelfDecision], reason: s.decisionReason, at: stamp(s.decidedAt)!,
        } : null,
        backofficeUrl: boRoot ? `${boRoot}/transactions?trx=${encodeURIComponent(s.trxNumber)}` : null,
        distanceM: s.distanceM, mapUrl: approved?.mapUrl ?? null, hasPoint: !!approved,
        pointPending: s.customerId != null && points.pending.has(s.customerId),
        photoUrl: s.photoFileId ? `/api/logistics/self-photo?trip=${t.id}&kind=stop&stop=${s.id}` : null,
        proofUrl: p?.proofPhotoFileId ? `/api/logistics/self-photo?trip=${t.id}&kind=proof&stop=${s.id}` : null,
      };
    }),
  }));
}

/**
 * Halaman Antar Sendiri (spec LT1 §15.2): tugas antar (milik saya + nota kurir lain di cabang), perjalanan berjalan,
 * riwayat 2 hari, tunai yang menunggu diterima laci, perjalanan cabang (Kepala Toko), dan kotak Perbantuan (owner 12 Des
 * 2026). Tugas antar = nota cabang Perbantuan bila sedang membantu; laci & kantor tetap cabang penempatan.
 */
export async function selfDeliveryScreen(actor: Actor | null) {
  if (!actor) return null;
  const [branch, work] = await Promise.all([homeBranch(actor), deliveryBranch(actor)]);
  const canRun = !!work && mayRun(actor, work.id);
  const canCash = !!branch && can(actor, CASH, { branchId: branch.id });
  const canView = can(actor, VIEW, branch ? { branchId: branch.id } : undefined) || can(actor, MANAGE, branch ? { branchId: branch.id } : undefined);
  if (!canRun && !canCash && !canView) return null;
  const now = new Date();
  const today = wibDate(now);
  const [sales, mine, cashRows, minMinutes, gapLimit, duty, pointAccuracyM, helpable] = await Promise.all([
    canRun && work ? openSales(work.kasirBranchId, db) : Promise.resolve([] as SaleRow[]),
    db.select().from(selfTrips).where(and(eq(selfTrips.employeeId, actor.personId),
      sql`(${selfTrips.status} = 'RUNNING' or ${selfTrips.startedAt} >= ${`${addDays(today, -1)}T00:00:00+07:00`}::timestamptz)`)).orderBy(desc(selfTrips.startedAt)),
    canCash && branch ? db.select().from(selfTrips).where(and(eq(selfTrips.branchId, branch.id), inArray(selfTrips.status, ['DONE', 'CLOSED']),
      sql`${selfTrips.cashAmount} > 0 and ${selfTrips.cashReceivedAt} is null`)).orderBy(asc(selfTrips.createdAt)) : Promise.resolve([]),
    settingOn<number>('logistics.self_stage_min_minutes', today).then(Number),
    settingOn<number>('logistics.self_gap_minutes', today).then(Number),
    canRun ? onDuty(actor.personId, now) : Promise.resolve(false),
    settingOn<number>('logistics.point_accuracy_m', today).then(Number),
    canRun && !actor.fullAccess ? helpableBranches(actor) : Promise.resolve([] as HomeBranch[]),
  ]);
  const tasks: SelfTask[] = sales.map((s) => ({
    transactionId: Number(s.id), trxNumber: s.trx_number, destination: destinationOf(s), phone: s.customer_phone, address: s.address,
    amount: Number(s.payable_amount), trxOn: s.trx_on, at: wibClock(new Date(s.created_at)), courier: courierLabel(s),
    mine: s.courier_employee_id != null && Number(s.courier_employee_id) === actor.personId, tomorrowCount: Number(s.tomorrow_count),
  }));
  const [mineViews, cashViews] = await Promise.all([tripViews(mine), tripViews(cashRows)]);
  const running = mineViews.find((t) => t.status === 'RUNNING') ?? null;
  return {
    branch: (canRun ? work?.name : branch?.name) ?? null, me: actor.personId, canRun, canCash, canView, onDuty: duty, minMinutes, gapLimit, pointAccuracyM,
    help: work?.help && work.id !== branch?.id ? { branchId: work.id, branch: work.name, since: work.help.since } : null,
    helpable: helpable.map((b) => ({ id: b.id, name: b.name })),
    lastStageAt: running ? (await lastStageAt(db, mine.find((t) => t.id === running.id)!)).toISOString() : null,
    startedAtIso: running ? mine.find((t) => t.id === running.id)!.startedAt.toISOString() : null,
    tasks: { mine: tasks.filter((t) => t.mine), others: tasks.filter((t) => !t.mine) },
    running, recent: mineViews.filter((t) => t.status !== 'RUNNING'),
    cashWaiting: cashViews.filter((t) => t.employeeId !== actor.personId), cashMine: cashViews.filter((t) => t.employeeId === actor.personId),
    reasons: VISIT_REASONS, gapReasons: GAP_REASONS,
  };
}

export type SelfDeliveryScreenData = NonNullable<Awaited<ReturnType<typeof selfDeliveryScreen>>>;

/** Menu Antar Sendiri tampil bagi pemegang salah satu haknya dan semua karyawan yang bisa absen (owner 12 Des 2026). */
export function selfDeliveryMenuVisible(actor: Actor | null): boolean {
  return !!actor && (actor.fullAccess || [RUN, CASH, VIEW, MANAGE, STAFF].some((a) => actor.grants.has(a)));
}

/** Jumlah tunai antar sendiri yang menunggu diterima laci cabang pelaku (kartu Beranda). */
export async function selfCashWaitingCount(actor: Actor | null): Promise<number> {
  if (!actor || actor.branchId == null || !can(actor, CASH, { branchId: actor.branchId })) return 0;
  const [row] = await db.execute<{ n: number }>(sql`
    select count(*)::int as n from logistics.self_trips
    where branch_id = ${actor.branchId} and status in ('DONE', 'CLOSED') and cash_amount > 0 and cash_received_at is null and employee_id <> ${actor.personId}`);
  return Number(row?.n ?? 0);
}

/** Tunai antar sendiri belum diterima laci di semua cabang, tanpa pemeriksaan hak (Dashboard Logistik). */
export async function countSelfCashWaitingAll(): Promise<number> {
  const [row] = await db.execute<{ n: number }>(sql`
    select count(*)::int as n from logistics.self_trips where status in ('DONE', 'CLOSED') and cash_amount > 0 and cash_received_at is null`);
  return Number(row?.n ?? 0);
}

/** Pintu foto antar sendiri: PJ, penerima tunai / pelihat cabang itu. Mengembalikan id berkas atau null. */
export async function openSelfPhoto(actor: Actor | null, input: { tripId: number; kind: string; stopId?: number | null }): Promise<string | null> {
  if (!actor) return null;
  const [trip] = await db.select().from(selfTrips).where(eq(selfTrips.id, input.tripId)).limit(1);
  if (!trip) return null;
  const allowed = trip.employeeId === actor.personId || can(actor, VIEW, { branchId: trip.branchId }) || can(actor, CASH, { branchId: trip.branchId })
    || can(actor, MANAGE, { branchId: trip.branchId });
  // Uang dari Toko (bukti transfer) dan Laporan Toko / Perlu dicatat di kasir (foto laporan) juga dibuka kantor (spec LT1 §15.4).
  const office = (input.kind === 'proof' && can(actor, 'logistics.store_payment.view'))
    || (input.kind === 'report' && (can(actor, 'logistics.delivery_note.view') || can(actor, 'logistics.delivery_note.decide') || can(actor, 'logistics.note_cut.decide')));
  if (!allowed && !office) return null;
  if (input.kind === 'report') {
    if (!input.stopId) return null;
    const [report] = await db.select({ fileId: visitReports.photoFileId }).from(visitReports)
      .where(and(eq(visitReports.id, input.stopId), eq(visitReports.selfTripId, trip.id))).limit(1);
    return report?.fileId ?? null;
  }
  if (!allowed && input.kind !== 'proof') return null;
  if (input.kind === 'pickup') return trip.pickupPhotoFileId;
  if (input.kind === 'return') return trip.returnPhotoFileId;
  if (!input.stopId) return null;
  if (input.kind === 'stop') {
    const [stop] = await db.select({ fileId: selfTripStops.photoFileId }).from(selfTripStops)
      .where(and(eq(selfTripStops.id, input.stopId), eq(selfTripStops.tripId, trip.id))).limit(1);
    return stop?.fileId ?? null;
  }
  if (input.kind === 'proof') {
    // Bukti yang berlaku (koreksi bisa memakai bukti baru; spec LT1 §15.4).
    const [pay] = await db.select({ fileId: selfTripPayments.proofPhotoFileId }).from(selfTripPayments)
      .where(and(eq(selfTripPayments.stopId, input.stopId), eq(selfTripPayments.tripId, trip.id), isNull(selfTripPayments.replacedAt))).limit(1);
    return pay?.fileId ?? null;
  }
  return null;
}

/**
 * Tanda ⚠ foto antar tidak lengkap untuk bonus ongkir (LOG-109), per id baris ongkir kasir (`hris.pos_deliveries.id`):
 * nota kurir cabang sejak tanggal mulai antar sendiri yang belum punya tujuan Terkirim / Gagal di perjalanan yang sudah
 * Foto 3, padahal sudah lewat 23.59 hari berikutnya sesudah tanggal nota. Hanya tanda; nominal bonus tidak diubah.
 */
export async function selfDeliveryPhotoGaps(deliveryIds: number[], now: Date = new Date()): Promise<Set<number>> {
  const result = new Set<number>();
  if (!deliveryIds.length) return result;
  const from = String(await settingOn<string>('logistics.self_delivery_from', wibDate(now)));
  const rows = await db.execute<{ id: number; trx_on: string; complete: boolean }>(sql`
    select d.id, s.trx_on::text as trx_on,
      exists (select 1 from logistics.self_trip_stops x join logistics.self_trips t on t.id = x.trip_id
        where x.transaction_id = s.id and x.status in ('DELIVERED', 'FAILED') and t.status = 'DONE') as complete
    from hris.pos_deliveries d
    join logistics.pos_courier_sales s on s.id = d.transaction_id
    where d.id in (${ids(deliveryIds)}) and s.trx_on >= ${from}::date`);
  for (const r of rows) if (!r.complete && photoDeadlinePassed(String(r.trx_on).slice(0, 10), now)) result.add(Number(r.id));
  return result;
}
