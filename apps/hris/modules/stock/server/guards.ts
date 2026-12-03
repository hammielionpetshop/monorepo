import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { productGuardBatches, productGuardModes, productGuards } from '@petshop/hris-db/schema/stock';
import { db } from '@/lib/db';
import { can, hasAction, recordAudit, type Actor, type ServiceResult, type Tx } from '@/modules/access';
import { listPeopleForModules, placementHistory, todayWib, type PersonForModules } from '@/modules/employees';
import {
  byCode, giveToLightest, joinerDueOn, joinerHandover, loadPercent, loadsOf, snakeSplit,
  type IsoDate, type Keeper, type Move, type WeightedProduct,
} from '../rules/guards';
import { countProgress } from './counts';
import { settleHelpTasks } from './help';

// Penjaga Produk (spec docs/work/specs/2026-12-03-penjaga-produk-so-bulanan-design.md §5, SO-1).
// Data barang dibaca dari view `hris.pos_branch_products` (tanpa jumlah stok); penjagaan di tabel HRIS sendiri.

type Fail = { ok: false; status: 400 | 403 | 404 | 409; error: string };
const fail = (status: Fail['status'], error: string): Fail => ({ ok: false, status, error });

export type GuardMode = 'ALL_STAFF' | 'SINGLE';
export type BatchKind = 'AUTO_SPLIT' | 'MANUAL' | 'NEW_PRODUCT' | 'JOINER' | 'LEAVER' | 'MODE';
export const BATCH_KIND_LABELS: Record<BatchKind, string> = {
  AUTO_SPLIT: 'Bagi otomatis', MANUAL: 'Pindah manual', NEW_PRODUCT: 'Barang baru', JOINER: 'Karyawan baru', LEAVER: 'Karyawan keluar / pindah', MODE: 'Ganti mode cabang',
};
const JOB = 'product-guards-daily';

type BranchRow = { id: number; name: string; kasirBranchId: number };
export type BranchProduct = WeightedProduct & { sku: string | null; name: string; category: string | null; sales30d: number; stockValue: number };
type ActiveGuard = { id: number; posProductId: number; employeeId: number; startedAt: Date };

async function kasirBranches(): Promise<BranchRow[]> {
  const rows = await db.execute<{ id: number; name: string; kasir_branch_id: number }>(sql`
    select id, name, kasir_branch_id from hris.branches where active and kasir_branch_id is not null order by name`);
  return rows.map((r) => ({ id: Number(r.id), name: r.name, kasirBranchId: Number(r.kasir_branch_id) }));
}

/** Barang hidup satu cabang kasir beserta bobotnya (spec §5.1–5.2). */
export async function branchProducts(kasirBranchId: number): Promise<BranchProduct[]> {
  const rows = await db.execute<{ product_id: number; sku: string | null; name: string; category: string | null; sales_30d: string; stock_value: string }>(sql`
    select product_id, sku, name, category, sales_30d, stock_value from hris.pos_branch_products where kasir_branch_id = ${kasirBranchId}`);
  return rows.map((r) => {
    const sales30d = Number(r.sales_30d);
    const stockValue = Number(r.stock_value);
    return { productId: Number(r.product_id), sku: r.sku, name: r.name, category: r.category, sales30d, stockValue, weight: Math.max(0, sales30d) + Math.max(0, stockValue), moving: sales30d > 0 };
  });
}

async function activeGuards(branchId: number, executor: Tx | typeof db = db): Promise<ActiveGuard[]> {
  return executor.select({ id: productGuards.id, posProductId: productGuards.posProductId, employeeId: productGuards.employeeId, startedAt: productGuards.startedAt })
    .from(productGuards).where(and(eq(productGuards.branchId, branchId), isNull(productGuards.endedAt)));
}

async function currentMode(branchId: number): Promise<{ mode: GuardMode; employeeId: number | null }> {
  const [row] = await db.select().from(productGuardModes).where(eq(productGuardModes.branchId, branchId)).orderBy(desc(productGuardModes.id)).limit(1);
  return row ? { mode: row.mode as GuardMode, employeeId: row.employeeId } : { mode: 'ALL_STAFF', employeeId: null };
}

async function isInitialized(branchId: number): Promise<boolean> {
  const [row] = await db.select({ id: productGuardBatches.id }).from(productGuardBatches).where(eq(productGuardBatches.branchId, branchId)).limit(1);
  return !!row;
}

const keeperOf = (p: PersonForModules): Keeper => ({ employeeId: p.id, code: p.code });

/** Calon penjaga cabang hari ini (spec §5.3): penempatan aktif di cabang, atau satu penanggung pada mode SINGLE. */
function keepersFor(people: PersonForModules[], branchId: number, mode: { mode: GuardMode; employeeId: number | null }): PersonForModules[] {
  if (mode.mode === 'SINGLE') return people.filter((p) => p.id === mode.employeeId && p.activeToday);
  return people.filter((p) => p.activeToday && p.branchId === branchId).sort((a, b) => byCode(keeperOf(a), keeperOf(b)));
}

/** Tanggal mulai rangkaian penempatan terakhir di cabang itu (untuk jatuh tempo karyawan baru). */
async function sinceAtBranch(employeeIds: number[], branchId: number, today: IsoDate): Promise<Map<number, IsoDate>> {
  const history = await placementHistory(employeeIds);
  const out = new Map<number, IsoDate>();
  for (const id of employeeIds) {
    const rows = (history.get(id) ?? []).filter((r) => !r.cancelledAt && r.effectiveFrom <= today)
      .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom) || a.id - b.id);
    let since: IsoDate | null = null;
    for (let i = rows.length - 1; i >= 0 && rows[i].branchId === branchId; i--) since = rows[i].effectiveFrom;
    if (since) out.set(id, since);
  }
  return out;
}

function weighted(productId: number, byId: Map<number, WeightedProduct>): WeightedProduct {
  const p = byId.get(productId);
  return { productId, weight: p?.weight ?? 0, moving: p?.moving ?? false };
}

function heldBy(guards: ActiveGuard[], byId: Map<number, WeightedProduct>): Map<number, WeightedProduct[]> {
  const held = new Map<number, WeightedProduct[]>();
  for (const g of guards) held.set(g.employeeId, [...(held.get(g.employeeId) ?? []), weighted(g.posProductId, byId)]);
  return held;
}

/** Simpan satu peristiwa: tutup penjagaan aktif barang yang dipindah, buat penjagaan baru. Dalam transaksi pemanggil. */
async function applyMoves(tx: Tx, input: { branchId: number; kind: BatchKind; reason: string; accountId: number | null; moves: Move[]; closeOnly?: number[] }) {
  const productIds = [...new Set([...input.moves.map((m) => m.productId), ...(input.closeOnly ?? [])])];
  const [batch] = await tx.insert(productGuardBatches).values({
    branchId: input.branchId, kind: input.kind, reason: input.reason, productCount: input.moves.length, createdByAccountId: input.accountId,
  }).returning({ id: productGuardBatches.id });
  for (let i = 0; i < productIds.length; i += 500) {
    await tx.update(productGuards).set({ endedAt: new Date(), endedBatchId: batch.id })
      .where(and(eq(productGuards.branchId, input.branchId), inArray(productGuards.posProductId, productIds.slice(i, i + 500)), isNull(productGuards.endedAt)));
  }
  for (let i = 0; i < input.moves.length; i += 500) {
    await tx.insert(productGuards).values(input.moves.slice(i, i + 500).map((m) => ({
      branchId: input.branchId, posProductId: m.productId, employeeId: m.toEmployeeId, batchId: batch.id,
    })));
  }
  await recordAudit(tx, {
    actorAccountId: input.accountId, jobName: input.accountId == null ? JOB : undefined, entity: 'product_guard_batch', entityId: batch.id,
    action: input.kind, after: { branchId: input.branchId, products: input.moves.length }, reason: input.reason,
  });
  return batch.id;
}

// ---------------------------------------------------------------------------------------------------------------------
// Layar kantor

export type KeeperView = {
  employeeId: number; code: string; name: string; position: string; training: boolean; count: number; moving: number; weight: number; percent: number;
  /** Karyawan baru yang menunggu pembagian tanggal 26 (K4). */
  joinerDueOn: IsoDate | null;
};
export type ProductView = { productId: number; sku: string | null; name: string; category: string | null; weight: number; moving: boolean; employeeId: number | null; since: string | null };
export type GuardScreen = {
  branches: { id: number; name: string }[];
  branchId: number | null;
  can: { manage: boolean; split: boolean };
  initialized: boolean;
  mode: { mode: GuardMode; employeeId: number | null; employeeName: string | null };
  keepers: KeeperView[];
  /** Pemegang barang yang bukan calon penjaga lagi (keluar / pindah cabang) — dibagi pekerjaan harian. */
  leavers: { employeeId: number; name: string; count: number }[];
  products: ProductView[];
  candidates: { id: number; name: string; branch: string }[];
  history: { id: number; at: string; kind: BatchKind; kindLabel: string; reason: string; count: number }[];
  /** SO Bulanan periode berjalan (SO-2): sudah dibuka atau belum, dan barang terkirim per penjaga. */
  count: { open: boolean; soNumber: string | null; periodStart: string; byKeeper: Record<number, { sent: number; failed: number }> };
};

function visibleBranch(actor: Actor, branchId: number): boolean {
  return can(actor, 'product_guard.view', { branchId }) || can(actor, 'product_guard.manage', { branchId }) || can(actor, 'product_guard.split');
}

export function hasGuardScreen(actor: Actor | null): boolean {
  return hasAction(actor, 'product_guard.view') || hasAction(actor, 'product_guard.manage') || hasAction(actor, 'product_guard.split');
}

export async function guardScreen(actor: Actor | null, input: { branchId: number | null }): Promise<GuardScreen | null> {
  if (!actor || !hasGuardScreen(actor)) return null;
  const all = await kasirBranches();
  const branches = all.filter((b) => visibleBranch(actor, b.id));
  const branch = branches.find((b) => b.id === input.branchId) ?? branches[0] ?? null;
  const base = { branches: branches.map((b) => ({ id: b.id, name: b.name })), can: { manage: false, split: false } };
  if (!branch) {
    return {
      ...base, branchId: null, initialized: false, mode: { mode: 'ALL_STAFF', employeeId: null, employeeName: null }, keepers: [], leavers: [], products: [], candidates: [], history: [],
      count: { open: false, soNumber: null, periodStart: '', byKeeper: {} },
    };
  }
  const today = todayWib();
  const [people, products, guards, mode, batches, progress] = await Promise.all([
    listPeopleForModules(), branchProducts(branch.kasirBranchId), activeGuards(branch.id), currentMode(branch.id),
    db.select().from(productGuardBatches).where(eq(productGuardBatches.branchId, branch.id)).orderBy(desc(productGuardBatches.id)).limit(30),
    countProgress(branch.id),
  ]);
  const nameOf = new Map(people.map((p) => [p.id, p.name]));
  const byId = new Map(products.map((p) => [p.productId, p as WeightedProduct]));
  const keepers = keepersFor(people, branch.id, mode);
  const held = heldBy(guards, byId);
  const loads = loadsOf(keepers.map(keeperOf), held);
  const total = loads.reduce((s, l) => s + l.weight, 0);
  const since = mode.mode === 'ALL_STAFF' ? await sinceAtBranch(keepers.map((k) => k.id), branch.id, today) : new Map<number, IsoDate>();
  const guardOf = new Map(guards.map((g) => [g.posProductId, g]));
  const keeperIds = new Set(keepers.map((k) => k.id));
  const leaverIds = [...new Set(guards.map((g) => g.employeeId))].filter((id) => !keeperIds.has(id));
  return {
    ...base,
    branchId: branch.id,
    can: { manage: can(actor, 'product_guard.manage', { branchId: branch.id }), split: can(actor, 'product_guard.split') },
    initialized: batches.length > 0,
    mode: { ...mode, employeeName: mode.employeeId ? nameOf.get(mode.employeeId) ?? null : null },
    keepers: keepers.map((k) => {
      const load = loads.find((l) => l.employeeId === k.id)!;
      const s = since.get(k.id);
      return {
        employeeId: k.id, code: k.code, name: k.name, position: k.positionName, training: k.workStatus === 'TRAINING',
        count: load.count, moving: (held.get(k.id) ?? []).filter((p) => p.moving).length, weight: load.weight, percent: loadPercent(load.weight, total),
        joinerDueOn: batches.length > 0 && load.count === 0 && s ? joinerDueOn(s) : null,
      };
    }),
    leavers: leaverIds.map((id) => ({ employeeId: id, name: nameOf.get(id) ?? `#${id}`, count: guards.filter((g) => g.employeeId === id).length })),
    products: products.sort((a, b) => a.name.localeCompare(b.name)).map((p) => {
      const g = guardOf.get(p.productId);
      return { productId: p.productId, sku: p.sku, name: p.name, category: p.category, weight: p.weight, moving: !!p.moving, employeeId: g?.employeeId ?? null, since: g ? g.startedAt.toISOString() : null };
    }),
    candidates: people.filter((p) => p.activeToday).map((p) => ({ id: p.id, name: p.name, branch: p.branchName })),
    history: batches.map((b) => ({
      id: b.id, at: b.createdAt.toISOString(), kind: b.kind as BatchKind, kindLabel: BATCH_KIND_LABELS[b.kind as BatchKind] ?? b.kind, reason: b.reason, count: b.productCount,
    })),
    count: { open: progress.open, soNumber: progress.soNumber, periodStart: progress.periodStart, byKeeper: Object.fromEntries(progress.byKeeper) },
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Tindakan kantor

async function branchFor(branchId: number): Promise<BranchRow | null> {
  return (await kasirBranches()).find((b) => b.id === branchId) ?? null;
}

const cleanReason = (reason: unknown) => String(reason ?? '').trim();

export type SplitPreview = { keepers: { employeeId: number; name: string; count: number; moving: number; percent: number }[]; products: number; moving: number };

/** Bagi Otomatis (spec §5.4): pratinjau bila `confirm` salah; simpan bila benar. Bagi ulang cabang berpenjaga = Pemilik/GM. */
export async function autoSplit(actor: Actor | null, input: { branchId: number; reason: string; confirm: boolean }): Promise<ServiceResult<{ preview: SplitPreview; saved: boolean }>> {
  if (!actor) return fail(403, 'Anda tidak berhak.');
  const branch = await branchFor(input.branchId);
  if (!branch) return fail(404, 'Cabang tidak ditemukan atau tidak punya kasir.');
  const initialized = (await activeGuards(branch.id)).length > 0;
  if (initialized ? !can(actor, 'product_guard.split') : !(can(actor, 'product_guard.manage', { branchId: branch.id }) || can(actor, 'product_guard.split'))) {
    return fail(403, initialized ? 'Bagi ulang cabang yang sudah berpenjaga hanya oleh Pemilik atau GM.' : 'Anda tidak berhak membagi barang cabang ini.');
  }
  const [people, products, mode] = await Promise.all([listPeopleForModules(), branchProducts(branch.kasirBranchId), currentMode(branch.id)]);
  const keepers = keepersFor(people, branch.id, mode);
  if (!keepers.length) return fail(409, mode.mode === 'SINGLE' ? 'Penanggung cabang ini sudah tidak aktif. Ganti mode atau penanggung dulu.' : 'Cabang ini belum punya karyawan aktif.');
  if (!products.length) return fail(409, 'Cabang ini belum punya barang dengan stok atau penjualan.');
  const split = snakeSplit(products, keepers.map(keeperOf));
  const byId = new Map(products.map((p) => [p.productId, p]));
  const total = products.reduce((s, p) => s + p.weight, 0);
  const preview: SplitPreview = {
    products: products.length,
    moving: products.filter((p) => p.moving).length,
    keepers: keepers.map((k) => {
      const mine = [...split.entries()].filter(([, e]) => e === k.id).map(([pid]) => byId.get(pid)!);
      return {
        employeeId: k.id, name: k.name, count: mine.length, moving: mine.filter((p) => p.moving).length,
        percent: loadPercent(mine.reduce((s, p) => s + p.weight, 0), total),
      };
    }),
  };
  if (!input.confirm) return { ok: true, data: { preview, saved: false } };
  const reason = cleanReason(input.reason) || (initialized ? '' : 'Pembagian pertama');
  if (reason.length < 5) return fail(400, 'Tulis alasan bagi ulang (paling sedikit 5 huruf).');
  const moves: Move[] = [...split.entries()].map(([productId, toEmployeeId]) => ({ productId, toEmployeeId, fromEmployeeId: null }));
  const current = await activeGuards(branch.id);
  await db.transaction((tx) => applyMoves(tx, {
    branchId: branch.id, kind: 'AUTO_SPLIT', reason, accountId: actor.accountId, moves, closeOnly: current.map((g) => g.posProductId),
  }));
  return { ok: true, data: { preview, saved: true } };
}

/** Pindah manual (spec §5.4): satu atau beberapa barang ke satu penjaga cabang itu, alasan wajib. */
export async function moveProducts(actor: Actor | null, input: { branchId: number; productIds: number[]; toEmployeeId: number; reason: string }): Promise<ServiceResult<{ moved: number }>> {
  if (!actor || !(can(actor, 'product_guard.manage', { branchId: input.branchId }) || can(actor, 'product_guard.split'))) return fail(403, 'Anda tidak berhak memindah penjaga barang.');
  const branch = await branchFor(input.branchId);
  if (!branch) return fail(404, 'Cabang tidak ditemukan atau tidak punya kasir.');
  const reason = cleanReason(input.reason);
  if (reason.length < 5) return fail(400, 'Tulis alasan pindah (paling sedikit 5 huruf).');
  const ids = [...new Set(input.productIds)];
  if (!ids.length) return fail(400, 'Pilih barang yang dipindah.');
  const [people, products, mode, guards] = await Promise.all([listPeopleForModules(), branchProducts(branch.kasirBranchId), currentMode(branch.id), activeGuards(branch.id)]);
  if (!keepersFor(people, branch.id, mode).some((k) => k.id === input.toEmployeeId)) return fail(400, 'Penjaga tujuan harus karyawan aktif cabang ini.');
  const known = new Set([...products.map((p) => p.productId), ...guards.map((g) => g.posProductId)]);
  if (ids.some((id) => !known.has(id))) return fail(400, 'Ada barang yang bukan barang cabang ini.');
  const from = new Map(guards.map((g) => [g.posProductId, g.employeeId]));
  const moves = ids.filter((id) => from.get(id) !== input.toEmployeeId).map((productId) => ({ productId, toEmployeeId: input.toEmployeeId, fromEmployeeId: from.get(productId) ?? null }));
  if (!moves.length) return fail(409, 'Barang itu sudah dijaga orang tersebut.');
  await db.transaction((tx) => applyMoves(tx, { branchId: branch.id, kind: 'MANUAL', reason, accountId: actor.accountId, moves }));
  return { ok: true, data: { moved: moves.length } };
}

/** Ganti mode cabang (spec §5.3, K13). SINGLE langsung memindah semua barang ke penanggung. Pemilik/GM. */
export async function setGuardMode(actor: Actor | null, input: { branchId: number; mode: GuardMode; employeeId: number | null; reason: string }): Promise<ServiceResult<{ message: string }>> {
  if (!actor || !can(actor, 'product_guard.split')) return fail(403, 'Mode cabang hanya diubah Pemilik atau GM.');
  const branch = await branchFor(input.branchId);
  if (!branch) return fail(404, 'Cabang tidak ditemukan atau tidak punya kasir.');
  const reason = cleanReason(input.reason);
  if (reason.length < 5) return fail(400, 'Tulis alasan (paling sedikit 5 huruf).');
  const people = await listPeopleForModules();
  if (input.mode === 'SINGLE' && !people.some((p) => p.id === input.employeeId && p.activeToday)) return fail(400, 'Pilih penanggung yang masih aktif.');
  const employeeId = input.mode === 'SINGLE' ? input.employeeId : null;
  const products = input.mode === 'SINGLE' ? await branchProducts(branch.kasirBranchId) : [];
  const guards = await activeGuards(branch.id);
  await db.transaction(async (tx) => {
    await tx.insert(productGuardModes).values({ branchId: branch.id, mode: input.mode, employeeId, reason, createdByAccountId: actor.accountId });
    if (input.mode === 'SINGLE') {
      const ids = [...new Set([...products.map((p) => p.productId), ...guards.map((g) => g.posProductId)])];
      const from = new Map(guards.map((g) => [g.posProductId, g.employeeId]));
      const moves = ids.filter((id) => from.get(id) !== employeeId).map((productId) => ({ productId, toEmployeeId: employeeId!, fromEmployeeId: from.get(productId) ?? null }));
      await applyMoves(tx, { branchId: branch.id, kind: 'MODE', reason, accountId: actor.accountId, moves });
    } else {
      await applyMoves(tx, { branchId: branch.id, kind: 'MODE', reason, accountId: actor.accountId, moves: [] });
    }
  });
  return {
    ok: true,
    data: { message: input.mode === 'SINGLE' ? 'Semua barang cabang ini sekarang dijaga satu penanggung.' : 'Mode kembali ke semua karyawan. Tekan Bagi Otomatis untuk membagi ulang barang.' },
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Pekerjaan harian (dan tombol "Bagikan sekarang")

export type DailyResult = { branchId: number; leaver: number; joiner: number; newProduct: number };

/**
 * Satu cabang yang sudah pernah dibagi (spec §5.4): barang milik orang keluar/pindah → teringan; karyawan baru yang jatuh
 * temponya tiba (atau `joinersNow`) → penyerahan pola ular; barang hidup tanpa penjaga → teringan. Aman diulang.
 */
export async function settleBranch(branchId: number, options: { accountId: number | null; joinersNow?: boolean; today?: IsoDate }): Promise<DailyResult> {
  const result: DailyResult = { branchId, leaver: 0, joiner: 0, newProduct: 0 };
  const branch = await branchFor(branchId);
  if (!branch || !(await isInitialized(branch.id))) return result;
  const today = options.today ?? todayWib();
  const [people, products, mode] = await Promise.all([listPeopleForModules(), branchProducts(branch.kasirBranchId), currentMode(branch.id)]);
  const keepers = keepersFor(people, branch.id, mode).map(keeperOf);
  if (!keepers.length) return result;
  const byId = new Map(products.map((p) => [p.productId, p as WeightedProduct]));
  const keeperIds = new Set(keepers.map((k) => k.employeeId));
  const accountId = options.accountId;

  // 1. Orang keluar / pindah cabang (K5).
  let guards = await activeGuards(branch.id);
  const orphaned = guards.filter((g) => !keeperIds.has(g.employeeId));
  if (orphaned.length) {
    const moves = giveToLightest(
      orphaned.map((g) => weighted(g.posProductId, byId)),
      loadsOf(keepers, heldBy(guards.filter((g) => keeperIds.has(g.employeeId)), byId)),
      new Map(orphaned.map((g) => [g.posProductId, g.employeeId])),
    );
    await db.transaction((tx) => applyMoves(tx, { branchId: branch.id, kind: 'LEAVER', reason: 'Penjaga keluar atau pindah cabang', accountId, moves }));
    result.leaver = moves.length;
    guards = await activeGuards(branch.id);
  }

  // 2. Karyawan baru (K4), hanya mode semua karyawan.
  if (mode.mode === 'ALL_STAFF') {
    const held = heldBy(guards, byId);
    const empty = keepers.filter((k) => !(held.get(k.employeeId)?.length));
    const since = await sinceAtBranch(empty.map((k) => k.employeeId), branch.id, today);
    const due = empty.filter((k) => options.joinersNow || (since.has(k.employeeId) && joinerDueOn(since.get(k.employeeId)!) <= today));
    const old = keepers.filter((k) => held.get(k.employeeId)?.length);
    if (due.length && old.length) {
      const moves = joinerHandover(held, old, due);
      if (moves.length) {
        await db.transaction((tx) => applyMoves(tx, { branchId: branch.id, kind: 'JOINER', reason: 'Pembagian untuk karyawan baru', accountId, moves }));
        result.joiner = moves.length;
        guards = await activeGuards(branch.id);
      }
    }
  }

  // 3. Barang hidup tanpa penjaga (K3).
  const guarded = new Set(guards.map((g) => g.posProductId));
  const fresh = products.filter((p) => !guarded.has(p.productId));
  if (fresh.length) {
    const moves = giveToLightest(fresh, loadsOf(keepers, heldBy(guards, byId)));
    await db.transaction((tx) => applyMoves(tx, { branchId: branch.id, kind: 'NEW_PRODUCT', reason: 'Barang baru atau hidup lagi tanpa penjaga', accountId, moves }));
    result.newProduct = moves.length;
  }
  return result;
}

/** Tombol "Bagikan sekarang" (kantor): jalankan pekerjaan harian untuk satu cabang, karyawan baru langsung ikut. */
export async function settleBranchNow(actor: Actor | null, input: { branchId: number; joinersNow: boolean }): Promise<ServiceResult<DailyResult>> {
  if (!actor || !(can(actor, 'product_guard.manage', { branchId: input.branchId }) || can(actor, 'product_guard.split'))) return fail(403, 'Anda tidak berhak.');
  if (!(await isInitialized(input.branchId))) return fail(409, 'Cabang ini belum pernah dibagi. Tekan Bagi Otomatis dulu.');
  return { ok: true, data: await settleBranch(input.branchId, { accountId: actor.accountId, joinersNow: input.joinersNow }) };
}

/** Pekerjaan terjadwal `product-guards-daily`. */
export async function runProductGuardsDaily(): Promise<Record<string, unknown>> {
  const results: DailyResult[] = [];
  for (const branch of await kasirBranches()) results.push(await settleBranch(branch.id, { accountId: null }));
  // Tugas Hitung Bantuan yang semua barangnya sudah disetujui kantor → Selesai + Bonus Hitung SO (SO-5).
  const help = await settleHelpTasks({ actorAccountId: null });
  return { branches: results.filter((r) => r.leaver || r.joiner || r.newProduct), helpTasksDone: help.done };
}

// ---------------------------------------------------------------------------------------------------------------------
// Produk Saya (tanpa angka stok dan bobot — persiapan hitung buta)

export type MyProducts = { branches: { branch: string; products: { productId: number; sku: string | null; name: string; category: string | null }[] }[] };

export async function myProducts(actor: Actor | null): Promise<MyProducts | null> {
  if (!actor) return null;
  const guards = await db.select({ branchId: productGuards.branchId, posProductId: productGuards.posProductId })
    .from(productGuards).where(and(eq(productGuards.employeeId, actor.personId), isNull(productGuards.endedAt)));
  if (!guards.length) return { branches: [] };
  const branches = await kasirBranches();
  const out: MyProducts['branches'] = [];
  for (const branch of branches) {
    const mine = new Set(guards.filter((g) => g.branchId === branch.id).map((g) => g.posProductId));
    if (!mine.size) continue;
    const ids = [...mine];
    const rows = await db.execute<{ id: number; sku: string | null; name: string; category: string | null }>(sql`
      select p.id, p.sku, p.name, bp.category
      from hris.pos_products p
      left join hris.pos_branch_products bp on bp.product_id = p.id and bp.kasir_branch_id = ${branch.kasirBranchId}
      where p.id in (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})
      order by bp.category nulls last, p.name`);
    out.push({ branch: branch.name, products: rows.map((r) => ({ productId: Number(r.id), sku: r.sku, name: r.name, category: r.category })) });
  }
  return { branches: out };
}

/** Penjaga aktif barang di cabang (untuk modul lain di tahap SO-2 dan seterusnya). */
export async function guardOfProducts(branchId: number, productIds: number[]): Promise<Map<number, number>> {
  if (!productIds.length) return new Map();
  const rows = await db.select({ posProductId: productGuards.posProductId, employeeId: productGuards.employeeId }).from(productGuards)
    .where(and(eq(productGuards.branchId, branchId), inArray(productGuards.posProductId, productIds), isNull(productGuards.endedAt)));
  return new Map(rows.map((r) => [r.posProductId, r.employeeId]));
}
