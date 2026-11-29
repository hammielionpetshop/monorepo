import { and, eq, inArray } from 'drizzle-orm';
import { promoAchievements, promoProducts, promoProductVersions, promoRateVersions, promoSalesReports, promoReportDecisions, promoVersionTargets } from '@petshop/hris-db/schema/promo';
import { db } from '@/lib/db';
import { can, getOrgLookup, hasAction, recordAudit, type Actor, type ServiceResult } from '@/modules/access';
import { canWriteRules, createDraft } from '@/modules/announcements';
import { rupiah } from '@/modules/payroll';
import { todayWib } from '@/modules/employees';
import {
  PRODUCT_STATE_LABELS, earliestPeriod, periodLabel, periodOf, productState, rateProblem, rateUnfavorable, shiftPeriod, versionFor, versionProblem,
  type IsoDate, type ProductState,
} from '../rules/promo';
import { discountPromoProducts, fail, loadProducts, posProducts, type ProductRow } from './data';

// Kantor › Kinerja › Penjualan Promo (spec F4-5 §2, KIN-L13 s.d. L15, L19).

const PERIOD = /^\d{4}-\d{2}-26$/;

/** Lingkup cabang yang boleh dilihat: semua (HR/Pemilik/GM) atau cabang sendiri (kepala, `promo.view` BRANCH). */
function visibleBranch(actor: Actor, branchId: number): boolean {
  return can(actor, 'promo.manage') || can(actor, 'promo.rate.set') || can(actor, 'promo.view', { branchId });
}

export type BranchProgress = {
  branchId: number; branch: string; targetPcs: number; approvedPcs: number; pendingPcs: number; percent: number; met: boolean;
  /** Tarif yang akan berlaku bila periode berakhir sekarang (sementara sampai dipastikan, F4-5b). */
  rateNow: number | null;
  /** Sudah dipastikan di Tetapkan Rapor (F4-5b): angka di atas salinan yang tidak berubah. */
  confirmed: boolean;
};

export type ProductView = {
  id: number; posProductId: number; name: string; sku: string | null; unit: string; posActive: boolean;
  state: ProductState; stateLabel: string; onPosPromo: boolean;
  positionIds: number[]; positions: string; rateMet: number | null; rateUnmet: number | null;
  progress: BranchProgress[];
  /** Isian versi berlaku periode itu (untuk Ubah). */
  current: { fromPeriod: IsoDate; active: boolean; targets: { branchId: number; targetPcs: number }[] } | null;
  /** Perubahan terjadwal sesudah periode itu. */
  scheduled: string[];
  hasRate: boolean;
  history: { at: Date; text: string; reason: string }[];
};

export type OfficeScreen = {
  period: IsoDate; periodText: string; periods: { value: IsoDate; label: string }[]; current: IsoDate; next: IsoDate;
  can: { manage: boolean; rate: boolean };
  branches: { id: number; name: string }[]; positions: { id: number; name: string }[];
  products: ProductView[];
};

/** Pcs disetujui dan menunggu per produk + cabang untuk laporan bernota di periode itu. */
async function periodPcs(productIds: number[], period: IsoDate) {
  if (!productIds.length) return new Map<string, { approved: number; pending: number }>();
  const rows = await db.select({
    productId: promoSalesReports.promoProductId, branchId: promoSalesReports.branchId, status: promoSalesReports.status,
    claimed: promoSalesReports.qtyClaimed, approved: promoReportDecisions.qtyApproved,
  }).from(promoSalesReports)
    .leftJoin(promoReportDecisions, eq(promoReportDecisions.reportId, promoSalesReports.id))
    .where(and(inArray(promoSalesReports.promoProductId, productIds), eq(promoSalesReports.periodStart, period), inArray(promoSalesReports.status, ['PENDING', 'APPROVED'])));
  const out = new Map<string, { approved: number; pending: number }>();
  for (const row of rows) {
    const key = `${row.productId}|${row.branchId}`;
    const cur = out.get(key) ?? { approved: 0, pending: 0 };
    if (row.status === 'APPROVED') cur.approved += row.approved ?? 0;
    else cur.pending += row.claimed;
    out.set(key, cur);
  }
  return out;
}

export async function officeScreen(actor: Actor | null, input: { period: string | null }): Promise<OfficeScreen | null> {
  if (!actor || !(hasAction(actor, 'promo.manage') || hasAction(actor, 'promo.rate.set') || hasAction(actor, 'promo.view'))) return null;
  const today = todayWib();
  const current = periodOf(today).start;
  const period = input.period && PERIOD.test(input.period) ? input.period : current;
  const [org, products] = await Promise.all([getOrgLookup(), loadProducts()]);
  const positionName = new Map(org.positions.map((p) => [p.id, p.name]));
  const branchName = new Map(org.branches.map((b) => [b.id, b.name]));
  const fixedRows = await db.select().from(promoAchievements).where(eq(promoAchievements.periodStart, period));
  const fixed = new Map(fixedRows.map((r) => [`${r.promoProductId}|${r.branchId}`, r]));
  const [pos, pcs, onPromo] = await Promise.all([
    posProducts(products.map((p) => p.posProductId)), periodPcs(products.map((p) => p.id), period),
    discountPromoProducts(products.map((p) => p.posProductId), period, periodOf(period).end),
  ]);
  const views: ProductView[] = [];
  for (const p of products) {
    const version = versionFor(p.versions, period);
    const rate = versionFor(p.rates, period);
    const targets = (version?.active ? version.targets : []).filter((t) => visibleBranch(actor, t.branchId));
    const canSeeAll = can(actor, 'promo.manage') || can(actor, 'promo.rate.set');
    if (!canSeeAll && !targets.length) continue;
    const state = productState(p, period);
    if (state === 'NOT_STARTED' && !canSeeAll) continue;
    const progress = targets.map((t): BranchProgress => {
      const got = pcs.get(`${p.id}|${t.branchId}`) ?? { approved: 0, pending: 0 };
      const done = fixed.get(`${p.id}|${t.branchId}`);
      const target = done?.targetPcs ?? t.targetPcs;
      const approved = done?.approvedPcs ?? got.approved;
      const met = done ? done.met : approved >= target;
      return {
        branchId: t.branchId, branch: branchName.get(t.branchId) ?? `#${t.branchId}`, targetPcs: target, approvedPcs: approved, pendingPcs: got.pending,
        percent: Math.min(100, Math.round((approved / target) * 1000) / 10), met,
        rateNow: done ? done.rateUsed : rate ? (met ? rate.rateMet : rate.rateUnmet) : null, confirmed: !!done,
      };
    });
    const info = pos.get(p.posProductId);
    const scheduled = [
      ...p.versions.filter((v) => v.fromPeriod > period).map((v) => `${v.active ? 'Isian baru' : 'Nonaktif'} mulai ${periodLabel(v.fromPeriod)}`),
      ...p.rates.filter((r) => r.fromPeriod > period).map((r) => `Tarif ${rupiah(r.rateMet)} / ${rupiah(r.rateUnmet)} mulai ${periodLabel(r.fromPeriod)}`),
    ];
    const history = [
      ...p.versions.map((v) => {
        const meta = p.versionsInfo.find((i) => i.id === v.id)!;
        const text = v.active
          ? `Mulai ${periodLabel(v.fromPeriod)}: ${v.targets.map((t) => `${branchName.get(t.branchId) ?? '?'} ${t.targetPcs}`).join(', ')}; pelapor ${v.positionIds.length ? v.positionIds.map((id) => positionName.get(id) ?? '?').join(', ') : 'semua jabatan'}`
          : `Nonaktif mulai ${periodLabel(v.fromPeriod)}`;
        return { at: meta.createdAt, text, reason: meta.reason };
      }),
      ...p.rates.map((r) => {
        const meta = p.ratesInfo.find((i) => i.id === r.id)!;
        return { at: meta.createdAt, text: `Tarif mulai ${periodLabel(r.fromPeriod)}: ${rupiah(r.rateMet)} bila tercapai, ${rupiah(r.rateUnmet)} bila belum`, reason: meta.reason };
      }),
    ].sort((a, b) => b.at.getTime() - a.at.getTime());
    views.push({
      id: p.id, posProductId: p.posProductId, name: info?.name ?? p.name, sku: info?.sku ?? null, unit: info?.unit ?? 'pcs', posActive: info?.active ?? false,
      state, stateLabel: PRODUCT_STATE_LABELS[state], onPosPromo: onPromo.has(p.posProductId),
      positionIds: version?.positionIds ?? [], positions: version?.positionIds.length ? version.positionIds.map((id) => positionName.get(id) ?? `#${id}`).join(', ') : 'Semua jabatan',
      rateMet: rate?.rateMet ?? null, rateUnmet: rate?.rateUnmet ?? null, progress,
      current: version ? { fromPeriod: version.fromPeriod, active: version.active, targets: version.targets } : null,
      scheduled, hasRate: p.rates.length > 0, history,
    });
  }
  const periods = [-3, -2, -1, 0, 1].map((n) => shiftPeriod(current, n)).map((value) => ({ value, label: periodLabel(value) }));
  return {
    period, periodText: periodLabel(period), periods, current, next: shiftPeriod(current, 1),
    can: { manage: hasAction(actor, 'promo.manage'), rate: hasAction(actor, 'promo.rate.set') },
    branches: org.branches.filter((b) => b.active).map(({ id, name }) => ({ id, name })),
    positions: org.positions.filter((p) => p.active && !p.fullAccess && p.name.toLowerCase() !== 'finance').map(({ id, name }) => ({ id, name })),
    products: views,
  };
}

// ---- Simpan (KIN-L14) ----

export type ProductInput = {
  promoProductId: number | null; posProductId: number | null; fromPeriod: IsoDate; active: boolean;
  positionIds: number[]; targets: { branchId: number; targetPcs: number }[]; reason: string;
};

export async function saveProduct(actor: Actor | null, input: ProductInput): Promise<ServiceResult<{ id: number }>> {
  if (!actor || !hasAction(actor, 'promo.manage')) return fail(403, 'Hanya HR, Pemilik, atau GM yang membuat dan mengubah produk promo.');
  const problem = versionProblem(input);
  if (problem) return fail(400, problem);
  if (!PERIOD.test(input.fromPeriod)) return fail(400, 'Pilih periode mulai berlaku.');
  const org = await getOrgLookup();
  if (input.targets.some((t) => !org.branches.some((b) => b.id === t.branchId && b.active))) return fail(400, 'Cabang tidak ditemukan.');
  if (input.positionIds.some((id) => !org.positions.some((p) => p.id === id && p.active && !p.fullAccess))) return fail(400, 'Jabatan pelapor tidak ditemukan.');
  const current = periodOf(todayWib()).start;
  const existing = input.promoProductId != null ? (await loadProducts([input.promoProductId]))[0] : null;
  if (input.promoProductId != null && !existing) return fail(404, 'Produk promo tidak ditemukan.');
  if (!existing && !input.active) return fail(400, 'Produk baru harus aktif.');
  const earliest = earliestPeriod(current, !!existing);
  if (input.fromPeriod < earliest) {
    return fail(400, existing ? `Perubahan berlaku paling cepat periode berikutnya (${periodLabel(earliest)}).` : `Periode paling awal ${periodLabel(earliest)}.`);
  }
  const reason = input.reason.trim();
  let posName: string | null = null;
  if (!existing) {
    if (input.posProductId == null) return fail(400, 'Pilih produk dari daftar produk kasir.');
    const pos = (await posProducts([input.posProductId])).get(input.posProductId);
    if (!pos || !pos.active) return fail(400, 'Produk kasir tidak ditemukan atau nonaktif.');
    posName = pos.name;
  }
  try {
    const id = await db.transaction(async (tx) => {
      const productId = existing?.id ?? (await tx.insert(promoProducts).values({ posProductId: input.posProductId!, name: posName!, createdByAccountId: actor.accountId })
        .returning({ id: promoProducts.id }))[0].id;
      const [version] = await tx.insert(promoProductVersions).values({
        promoProductId: productId, fromPeriod: input.fromPeriod, active: input.active, positionIds: input.active ? [...input.positionIds].sort((a, b) => a - b) : [],
        reason, createdByAccountId: actor.accountId,
      }).returning({ id: promoProductVersions.id });
      if (input.active) await tx.insert(promoVersionTargets).values(input.targets.map((t) => ({ versionId: version.id, branchId: t.branchId, targetPcs: t.targetPcs })));
      await recordAudit(tx, {
        actorAccountId: actor.accountId, entity: 'promo_product', entityId: productId,
        action: !existing ? 'promo.create' : input.active ? 'promo.change' : 'promo.stop',
        after: { fromPeriod: input.fromPeriod, active: input.active, positionIds: input.positionIds, targets: input.targets, versionId: version.id }, reason,
      });
      return productId;
    });
    return { ok: true, data: { id } };
  } catch (error) {
    if (String((error as { code?: string }).code ?? (error as { cause?: { code?: string } }).cause?.code) === '23505') {
      return fail(409, 'Produk kasir ini sudah menjadi produk promo. Ubah produk promo yang ada.');
    }
    throw error;
  }
}

// ---- Isi tarif (KIN-L15) ----

export type RateInput = { promoProductId: number; fromPeriod: IsoDate; rateMet: number; rateUnmet: number; reason: string };

export async function saveRate(actor: Actor | null, input: RateInput): Promise<ServiceResult<{ id: number; draftId: number | null }>> {
  if (!actor || !hasAction(actor, 'promo.rate.set')) return fail(403, 'Hanya Pemilik atau GM yang mengisi tarif promo.');
  const problem = rateProblem(input);
  if (problem) return fail(400, problem);
  if (!PERIOD.test(input.fromPeriod)) return fail(400, 'Pilih periode mulai berlaku.');
  const [product] = await loadProducts([input.promoProductId]);
  if (!product) return fail(404, 'Produk promo tidak ditemukan.');
  const current = periodOf(todayWib()).start;
  const firstVersion = [...product.versions].sort((a, b) => (a.fromPeriod < b.fromPeriod ? -1 : 1))[0];
  // Tarif pertama boleh mulai periode produk itu mulai (paling cepat periode berjalan); tarif berikutnya mulai periode berikutnya.
  const earliest = product.rates.length ? shiftPeriod(current, 1) : (firstVersion && firstVersion.fromPeriod > current ? firstVersion.fromPeriod : current);
  if (input.fromPeriod < earliest) return fail(400, `Tarif berlaku paling cepat ${periodLabel(earliest)}.`);
  const prev = versionFor(product.rates, input.fromPeriod);
  const reason = input.reason.trim();
  const id = await db.transaction(async (tx) => {
    const [row] = await tx.insert(promoRateVersions).values({
      promoProductId: product.id, fromPeriod: input.fromPeriod, rateMet: input.rateMet, rateUnmet: input.rateUnmet, reason, createdByAccountId: actor.accountId,
    }).returning({ id: promoRateVersions.id });
    await recordAudit(tx, {
      actorAccountId: actor.accountId, entity: 'promo_product', entityId: product.id, action: 'promo.rate',
      before: prev ? { rateMet: prev.rateMet, rateUnmet: prev.rateUnmet, fromPeriod: prev.fromPeriod } : undefined,
      after: { rateMet: input.rateMet, rateUnmet: input.rateUnmet, fromPeriod: input.fromPeriod, rateVersionId: row.id }, reason,
    });
    return row.id;
  });
  let draftId: number | null = null;
  if (canWriteRules(actor)) {
    const version = versionFor(product.versions, input.fromPeriod);
    const draft = await createDraft(actor, {
      title: `Bonus promo ${product.name} mulai ${periodLabel(input.fromPeriod)}`,
      beforeText: prev ? `${rupiah(prev.rateMet)} per pcs bila target cabang tercapai, ${rupiah(prev.rateUnmet)} bila belum.` : 'Belum ada bonus promo untuk produk ini.',
      afterText: `${rupiah(input.rateMet)} per pcs bila target cabang tercapai, ${rupiah(input.rateUnmet)} bila belum. Lapor penjualannya di Laporan Promo paling lambat 3 hari sesudah tanggal nota.`,
      askWhom: 'HR', changeKind: rateUnfavorable(prev, input) ? 'UNFAVORABLE' : 'FAVORABLE', affectsMoney: true,
      target: { all: false, branchIds: version?.targets.map((t) => t.branchId) ?? [], positionIds: version?.positionIds ?? [] },
      publishesAt: null, effectiveOn: input.fromPeriod > todayWib() ? input.fromPeriod : todayWib(), supersedesAnnouncementId: null,
    });
    if (draft.ok) {
      draftId = draft.value.id;
      await db.update(promoRateVersions).set({ announcementDraftId: draftId }).where(eq(promoRateVersions.id, id));
    }
  }
  return { ok: true, data: { id, draftId } };
}

// ---- Perlu perhatian ----

/** Produk promo Menunggu tarif pada periode berjalan / berikutnya (Pemilik/GM). */
export async function noRateAttention(actor: Actor | null): Promise<{ count: number } | null> {
  if (!actor || !hasAction(actor, 'promo.rate.set')) return null;
  const current = periodOf(todayWib()).start;
  const products: ProductRow[] = await loadProducts();
  const count = products.filter((p) => [current, shiftPeriod(current, 1)].some((period) => productState(p, period) === 'WAITING_RATE')).length;
  return count ? { count } : null;
}

/** Boleh mencari produk kasir (Produk Promo Baru). */
export function hasPromoSearch(actor: Actor | null): boolean {
  return hasAction(actor, 'promo.manage');
}
