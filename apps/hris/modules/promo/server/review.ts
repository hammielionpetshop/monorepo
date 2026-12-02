import { and, asc, desc, eq, gte, inArray } from 'drizzle-orm';
import { promoReportDecisions, promoSalesReports } from '@petshop/hris-db/schema/promo';
import { db } from '@/lib/db';
import { can, getOrgLookup, hasAction, recordAudit, type Actor, type ServiceResult } from '@/modules/access';
import { todayWib } from '@/modules/employees';
import { notify } from '@/modules/notifications';
import { settingOn } from '@/modules/settings';
import {
  FLAG_LABELS, STATUS_LABELS, approvedQty, dayMonth, decisionProblem, periodLabel, periodOf, receiptFlags, shiftPeriod, workdaysSince,
  type Decision, type FlagCode, type IsoDate,
} from '../rules/promo';
import { followUpBonus } from './achievements';
import { afterPromoBonus } from '@/modules/payroll';
import { accountsOfEmployees, employeeNames, fail, kasirBranchMap, loadProducts, posProducts, receiptLinesByNo } from './data';

// Persetujuan Bonus › tab Promo (spec F4-5 §6, KIN-L18): Setujui, Koreksi jumlah, Tolak. Tidak untuk laporannya sendiri.

type ReportRow = typeof promoSalesReports.$inferSelect;

export type PromoReviewCard = {
  id: number; employeeId: number; reporter: string; branch: string; product: string; unit: string; receiptNo: string; receiptOn: IsoDate; receiptText: string;
  periodText: string; qtyClaimed: number; late: boolean; submittedAt: Date; photoFileId: string | null;
  /** Tanda cocok nota (dihitung sekarang untuk yang menunggu; salinan saat diputuskan untuk yang sudah). */
  flags: { code: FlagCode; label: string }[];
  /** Isi nota POS untuk produk itu. */
  receipt: { found: boolean; pcs: number; returned: number; status: string | null };
  /** Laporan lain bernota sama (produk lain). */
  sameReceipt: { product: string; reporter: string; qty: number; status: string }[];
  waitingWorkdays: number; flagged: boolean;
  decision: { label: string; qtyApproved: number; reason: string | null; at: Date } | null;
};

export type PromoReviewScreen = {
  period: IsoDate; periodText: string; flagDays: number; me: number; canReview: boolean;
  waiting: PromoReviewCard[]; decided: PromoReviewCard[];
};

const DECISION_LABELS: Record<string, string> = { APPROVE: 'Disetujui', CORRECT: 'Disetujui dengan koreksi jumlah', REJECT: 'Ditolak' };

function mayReview(actor: Actor, row: Pick<ReportRow, 'branchId' | 'employeeId'>): boolean {
  return can(actor, 'promo.review', { branchId: row.branchId, personId: row.employeeId });
}

async function cards(actor: Actor, rows: ReportRow[], today: IsoDate, flagDays: number): Promise<PromoReviewCard[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [org, products, decisions, lines, kasirMap] = await Promise.all([
    getOrgLookup(), loadProducts([...new Set(rows.map((r) => r.promoProductId))]),
    db.select().from(promoReportDecisions).where(inArray(promoReportDecisions.reportId, ids)),
    receiptLinesByNo(rows.map((r) => r.receiptNo)), kasirBranchMap(),
  ]);
  const others = await db.select().from(promoSalesReports).where(and(inArray(promoSalesReports.receiptNo, [...new Set(rows.map((r) => r.receiptNo))])));
  const otherProducts = await loadProducts([...new Set(others.map((o) => o.promoProductId))]);
  const allProducts = new Map([...products, ...otherProducts].map((p) => [p.id, p]));
  const [pos, names] = await Promise.all([
    posProducts([...allProducts.values()].map((p) => p.posProductId)), employeeNames([...rows, ...others].map((r) => r.employeeId)),
  ]);
  const branchName = new Map(org.branches.map((b) => [b.id, b.name]));
  const decisionOf = new Map(decisions.map((d) => [d.reportId, d]));
  const productName = (id: number) => {
    const p = allProducts.get(id);
    return p ? pos.get(p.posProductId)?.name ?? p.name : '?';
  };
  return rows.map((r) => {
    const product = allProducts.get(r.promoProductId)!;
    const receiptLines = lines.get(r.receiptNo) ?? [];
    const decision = decisionOf.get(r.id) ?? null;
    const live = receiptFlags({
      lines: receiptLines, posProductId: product.posProductId, kasirBranchId: kasirMap.get(r.branchId) ?? null, receiptOn: r.receiptOn, qty: r.qtyClaimed,
      atBranch: r.presentOnReceiptDay !== false,
    });
    const flags = decision ? (decision.flags as FlagCode[]) : live;
    const own = receiptLines.filter((l) => l.productId === product.posProductId);
    const submittedOn = todayWib(r.submittedAt);
    const waitingWorkdays = workdaysSince(submittedOn, today);
    return {
      id: r.id, employeeId: r.employeeId, reporter: names.get(r.employeeId) ?? '?', branch: branchName.get(r.branchId) ?? '?', product: productName(r.promoProductId),
      unit: pos.get(product.posProductId)?.unit ?? 'pcs', receiptNo: r.receiptNo, receiptOn: r.receiptOn, receiptText: dayMonth(r.receiptOn),
      periodText: periodLabel(r.periodStart), qtyClaimed: r.qtyClaimed, late: r.late, submittedAt: r.submittedAt, photoFileId: r.photoFileId,
      flags: flags.map((code) => ({ code, label: FLAG_LABELS[code] ?? code })),
      receipt: {
        found: receiptLines.length > 0, pcs: own.reduce((s, l) => s + l.qtyBase, 0), returned: own.reduce((s, l) => s + l.returnedBase, 0),
        status: receiptLines[0]?.status ?? null,
      },
      sameReceipt: others.filter((o) => o.receiptNo === r.receiptNo && o.id !== r.id && o.status !== 'CANCELLED').map((o) => ({
        product: productName(o.promoProductId), reporter: names.get(o.employeeId) ?? '?', qty: o.qtyClaimed, status: STATUS_LABELS[o.status] ?? o.status,
      })),
      waitingWorkdays, flagged: !decision && waitingWorkdays > flagDays,
      decision: decision ? { label: DECISION_LABELS[decision.decision] ?? decision.decision, qtyApproved: decision.qtyApproved, reason: decision.reason, at: decision.createdAt } : null,
    };
  });
}

export async function promoReviewScreen(actor: Actor | null, input: { period: string | null }): Promise<PromoReviewScreen | null> {
  if (!actor || !hasAction(actor, 'promo.review')) return null;
  const today = todayWib();
  const period = input.period && /^\d{4}-\d{2}-26$/.test(input.period) ? input.period : periodOf(today).start;
  const flagDays = await settingOn<number>('promo.review_flag_workdays', today);
  const [waitingRows, decidedRows] = await Promise.all([
    db.select().from(promoSalesReports).where(eq(promoSalesReports.status, 'PENDING')).orderBy(asc(promoSalesReports.submittedAt)).limit(300),
    db.select().from(promoSalesReports).where(and(eq(promoSalesReports.periodStart, period), inArray(promoSalesReports.status, ['APPROVED', 'REJECTED'])))
      .orderBy(desc(promoSalesReports.id)).limit(300),
  ]);
  const visible = (rows: ReportRow[]) => rows.filter((r) => can(actor, 'promo.review', { branchId: r.branchId }));
  const [waiting, decided] = await Promise.all([cards(actor, visible(waitingRows), today, flagDays), cards(actor, visible(decidedRows), today, flagDays)]);
  return { period, periodText: periodLabel(period), flagDays, me: actor.personId, canReview: true, waiting, decided };
}

export async function decidePromoReport(
  actor: Actor | null, input: { reportId: number; decision: string; qty: number | null; reason: string | null },
): Promise<ServiceResult<{ id: number }>> {
  if (!actor || !hasAction(actor, 'promo.review')) return fail(403, 'Anda tidak berhak memeriksa laporan promo.');
  const [report] = await db.select().from(promoSalesReports).where(eq(promoSalesReports.id, input.reportId));
  if (!report) return fail(404, 'Laporan promo tidak ditemukan.');
  if (report.status !== 'PENDING') return fail(409, 'Laporan ini sudah diperiksa atau dibatalkan. Muat ulang halaman.');
  const problem = decisionProblem({ reviewerId: actor.personId, reporterId: report.employeeId, decision: input.decision, qty: input.qty, claimed: report.qtyClaimed, reason: input.reason });
  if (problem) return fail(report.employeeId === actor.personId ? 403 : 400, problem);
  if (!mayReview(actor, report)) return fail(403, 'Anda tidak berhak memeriksa laporan cabang ini.');
  const decision = input.decision as Decision;
  const qty = approvedQty(decision, report.qtyClaimed, input.qty);
  const [product] = await loadProducts([report.promoProductId]);
  const [lines, kasirMap] = await Promise.all([receiptLinesByNo([report.receiptNo]), kasirBranchMap()]);
  const flags = receiptFlags({
    lines: lines.get(report.receiptNo) ?? [], posProductId: product.posProductId, kasirBranchId: kasirMap.get(report.branchId) ?? null,
    receiptOn: report.receiptOn, qty: report.qtyClaimed, atBranch: report.presentOnReceiptDay !== false,
  });
  const reason = input.reason?.trim() || null;
  const name = (await posProducts([product.posProductId])).get(product.posProductId)?.name ?? product.name;
  const paid: number[] = [];
  try {
    await db.transaction(async (tx) => {
      await tx.insert(promoReportDecisions).values({ reportId: report.id, decision, qtyApproved: qty, reason, flags, createdByAccountId: actor.accountId });
      const moved = await tx.update(promoSalesReports).set({ status: decision === 'REJECT' ? 'REJECTED' : 'APPROVED' })
        .where(and(eq(promoSalesReports.id, report.id), eq(promoSalesReports.status, 'PENDING'))).returning({ id: promoSalesReports.id });
      if (!moved.length) throw Object.assign(new Error('sudah berubah'), { code: '23505' });
      await recordAudit(tx, {
        actorAccountId: actor.accountId, entity: 'promo_report', entityId: report.id, action: `promo.${decision.toLowerCase()}`,
        before: { qtyClaimed: report.qtyClaimed }, after: { qtyApproved: qty, flags }, reason: reason ?? undefined,
      });
      const title = decision === 'REJECT'
        ? `Laporan promo ditolak: ${name}, nota ${report.receiptNo}`
        : decision === 'CORRECT'
          ? `Laporan promo disetujui ${qty} dari ${report.qtyClaimed} pcs: ${name}`
          : `Laporan promo disetujui: ${report.qtyClaimed} pcs ${name}`;
      await notify(tx, await accountsOfEmployees([report.employeeId]), {
        kind: 'promo.report_decided', title, body: reason, link: '/promo-reports', entity: 'promo_report', entityId: report.id,
      }, actor.accountId);
      // Susulan: capaian cabang sudah dipastikan → bonus langsung lahir (spec F4-5 §7).
      if (decision !== 'REJECT') paid.push(...await followUpBonus(tx, report, qty, actor.accountId));
    });
  } catch (error) {
    if (String((error as { code?: string }).code ?? (error as { cause?: { code?: string } }).cause?.code) === '23505') {
      return fail(409, 'Laporan ini sudah diperiksa orang lain. Muat ulang halaman.');
    }
    throw error;
  }
  await afterPromoBonus(paid);
  return { ok: true, data: { id: report.id } };
}

/** Laporan promo menunggu yang boleh diperiksa pelaku, berapa yang lewat batas hari kerja (Perlu perhatian). */
export async function promoReviewAttention(actor: Actor | null): Promise<{ waiting: number; flagged: number; oldestAt: string | null } | null> {
  if (!actor || !hasAction(actor, 'promo.review')) return null;
  const today = todayWib();
  const rows = (await db.select({ id: promoSalesReports.id, branchId: promoSalesReports.branchId, employeeId: promoSalesReports.employeeId, submittedAt: promoSalesReports.submittedAt })
    .from(promoSalesReports).where(and(eq(promoSalesReports.status, 'PENDING'), gte(promoSalesReports.periodStart, shiftPeriod(periodOf(today).start, -2))))
    .orderBy(asc(promoSalesReports.submittedAt)))
    .filter((r) => r.employeeId !== actor.personId && can(actor, 'promo.review', { branchId: r.branchId }));
  if (!rows.length) return null;
  const flagDays = await settingOn<number>('promo.review_flag_workdays', today);
  const flagged = rows.filter((r) => workdaysSince(todayWib(r.submittedAt), today) > flagDays);
  return { waiting: rows.length, flagged: flagged.length, oldestAt: flagged[0]?.submittedAt.toISOString() ?? null };
}
