import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import {
  productGuardModes, productGuards, stockCountPeriods, stockCounts, stockHelpTaskItems, stockHelpTaskMoves, stockHelpTasks, stockRecounts,
} from '@petshop/hris-db/schema/stock';
import { db } from '@/lib/db';
import { can, recordAudit, type Actor, type ServiceResult } from '@/modules/access';
import { listPeopleForModules, todayWib } from '@/modules/employees';
import { afterSoHelpBonus, periodStartOf, recordSoHelpBonus, soHelpBonusesOf } from '@/modules/payroll';
import { settingOn } from '@/modules/settings';
import { HELP_TASK_STATUS_LABELS, itemsProblem, lastCounter, newTaskProblem, splitHelpBonus, taskDone, type HelpTaskStatus } from '../rules/help';

// Tugas Hitung Bantuan gudang (spec Penjaga Produk §11, SO-5; keputusan owner G1–G7 2026-12-03).
// Kepala gudang = penjaga cabang bermode Satu penanggung. Helper menghitung buta lewat Hitung SO; selisih tetap tanggungan
// penjaga. Tugas selesai bila semua barangnya disetujui kantor di Back Office → Bonus Hitung SO (pintu modul payroll).

type Fail = { ok: false; status: 400 | 403 | 404 | 409; error: string };
const fail = (status: Fail['status'], error: string): Fail => ({ ok: false, status, error });

type BranchRow = { id: number; name: string; kasirBranchId: number };

async function branchOf(branchId: number): Promise<BranchRow | null> {
  const rows = await db.execute<{ id: number; name: string; kasir_branch_id: number }>(sql`
    select id, name, kasir_branch_id from hris.branches where id = ${branchId} and active and kasir_branch_id is not null`);
  return rows[0] ? { id: Number(rows[0].id), name: rows[0].name, kasirBranchId: Number(rows[0].kasir_branch_id) } : null;
}

/** Penanggung tunggal cabang (mode SINGLE, G6). Null = cabang tidak bermode Satu penanggung. */
async function singleGuardOf(branchId: number): Promise<number | null> {
  const [row] = await db.select().from(productGuardModes).where(eq(productGuardModes.branchId, branchId)).orderBy(desc(productGuardModes.id)).limit(1);
  return row?.mode === 'SINGLE' ? row.employeeId : null;
}

async function currentPeriod(branchId: number) {
  const [row] = await db.select().from(stockCountPeriods)
    .where(and(eq(stockCountPeriods.branchId, branchId), eq(stockCountPeriods.periodStart, periodStartOf(todayWib()))));
  return row ?? null;
}

const isOffice = (actor: Actor, branchId: number) => can(actor, 'product_guard.manage', { branchId }) || can(actor, 'product_guard.split');

/** Calon helper (G1): karyawan aktif berpenempatan di cabang itu, selain penjaganya. */
async function helpersOf(branchId: number, guardId: number) {
  return (await listPeopleForModules()).filter((p) => p.activeToday && p.branchId === branchId && p.id !== guardId)
    .map((p) => ({ id: p.id, name: p.name, position: p.positionName, training: p.workStatus === 'TRAINING' }));
}

/** Barang yang ada di tugas hidup (OPEN/DONE) satu periode → tugasnya. */
export async function liveTaskItems(periodId: number): Promise<Map<number, { taskId: number; helperId: number; status: HelpTaskStatus }>> {
  const rows = await db.select({ productId: stockHelpTaskItems.posProductId, taskId: stockHelpTasks.id, helperId: stockHelpTasks.helperEmployeeId, status: stockHelpTasks.status })
    .from(stockHelpTaskItems).innerJoin(stockHelpTasks, eq(stockHelpTasks.id, stockHelpTaskItems.taskId))
    .where(and(eq(stockHelpTaskItems.periodId, periodId), inArray(stockHelpTasks.status, ['OPEN', 'DONE'])));
  return new Map(rows.map((r) => [r.productId, { taskId: r.taskId, helperId: r.helperId, status: r.status as HelpTaskStatus }]));
}

/**
 * Siapa boleh mengirim hitungan (atau hitung ulang) satu barang pada periode itu: helper tugas OPEN yang memuat barang
 * itu; kalau barang tidak ada di tugas hidup → penjaga aktifnya. Barang di tugas Selesai tidak dihitung lagi.
 */
export async function counterAllowed(personId: number, branchId: number, periodId: number, productId: number): Promise<string | null> {
  const task = (await liveTaskItems(periodId)).get(productId);
  if (task) {
    if (task.status !== 'OPEN') return 'Tugas Hitung Bantuan barang ini sudah selesai.';
    return task.helperId === personId ? null : 'Barang ini sedang ditugaskan ke helper lain (Tugas Hitung Bantuan).';
  }
  const [guard] = await db.select({ id: productGuards.id }).from(productGuards)
    .where(and(eq(productGuards.branchId, branchId), eq(productGuards.posProductId, productId), eq(productGuards.employeeId, personId), isNull(productGuards.endedAt)));
  return guard ? null : 'Anda bukan penjaga barang ini.';
}

/** Barang tugas OPEN yang dipegang helper ini, per cabang (untuk layar Hitung SO). */
export async function helperAssignments(personId: number): Promise<Map<number, number[]>> {
  const rows = await db.select({ branchId: stockHelpTasks.branchId, productId: stockHelpTaskItems.posProductId })
    .from(stockHelpTasks).innerJoin(stockHelpTaskItems, eq(stockHelpTaskItems.taskId, stockHelpTasks.id))
    .innerJoin(stockCountPeriods, eq(stockCountPeriods.id, stockHelpTasks.periodId))
    .where(and(eq(stockHelpTasks.helperEmployeeId, personId), eq(stockHelpTasks.status, 'OPEN'), eq(stockCountPeriods.periodStart, periodStartOf(todayWib()))));
  const out = new Map<number, number[]>();
  for (const r of rows) out.set(r.branchId, [...(out.get(r.branchId) ?? []), r.productId]);
  return out;
}

async function countsOf(periodId: number, productIds: number[]) {
  if (!productIds.length) return { counts: new Map<number, typeof stockCounts.$inferSelect>(), recounts: new Map<number, typeof stockRecounts.$inferSelect>() };
  const counts = await db.select().from(stockCounts).where(and(eq(stockCounts.periodId, periodId), inArray(stockCounts.posProductId, productIds)));
  const recounts = counts.length ? await db.select().from(stockRecounts).where(inArray(stockRecounts.countId, counts.map((c) => c.id))) : [];
  const byCount = new Map(recounts.map((r) => [r.countId, r]));
  return {
    counts: new Map(counts.map((c) => [c.posProductId, c])),
    recounts: new Map(counts.filter((c) => byCount.has(c.id)).map((c) => [c.posProductId, byCount.get(c.id)!])),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Layar (kepala gudang di Hitung SO, kantor di Penjaga Produk)

export type HelpTaskView = {
  id: number; status: HelpTaskStatus; statusLabel: string; helperId: number; helperName: string; bonusAmount: number;
  items: number; counted: number; createdAt: string;
  /** Boleh dibatalkan / diganti helper oleh kepala gudang: belum ada hitungan sama sekali (G5). */
  untouched: boolean;
  bonuses: { name: string; amount: number; status: string }[];
  moves: { at: string; from: string; to: string; byRole: string; reason: string }[];
};
export type HelpScreen = {
  branchId: number; branch: string; open: boolean; soNumber: string | null; minItems: number; bonusAmount: number;
  helpers: { id: number; name: string; position: string; training: boolean }[];
  /** Barang jagaan yang masih bisa ditugaskan (belum di tugas hidup, belum dihitung). Tanpa angka stok. */
  available: { productId: number; sku: string | null; name: string; category: string | null }[];
  tasks: HelpTaskView[];
};

async function tasksView(branchId: number, periodId: number): Promise<HelpTaskView[]> {
  const tasks = await db.select().from(stockHelpTasks).where(and(eq(stockHelpTasks.branchId, branchId), eq(stockHelpTasks.periodId, periodId))).orderBy(desc(stockHelpTasks.id));
  if (!tasks.length) return [];
  const ids = tasks.map((t) => t.id);
  const [items, moves, people, bonuses] = await Promise.all([
    db.select().from(stockHelpTaskItems).where(inArray(stockHelpTaskItems.taskId, ids)),
    db.select().from(stockHelpTaskMoves).where(inArray(stockHelpTaskMoves.taskId, ids)).orderBy(stockHelpTaskMoves.id),
    listPeopleForModules(),
    soHelpBonusesOf(ids),
  ]);
  const nameOf = new Map(people.map((p) => [p.id, p.name]));
  const name = (id: number) => nameOf.get(id) ?? `#${id}`;
  const { counts } = await countsOf(periodId, [...new Set(items.map((i) => i.posProductId))]);
  return tasks.map((t) => {
    const mine = items.filter((i) => i.taskId === t.id);
    const touched = mine.filter((i) => counts.has(i.posProductId));
    return {
      id: t.id, status: t.status as HelpTaskStatus, statusLabel: HELP_TASK_STATUS_LABELS[t.status as HelpTaskStatus], helperId: t.helperEmployeeId,
      helperName: name(t.helperEmployeeId), bonusAmount: t.bonusAmount, items: mine.length,
      counted: touched.filter((i) => counts.get(i.posProductId)?.status === 'SENT').length, createdAt: t.createdAt.toISOString(),
      untouched: touched.length === 0,
      bonuses: (bonuses.get(t.id) ?? []).map((b) => ({ name: name(b.employeeId), amount: b.amount, status: b.status })),
      moves: moves.filter((m) => m.taskId === t.id).map((m) => ({ at: m.createdAt.toISOString(), from: name(m.fromEmployeeId), to: name(m.toEmployeeId), byRole: m.byRole, reason: m.reason })),
    };
  });
}

/** Bagian Tugas Bantuan di Hitung SO untuk kepala gudang (penanggung tunggal). Kosong = bukan kepala gudang mana pun. */
export async function myHelpScreens(actor: Actor | null): Promise<HelpScreen[]> {
  if (!actor) return [];
  const modes = await db.select().from(productGuardModes).orderBy(productGuardModes.branchId, desc(productGuardModes.id));
  const latest = new Map<number, typeof modes[number]>();
  for (const m of modes) if (!latest.has(m.branchId)) latest.set(m.branchId, m);
  const out: HelpScreen[] = [];
  for (const m of latest.values()) {
    if (m.mode !== 'SINGLE' || m.employeeId !== actor.personId) continue;
    const screen = await helpScreen(m.branchId, actor.personId);
    if (screen) out.push(screen);
  }
  return out;
}

async function helpScreen(branchId: number, guardId: number): Promise<HelpScreen | null> {
  const branch = await branchOf(branchId);
  if (!branch) return null;
  const today = todayWib();
  const period = await currentPeriod(branchId);
  const [minItems, bonusAmount, helpers] = await Promise.all([
    settingOn<number>('payroll.so_help_min_items', today, { branchId }), settingOn<number>('payroll.so_help_bonus', today, { branchId }), helpersOf(branchId, guardId),
  ]);
  const base = { branchId, branch: branch.name, open: !!period, soNumber: period?.soNumber ?? null, minItems: Number(minItems) || 1, bonusAmount: Math.max(0, Number(bonusAmount) || 0), helpers };
  if (!period) return { ...base, available: [], tasks: [] };
  await settleHelpTasks({ branchId, actorAccountId: null });
  const guarded = await db.select({ productId: productGuards.posProductId }).from(productGuards)
    .where(and(eq(productGuards.branchId, branchId), eq(productGuards.employeeId, guardId), isNull(productGuards.endedAt)));
  const live = await liveTaskItems(period.id);
  const { counts } = await countsOf(period.id, guarded.map((g) => g.productId));
  const freeIds = guarded.map((g) => g.productId).filter((id) => !live.has(id) && !counts.has(id));
  const rows = freeIds.length ? await db.execute<{ id: number; sku: string | null; name: string; category: string | null }>(sql`
    select p.id, p.sku, p.name, bp.category from hris.pos_products p
    left join hris.pos_branch_products bp on bp.product_id = p.id and bp.kasir_branch_id = ${branch.kasirBranchId}
    where p.id in (${sql.join(freeIds.map((id) => sql`${id}`), sql`, `)}) order by bp.category nulls last, p.name`) : [];
  return {
    ...base,
    available: rows.map((r) => ({ productId: Number(r.id), sku: r.sku, name: r.name, category: r.category })),
    tasks: await tasksView(branchId, period.id),
  };
}

/** Daftar tugas periode berjalan satu cabang untuk layar kantor Penjaga Produk. */
export async function officeHelpTasks(branchId: number): Promise<{ tasks: HelpTaskView[]; helpers: { id: number; name: string; position: string; training: boolean }[] } | null> {
  const guardId = await singleGuardOf(branchId);
  const period = await currentPeriod(branchId);
  if (guardId == null || !period) return null;
  await settleHelpTasks({ branchId, actorAccountId: null });
  return { tasks: await tasksView(branchId, period.id), helpers: await helpersOf(branchId, guardId) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Tindakan

async function guardContext(actor: Actor | null, branchId: number) {
  if (!actor) return fail(403, 'Anda tidak berhak.');
  const branch = await branchOf(branchId);
  if (!branch) return fail(404, 'Cabang tidak ditemukan.');
  const guardId = await singleGuardOf(branchId);
  if (guardId == null) return fail(409, 'Tugas Hitung Bantuan hanya untuk cabang bermode Satu penanggung (gudang).');
  const period = await currentPeriod(branchId);
  if (!period) return fail(409, 'SO Bulanan periode ini belum dibuka kantor.');
  return { ok: true as const, actor, branch, guardId, period };
}

async function assignable(branchId: number, guardId: number, periodId: number) {
  const guarded = await db.select({ productId: productGuards.posProductId }).from(productGuards)
    .where(and(eq(productGuards.branchId, branchId), eq(productGuards.employeeId, guardId), isNull(productGuards.endedAt)));
  const guardProducts = new Set(guarded.map((g) => g.productId));
  const taken = new Set((await liveTaskItems(periodId)).keys());
  const { counts } = await countsOf(periodId, [...guardProducts]);
  return { guardProducts, taken, counted: new Set(counts.keys()) };
}

/** Kepala gudang membuat Tugas Hitung Bantuan (G1–G3). Nominal bonus dikunci saat ini. */
export async function createHelpTask(actor: Actor | null, input: { branchId: number; helperId: number; productIds: number[] }): Promise<ServiceResult<{ taskId: number }>> {
  const ctx = await guardContext(actor, input.branchId);
  if (!ctx.ok) return ctx;
  if (ctx.guardId !== ctx.actor.personId) return fail(403, 'Hanya kepala gudang (penanggung cabang) yang membuat Tugas Hitung Bantuan.');
  const today = todayWib();
  const [minItems, bonusAmount, helpers, sets] = await Promise.all([
    settingOn<number>('payroll.so_help_min_items', today, { branchId: input.branchId }), settingOn<number>('payroll.so_help_bonus', today, { branchId: input.branchId }),
    helpersOf(input.branchId, ctx.guardId), assignable(input.branchId, ctx.guardId, ctx.period.id),
  ]);
  const problem = newTaskProblem({
    productIds: input.productIds, minItems: Number(minItems) || 1, ...sets, helperId: input.helperId, guardId: ctx.guardId, helpers: new Set(helpers.map((h) => h.id)),
  });
  if (problem) return fail(400, problem);
  const ids = [...new Set(input.productIds)];
  const amount = Math.max(0, Number(bonusAmount) || 0);
  const taskId = await db.transaction(async (tx) => {
    // Kunci periode supaya dua tugas tidak merebut barang yang sama bersamaan.
    await tx.execute(sql`select id from hris.stock_count_periods where id = ${ctx.period.id} for update`);
    const again = await tx.execute<{ n: number }>(sql`
      select count(*)::int as n from hris.stock_help_task_items i join hris.stock_help_tasks t on t.id = i.task_id
      where i.period_id = ${ctx.period.id} and t.status in ('OPEN', 'DONE') and i.pos_product_id in (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})`);
    if (Number(again[0]?.n) > 0) return null;
    const [task] = await tx.insert(stockHelpTasks).values({
      periodId: ctx.period.id, branchId: input.branchId, guardEmployeeId: ctx.guardId, helperEmployeeId: input.helperId, bonusAmount: amount,
      status: 'OPEN', createdByAccountId: ctx.actor.accountId,
    }).returning({ id: stockHelpTasks.id });
    await tx.insert(stockHelpTaskItems).values(ids.map((posProductId) => ({ taskId: task.id, periodId: ctx.period.id, posProductId })));
    await recordAudit(tx, { actorAccountId: ctx.actor.accountId, entity: 'stock_help_task', entityId: task.id, action: 'CREATE', after: { helperId: input.helperId, items: ids.length, bonusAmount: amount } });
    return task.id;
  });
  if (taskId == null) return fail(409, 'Ada barang yang baru saja ditugaskan. Muat ulang lalu pilih lagi.');
  return { ok: true, data: { taskId } };
}

async function taskFor(taskId: number) {
  const [task] = await db.select().from(stockHelpTasks).where(eq(stockHelpTasks.id, taskId));
  return task ?? null;
}

/** Kepala gudang menambah barang ke tugas yang masih berjalan. */
export async function addHelpItems(actor: Actor | null, input: { taskId: number; productIds: number[] }): Promise<ServiceResult<{ added: number }>> {
  const task = await taskFor(input.taskId);
  if (!task) return fail(404, 'Tugas tidak ditemukan.');
  const ctx = await guardContext(actor, task.branchId);
  if (!ctx.ok) return ctx;
  if (ctx.guardId !== ctx.actor.personId || task.guardEmployeeId !== ctx.actor.personId) return fail(403, 'Hanya kepala gudang yang menambah barang tugas.');
  if (task.status !== 'OPEN' || task.periodId !== ctx.period.id) return fail(409, 'Tugas ini tidak berjalan lagi.');
  const ids = [...new Set(input.productIds)];
  const problem = itemsProblem(ids, await assignable(task.branchId, ctx.guardId, task.periodId));
  if (problem) return fail(400, problem);
  await db.transaction(async (tx) => {
    await tx.insert(stockHelpTaskItems).values(ids.map((posProductId) => ({ taskId: task.id, periodId: task.periodId, posProductId })));
    await recordAudit(tx, { actorAccountId: ctx.actor.accountId, entity: 'stock_help_task', entityId: task.id, action: 'ADD_ITEMS', after: { items: ids.length } });
  });
  return { ok: true, data: { added: ids.length } };
}

async function hasAnyCount(task: typeof stockHelpTasks.$inferSelect): Promise<boolean> {
  const items = await db.select({ productId: stockHelpTaskItems.posProductId }).from(stockHelpTaskItems).where(eq(stockHelpTaskItems.taskId, task.id));
  const { counts } = await countsOf(task.periodId, items.map((i) => i.productId));
  return counts.size > 0;
}

/** Batalkan tugas (G5): hanya bila belum ada hitungan sama sekali; kepala gudang atau kantor, alasan wajib. */
export async function cancelHelpTask(actor: Actor | null, input: { taskId: number; reason: string }): Promise<ServiceResult<{ message: string }>> {
  if (!actor) return fail(403, 'Anda tidak berhak.');
  const task = await taskFor(input.taskId);
  if (!task) return fail(404, 'Tugas tidak ditemukan.');
  if (task.guardEmployeeId !== actor.personId && !isOffice(actor, task.branchId)) return fail(403, 'Anda tidak berhak membatalkan tugas ini.');
  if (task.status !== 'OPEN') return fail(409, 'Tugas ini tidak berjalan lagi.');
  const reason = input.reason.trim();
  if (reason.length < 5) return fail(400, 'Alasan paling sedikit 5 huruf.');
  if (await hasAnyCount(task)) return fail(409, 'Helper sudah mulai menghitung; tugas tidak bisa dibatalkan. Kantor bisa memindah ke helper lain.');
  const done = await db.transaction(async (tx) => {
    const rows = await tx.update(stockHelpTasks).set({ status: 'CANCELLED', cancelledAt: new Date(), cancelReason: reason })
      .where(and(eq(stockHelpTasks.id, task.id), eq(stockHelpTasks.status, 'OPEN'))).returning({ id: stockHelpTasks.id });
    if (rows.length) await recordAudit(tx, { actorAccountId: actor.accountId, entity: 'stock_help_task', entityId: task.id, action: 'CANCEL', reason });
    return rows.length > 0;
  });
  return done ? { ok: true, data: { message: 'Tugas dibatalkan; barangnya kembali ke kepala gudang.' } } : fail(409, 'Tugas ini baru saja berubah.');
}

/**
 * Ganti helper (G5): kepala gudang hanya sebelum ada hitungan; kantor kapan saja selama tugas berjalan, alasan wajib.
 * Barang yang sudah dihitung tetap tercatat atas nama penghitungnya (bonus dibagi sebanding saat selesai).
 */
export async function changeHelper(actor: Actor | null, input: { taskId: number; toEmployeeId: number; reason: string }): Promise<ServiceResult<{ message: string }>> {
  if (!actor) return fail(403, 'Anda tidak berhak.');
  const task = await taskFor(input.taskId);
  if (!task) return fail(404, 'Tugas tidak ditemukan.');
  if (task.status !== 'OPEN') return fail(409, 'Tugas ini tidak berjalan lagi.');
  const office = isOffice(actor, task.branchId);
  const asGuard = task.guardEmployeeId === actor.personId;
  if (!office && !asGuard) return fail(403, 'Anda tidak berhak mengganti helper tugas ini.');
  const reason = input.reason.trim();
  if (reason.length < 5) return fail(400, 'Alasan paling sedikit 5 huruf.');
  if (input.toEmployeeId === task.helperEmployeeId) return fail(400, 'Helper baru sama dengan helper sekarang.');
  if (!(await helpersOf(task.branchId, task.guardEmployeeId)).some((h) => h.id === input.toEmployeeId)) return fail(400, 'Helper harus karyawan aktif yang ditempatkan di cabang ini.');
  const byRole = office ? 'OFFICE' : 'GUARD';
  if (byRole === 'GUARD' && await hasAnyCount(task)) return fail(409, 'Helper sudah mulai menghitung; hanya kantor yang bisa memindah tugas ini.');
  const done = await db.transaction(async (tx) => {
    const rows = await tx.update(stockHelpTasks).set({ helperEmployeeId: input.toEmployeeId })
      .where(and(eq(stockHelpTasks.id, task.id), eq(stockHelpTasks.status, 'OPEN'), eq(stockHelpTasks.helperEmployeeId, task.helperEmployeeId))).returning({ id: stockHelpTasks.id });
    if (!rows.length) return false;
    await tx.insert(stockHelpTaskMoves).values({ taskId: task.id, fromEmployeeId: task.helperEmployeeId, toEmployeeId: input.toEmployeeId, byRole, reason, createdByAccountId: actor.accountId });
    await recordAudit(tx, { actorAccountId: actor.accountId, entity: 'stock_help_task', entityId: task.id, action: 'CHANGE_HELPER', before: { helperId: task.helperEmployeeId }, after: { helperId: input.toEmployeeId }, reason });
    return true;
  });
  return done ? { ok: true, data: { message: 'Helper diganti.' } } : fail(409, 'Tugas ini baru saja berubah.');
}

/**
 * Selesaikan tugas yang semua barangnya sudah disetujui kantor (status kasir APPROVED) dan lahirkan Bonus Hitung SO,
 * dibagi sebanding barang yang dihitung tiap orang (hitungan terakhir). Aman diulang (status OPEN → DONE sekali,
 * `origin_key` bonus). Dipanggil saat layar dibuka dan oleh pekerjaan harian.
 */
export async function settleHelpTasks(input: { branchId?: number; actorAccountId: number | null }): Promise<{ done: number }> {
  const open = await db.select({ task: stockHelpTasks, period: stockCountPeriods, branch: sql<string>`(select name from hris.branches b where b.id = ${stockHelpTasks.branchId})` })
    .from(stockHelpTasks).innerJoin(stockCountPeriods, eq(stockCountPeriods.id, stockHelpTasks.periodId))
    .where(and(eq(stockHelpTasks.status, 'OPEN'), input.branchId != null ? eq(stockHelpTasks.branchId, input.branchId) : undefined));
  let done = 0;
  for (const { task, period, branch } of open) {
    const items = await db.select({ productId: stockHelpTaskItems.posProductId }).from(stockHelpTaskItems).where(eq(stockHelpTaskItems.taskId, task.id));
    const ids = items.map((i) => i.productId);
    if (!ids.length) continue;
    const statuses = await db.execute<{ product_id: number; item_status: string }>(sql`
      select product_id, item_status from hris.pos_so_monthly_items
      where so_id = ${period.kasirSoId} and product_id in (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})`);
    const statusOf = new Map(statuses.map((s) => [Number(s.product_id), s.item_status]));
    if (!taskDone(ids.map((id) => statusOf.get(id)))) continue;
    const { counts, recounts } = await countsOf(task.periodId, ids);
    const countedBy = new Map<number, number>();
    for (const id of ids) {
      const who = lastCounter(counts.get(id), recounts.get(id));
      if (who != null) countedBy.set(who, (countedBy.get(who) ?? 0) + 1);
    }
    const shares = splitHelpBonus(task.bonusAmount, countedBy);
    const born: number[] = [];
    const finished = await db.transaction(async (tx) => {
      const rows = await tx.update(stockHelpTasks).set({ status: 'DONE', doneAt: new Date() })
        .where(and(eq(stockHelpTasks.id, task.id), eq(stockHelpTasks.status, 'OPEN'))).returning({ id: stockHelpTasks.id });
      if (!rows.length) return false;
      for (const s of shares) {
        // Penjaga sendiri (mis. barang dihitung sebelum ditugaskan) tidak menerima bonus bantuan.
        if (s.employeeId === task.guardEmployeeId) continue;
        const id = await recordSoHelpBonus(tx, {
          taskId: task.id, employeeId: s.employeeId, branchName: branch, soNumber: period.soNumber, items: s.items, totalItems: ids.length, amount: s.amount,
          actorAccountId: input.actorAccountId,
        });
        if (id != null) born.push(id);
      }
      await recordAudit(tx, {
        actorAccountId: input.actorAccountId, jobName: input.actorAccountId == null ? 'so-help-settle' : undefined, entity: 'stock_help_task', entityId: task.id,
        action: 'DONE', after: { shares },
      });
      return true;
    });
    if (finished) {
      done += 1;
      await afterSoHelpBonus(born);
    }
  }
  return { done };
}
