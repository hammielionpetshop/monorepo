import { and, asc, eq, inArray } from 'drizzle-orm';
import { promoAchievements, promoReportDecisions, promoSalesReports } from '@petshop/hris-db/schema/promo';
import { db } from '@/lib/db';
import { can, getOrgLookup, hasAction, recordAudit, type Actor, type ServiceResult, type Tx } from '@/modules/access';
import { todayWib } from '@/modules/employees';
import { afterPromoBonus, promoBookStatus, recordPromoBonus } from '@/modules/payroll';
import { settingOn } from '@/modules/settings';
import { achievementOf, achievementPercent, bonusFor, confirmHold, periodLabel, versionFor, type IsoDate } from '../rules/promo';
import { fail, loadProducts, posProducts, type ProductRow } from './data';

// Pastikan Capaian Promo & Bonus Promo (spec F4-5 §7, F4-5b). Capaian milik cabang: dipastikan sekali per produk +
// cabang + periode, lalu tiap laporan disetujui di cabang itu melahirkan satu baris Bonus Promo Disahkan.

export type AchievementRow = {
  productId: number; product: string; unit: string; branchId: number; branch: string; periodStart: IsoDate;
  targetPcs: number; approvedPcs: number; pendingCount: number; percent: number; met: boolean;
  rateMet: number; rateUnmet: number;
  /** Salinan yang dipastikan (angka di atas diganti salinan bila ada). */
  confirmed: { at: Date; rateUsed: number } | null;
};

type Target = { product: ProductRow; branchId: number; targetPcs: number; rateMet: number; rateUnmet: number };

/** Produk promo bertarif yang aktif di periode itu, per cabang bertarget. */
function targetsOf(products: ProductRow[], periodStart: IsoDate, branchIds: number[] | null): Target[] {
  const out: Target[] = [];
  for (const product of products) {
    const version = versionFor(product.versions, periodStart);
    const rate = versionFor(product.rates, periodStart);
    if (!version?.active || !rate) continue;
    for (const t of version.targets) {
      if (branchIds && !branchIds.includes(t.branchId)) continue;
      out.push({ product, branchId: t.branchId, targetPcs: t.targetPcs, rateMet: rate.rateMet, rateUnmet: rate.rateUnmet });
    }
  }
  return out;
}

type Executor = Pick<Tx, 'select'>;

/** Pcs disetujui dan jumlah laporan Menunggu per produk + cabang (laporan bernota di periode itu). */
async function liveCounts(executor: Executor, productIds: number[], periodStart: IsoDate) {
  const out = new Map<string, { approved: number; pending: number }>();
  if (!productIds.length) return out;
  const rows = await executor.select({
    productId: promoSalesReports.promoProductId, branchId: promoSalesReports.branchId, status: promoSalesReports.status, approved: promoReportDecisions.qtyApproved,
  }).from(promoSalesReports)
    .leftJoin(promoReportDecisions, eq(promoReportDecisions.reportId, promoSalesReports.id))
    .where(and(inArray(promoSalesReports.promoProductId, productIds), eq(promoSalesReports.periodStart, periodStart), inArray(promoSalesReports.status, ['PENDING', 'APPROVED'])));
  for (const row of rows) {
    const key = `${row.productId}|${row.branchId}`;
    const cur = out.get(key) ?? { approved: 0, pending: 0 };
    if (row.status === 'APPROVED') cur.approved += row.approved ?? 0;
    else cur.pending += 1;
    out.set(key, cur);
  }
  return out;
}

async function confirmedOf(executor: Executor, periodStart: IsoDate, branchIds: number[] | null) {
  const rows = await executor.select().from(promoAchievements)
    .where(branchIds ? and(eq(promoAchievements.periodStart, periodStart), inArray(promoAchievements.branchId, branchIds.length ? branchIds : [-1])) : eq(promoAchievements.periodStart, periodStart));
  return new Map(rows.map((r) => [`${r.promoProductId}|${r.branchId}`, r]));
}

/** Capaian per produk + cabang untuk satu periode (`branchIds` null = semua cabang). */
export async function achievementRows(periodStart: IsoDate, branchIds: number[] | null = null): Promise<AchievementRow[]> {
  const [products, org] = await Promise.all([loadProducts(), getOrgLookup()]);
  const targets = targetsOf(products, periodStart, branchIds);
  if (!targets.length) return [];
  const [counts, confirmed, pos] = await Promise.all([
    liveCounts(db, [...new Set(targets.map((t) => t.product.id))], periodStart), confirmedOf(db, periodStart, branchIds),
    posProducts(targets.map((t) => t.product.posProductId)),
  ]);
  const branchName = new Map(org.branches.map((b) => [b.id, b.name]));
  return targets.map((t) => {
    const key = `${t.product.id}|${t.branchId}`;
    const live = counts.get(key) ?? { approved: 0, pending: 0 };
    const fixed = confirmed.get(key);
    const targetPcs = fixed?.targetPcs ?? t.targetPcs;
    const approvedPcs = fixed?.approvedPcs ?? live.approved;
    return {
      productId: t.product.id, product: pos.get(t.product.posProductId)?.name ?? t.product.name, unit: pos.get(t.product.posProductId)?.unit ?? 'pcs',
      branchId: t.branchId, branch: branchName.get(t.branchId) ?? `#${t.branchId}`, periodStart,
      targetPcs, approvedPcs, pendingCount: live.pending, percent: achievementPercent(approvedPcs, targetPcs),
      met: fixed ? fixed.met : approvedPcs >= targetPcs,
      rateMet: fixed?.rateMet ?? t.rateMet, rateUnmet: fixed?.rateUnmet ?? t.rateUnmet,
      confirmed: fixed ? { at: fixed.createdAt, rateUsed: fixed.rateUsed } : null,
    };
  }).sort((a, b) => a.branch.localeCompare(b.branch, 'id') || a.product.localeCompare(b.product, 'id'));
}

/** Cabang yang punya produk promo di periode itu tapi capaiannya belum semua dipastikan (rapor orangnya ditahan). */
export async function unconfirmedPromoBranches(periodStart: IsoDate, branchIds: number[] | null = null): Promise<Map<number, string>> {
  const rows = await achievementRows(periodStart, branchIds);
  const out = new Map<number, string>();
  for (const r of rows) if (!r.confirmed) out.set(r.branchId, r.branch);
  return out;
}

/** Potongan Telat dibaca dari pengaturan yang berlaku pada tanggal lapor (spec F4-5 §4). */
async function cutPercentOn(dates: IsoDate[]): Promise<Map<IsoDate, number>> {
  const unique = [...new Set(dates)];
  const values = await Promise.all(unique.map((d) => settingOn<number>('promo.late_cut_percent', d)));
  return new Map(unique.map((d, i) => [d, Number(values[i] ?? 50)]));
}

type ApprovedReport = typeof promoSalesReports.$inferSelect & { qtyApproved: number };

async function bonusInputs(reports: ApprovedReport[]) {
  return cutPercentOn(reports.filter((r) => r.late).map((r) => todayWib(r.submittedAt)));
}

/** Menulis baris Bonus Promo untuk laporan-laporan disetujui memakai tarif cabang yang sudah dipastikan. */
async function writeBonuses(
  tx: Tx, reports: ApprovedReport[], rateUsed: number, names: { product: string; unit: string; branch: string }, followUp: boolean, actorAccountId: number, now: Date,
): Promise<number[]> {
  const cuts = await bonusInputs(reports);
  const paid: number[] = [];
  for (const r of reports) {
    const cut = r.late ? cuts.get(todayWib(r.submittedAt)) ?? 50 : 0;
    const got = await recordPromoBonus(tx, {
      reportId: r.id, employeeId: r.employeeId, productName: names.product, unit: names.unit, branchName: names.branch, receiptNo: r.receiptNo,
      periodStart: r.periodStart, pcs: r.qtyApproved, amount: bonusFor(r.qtyApproved, rateUsed, r.late, cut), late: r.late, cutPercent: cut,
      followUp, actorAccountId,
    }, now);
    if (got != null) paid.push(got);
  }
  return paid;
}

export type ConfirmResult = { confirmed: number; bonuses: number; skipped: { text: string; reason: string }[] };

/**
 * Pastikan Capaian Promo (KIN-70, spec §9 no.4): per cabang (atau semua yang siap). Ditahan bila cabang masih punya
 * laporan Menunggu. Jendela (mulai tgl 29, mode uji staging) diperiksa pemanggil di modul Kinerja.
 */
export async function confirmAchievements(
  actor: Actor | null, input: { periodStart: IsoDate; branchIds: number[] }, now: Date = new Date(),
): Promise<ServiceResult<ConfirmResult>> {
  if (!actor || !hasAction(actor, 'performance.finalize')) return fail(403, 'Hanya HR, Pemilik, atau GM yang memastikan capaian promo.');
  if (!/^\d{4}-\d{2}-26$/.test(input.periodStart)) return fail(400, 'Periode tidak dikenal.');
  const branchIds = [...new Set(input.branchIds)].filter((id) => can(actor, 'performance.finalize', { branchId: id }));
  if (!branchIds.length) return fail(400, 'Pilih cabang yang capaiannya dipastikan.');
  const [products, org] = await Promise.all([loadProducts(), getOrgLookup()]);
  const targets = targetsOf(products, input.periodStart, branchIds);
  if (!targets.length) return fail(400, 'Tidak ada produk promo di cabang itu pada periode ini.');
  const pos = await posProducts(targets.map((t) => t.product.posProductId));
  const branchName = new Map(org.branches.map((b) => [b.id, b.name]));
  const label = periodLabel(input.periodStart);
  const result: ConfirmResult = { confirmed: 0, bonuses: 0, skipped: [] };
  const paid: number[] = [];
  await db.transaction(async (tx) => {
    const [counts, confirmed] = await Promise.all([
      liveCounts(tx, [...new Set(targets.map((t) => t.product.id))], input.periodStart), confirmedOf(tx, input.periodStart, branchIds),
    ]);
    // Satu cabang ditahan seluruhnya bila salah satu produknya masih punya laporan Menunggu.
    const heldBranches = new Map<number, number>();
    for (const t of targets) {
      const key = `${t.product.id}|${t.branchId}`;
      if (confirmed.has(key)) continue;
      const pending = counts.get(key)?.pending ?? 0;
      if (pending) heldBranches.set(t.branchId, (heldBranches.get(t.branchId) ?? 0) + pending);
    }
    for (const [branchId, pending] of heldBranches) result.skipped.push({ text: branchName.get(branchId) ?? `#${branchId}`, reason: confirmHold(pending)! });
    for (const t of targets) {
      const key = `${t.product.id}|${t.branchId}`;
      if (confirmed.has(key) || heldBranches.has(t.branchId)) continue;
      const approvedPcs = counts.get(key)?.approved ?? 0;
      const { met, rateUsed } = achievementOf(t.targetPcs, approvedPcs, t);
      const [row] = await tx.insert(promoAchievements).values({
        promoProductId: t.product.id, branchId: t.branchId, periodStart: input.periodStart, targetPcs: t.targetPcs, approvedPcs, met,
        rateMet: t.rateMet, rateUnmet: t.rateUnmet, rateUsed, createdByAccountId: actor.accountId,
      }).onConflictDoNothing().returning({ id: promoAchievements.id });
      if (!row) continue;
      result.confirmed += 1;
      const product = pos.get(t.product.posProductId)?.name ?? t.product.name;
      const reports = (await tx.select({ r: promoSalesReports, qty: promoReportDecisions.qtyApproved }).from(promoSalesReports)
        .innerJoin(promoReportDecisions, eq(promoReportDecisions.reportId, promoSalesReports.id))
        .where(and(eq(promoSalesReports.promoProductId, t.product.id), eq(promoSalesReports.branchId, t.branchId), eq(promoSalesReports.periodStart, input.periodStart), eq(promoSalesReports.status, 'APPROVED')))
        .orderBy(asc(promoSalesReports.id))).map(({ r, qty }) => ({ ...r, qtyApproved: qty }));
      const written = await writeBonuses(tx, reports, rateUsed, { product, unit: pos.get(t.product.posProductId)?.unit ?? 'pcs', branch: branchName.get(t.branchId) ?? '' }, false, actor.accountId, now);
      paid.push(...written);
      result.bonuses += written.length;
      await recordAudit(tx, {
        actorAccountId: actor.accountId, entity: 'promo_achievement', entityId: row.id, action: 'promo.confirm',
        after: { productId: t.product.id, branchId: t.branchId, periodStart: input.periodStart, targetPcs: t.targetPcs, approvedPcs, met, rateUsed, bonuses: written.length },
        reason: `Capaian promo ${product} periode ${label}`,
      });
    }
  });
  await afterPromoBonus(paid);
  return { ok: true, data: result };
}

/**
 * Laporan disetujui sesudah capaiannya dipastikan (susulan, KIN-22, 71): baris bonus langsung lahir di transaksi
 * keputusan, memakai tarif yang sudah dipastikan, ke slip periode berjalan. Tidak mengubah tercapai.
 */
export async function followUpBonus(tx: Tx, report: typeof promoSalesReports.$inferSelect, qtyApproved: number, actorAccountId: number, now: Date = new Date()): Promise<number[]> {
  const [fixed] = await tx.select().from(promoAchievements)
    .where(and(eq(promoAchievements.promoProductId, report.promoProductId), eq(promoAchievements.branchId, report.branchId), eq(promoAchievements.periodStart, report.periodStart)));
  if (!fixed || qtyApproved <= 0) return [];
  const [product] = await loadProducts([report.promoProductId]);
  const [pos, org] = await Promise.all([posProducts([product.posProductId]), getOrgLookup()]);
  const info = pos.get(product.posProductId);
  return writeBonuses(tx, [{ ...report, qtyApproved }], fixed.rateUsed, {
    product: info?.name ?? product.name, unit: info?.unit ?? 'pcs', branch: org.branches.find((b) => b.id === report.branchId)?.name ?? '',
  }, true, actorAccountId, now);
}

// ---- Rapor & Kinerja Saya (F4-5b) ----

export type PromoMeasureItem = { name: string; approvedPcs: number; targetPcs: number };

/** Bahan ukuran rapor Penjualan promo per cabang: salinan yang dipastikan, atau pcs disetujui sejauh ini. */
export async function promoMeasureFacts(periodStart: IsoDate, branchIds: number[]): Promise<Map<number, PromoMeasureItem[]>> {
  const out = new Map<number, PromoMeasureItem[]>();
  if (!branchIds.length) return out;
  for (const r of await achievementRows(periodStart, branchIds)) {
    out.set(r.branchId, [...(out.get(r.branchId) ?? []), { name: r.product, approvedPcs: r.approvedPcs, targetPcs: r.targetPcs }]);
  }
  return out;
}

export type MyPromoCard = {
  periodText: string;
  items: {
    product: string; unit: string; branch: string; targetPcs: number; branchPcs: number; met: boolean; confirmed: boolean;
    myPcs: number; myPendingPcs: number;
    /** Sebelum dipastikan: perkiraan dua tarif. Sesudahnya: nominal resmi di Buku Bonus. */
    estimateMet: number; estimateUnmet: number; official: number | null;
  }[];
};

/** Kartu Penjualan Promo di Kinerja Saya: kemajuan cabang + pcs saya + perkiraan dua tarif / nominal resmi. */
export async function myPromoCard(employeeId: number, periodStart: IsoDate): Promise<MyPromoCard | null> {
  const mine = await db.select({ r: promoSalesReports, qty: promoReportDecisions.qtyApproved }).from(promoSalesReports)
    .leftJoin(promoReportDecisions, eq(promoReportDecisions.reportId, promoSalesReports.id))
    .where(and(eq(promoSalesReports.employeeId, employeeId), eq(promoSalesReports.periodStart, periodStart), inArray(promoSalesReports.status, ['PENDING', 'APPROVED'])));
  if (!mine.length) return null;
  const branchIds = [...new Set(mine.map((m) => m.r.branchId))];
  const [rows, book, cuts] = await Promise.all([
    achievementRows(periodStart, branchIds), promoBookStatus(mine.map((m) => m.r.id)),
    cutPercentOn(mine.filter((m) => m.r.late).map((m) => todayWib(m.r.submittedAt))),
  ]);
  const items: MyPromoCard['items'] = [];
  for (const row of rows) {
    const own = mine.filter((m) => m.r.promoProductId === row.productId && m.r.branchId === row.branchId);
    if (!own.length) continue;
    const approved = own.filter((m) => m.r.status === 'APPROVED');
    const cutOf = (m: (typeof own)[number]) => (m.r.late ? cuts.get(todayWib(m.r.submittedAt)) ?? 50 : 0);
    // Perkiraan memakai pcs disetujui; yang menunggu dihitung dengan klaimnya.
    const pcsOf = (m: (typeof own)[number]) => (m.r.status === 'APPROVED' ? m.qty ?? 0 : m.r.qtyClaimed);
    items.push({
      product: row.product, unit: row.unit, branch: row.branch, targetPcs: row.targetPcs, branchPcs: row.approvedPcs, met: row.met, confirmed: !!row.confirmed,
      myPcs: approved.reduce((s, m) => s + (m.qty ?? 0), 0), myPendingPcs: own.filter((m) => m.r.status === 'PENDING').reduce((s, m) => s + m.r.qtyClaimed, 0),
      estimateMet: own.reduce((s, m) => s + bonusFor(pcsOf(m), row.rateMet, m.r.late, cutOf(m)), 0),
      estimateUnmet: own.reduce((s, m) => s + bonusFor(pcsOf(m), row.rateUnmet, m.r.late, cutOf(m)), 0),
      official: row.confirmed ? approved.reduce((s, m) => s + (book.get(m.r.id)?.amount ?? 0), 0) : null,
    });
  }
  return items.length ? { periodText: periodLabel(periodStart), items } : null;
}

/** Nominal resmi per laporan (Laporan Promo Saya). */
export { promoBookStatus };
