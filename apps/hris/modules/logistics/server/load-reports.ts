import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { loadHelps, loadReportEvents, loadReportNotes, loadReportPhotos, loadReports } from '@petshop/logistics';
import { db } from '@/lib/db';
import { can, type Actor, type ServiceResult } from '@/modules/access';
import { saveUpload } from '@/modules/files';
import { settingOn } from '@/modules/settings';
import {
  COURIER_DELIVERY_METHOD, LOAD_PHOTO_LABELS, LOAD_STATUS_LABELS, PREP_DELIVERY_METHOD, finishProblem, helpActive, noteProblem, notesProblem, photoProblem,
  type LoadPhotoKind, type LoadReportStatus, type PhotoCounts, type PrepState, type PrepTab,
} from '../rules/load-reports';
import { reasonProblem, wibClock, wibDate, type IsoDate } from '../rules/trip';
import { FORBIDDEN, fail, isUniqueViolation, peopleNames, type Executor } from './data';
import { helpableBranches, onDuty } from './self-delivery';

// Siapkan Kiriman (dulu Laporan Muat Toko; spec LT1 §15.1, LT3a; owner 11 Des 2026): nota Truk cabang yang menyala masuk
// daftar otomatis, karyawan cabang (penempatan atau Perbantuan) menyiapkan barang dan memfoto nota + barang. Nota "Diantar
// kurir cabang" juga boleh disiapkan semua karyawan cabang (owner 12 Des 2026, kurir = semua karyawan cabang); cabang lain
// lewat Perbantuan. Hanya bukti dan status: tidak menahan trip/driver dan tidak mengubah kasir.

const CREATE = 'logistics.load_report.create';
const VIEW = 'logistics.load_report.view';
const CLOSE = 'logistics.load_report.close';
const NOTE_TAKEN = 'Nota ini sudah sedang disiapkan atau sudah siap.';
const ids = (values: number[]) => sql.join((values.length ? values : [-1]).map((v) => sql`${v}`), sql`, `);
const likeOf = (q: string | null | undefined) => (q?.trim() ? `%${q.trim().replace(/[%_\\]/g, (c) => `\\${c}`)}%` : null);

type ReportRow = typeof loadReports.$inferSelect;
export type LoadBranch = { id: number; name: string; kasirBranchId: number };

/** Cabang HRIS aktif yang punya cabang kasir dan menyalakan Siapkan Kiriman pada `on` (§15.1 butir 1). */
export async function loadReportBranches(on: IsoDate, executor: Executor = db): Promise<LoadBranch[]> {
  const rows = await executor.execute<{ id: number; name: string; kasir_branch_id: number }>(sql`
    select id, name, kasir_branch_id from hris.branches where active and kasir_branch_id is not null and merged_into_branch_id is null order by name`);
  const result: LoadBranch[] = [];
  for (const r of rows) {
    const on_ = await settingOn<string>('logistics.load_report_on', on, { branchId: Number(r.id) }, executor);
    if (on_ === 'YES') result.push({ id: Number(r.id), name: r.name, kasirBranchId: Number(r.kasir_branch_id) });
  }
  return result;
}

/** Tanggal mulai Siapkan Kiriman: nota Truk sejak tanggal ini masuk daftar. Null = belum diatur. */
export async function prepFrom(on: IsoDate, executor: Executor = db): Promise<IsoDate | null> {
  const value = await settingOn<string | null>('logistics.load_prep_from', on, {}, executor);
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

export type HelpView = { id: number; branchId: number; branch: string; since: string };

/** Perbantuan yang masih berlaku milik pelaku (hari ini, belum diakhiri, masih absen Masuk). */
async function activeHelp(actor: Actor, now: Date, executor: Executor = db): Promise<(HelpView & { fromBranchId: number | null }) | null> {
  const today = wibDate(now);
  const [row] = await executor.execute<{ id: number; branch_id: number; from_branch_id: number | null; name: string; started_at: Date }>(sql`
    select h.id, h.branch_id, h.from_branch_id, b.name, h.started_at from logistics.load_helps h join hris.branches b on b.id = h.branch_id
    where h.employee_id = ${actor.personId} and h.started_on = ${today}::date and h.ended_at is null limit 1`);
  if (!row) return null;
  if (!helpActive({ startedOn: today, ended: false }, today, await onDuty(actor.personId, now, executor))) return null;
  return {
    id: Number(row.id), branchId: Number(row.branch_id), branch: row.name, since: wibClock(new Date(row.started_at)),
    fromBranchId: row.from_branch_id == null ? null : Number(row.from_branch_id),
  };
}

type WorkPlace = { branches: LoadBranch[]; ids: Set<number>; help: Awaited<ReturnType<typeof activeHelp>>; enabled: LoadBranch[] };

/**
 * Cabang tempat pelaku boleh menyiapkan kiriman (owner 11 Des 2026): penempatannya sendiri, cabang Perbantuan yang berlaku,
 * atau semua cabang yang menyala bagi Pemilik/GM dan pemegang hak Siapkan Kiriman lingkup semua cabang.
 */
async function workPlace(actor: Actor, now: Date = new Date(), executor: Executor = db): Promise<WorkPlace> {
  const enabled = await loadReportBranches(wibDate(now), executor);
  const help = await activeHelp(actor, now, executor);
  const everywhere = actor.fullAccess || actor.grants.get(CREATE) === 'ALL';
  const branches = enabled.filter((b) => everywhere || b.id === actor.branchId || b.id === help?.branchId);
  return { branches, ids: new Set(branches.map((b) => b.id)), help, enabled };
}

/** Kiriman nota kurir cabang? Dihitung dari notanya (tanpa kolom baru); nota Truk dan nota kurir tidak digabung. */
async function isCourierReport(executor: Executor, reportId: number): Promise<boolean> {
  const [row] = await executor.execute<{ n: number }>(sql`
    select count(*)::int as n from logistics.load_report_notes n
    join logistics.pos_branch_sales s on s.id = n.transaction_id
    where n.report_id = ${reportId} and s.delivery_method = ${COURIER_DELIVERY_METHOD}`);
  return Number(row?.n ?? 0) > 0;
}

/** Boleh mengerjakan kiriman: karyawan cabangnya (penempatan/Perbantuan/semua cabang), Truk maupun kurir cabang. */
const mayWork = (report: Pick<ReportRow, 'branchId'>, work: WorkPlace) => work.ids.has(report.branchId);

const canClose = (actor: Actor, branchId: number) => actor.fullAccess || can(actor, CLOSE, { branchId });

function canSee(actor: Actor, report: Pick<ReportRow, 'branchId' | 'createdByAccountId' | 'holderAccountId'>, work: WorkPlace): boolean {
  return can(actor, VIEW, { branchId: report.branchId }) || work.ids.has(report.branchId) || canClose(actor, report.branchId)
    || report.createdByAccountId === actor.accountId || report.holderAccountId === actor.accountId;
}

/**
 * Pesan bila nota baru saja dipakai kiriman lain (dua orang menekan bersamaan): sebut siapa yang memegangnya supaya tidak
 * saling menunggu. Kunci unik load_report_notes_once tetap penjaganya.
 */
async function noteTakenMessage(transactionIds: number[]): Promise<string> {
  const rows = await db.execute<{ trx_number: string; status: string; holder_employee_id: number | null }>(sql`
    select n.trx_number, r.status, r.holder_employee_id from logistics.load_report_notes n
    join logistics.load_reports r on r.id = n.report_id
    where n.transaction_id in (${ids(transactionIds)}) and n.released_at is null order by n.id limit 1`);
  const row = rows[0];
  if (!row) return NOTE_TAKEN;
  const who = row.holder_employee_id ? (await peopleNames()).get(Number(row.holder_employee_id)) : null;
  const state = row.status === 'DONE' ? 'sudah siap' : 'sudah diambil';
  return `Nota ${row.trx_number} ${state}${who ? ` oleh ${who}` : ''}. Muat ulang daftar.`;
}

/** Cabang dari mana pelaku bekerja saat ini di cabang `branchId`: null = penempatan sendiri / hak semua cabang. */
const helpFromOf = (actor: Actor, work: WorkPlace, branchId: number) =>
  work.help && work.help.branchId === branchId && actor.branchId !== branchId ? (work.help.fromBranchId ?? actor.branchId) : null;

export type CandidateNote = {
  transactionId: number; trxNumber: string; customerId: number; store: string; amount: number; trxOn: string; at: string;
  /** Nota Diantar kurir cabang (bukan Truk). */
  courier: boolean;
  /** Pelaku boleh Mulai siapkan nota ini: karyawan cabangnya (penempatan/Perbantuan), Truk maupun kurir cabang. */
  canStart: boolean;
  /** Nota pesanan cabang lain: nomor PO Internal dan apakah kasir sudah menekan Kirim (syarat masuk Surat Jalan). */
  internal: { number: string; shipped: boolean } | null;
};

/** Nota yang ikut daftar: Truk (`truck`) dan/atau kurir cabang (`courier`); `canStart` = pelaku karyawan cabang itu. */
type WaitingScope = { truck: boolean; courier: boolean; canStart: boolean };

const scopeSql = (scope: WaitingScope) => sql`(
  ${scope.truck ? sql`s.delivery_method = ${PREP_DELIVERY_METHOD}` : sql`false`}
  or ${scope.courier ? sql`s.delivery_method = ${COURIER_DELIVERY_METHOD}` : sql`false`})`;

/**
 * Barang nota `s` sudah tidak di tempat asalnya, jadi tidak perlu disiapkan lagi (owner 14 Des 2026). Status surat jalan
 * ON_TRIP saja tidak cukup karena sudah terpasang sejak trip masih Draft. Yang dihitung:
 * - awak selesai Ambil barang (LOADED), atau nota asal Gudang di trip yang sudah Berangkat (Gudang tanpa langkah ambil);
 * - surat jalan sudah Terkirim / Perlu keputusan / Batal kirim;
 * - PO Internal sudah diterima toko atau dibatalkan, walau awak lupa menekan tombol;
 * - nota kurir cabang sedang dibawa atau sudah Terkirim di Antar Sendiri.
 */
const goneSql = sql`(
  coalesce(s.transfer_status, '') in ('PARTIALLY_RECEIVED', 'FULLY_RECEIVED', 'CANCELLED')
  or exists (select 1 from logistics.self_trip_stops x where x.transaction_id = s.id and x.status in ('OPEN', 'DELIVERED'))
  or exists (
    select 1 from logistics.delivery_notes dn
    where ((dn.kind = 'SALE' and dn.doc_id = s.id) or (dn.kind = 'TRANSFER' and dn.doc_id = s.transfer_id))
      and (dn.status in ('DELIVERED', 'NEEDS_DECISION', 'DROPPED')
        or exists (select 1 from logistics.delivery_note_events e where e.note_id = dn.id and e.kind = 'LOADED')
        or (dn.origin_branch_id = (select g.kasir_branch_id from logistics.config c join hris.branches g on g.id = c.garage_branch_id where c.id = 1)
          and exists (
            select 1 from logistics.trip_visit_notes l join logistics.trip_visits v on v.id = l.visit_id join logistics.trips t on t.id = v.trip_id
            where l.note_id = dn.id and t.departed_at is not null and (l.ended_at is null or l.ended_at >= t.departed_at))))))`;

/** Nota cabang ini sejak tanggal mulai yang belum disiapkan (tidak batal, belum dibawa, belum dipakai kiriman lain yang berlaku). */
async function waitingNotes(kasirBranchId: number, from: IsoDate, scope: WaitingScope, filter: { q?: string | null; customerId?: number | null; limit?: number } = {}) {
  const q = likeOf(filter.q);
  const rows = await db.execute<{
    id: number; trx_number: string; customer_id: number; name: string; payable_amount: number; trx_on: string; created_at: Date;
    delivery_method: string | null; transfer_number: string | null; transfer_status: string | null;
  }>(sql`
    select s.id, s.trx_number, s.customer_id, c.name, s.payable_amount, s.trx_on::text as trx_on, s.created_at, s.delivery_method,
      s.transfer_number, s.transfer_status
    from logistics.pos_branch_sales s
    join logistics.pos_customers c on c.id = s.customer_id
    where s.branch_id = ${kasirBranchId} and s.trx_on >= ${from}::date and s.status not in ('VOIDED', 'PENDING_VOID')
      and ${scopeSql(scope)}
      and not exists (select 1 from logistics.load_report_notes n where n.transaction_id = s.id and n.released_at is null)
      and not ${goneSql}
      ${filter.customerId ? sql`and s.customer_id = ${filter.customerId}` : sql``}
      ${q ? sql`and (s.trx_number ilike ${q} or c.name ilike ${q})` : sql``}
    order by s.created_at asc, s.id asc limit ${filter.limit ?? 300}`);
  return rows.map((r): CandidateNote => ({
    transactionId: Number(r.id), trxNumber: r.trx_number, customerId: Number(r.customer_id), store: r.name, amount: Number(r.payable_amount),
    trxOn: r.trx_on, at: wibClock(new Date(r.created_at)), courier: r.delivery_method === COURIER_DELIVERY_METHOD, canStart: scope.canStart,
    internal: r.transfer_number ? { number: r.transfer_number, shipped: r.transfer_status === 'IN_TRANSIT' } : null,
  }));
}

/**
 * Nota yang boleh ditambahkan ke kiriman toko yang sama (tombol Tambah nota toko ini): kiriman Truk menambah nota Truk,
 * kiriman kurir cabang menambah nota kurir cabang (karyawan cabang itu).
 */
export async function candidateNotes(
  actor: Actor | null, branchId: number, filter: { q?: string | null; customerId?: number | null; reportId?: number | null } = {},
): Promise<CandidateNote[] | null> {
  if (!actor) return null;
  const work = await workPlace(actor);
  const branch = work.enabled.find((b) => b.id === branchId);
  if (!branch) return null;
  if (!work.ids.has(branch.id)) return null;
  let scope: WaitingScope = { truck: true, courier: false, canStart: true };
  if (filter.reportId) {
    const [report] = await db.select().from(loadReports).where(eq(loadReports.id, filter.reportId)).limit(1);
    if (!report || report.branchId !== branchId) return null;
    if (await isCourierReport(db, report.id)) scope = { truck: false, courier: true, canStart: true };
  }
  const from = await prepFrom(wibDate(new Date()));
  if (!from) return [];
  return waitingNotes(branch.kasirBranchId, from, scope, { q: filter.q, customerId: filter.customerId, limit: 100 });
}

/** Baca nota kasir yang dipilih dan periksa aturannya (dalam transaksi pemanggil). */
async function checkedSales(tx: Executor, transactionIds: number[], kasirBranchId: number) {
  const unique = [...new Set(transactionIds)];
  const rows = await tx.execute<{
    id: number; trx_number: string; branch_id: number; customer_id: number | null; payable_amount: number; status: string; trx_on: string;
    delivery_method: string | null; gone: boolean;
  }>(sql`
    select s.id, s.trx_number, s.branch_id, s.customer_id, s.payable_amount, s.status, s.trx_on::text as trx_on, s.delivery_method, ${goneSql} as gone
    from logistics.pos_branch_sales s
    where s.id in (${ids(unique)})`);
  if (rows.length !== unique.length) return { ok: false as const, error: 'Ada nota yang tidak ditemukan di kasir (nota tanpa pelanggan tidak bisa dipakai).' };
  const from = await prepFrom(wibDate(new Date()), tx);
  for (const r of rows) {
    const problem = noteProblem({
      trxNumber: r.trx_number, customerId: r.customer_id, status: r.status, trxOn: r.trx_on, kasirBranchId: Number(r.branch_id), deliveryMethod: r.delivery_method,
    }, kasirBranchId, from);
    if (problem) return { ok: false as const, error: problem };
    if (r.gone) return { ok: false as const, error: `Nota ${r.trx_number} sudah dibawa atau sudah terkirim, tidak perlu disiapkan lagi. Muat ulang daftar.` };
  }
  return {
    ok: true as const,
    rows: rows.map((r) => ({
      id: Number(r.id), trxNumber: r.trx_number, customerId: Number(r.customer_id), amount: Number(r.payable_amount),
      courier: r.delivery_method === COURIER_DELIVERY_METHOD,
    })),
  };
}

/** Cabang Siapkan Kiriman (menyala) pemilik nota kasir ini. */
async function branchOfSale(transactionId: number): Promise<LoadBranch | null> {
  const [sale] = await db.execute<{ branch_id: number }>(sql`select branch_id from logistics.pos_branch_sales where id = ${transactionId}`);
  if (!sale) return null;
  return (await loadReportBranches(wibDate(new Date()))).find((b) => b.kasirBranchId === Number(sale.branch_id)) ?? null;
}

/**
 * Mulai siapkan satu nota dari daftar Belum disiapkan; pelaku menjadi penanggung jawab. Truk maupun kurir cabang: karyawan
 * cabang itu (penempatan atau Perbantuan; owner 12 Des 2026).
 */
export async function startPrep(actor: Actor | null, transactionId: number): Promise<ServiceResult<{ id: number }>> {
  if (!actor) return fail(403, FORBIDDEN);
  const branch = await branchOfSale(transactionId);
  const work = await workPlace(actor);
  if (!branch || !work.ids.has(branch.id)) {
    return fail(403, 'Anda tidak bisa menyiapkan kiriman cabang ini. Karyawan cabang lain tekan Perbantuan dulu.');
  }
  const helpFrom = helpFromOf(actor, work, branch.id);
  try {
    return await db.transaction(async (tx) => {
      const sales = await checkedSales(tx, [transactionId], branch.kasirBranchId);
      if (!sales.ok) return fail(400, sales.error);
      const now = new Date();
      const [report] = await tx.insert(loadReports).values({
        branchId: branch.id, kasirBranchId: branch.kasirBranchId, customerId: sales.rows[0].customerId,
        createdByEmployeeId: actor.personId, createdByAccountId: actor.accountId,
        holderEmployeeId: actor.personId, holderAccountId: actor.accountId, holderSince: now, holderHelpFromBranchId: helpFrom,
      }).returning({ id: loadReports.id });
      await tx.insert(loadReportNotes).values(sales.rows.map((s) => ({
        reportId: report.id, transactionId: s.id, trxNumber: s.trxNumber, amount: s.amount, addedByAccountId: actor.accountId,
      })));
      await tx.insert(loadReportEvents).values({ reportId: report.id, kind: 'START', employeeId: actor.personId, accountId: actor.accountId, helpFromBranchId: helpFrom, at: now });
      return { ok: true as const, data: { id: report.id } };
    });
  } catch (error) {
    if (isUniqueViolation(error, 'load_report_notes_once')) return fail(409, await noteTakenMessage([transactionId]));
    throw error;
  }
}

/** Kunci laporan untuk diubah oleh karyawan yang boleh menyiapkan kiriman cabangnya. */
async function lockedReport(tx: Executor, actor: Actor, reportId: number, work: WorkPlace) {
  const [report] = await tx.select().from(loadReports).where(eq(loadReports.id, reportId)).for('update').limit(1);
  if (!report || !canSee(actor, report, work)) return { ok: false as const, result: fail(404, 'Kiriman tidak ditemukan.') };
  if (!mayWork(report, work)) return { ok: false as const, result: fail(403, FORBIDDEN) };
  return { ok: true as const, report };
}

const DRAFT_ONLY = 'Kiriman ini sudah tidak sedang disiapkan.';

/** Ambil alih: pelaku menjadi penanggung jawab kiriman yang sedang disiapkan orang lain. */
export async function takeOverPrep(actor: Actor | null, reportId: number): Promise<ServiceResult> {
  if (!actor) return fail(403, FORBIDDEN);
  const work = await workPlace(actor);
  return db.transaction(async (tx) => {
    const locked = await lockedReport(tx, actor, reportId, work);
    if (!locked.ok) return locked.result;
    if (locked.report.status !== 'DRAFT') return fail(409, DRAFT_ONLY);
    if (locked.report.holderAccountId === actor.accountId) return fail(409, 'Anda sudah penanggung jawab kiriman ini.');
    const helpFrom = helpFromOf(actor, work, locked.report.branchId);
    const now = new Date();
    await tx.update(loadReports).set({ holderEmployeeId: actor.personId, holderAccountId: actor.accountId, holderSince: now, holderHelpFromBranchId: helpFrom })
      .where(eq(loadReports.id, reportId));
    await tx.insert(loadReportEvents).values({ reportId, kind: 'TAKEOVER', employeeId: actor.personId, accountId: actor.accountId, helpFromBranchId: helpFrom, at: now });
    return { ok: true as const, data: undefined };
  });
}

/** Tambah nota toko yang sama selama disiapkan. */
export async function addLoadNotes(actor: Actor | null, reportId: number, transactionIds: number[]): Promise<ServiceResult> {
  if (!actor) return fail(403, FORBIDDEN);
  const work = await workPlace(actor);
  try {
    return await db.transaction(async (tx) => {
      const locked = await lockedReport(tx, actor, reportId, work);
      if (!locked.ok) return locked.result;
      const { report } = locked;
      if (report.status !== 'DRAFT') return fail(409, DRAFT_ONLY);
      // Kiriman kurir cabang hanya menerima nota kurir cabang; kiriman Truk hanya nota Truk.
      const courier = await isCourierReport(tx, report.id);
      const sales = await checkedSales(tx, transactionIds, report.kasirBranchId);
      if (!sales.ok) return fail(400, sales.error);
      if (sales.rows.some((s) => s.courier !== courier)) return fail(400, 'Nota Truk dan nota Diantar kurir cabang tidak bisa digabung di satu kiriman.');
      const active = await tx.select({ id: loadReportNotes.id }).from(loadReportNotes).where(and(eq(loadReportNotes.reportId, reportId), isNull(loadReportNotes.releasedAt)));
      const problem = notesProblem(sales.rows.map((s) => s.customerId), active.length)
        ?? (sales.rows.some((s) => s.customerId !== report.customerId) ? 'Semua nota di satu kiriman harus dari toko yang sama.' : null);
      if (problem) return fail(400, problem);
      await tx.insert(loadReportNotes).values(sales.rows.map((s) => ({
        reportId, transactionId: s.id, trxNumber: s.trxNumber, amount: s.amount, addedByAccountId: actor.accountId,
      })));
      return { ok: true as const, data: undefined };
    });
  } catch (error) {
    if (isUniqueViolation(error, 'load_report_notes_once')) return fail(409, await noteTakenMessage(transactionIds));
    throw error;
  }
}

/** Lepas satu nota selama disiapkan (kembali ke Belum disiapkan); nota terakhir tidak bisa dilepas (Batal siapkan). */
export async function releaseLoadNote(actor: Actor | null, reportId: number, noteId: number): Promise<ServiceResult> {
  if (!actor) return fail(403, FORBIDDEN);
  const work = await workPlace(actor);
  return db.transaction(async (tx) => {
    const locked = await lockedReport(tx, actor, reportId, work);
    if (!locked.ok) return locked.result;
    if (locked.report.status !== 'DRAFT') return fail(409, DRAFT_ONLY);
    const active = await tx.select({ id: loadReportNotes.id }).from(loadReportNotes).where(and(eq(loadReportNotes.reportId, reportId), isNull(loadReportNotes.releasedAt)));
    if (!active.some((n) => n.id === noteId)) return fail(404, 'Nota tidak ada di kiriman ini.');
    if (active.length <= 1) return fail(400, 'Nota terakhir tidak bisa dilepas. Tekan Batal siapkan bila salah.');
    await tx.update(loadReportNotes).set({ releasedAt: new Date(), releasedByAccountId: actor.accountId }).where(eq(loadReportNotes.id, noteId));
    return { ok: true as const, data: undefined };
  });
}

async function photoCounts(tx: Executor, reportId: number): Promise<PhotoCounts> {
  const rows = await tx.select({ kind: loadReportPhotos.kind }).from(loadReportPhotos).where(and(eq(loadReportPhotos.reportId, reportId), isNull(loadReportPhotos.removedAt)));
  return { NOTE: rows.filter((r) => r.kind === 'NOTE').length, GOODS: rows.filter((r) => r.kind === 'GOODS').length };
}

/** Tambah foto (kamera langsung): selama disiapkan (penanggung jawab atau teman yang membantu), atau susulan sesudah Sudah siap. */
export async function addLoadPhoto(actor: Actor | null, reportId: number, kind: LoadPhotoKind, photo: File | null): Promise<ServiceResult> {
  if (!actor) return fail(403, FORBIDDEN);
  const work = await workPlace(actor);
  const [peek] = await db.select().from(loadReports).where(eq(loadReports.id, reportId)).limit(1);
  if (!peek || !canSee(actor, peek, work)) return fail(404, 'Kiriman tidak ditemukan.');
  if (!mayWork(peek, work)) return fail(403, FORBIDDEN);
  const early = photoProblem(peek.status as LoadReportStatus, kind, await photoCounts(db, reportId));
  if (early) return fail(409, early);
  const upload = await saveUpload(actor, photo);
  if (!upload.ok) return upload;
  return db.transaction(async (tx) => {
    const locked = await lockedReport(tx, actor, reportId, work);
    if (!locked.ok) return locked.result;
    const status = locked.report.status as LoadReportStatus;
    const problem = photoProblem(status, kind, await photoCounts(tx, reportId));
    if (problem) return fail(409, problem);
    await tx.insert(loadReportPhotos).values({
      reportId, kind, fileId: upload.data.id, late: status === 'DONE', takenByEmployeeId: actor.personId, takenByAccountId: actor.accountId,
    });
    return { ok: true as const, data: undefined };
  });
}

/** Buang foto selama disiapkan (tercatat, tidak dihapus). Foto barang tidak bisa tinggal tanpa foto nota. */
export async function removeLoadPhoto(actor: Actor | null, reportId: number, photoId: number): Promise<ServiceResult> {
  if (!actor) return fail(403, FORBIDDEN);
  const work = await workPlace(actor);
  return db.transaction(async (tx) => {
    const locked = await lockedReport(tx, actor, reportId, work);
    if (!locked.ok) return locked.result;
    if (locked.report.status !== 'DRAFT') return fail(409, 'Foto kiriman yang sudah siap terkunci.');
    const [photo] = await tx.select().from(loadReportPhotos)
      .where(and(eq(loadReportPhotos.id, photoId), eq(loadReportPhotos.reportId, reportId), isNull(loadReportPhotos.removedAt))).limit(1);
    if (!photo) return fail(404, 'Foto tidak ditemukan.');
    const counts = await photoCounts(tx, reportId);
    if (photo.kind === 'NOTE' && counts.NOTE === 1 && counts.GOODS > 0) return fail(400, 'Buang foto barang dulu, atau tambah foto nota lain sebelum membuang yang ini.');
    await tx.update(loadReportPhotos).set({ removedAt: new Date(), removedByAccountId: actor.accountId }).where(eq(loadReportPhotos.id, photoId));
    return { ok: true as const, data: undefined };
  });
}

/** Sudah siap: kiriman terkunci (§15.1 butir 4). */
export async function finishLoadReport(actor: Actor | null, reportId: number): Promise<ServiceResult> {
  if (!actor) return fail(403, FORBIDDEN);
  const work = await workPlace(actor);
  return db.transaction(async (tx) => {
    const locked = await lockedReport(tx, actor, reportId, work);
    if (!locked.ok) return locked.result;
    const notes = await tx.select({ id: loadReportNotes.id }).from(loadReportNotes).where(and(eq(loadReportNotes.reportId, reportId), isNull(loadReportNotes.releasedAt)));
    const problem = finishProblem(locked.report.status as LoadReportStatus, await photoCounts(tx, reportId), notes.length);
    if (problem) return fail(409, problem);
    await tx.update(loadReports).set({ status: 'DONE', doneAt: new Date(), doneByAccountId: actor.accountId }).where(eq(loadReports.id, reportId));
    return { ok: true as const, data: undefined };
  });
}

/** Batal siapkan, alasan wajib; nota kembali ke Belum disiapkan (§15.1 butir 5). Foto tetap tersimpan sebagai riwayat. */
export async function cancelLoadReport(actor: Actor | null, reportId: number, reason: string): Promise<ServiceResult> {
  if (!actor) return fail(403, FORBIDDEN);
  const text = reason.trim();
  const reasonError = reasonProblem(text);
  if (reasonError) return fail(400, reasonError);
  const work = await workPlace(actor);
  return db.transaction(async (tx) => {
    const locked = await lockedReport(tx, actor, reportId, work);
    if (!locked.ok) return locked.result;
    if (locked.report.status !== 'DRAFT') return fail(409, 'Hanya kiriman yang sedang disiapkan yang bisa dibatalkan.');
    const now = new Date();
    await tx.update(loadReportNotes).set({ releasedAt: now, releasedByAccountId: actor.accountId })
      .where(and(eq(loadReportNotes.reportId, reportId), isNull(loadReportNotes.releasedAt)));
    await tx.update(loadReports).set({ status: 'CANCELLED', cancelledAt: now, cancelledByAccountId: actor.accountId, cancelReason: text.slice(0, 500) })
      .where(eq(loadReports.id, reportId));
    return { ok: true as const, data: undefined };
  });
}

/**
 * Tutup tanpa foto (Kepala Toko cabangnya, Kepala Gudang, Pemilik/GM; alasan wajib): jalan keluar bila barang sudah dikirim
 * tanpa disiapkan di sistem. Untuk nota Belum disiapkan dibuat kiriman langsung Sudah siap; untuk yang sedang disiapkan,
 * kirimannya ditutup Sudah siap (foto yang sudah ada tetap tersimpan).
 */
export async function closeWithoutPhoto(actor: Actor | null, input: { reportId?: number; transactionId?: number; reason: string }): Promise<ServiceResult<{ id: number }>> {
  if (!actor) return fail(403, FORBIDDEN);
  const text = input.reason.trim();
  const reasonError = reasonProblem(text);
  if (reasonError) return fail(400, reasonError);
  const now = new Date();
  if (input.reportId) {
    const reportId = input.reportId;
    return db.transaction(async (tx) => {
      const [report] = await tx.select().from(loadReports).where(eq(loadReports.id, reportId)).for('update').limit(1);
      if (!report) return fail(404, 'Kiriman tidak ditemukan.');
      if (!canClose(actor, report.branchId)) return fail(403, 'Hanya Kepala Toko, Kepala Gudang, atau Pemilik yang bisa Tutup tanpa foto.');
      if (report.status !== 'DRAFT') return fail(409, DRAFT_ONLY);
      await tx.update(loadReports).set({ status: 'DONE', doneAt: now, doneByAccountId: actor.accountId, noPhotoReason: text.slice(0, 500) })
        .where(eq(loadReports.id, reportId));
      await tx.insert(loadReportEvents).values({ reportId, kind: 'CLOSE_NO_PHOTO', employeeId: actor.personId, accountId: actor.accountId, reason: text.slice(0, 500), at: now });
      return { ok: true as const, data: { id: reportId } };
    });
  }
  if (!input.transactionId) return fail(400, 'Data tidak valid.');
  const transactionId = input.transactionId;
  const branch = await branchOfSale(transactionId);
  if (!branch) return fail(404, 'Nota tidak ditemukan di cabang yang memakai Siapkan Kiriman.');
  if (!canClose(actor, branch.id)) return fail(403, 'Hanya Kepala Toko, Kepala Gudang, atau Pemilik yang bisa Tutup tanpa foto.');
  try {
    return await db.transaction(async (tx) => {
      const sales = await checkedSales(tx, [transactionId], branch.kasirBranchId);
      if (!sales.ok) return fail(400, sales.error);
      const [report] = await tx.insert(loadReports).values({
        branchId: branch.id, kasirBranchId: branch.kasirBranchId, customerId: sales.rows[0].customerId, status: 'DONE',
        createdByEmployeeId: actor.personId, createdByAccountId: actor.accountId, createdAt: now,
        holderEmployeeId: actor.personId, holderAccountId: actor.accountId, holderSince: now,
        doneAt: now, doneByAccountId: actor.accountId, noPhotoReason: text.slice(0, 500),
      }).returning({ id: loadReports.id });
      await tx.insert(loadReportNotes).values(sales.rows.map((s) => ({
        reportId: report.id, transactionId: s.id, trxNumber: s.trxNumber, amount: s.amount, addedByAccountId: actor.accountId,
      })));
      await tx.insert(loadReportEvents).values({ reportId: report.id, kind: 'CLOSE_NO_PHOTO', employeeId: actor.personId, accountId: actor.accountId, reason: text.slice(0, 500), at: now });
      return { ok: true as const, data: { id: report.id } };
    });
  } catch (error) {
    if (isUniqueViolation(error, 'load_report_notes_once')) return fail(409, await noteTakenMessage([transactionId]));
    throw error;
  }
}

// ---------- Perbantuan ----------

/**
 * Mulai Perbantuan (owner 11 Des 2026): wajib sudah absen Masuk hari ini; berlaku sampai absen Pulang atau 23.59 WIB; satu
 * cabang sekaligus (memilih cabang lain mengakhiri yang lama). Tanpa persetujuan dan tanpa uang.
 */
export async function startHelp(actor: Actor | null, branchId: number): Promise<ServiceResult> {
  if (!actor) return fail(403, FORBIDDEN);
  const now = new Date();
  const today = wibDate(now);
  const branch = (await helpableBranches(actor)).find((b) => b.id === branchId);
  if (!branch) return fail(400, 'Cabang ini tidak bisa dibantu, atau itu cabang Anda sendiri.');
  if (!(await onDuty(actor.personId, now))) return fail(409, 'Absen Masuk dulu hari ini, baru bisa Perbantuan.');
  try {
    return await db.transaction(async (tx) => {
      await tx.update(loadHelps).set({ endedAt: now })
        .where(and(eq(loadHelps.employeeId, actor.personId), eq(loadHelps.startedOn, today), isNull(loadHelps.endedAt)));
      await tx.insert(loadHelps).values({ employeeId: actor.personId, accountId: actor.accountId, branchId, fromBranchId: actor.branchId, startedOn: today, startedAt: now });
      return { ok: true as const, data: undefined };
    });
  } catch (error) {
    if (isUniqueViolation(error, 'load_helps_one_open')) return fail(409, 'Perbantuan Anda baru saja berubah. Muat ulang halaman.');
    throw error;
  }
}

/** Selesai bantu: Perbantuan hari ini diakhiri sendiri. */
export async function endHelp(actor: Actor | null): Promise<ServiceResult> {
  if (!actor) return fail(403, FORBIDDEN);
  const now = new Date();
  await db.update(loadHelps).set({ endedAt: now })
    .where(and(eq(loadHelps.employeeId, actor.personId), eq(loadHelps.startedOn, wibDate(now)), isNull(loadHelps.endedAt)));
  return { ok: true as const, data: undefined };
}

// ---------- Halaman ----------

export type PrepReportRow = {
  id: number; status: LoadReportStatus; statusLabel: string; store: string; notes: string[]; holder: string; helpFrom: string | null;
  on: string; at: string; doneAt: string | null; doneBy: string | null; noPhotoReason: string | null; cancelReason: string | null; photos: PhotoCounts;
};

async function branchNames(): Promise<Map<number, string>> {
  const rows = await db.execute<{ id: number; name: string }>(sql`select id, name from hris.branches`);
  return new Map(rows.map((r) => [Number(r.id), r.name]));
}

async function accountNames(accountIds: number[]): Promise<Map<number, string>> {
  const unique = [...new Set(accountIds)];
  if (!unique.length) return new Map();
  const rows = await db.execute<{ account_id: number; name: string }>(sql`
    select l.account_id, e.name from auth.account_links l join hris.employees e on e.id = l.local_user_id
    where l.app_code = 'hris' and l.account_id in (${ids(unique)})`);
  return new Map(rows.map((a) => [Number(a.account_id), a.name]));
}

/** Nota yang tampil di Belum disiapkan cabang ini untuk pelaku: Truk + kurir cabang; Mulai siapkan hanya karyawan cabangnya. */
const scopeOf = (work: WorkPlace, branch: LoadBranch): WaitingScope => ({ truck: true, courier: true, canStart: work.ids.has(branch.id) });

/**
 * Halaman Siapkan Kiriman (owner 11 Des 2026): pilih cabang, tab Belum disiapkan / Sedang disiapkan / Sudah siap / Batal,
 * kotak Perbantuan. Yang tampil: cabang tempat pelaku boleh menyiapkan dan cabang yang boleh ia lihat atau tutup.
 */
export async function prepScreen(actor: Actor | null, filter: { branchId: number | null; tab: PrepTab; from: IsoDate; to: IsoDate; q?: string | null }) {
  if (!actor) return null;
  const now = new Date();
  const today = wibDate(now);
  const [work, enabled, start] = await Promise.all([workPlace(actor, now), loadReportBranches(today), prepFrom(today)]);
  const branches = enabled.filter((b) => work.ids.has(b.id) || can(actor, VIEW, { branchId: b.id }) || canClose(actor, b.id));
  const helpable = actor.fullAccess || actor.grants.get(CREATE) === 'ALL' ? [] : await helpableBranches(actor);
  const base = {
    today, start, help: work.help ? { id: work.help.id, branchId: work.help.branchId, branch: work.help.branch, since: work.help.since } : null,
    helpable, onDuty: helpable.length ? await onDuty(actor.personId, now) : false,
  };
  const branch = branches.find((b) => b.id === filter.branchId) ?? branches.find((b) => b.id === work.help?.branchId)
    ?? branches.find((b) => b.id === actor.branchId) ?? branches[0] ?? null;
  if (!branch) return { ...base, branches, branch: null, canWork: false, canClose: false, counts: null, waiting: [], reports: [] };

  const q = likeOf(filter.q);
  const [waiting, counted] = await Promise.all([
    start
      ? waitingNotes(branch.kasirBranchId, start, scopeOf(work, branch), { q: filter.tab === 'WAITING' ? filter.q : null })
      : Promise.resolve([] as CandidateNote[]),
    db.execute<{ status: string; n: number }>(sql`select status, count(*)::int as n from logistics.load_reports where branch_id = ${branch.id} and status = 'DRAFT' group by status`),
  ]);
  const counts = { WAITING: waiting.length, DRAFT: Number(counted.find((c) => c.status === 'DRAFT')?.n ?? 0) };
  let reports: PrepReportRow[] = [];
  if (filter.tab !== 'WAITING') {
    const dated = filter.tab === 'DRAFT' ? sql`` : sql`and (coalesce(r.done_at, r.cancelled_at, r.created_at) at time zone 'Asia/Jakarta')::date between ${filter.from}::date and ${filter.to}::date`;
    const rows = await db.execute<{
      id: number; status: string; customer: string | null; holder_employee_id: number | null; holder_help_from_branch_id: number | null; created_at: Date;
      done_at: Date | null; done_by_account_id: number | null; no_photo_reason: string | null; cancel_reason: string | null; notes: string[] | null;
      note_photos: number; goods_photos: number;
    }>(sql`
      select r.id, r.status, c.name as customer, r.holder_employee_id, r.holder_help_from_branch_id, r.created_at, r.done_at, r.done_by_account_id,
        r.no_photo_reason, r.cancel_reason,
        (select array_agg(n.trx_number order by n.id) from logistics.load_report_notes n where n.report_id = r.id and (n.released_at is null or r.status = 'CANCELLED')) as notes,
        (select count(*)::int from logistics.load_report_photos p where p.report_id = r.id and p.removed_at is null and p.kind = 'NOTE') as note_photos,
        (select count(*)::int from logistics.load_report_photos p where p.report_id = r.id and p.removed_at is null and p.kind = 'GOODS') as goods_photos
      from logistics.load_reports r
      left join logistics.pos_customers c on c.id = r.customer_id
      left join hris.employees e on e.id = r.holder_employee_id
      where r.branch_id = ${branch.id} and r.status = ${filter.tab} ${dated}
        ${q ? sql`and (c.name ilike ${q} or e.name ilike ${q} or exists (select 1 from logistics.load_report_notes n where n.report_id = r.id and n.trx_number ilike ${q}))` : sql``}
      order by r.created_at ${filter.tab === 'DRAFT' ? sql`asc` : sql`desc`} limit 200`);
    const [people, places, doneBy] = await Promise.all([
      peopleNames(), branchNames(), accountNames(rows.map((r) => r.done_by_account_id).filter((v): v is number => v != null).map(Number)),
    ]);
    reports = rows.map((r) => {
      const created = new Date(r.created_at);
      return {
        id: Number(r.id), status: r.status as LoadReportStatus, statusLabel: LOAD_STATUS_LABELS[r.status as LoadReportStatus],
        store: r.customer ?? '-', notes: r.notes ?? [],
        holder: (r.holder_employee_id ? people.get(Number(r.holder_employee_id)) : null) ?? '-',
        helpFrom: r.holder_help_from_branch_id ? places.get(Number(r.holder_help_from_branch_id)) ?? null : null,
        on: wibDate(created), at: wibClock(created),
        doneAt: r.done_at ? `${wibDate(new Date(r.done_at))} ${wibClock(new Date(r.done_at))}` : null,
        doneBy: r.done_by_account_id ? doneBy.get(Number(r.done_by_account_id)) ?? '-' : null,
        noPhotoReason: r.no_photo_reason, cancelReason: r.cancel_reason,
        photos: { NOTE: Number(r.note_photos), GOODS: Number(r.goods_photos) },
      };
    });
  }
  return {
    ...base, branches, branch, canWork: work.ids.has(branch.id), canClose: canClose(actor, branch.id), counts,
    waiting: filter.tab === 'WAITING' ? waiting : [], reports,
  };
}

export type LoadPhotoView = { id: number; kind: LoadPhotoKind; label: string; url: string; late: boolean; by: string; at: string; removed: string | null };

const EVENT_LABELS = { START: 'Mulai siapkan', TAKEOVER: 'Ambil alih', CLOSE_NO_PHOTO: 'Tutup tanpa foto' } as const;

/** Rincian satu kiriman (§15.1 butir 8). */
export async function loadReportDetail(actor: Actor | null, reportId: number) {
  if (!actor) return null;
  const work = await workPlace(actor);
  const [report] = await db.select().from(loadReports).where(eq(loadReports.id, reportId)).limit(1);
  if (!report || !canSee(actor, report, work)) return null;
  const courier = await isCourierReport(db, report.id);
  const [notes, photos, events, customerRows, places, people] = await Promise.all([
    db.select().from(loadReportNotes).where(eq(loadReportNotes.reportId, reportId)).orderBy(asc(loadReportNotes.id)),
    db.select().from(loadReportPhotos).where(eq(loadReportPhotos.reportId, reportId)).orderBy(asc(loadReportPhotos.id)),
    db.select().from(loadReportEvents).where(eq(loadReportEvents.reportId, reportId)).orderBy(desc(loadReportEvents.at), desc(loadReportEvents.id)),
    db.execute<{ name: string; phone: string | null; address: string | null }>(sql`select name, phone, address from logistics.pos_customers where id = ${report.customerId}`),
    branchNames(),
    peopleNames(),
  ]);
  const accountName = await accountNames([report.doneByAccountId, report.cancelledByAccountId].filter((v): v is number => v != null));
  const stamp = (at: Date | null) => (at ? `${wibDate(at)} ${wibClock(at)}` : null);
  const sales = notes.length
    ? await db.execute<{ id: number; payable_amount: number; status: string; delivery_method: string | null; transfer_number: string | null }>(sql`
      select id, payable_amount, status, delivery_method, transfer_number from logistics.pos_branch_sales where id in (${ids(notes.map((n) => n.transactionId))})`)
    : [];
  const sale = new Map(sales.map((s) => [Number(s.id), s]));
  const status = report.status as LoadReportStatus;
  const work_ = mayWork(report, work);
  const counts: PhotoCounts = {
    NOTE: photos.filter((p) => p.kind === 'NOTE' && !p.removedAt).length, GOODS: photos.filter((p) => p.kind === 'GOODS' && !p.removedAt).length,
  };
  const photoView = (p: typeof photos[number]): LoadPhotoView => ({
    id: p.id, kind: p.kind as LoadPhotoKind, label: LOAD_PHOTO_LABELS[p.kind as LoadPhotoKind], url: `/api/logistics/load-photo?photo=${p.id}`, late: p.late,
    by: (p.takenByEmployeeId ? people.get(p.takenByEmployeeId) : null) ?? '-', at: stamp(p.takenAt)!, removed: stamp(p.removedAt),
  });
  const person = (id: number | null) => (id ? people.get(id) : null) ?? '-';
  return {
    id: report.id, status, statusLabel: LOAD_STATUS_LABELS[status], branchId: report.branchId, branch: places.get(report.branchId) ?? '-',
    /** Kiriman nota Diantar kurir cabang (bukan Truk). */
    courier,
    customerId: report.customerId, store: customerRows[0]?.name ?? `Pelanggan #${report.customerId}`, phone: customerRows[0]?.phone ?? null,
    address: customerRows[0]?.address ?? null,
    by: person(report.createdByEmployeeId), createdAt: stamp(report.createdAt)!,
    holder: person(report.holderEmployeeId ?? report.createdByEmployeeId), holderSince: stamp(report.holderSince),
    holderHelpFrom: report.holderHelpFromBranchId ? places.get(report.holderHelpFromBranchId) ?? null : null,
    isHolder: (report.holderAccountId ?? report.createdByAccountId) === actor.accountId,
    doneAt: stamp(report.doneAt), doneBy: report.doneByAccountId ? accountName.get(report.doneByAccountId) ?? '-' : null,
    noPhotoReason: report.noPhotoReason,
    cancelledAt: stamp(report.cancelledAt), cancelledBy: report.cancelledByAccountId ? accountName.get(report.cancelledByAccountId) ?? '-' : null,
    cancelReason: report.cancelReason,
    events: events.map((e) => ({
      id: e.id, label: EVENT_LABELS[e.kind as keyof typeof EVENT_LABELS] ?? e.kind, by: person(e.employeeId), at: stamp(e.at)!,
      helpFrom: e.helpFromBranchId ? places.get(e.helpFromBranchId) ?? null : null, reason: e.reason,
    })),
    notes: notes.filter((n) => !n.releasedAt || status === 'CANCELLED').map((n) => {
      const now = sale.get(n.transactionId);
      return {
        id: n.id, trxNumber: n.trxNumber, amount: n.amount, kasirAmount: now ? Number(now.payable_amount) : null,
        /** Nomor PO Internal bila nota ini pesanan cabang lain. */
        internal: now?.transfer_number ?? null,
        voided: now ? now.status === 'VOIDED' || now.status === 'PENDING_VOID' : false,
        // Cara kirim diubah di kasir sesudah disiapkan (Truk ↔ kurir cabang ↔ lainnya): diberi tanda.
        notTruck: now ? now.delivery_method !== (courier ? COURIER_DELIVERY_METHOD : PREP_DELIVERY_METHOD) : false,
      };
    }),
    photos: photos.filter((p) => !p.removedAt).map(photoView),
    removedPhotos: photos.filter((p) => p.removedAt).map(photoView),
    counts,
    canWork: work_ && status !== 'CANCELLED',
    canEditDraft: work_ && status === 'DRAFT',
    canClose: status === 'DRAFT' && canClose(actor, report.branchId),
  };
}

/** Pintu foto kiriman: hanya yang boleh melihat kirimannya. */
export async function openLoadPhoto(actor: Actor | null, photoId: number): Promise<string | null> {
  if (!actor) return null;
  const [row] = await db.select({ fileId: loadReportPhotos.fileId, reportId: loadReportPhotos.reportId }).from(loadReportPhotos).where(eq(loadReportPhotos.id, photoId)).limit(1);
  if (!row) return null;
  const [report] = await db.select().from(loadReports).where(inArray(loadReports.id, [row.reportId])).limit(1);
  return report && canSee(actor, report, await workPlace(actor)) ? row.fileId : null;
}

/**
 * Status Siapkan Kiriman per nota untuk Surat Jalan dan rincian trip (owner 11 Des 2026, 3 tingkat). Hanya nota cabang kasir
 * yang menyalakan Siapkan Kiriman dan bertanggal sejak tanggal mulai; nota lain tidak diberi status.
 */
export async function prepStates(notes: { transactionId: number; originBranchId: number }[]): Promise<Map<number, PrepState>> {
  const out = new Map<number, PrepState>();
  if (!notes.length) return out;
  const today = wibDate(new Date());
  const [enabledBranches, start] = await Promise.all([loadReportBranches(today), prepFrom(today)]);
  if (!start) return out;
  const enabled = new Set(enabledBranches.map((b) => b.kasirBranchId));
  const candidates = notes.filter((n) => enabled.has(n.originBranchId)).map((n) => n.transactionId);
  if (!candidates.length) return out;
  const dated = await db.execute<{ id: number; gone: boolean }>(sql`
    select s.id, ${goneSql} as gone from logistics.pos_branch_sales s where s.id in (${ids(candidates)}) and s.trx_on >= ${start}::date`);
  const wanted = dated.map((d) => Number(d.id));
  const gone = new Set(dated.filter((d) => d.gone).map((d) => Number(d.id)));
  if (!wanted.length) return out;
  const [rows, people, places] = await Promise.all([
    db.execute<{ transaction_id: number; report_id: number; status: string; holder_employee_id: number | null; help_from: number | null; no_photo: boolean; photos: number }>(sql`
      select n.transaction_id, r.id as report_id, r.status, coalesce(r.holder_employee_id, r.created_by_employee_id) as holder_employee_id,
        r.holder_help_from_branch_id as help_from, r.no_photo_reason is not null as no_photo,
        (select count(*)::int from logistics.load_report_photos p where p.report_id = r.id and p.removed_at is null) as photos
      from logistics.load_report_notes n join logistics.load_reports r on r.id = n.report_id
      where n.released_at is null and r.status <> 'CANCELLED' and n.transaction_id in (${ids(wanted)})`),
    peopleNames(),
    branchNames(),
  ]);
  for (const id of wanted) {
    const row = rows.find((r) => Number(r.transaction_id) === id);
    // Barang yang sudah dibawa tanpa disiapkan di sistem tidak lagi bertanda "Belum disiapkan".
    if (!row) { if (!gone.has(id)) out.set(id, { state: 'WAITING' }); }
    else if (row.status === 'DONE') out.set(id, { state: 'READY', reportId: Number(row.report_id), photos: Number(row.photos), noPhoto: row.no_photo });
    else {
      out.set(id, {
        state: 'PREPARING', reportId: Number(row.report_id), photos: Number(row.photos),
        holder: (row.holder_employee_id ? people.get(Number(row.holder_employee_id)) : null) ?? '-',
        helpFrom: row.help_from ? places.get(Number(row.help_from)) ?? null : null,
      });
    }
  }
  return out;
}

/** Status Siapkan Kiriman untuk PO Internal di Surat Jalan dan trip, dibaca dari nota hasil PO itu. Kunci hasil = id PO Internal. */
export async function transferPrepStates(transferIds: number[]): Promise<Map<number, PrepState>> {
  if (!transferIds.length) return new Map();
  const rows = await db.execute<{ id: number; transfer_id: number; branch_id: number }>(sql`
    select id, transfer_id, branch_id from logistics.pos_branch_sales
    where transfer_id in (${ids(transferIds)}) and delivery_method = ${PREP_DELIVERY_METHOD}`);
  const states = await prepStates(rows.map((r) => ({ transactionId: Number(r.id), originBranchId: Number(r.branch_id) })));
  return new Map(rows.flatMap((r) => {
    const state = states.get(Number(r.id));
    return state ? [[Number(r.transfer_id), state] as const] : [];
  }));
}

/**
 * Kartu Beranda Siapkan Kiriman (Tahap 3, owner 11 Des 2026): nota yang menunggu disiapkan di cabang penempatan /
 * Perbantuan pelaku (Truk dan kurir cabang; owner 12 Des 2026), ditambah kiriman yang sedang ia pegang. Tanpa tanda merah
 * (owner); hilang sendiri sesudah semuanya Sudah siap. Pemilik/GM dan hak semua cabang tidak diberi kartu ini.
 */
export async function prepAttention(actor: Actor | null): Promise<{ waiting: number; mine: number; branches: string[] } | null> {
  if (!actor) return null;
  const now = new Date();
  const today = wibDate(now);
  const enabled = await loadReportBranches(today);
  if (!enabled.length) return null;
  const start = await prepFrom(today);
  const help = await activeHelp(actor, now);
  const places = enabled.filter((b) => b.id === actor.branchId || b.id === help?.branchId);
  const [mineRow] = await db.execute<{ n: number }>(sql`
    select count(*)::int as n from logistics.load_reports where status = 'DRAFT' and holder_account_id = ${actor.accountId}`);
  const mine = Number(mineRow?.n ?? 0);
  let waiting = 0;
  const named: string[] = [];
  if (start) {
    for (const b of places) {
      const n = (await waitingNotes(b.kasirBranchId, start, { truck: true, courier: true, canStart: true })).length;
      if (n) named.push(b.name);
      waiting += n;
    }
  }
  return waiting || mine ? { waiting, mine, branches: named } : null;
}
