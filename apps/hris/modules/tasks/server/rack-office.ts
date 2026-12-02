import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { rackReports, rackVersions, racks } from '@petshop/hris-db/schema/tasks';
import { db } from '@/lib/db';
import { can, getOrgLookup, hasAction, recordAudit, type Actor, type ServiceResult } from '@/modules/access';
import { plannedShiftHours } from '@/modules/attendance';
import { todayWib } from '@/modules/employees';
import { RACK_REASON_MAX, percent, rackProblem, scheduleLabel, summarizeRack, type RackInput, type RackSchedule } from '../rules/rack';
import { addDays, mondayOf, periodOf, readRangeFor, type IsoDate } from '../rules/tasks';
import { accountNames, fail, placementsOn } from './common';
import { periodLabel, type ReportItem } from './office';
import { rackDayRows, rackQuota } from './rack-quota';
import { attachGuard } from './guard';
import { rackReportItems } from './racks';

// Daftar Rak + Kerapian Display (spec F4-2 §5, KIN-L29, L31). Ubah: `rack.manage`; lihat: `rack.view` (lingkup tim).

const RACK_ENTITY = 'rack';

export type RackVersionRow = {
  version: number; effectiveFrom: IsoDate; pic: string | null; picEmployeeId: number | null; schedule: RackSchedule; perWeek: number | null;
  scheduleLabel: string; reason: string | null; by: string; at: string;
};

export type RackRow = {
  id: number; branchId: number; branch: string; name: string; stoppedFrom: IsoDate | null; stopReason: string | null;
  /** Versi yang berlaku hari ini (atau versi pertama bila belum mulai). */
  current: RackVersionRow; startsOn: IsoDate; upcoming: RackVersionRow | null;
  /** Hari ini tanpa penanggung jawab (kosong, atau ia tidak ditempatkan di cabang rak ini). */
  noPic: boolean; versions: RackVersionRow[];
};

export type RacksScreen = {
  today: IsoDate; canManage: boolean; branches: { id: number; name: string }[]; branchId: number | null;
  rows: RackRow[]; people: { employeeId: number; name: string; branchId: number }[];
};

function canSeeBranch(actor: Actor | null, branchId: number): boolean {
  return can(actor, 'rack.view', { branchId }) || can(actor, 'rack.manage', { branchId });
}

async function loadRacks(branchIds: number[], today: IsoDate): Promise<RackRow[]> {
  if (!branchIds.length) return [];
  const rows = await db.select().from(racks).where(inArray(racks.branchId, branchIds)).orderBy(asc(racks.name));
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [versions, todayRows, org] = await Promise.all([
    db.select().from(rackVersions).where(inArray(rackVersions.rackId, ids)).orderBy(asc(rackVersions.version)),
    rackDayRows(today, today, { rackIds: ids }),
    getOrgLookup(),
  ]);
  const picNames = new Map<number, string>();
  const picIds = [...new Set(versions.map((v) => v.picEmployeeId).filter((id): id is number => id != null))];
  if (picIds.length) {
    const names = await db.execute<{ id: number; name: string }>(sql`select id, name from hris.employees where id in (${sql.join(picIds.map((id) => sql`${id}`), sql`, `)})`);
    for (const row of names) picNames.set(Number(row.id), row.name);
  }
  const by = await accountNames(versions.map((v) => v.createdByAccountId));
  const branchName = new Map(org.branches.map((b) => [b.id, b.name]));
  return rows.map((rack) => {
    const mine: RackVersionRow[] = versions.filter((v) => v.rackId === rack.id).map((v) => ({
      version: v.version, effectiveFrom: v.effectiveFrom, picEmployeeId: v.picEmployeeId, pic: v.picEmployeeId ? picNames.get(v.picEmployeeId) ?? '-' : null,
      schedule: v.scheduleKind as RackSchedule, perWeek: v.perWeek, scheduleLabel: scheduleLabel(v.scheduleKind as RackSchedule, v.perWeek),
      reason: v.reason, by: by.get(v.createdByAccountId) ?? '-', at: v.createdAt.toISOString(),
    }));
    const inForce = [...mine].filter((v) => v.effectiveFrom <= today).sort((a, b) => (a.effectiveFrom === b.effectiveFrom ? b.version - a.version : a.effectiveFrom < b.effectiveFrom ? 1 : -1))[0];
    const upcoming = [...mine].filter((v) => v.effectiveFrom > today).sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? -1 : 1))[0] ?? null;
    const todayRow = todayRows.find((r) => r.rackId === rack.id);
    const running = rack.stoppedFrom == null || today < rack.stoppedFrom;
    return {
      id: rack.id, branchId: rack.branchId, branch: branchName.get(rack.branchId) ?? '?', name: rack.name, stoppedFrom: rack.stoppedFrom, stopReason: rack.stopReason,
      current: inForce ?? mine[0], startsOn: mine.reduce((min, v) => (v.effectiveFrom < min ? v.effectiveFrom : min), mine[0].effectiveFrom), upcoming,
      noPic: running && Boolean(todayRow) && !todayRow!.picPlaced, versions: [...mine].reverse(),
    };
  }).sort((a, b) => Number(b.noPic) - Number(a.noPic) || Number(a.stoppedFrom != null) - Number(b.stoppedFrom != null) || a.name.localeCompare(b.name, 'id'));
}

export async function racksScreen(actor: Actor | null, input: { branchId: number | null }): Promise<RacksScreen | null> {
  if (!hasAction(actor, 'rack.view') && !hasAction(actor, 'rack.manage')) return null;
  const today = todayWib();
  const org = await getOrgLookup();
  const branches = org.branches.filter((b) => b.active && canSeeBranch(actor, b.id)).map(({ id, name }) => ({ id, name }));
  const branchId = input.branchId != null && branches.some((b) => b.id === input.branchId) ? input.branchId : (branches.length === 1 ? branches[0].id : null);
  const branchIds = branchId != null ? [branchId] : branches.map((b) => b.id);
  const people = (await placementsOn(today)).filter((p) => branchIds.includes(p.branchId)).map(({ employeeId, name, branchId: b }) => ({ employeeId, name, branchId: b }));
  return { today, canManage: hasAction(actor, 'rack.manage'), branches, branchId, rows: await loadRacks(branchIds, today), people };
}

/** Peringatan saat menyimpan: N lebih dari hari kerja terjadwal penanggung jawab minggu itu (jatah dibatasi, KIN-82). */
async function perWeekWarning(input: RackInput): Promise<string | null> {
  if (input.schedule !== 'PER_WEEK' || input.picEmployeeId == null || input.perWeek == null) return null;
  const monday = mondayOf(input.effectiveFrom);
  let planned = 0;
  for (let n = 0; n < 7; n++) if ((await plannedShiftHours([input.picEmployeeId], addDays(monday, n))).has(input.picEmployeeId)) planned += 1;
  return input.perWeek > planned ? `Penanggung jawab hanya terjadwal ${planned} hari kerja minggu itu, jadi jatahnya dibatasi ${planned}.` : null;
}

async function picProblem(branchId: number, picEmployeeId: number | null, on: IsoDate): Promise<string | null> {
  if (picEmployeeId == null) return null;
  const placed = (await placementsOn(on)).some((p) => p.employeeId === picEmployeeId && p.branchId === branchId);
  return placed ? null : 'Penanggung jawab harus ditempatkan di cabang rak itu pada tanggal berlaku.';
}

function cleanInput(input: RackInput) {
  return { picEmployeeId: input.picEmployeeId, scheduleKind: input.schedule, perWeek: input.schedule === 'PER_WEEK' ? input.perWeek : null, effectiveFrom: input.effectiveFrom };
}

export async function createRack(actor: Actor | null, branchId: number, input: RackInput): Promise<ServiceResult<{ id: number; warning: string | null }>> {
  if (!actor || !can(actor, 'rack.manage', { branchId })) return fail(403, 'Anda tidak berhak mengubah Daftar Rak cabang ini.');
  const today = todayWib();
  const problem = rackProblem(input, today, true) ?? await picProblem(branchId, input.picEmployeeId, input.effectiveFrom);
  if (problem) return fail(400, problem);
  const name = input.name.trim();
  const [same] = await db.select({ id: racks.id }).from(racks)
    .where(and(eq(racks.branchId, branchId), sql`lower(${racks.name}) = lower(${name})`, sql`(${racks.stoppedFrom} is null or ${racks.stoppedFrom} > ${today})`));
  if (same) return fail(409, 'Sudah ada rak aktif dengan nama itu di cabang ini.');
  const warning = await perWeekWarning(input);
  return db.transaction(async (tx) => {
    const [rack] = await tx.insert(racks).values({ branchId, name, createdByAccountId: actor.accountId }).returning({ id: racks.id });
    const values = cleanInput(input);
    await tx.insert(rackVersions).values({ rackId: rack.id, version: 1, ...values, createdByAccountId: actor.accountId });
    await recordAudit(tx, { actorAccountId: actor.accountId, entity: RACK_ENTITY, entityId: rack.id, action: 'rack.create', after: { branchId, name, ...values } });
    return { ok: true, data: { id: rack.id, warning } };
  });
}

/** Ganti penanggung jawab / jadwal = versi baru berlaku mulai tanggal (KIN-82). */
export async function changeRack(actor: Actor | null, rackId: number, input: RackInput & { reason: string }): Promise<ServiceResult<{ id: number; warning: string | null }>> {
  const [rack] = await db.select().from(racks).where(eq(racks.id, rackId));
  if (!rack) return fail(404, 'Rak tidak ditemukan.');
  if (!actor || !can(actor, 'rack.manage', { branchId: rack.branchId })) return fail(403, 'Anda tidak berhak mengubah Daftar Rak cabang ini.');
  const today = todayWib();
  if (rack.stoppedFrom != null && rack.stoppedFrom <= input.effectiveFrom) return fail(409, 'Rak ini sudah dihentikan pada tanggal itu.');
  const reason = input.reason.trim();
  if (!reason) return fail(400, 'Alasan wajib diisi.');
  if (reason.length > RACK_REASON_MAX) return fail(400, `Alasan paling panjang ${RACK_REASON_MAX} huruf.`);
  const problem = rackProblem(input, today, false) ?? await picProblem(rack.branchId, input.picEmployeeId, input.effectiveFrom);
  if (problem) return fail(400, problem);
  const warning = await perWeekWarning(input);
  return db.transaction(async (tx) => {
    const [last] = await tx.select({ version: rackVersions.version }).from(rackVersions).where(eq(rackVersions.rackId, rackId)).orderBy(desc(rackVersions.version)).limit(1);
    const values = cleanInput(input);
    await tx.insert(rackVersions).values({ rackId, version: last.version + 1, ...values, reason, createdByAccountId: actor.accountId });
    await recordAudit(tx, { actorAccountId: actor.accountId, entity: RACK_ENTITY, entityId: rackId, action: 'rack.version', after: { version: last.version + 1, ...values, reason } });
    return { ok: true, data: { id: rackId, warning } };
  });
}

export async function stopRack(actor: Actor | null, rackId: number, from: IsoDate, reason: string): Promise<ServiceResult<{ id: number }>> {
  const [rack] = await db.select().from(racks).where(eq(racks.id, rackId));
  if (!rack) return fail(404, 'Rak tidak ditemukan.');
  if (!actor || !can(actor, 'rack.manage', { branchId: rack.branchId })) return fail(403, 'Anda tidak berhak mengubah Daftar Rak cabang ini.');
  if (rack.stoppedFrom) return fail(409, 'Rak ini sudah dihentikan.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || from < todayWib()) return fail(400, 'Paling cepat dihentikan mulai hari ini.');
  const clean = reason.trim();
  if (!clean) return fail(400, 'Alasan wajib diisi.');
  if (clean.length > RACK_REASON_MAX) return fail(400, `Alasan paling panjang ${RACK_REASON_MAX} huruf.`);
  return db.transaction(async (tx) => {
    await tx.update(racks).set({ stoppedFrom: from, stoppedByAccountId: actor.accountId, stopReason: clean }).where(eq(racks.id, rackId));
    await recordAudit(tx, { actorAccountId: actor.accountId, entity: RACK_ENTITY, entityId: rackId, action: 'rack.stop', after: { from, reason: clean } });
    return { ok: true, data: { id: rackId } };
  });
}

// ---- Kerapian Display (KIN-L31) ----

export type DisplayRow = { key: string; name: string; sub: string; quota: number; done: number; fallen: number; percent: number | null; estimate: boolean; rackId: number; employeeId: number | null };

export type RackDisplayScreen = {
  period: { start: IsoDate; end: IsoDate }; periods: { start: IsoDate; label: string }[];
  branches: { id: number; name: string }[]; branchId: number | null;
  byPerson: DisplayRow[]; byRack: DisplayRow[]; total: { quota: number; done: number; percent: number | null }; noPic: number;
};

export async function rackDisplayScreen(actor: Actor | null, input: { period: string | null; branchId: number | null }): Promise<RackDisplayScreen | null> {
  if (!hasAction(actor, 'rack.view')) return null;
  const today = todayWib();
  const current = periodOf(today).start;
  const periods = [0, 1, 2, 3].map((n) => {
    const [y, m] = current.split('-').map(Number);
    const start = new Date(Date.UTC(y, m - 1 - n, 26)).toISOString().slice(0, 10);
    return { start, label: periodLabel(start) };
  });
  const period = periodOf(periods.find((p) => p.start === input.period)?.start ?? current);
  const org = await getOrgLookup();
  const branches = org.branches.filter((b) => b.active && can(actor, 'rack.view', { branchId: b.id })).map(({ id, name }) => ({ id, name }));
  const branchId = input.branchId != null && branches.some((b) => b.id === input.branchId) ? input.branchId : (branches.length === 1 ? branches[0].id : null);
  const branchIds = branchId != null ? [branchId] : branches.map((b) => b.id);
  const range = readRangeFor(null, period.start);
  const [quota, rackRows] = await Promise.all([
    rackQuota(range.from, range.to, today, { branchIds }),
    branchIds.length ? db.select({ id: racks.id, name: racks.name, branchId: racks.branchId }).from(racks).where(inArray(racks.branchId, branchIds)) : [],
  ]);
  const rackName = new Map(rackRows.map((r) => [r.id, r.name]));
  const branchName = new Map(org.branches.map((b) => [b.id, b.name]));
  const byRackMap = new Map<number, DisplayRow>();
  const byPerson: DisplayRow[] = [];
  for (const item of quota) {
    const sum = summarizeRack(item.slots, period.start);
    if (!sum.quota && !sum.fallen) continue;
    byPerson.push({
      key: `${item.rackId}-${item.employeeId}`, name: item.employeeName, sub: `Rak ${rackName.get(item.rackId) ?? '-'} · ${branchName.get(item.branchId) ?? '?'}`,
      ...sum, percent: percent(sum.done, sum.quota), rackId: item.rackId, employeeId: item.employeeId,
    });
    const row = byRackMap.get(item.rackId) ?? {
      key: `rack-${item.rackId}`, name: rackName.get(item.rackId) ?? '-', sub: branchName.get(item.branchId) ?? '?',
      quota: 0, done: 0, fallen: 0, percent: null, estimate: false, rackId: item.rackId, employeeId: null,
    };
    row.quota += sum.quota; row.done += sum.done; row.fallen += sum.fallen; row.estimate = row.estimate || sum.estimate;
    row.percent = percent(row.done, row.quota);
    byRackMap.set(item.rackId, row);
  }
  byPerson.sort((a, b) => a.name.localeCompare(b.name, 'id') || a.sub.localeCompare(b.sub, 'id'));
  const total = byPerson.reduce((acc, row) => ({ quota: acc.quota + row.quota, done: acc.done + row.done }), { quota: 0, done: 0 });
  const noPic = (await rackDayRows(today, today, { branchIds })).filter((r) => !r.picPlaced).length;
  return {
    period, periods, branches, branchId, byPerson, byRack: [...byRackMap.values()].sort((a, b) => a.name.localeCompare(b.name, 'id')),
    total: { ...total, percent: percent(total.done, total.quota) }, noPic,
  };
}

/** Laporan satu rak (opsional satu orang) dalam satu periode: klik angka di Kerapian Display. */
export async function rackPeriodReports(actor: Actor | null, rackId: number, employeeId: number | null, periodStart: IsoDate): Promise<ServiceResult<{ title: string; items: ReportItem[] }>> {
  const [rack] = await db.select().from(racks).where(eq(racks.id, rackId));
  if (!rack) return fail(404, 'Rak tidak ditemukan.');
  if (!can(actor, 'rack.view', { branchId: rack.branchId })) return fail(403, 'Anda tidak berhak melihat rak ini.');
  const range = readRangeFor(null, periodOf(periodStart).start);
  const rows = await db.select().from(rackReports).where(and(
    eq(rackReports.rackId, rackId), sql`${rackReports.workDate} between ${range.from} and ${range.to}`,
    employeeId != null ? eq(rackReports.reporterId, employeeId) : sql`true`,
  )).orderBy(desc(rackReports.workDate), desc(rackReports.id));
  return { ok: true, data: { title: `Rak ${rack.name}`, items: await attachGuard(actor, 'RACK', await rackReportItems(rows), rows) } };
}

/** Kartu Beranda (spec F4-2 §5): rak tanpa penanggung jawab hari ini, untuk kepala cabang itu dan HR. */
export async function rackNoPicAttention(actor: Actor | null): Promise<{ count: number; branch: string | null } | null> {
  if (!hasAction(actor, 'rack.view') && !hasAction(actor, 'rack.manage')) return null;
  const today = todayWib();
  const org = await getOrgLookup();
  const branchIds = org.branches.filter((b) => b.active && canSeeBranch(actor, b.id)).map((b) => b.id);
  const rows = (await rackDayRows(today, today, { branchIds })).filter((r) => !r.picPlaced);
  if (!rows.length) return null;
  const branches = [...new Set(rows.map((r) => r.branchId))];
  return { count: rows.length, branch: branches.length === 1 ? org.branches.find((b) => b.id === branches[0])?.name ?? null : null };
}
