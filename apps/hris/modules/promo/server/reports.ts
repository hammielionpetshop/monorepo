import { and, desc, eq, inArray } from 'drizzle-orm';
import { promoReportDecisions, promoSalesReports } from '@petshop/hris-db/schema/promo';
import { db } from '@/lib/db';
import { can, getOrgLookup, hasAction, recordAudit, type Actor, type ServiceResult } from '@/modules/access';
import { taskDayStatuses } from '@/modules/attendance';
import { todayWib } from '@/modules/employees';
import { saveUpload } from '@/modules/files';
import { promoBookStatus } from '@/modules/payroll';
import { settingOn } from '@/modules/settings';
import {
  FLAG_LABELS, RECEIPT_NO_MAX, STATUS_LABELS, bonusFor, claimProblem, dayMonth, normalizeReceiptNo, periodOf, receiptFlags, receiptPcs, reportWindow,
  reportable, type FlagCode, type IsoDate,
} from '../rules/promo';
import { discountPromoProducts, fail, kasirBranchMap, loadProducts, placementOfOn, posProducts, receiptLinesByNo, receiptsOn } from './data';

// Kerja Harian › Laporan Promo (spec F4-5 §4–§5, KIN-L16, L17).

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function mayReport(actor: Actor | null): actor is Actor {
  return !!actor && can(actor, 'promo.report', { personId: actor.personId });
}

/** Hadir pada tanggal nota menurut Kehadiran; null = tidak diabsen QR / belum ditentukan. */
async function presentOn(employeeId: number, on: IsoDate): Promise<boolean | null> {
  const status = (await taskDayStatuses([employeeId], on, on)).get(`${employeeId}|${on}`);
  if (!status || status === 'UNDETERMINED') return null;
  return status === 'PRESENT';
}

export type ReportOption = {
  id: number; name: string; unit: string; rateMet: number; rateUnmet: number; targetPcs: number; onPosPromo: boolean;
};

export type ReportOptions = {
  receiptOn: IsoDate; branch: string | null; late: boolean; normalUntil: IsoDate | null; cutPercent: number;
  error: string | null; products: ReportOption[];
};

/** Langkah 1: produk yang bisa dipilih untuk tanggal nota itu (KIN-66). */
export async function reportOptions(actor: Actor | null, receiptOn: string): Promise<ServiceResult<ReportOptions>> {
  if (!mayReport(actor)) return fail(403, 'Anda tidak berhak melapor penjualan promo.');
  const today = todayWib();
  const [reportDays, cutPercent] = await Promise.all([settingOn<number>('promo.report_days', today), settingOn<number>('promo.late_cut_percent', today)]);
  const empty = { receiptOn, branch: null, late: false, normalUntil: null, cutPercent, products: [] };
  const window = reportWindow(receiptOn, today, reportDays);
  if (!window.ok) return { ok: true, data: { ...empty, error: window.error } };
  const place = await placementOfOn(actor.personId, receiptOn);
  if (!place) return { ok: true, data: { ...empty, error: 'Anda belum punya penempatan pada tanggal itu.' } };
  const [org, products] = await Promise.all([getOrgLookup(), loadProducts()]);
  const options = products.map((p) => ({ p, hit: reportable(p, { receiptOn, branchId: place.branchId, positionId: place.positionId }) })).filter((x) => x.hit);
  const [pos, onPromo] = await Promise.all([
    posProducts(options.map((x) => x.p.posProductId)), discountPromoProducts(options.map((x) => x.p.posProductId), receiptOn, receiptOn),
  ]);
  return {
    ok: true,
    data: {
      receiptOn, branch: org.branches.find((b) => b.id === place.branchId)?.name ?? null, late: window.late, normalUntil: window.normalUntil, cutPercent,
      error: options.length ? null : 'Tidak ada produk promo untuk cabang dan jabatan Anda pada tanggal itu.',
      products: options.map(({ p, hit }) => ({
        id: p.id, name: pos.get(p.posProductId)?.name ?? p.name, unit: pos.get(p.posProductId)?.unit ?? 'pcs',
        rateMet: hit!.rate.rateMet, rateUnmet: hit!.rate.rateUnmet, targetPcs: hit!.targetPcs, onPosPromo: onPromo.has(p.posProductId),
      })),
    },
  };
}

export type ReceiptChoice = { transactionId: number; receiptNo: string; time: string; pcs: number; voided: boolean; reported: boolean };

/** Langkah 2: nota POS cabang pelapor pada tanggal itu yang memuat produk itu. */
export async function receiptChoices(actor: Actor | null, receiptOn: string, promoProductId: number): Promise<ServiceResult<{ receipts: ReceiptChoice[]; linked: boolean }>> {
  if (!mayReport(actor)) return fail(403, 'Anda tidak berhak melapor penjualan promo.');
  if (!DATE.test(receiptOn)) return fail(400, 'Pilih tanggal nota.');
  const [product] = await loadProducts([promoProductId]);
  const place = await placementOfOn(actor.personId, receiptOn);
  if (!product || !place) return fail(404, 'Produk promo tidak ditemukan.');
  const kasir = (await kasirBranchMap()).get(place.branchId);
  if (kasir == null) return { ok: true, data: { receipts: [], linked: false } };
  const lines = await receiptsOn(kasir, receiptOn, product.posProductId);
  const byTrx = new Map<number, typeof lines>();
  for (const l of lines) byTrx.set(l.transactionId, [...(byTrx.get(l.transactionId) ?? []), l]);
  const numbers = [...new Set(lines.map((l) => l.trxNumber.toUpperCase()))];
  const taken = numbers.length
    ? new Set((await db.select({ no: promoSalesReports.receiptNo }).from(promoSalesReports).where(and(
      eq(promoSalesReports.promoProductId, product.id), inArray(promoSalesReports.receiptNo, numbers), inArray(promoSalesReports.status, ['PENDING', 'APPROVED']),
    ))).map((r) => r.no))
    : new Set<string>();
  const receipts = [...byTrx.values()].map((rows) => ({
    transactionId: rows[0].transactionId, receiptNo: rows[0].trxNumber,
    time: rows[0].createdAt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }),
    pcs: receiptPcs(rows, product.posProductId), voided: rows[0].status !== 'COMPLETED', reported: taken.has(rows[0].trxNumber.toUpperCase()),
  }));
  return { ok: true, data: { receipts, linked: true } };
}

export type SubmitInput = { receiptOn: string; promoProductId: number; receiptNo: string; qty: number; photo: File | null };

export async function submitPromoReport(actor: Actor | null, input: SubmitInput): Promise<ServiceResult<{ id: number; flags: string[] }>> {
  if (!mayReport(actor)) return fail(403, 'Anda tidak berhak melapor penjualan promo.');
  const today = todayWib();
  const reportDays = await settingOn<number>('promo.report_days', today);
  const window = reportWindow(input.receiptOn, today, reportDays);
  if (!window.ok) return fail(400, window.error);
  const qtyProblem = claimProblem(input.qty);
  if (qtyProblem) return fail(400, qtyProblem);
  const receiptNo = normalizeReceiptNo(input.receiptNo);
  if (!receiptNo || receiptNo.length > RECEIPT_NO_MAX) return fail(400, 'Isi nomor nota.');
  const place = await placementOfOn(actor.personId, input.receiptOn);
  if (!place) return fail(400, 'Anda belum punya penempatan pada tanggal nota itu.');
  const [product] = await loadProducts([input.promoProductId]);
  if (!product || !reportable(product, { receiptOn: input.receiptOn, branchId: place.branchId, positionId: place.positionId })) {
    return fail(400, 'Produk ini tidak bisa dilapori untuk cabang dan jabatan Anda pada tanggal nota itu.');
  }
  const [lines, kasirMap, present] = await Promise.all([receiptLinesByNo([receiptNo]), kasirBranchMap(), presentOn(actor.personId, input.receiptOn)]);
  const receiptLines = lines.get(receiptNo) ?? [];
  let photoFileId: string | null = null;
  if (input.photo && input.photo.size > 0) {
    const saved = await saveUpload(actor, input.photo);
    if (!saved.ok) return saved;
    photoFileId = saved.data.id;
  }
  const flags = receiptFlags({
    lines: receiptLines, posProductId: product.posProductId, kasirBranchId: kasirMap.get(place.branchId) ?? null, receiptOn: input.receiptOn,
    qty: input.qty, atBranch: present !== false,
  });
  try {
    const id = await db.transaction(async (tx) => {
      const [row] = await tx.insert(promoSalesReports).values({
        employeeId: actor.personId, promoProductId: product.id, branchId: place.branchId, positionId: place.positionId, receiptOn: input.receiptOn,
        periodStart: periodOf(input.receiptOn).start, posTransactionId: receiptLines[0]?.transactionId ?? null, receiptNo, qtyClaimed: input.qty,
        late: window.late, presentOnReceiptDay: present, photoFileId,
      }).returning({ id: promoSalesReports.id });
      await recordAudit(tx, {
        actorAccountId: actor.accountId, entity: 'promo_report', entityId: row.id, action: 'promo.report',
        after: { promoProductId: product.id, receiptNo, receiptOn: input.receiptOn, qty: input.qty, late: window.late, flags },
      });
      return row.id;
    });
    return { ok: true, data: { id, flags: flags.map((f) => FLAG_LABELS[f]) } };
  } catch (error) {
    if (String((error as { code?: string }).code ?? (error as { cause?: { code?: string } }).cause?.code) === '23505') {
      return fail(409, `Nota ${receiptNo} untuk produk ini sudah dilaporkan.`);
    }
    throw error;
  }
}

export async function cancelPromoReport(actor: Actor | null, reportId: number): Promise<ServiceResult<{ id: number }>> {
  if (!mayReport(actor)) return fail(403, 'Anda tidak berhak membatalkan laporan ini.');
  const done = await db.transaction(async (tx) => {
    const rows = await tx.update(promoSalesReports).set({ status: 'CANCELLED', cancelledAt: new Date() })
      .where(and(eq(promoSalesReports.id, reportId), eq(promoSalesReports.employeeId, actor.personId), eq(promoSalesReports.status, 'PENDING')))
      .returning({ id: promoSalesReports.id });
    if (rows.length) await recordAudit(tx, { actorAccountId: actor.accountId, entity: 'promo_report', entityId: reportId, action: 'promo.report.cancel' });
    return rows.length > 0;
  });
  return done ? { ok: true, data: { id: reportId } } : fail(409, 'Laporan ini sudah diperiksa atau dibatalkan.');
}

// ---- Laporan Promo Saya (KIN-L17) ----

export type MyReport = {
  id: number; receiptOn: IsoDate; receiptText: string; product: string; receiptNo: string; qtyClaimed: number; qtyApproved: number | null;
  status: string; statusLabel: string; reason: string | null; late: boolean; flags: string[];
  /** Perkiraan bonus dua tarif (sebelum dipastikan, F4-5b menulis nominal resmi). */
  estimateMet: number; estimateUnmet: number;
  /** Baris Bonus Promo di Buku Bonus (sesudah capaian dipastikan, F4-5b). */
  official: { amount: number; label: string } | null;
};

export type MyReportsScreen = { today: IsoDate; reportDays: number; cutPercent: number; reports: MyReport[]; canReport: boolean };

export async function myReportsScreen(actor: Actor | null): Promise<MyReportsScreen | null> {
  if (!actor || !hasAction(actor, 'promo.report')) return null;
  const me = actor;
  const today = todayWib();
  const [reportDays, cutPercent] = await Promise.all([settingOn<number>('promo.report_days', today), settingOn<number>('promo.late_cut_percent', today)]);
  const rows = await db.select({ r: promoSalesReports, d: promoReportDecisions }).from(promoSalesReports)
    .leftJoin(promoReportDecisions, eq(promoReportDecisions.reportId, promoSalesReports.id))
    .where(eq(promoSalesReports.employeeId, me.personId)).orderBy(desc(promoSalesReports.receiptOn), desc(promoSalesReports.id)).limit(200);
  const products = await loadProducts([...new Set(rows.map((x) => x.r.promoProductId))]);
  const byId = new Map(products.map((p) => [p.id, p]));
  const [pos, book] = await Promise.all([posProducts(products.map((p) => p.posProductId)), promoBookStatus(rows.map((x) => x.r.id))]);
  return {
    today, reportDays, cutPercent, canReport: mayReport(me),
    reports: rows.map(({ r, d }) => {
      const product = byId.get(r.promoProductId);
      const rate = product ? [...product.rates].filter((x) => x.fromPeriod <= r.periodStart).sort((a, b) => (a.fromPeriod === b.fromPeriod ? b.id - a.id : a.fromPeriod < b.fromPeriod ? 1 : -1))[0] : null;
      const pcs = d ? d.qtyApproved : r.qtyClaimed;
      return {
        id: r.id, receiptOn: r.receiptOn, receiptText: dayMonth(r.receiptOn), product: product ? pos.get(product.posProductId)?.name ?? product.name : '?',
        receiptNo: r.receiptNo, qtyClaimed: r.qtyClaimed, qtyApproved: d?.qtyApproved ?? null, status: r.status, statusLabel: STATUS_LABELS[r.status] ?? r.status,
        reason: d?.reason ?? null, late: r.late, flags: ((d?.flags as FlagCode[] | undefined) ?? []).map((f) => FLAG_LABELS[f] ?? f),
        estimateMet: rate && r.status !== 'REJECTED' && r.status !== 'CANCELLED' ? bonusFor(pcs, rate.rateMet, r.late, cutPercent) : 0,
        estimateUnmet: rate && r.status !== 'REJECTED' && r.status !== 'CANCELLED' ? bonusFor(pcs, rate.rateUnmet, r.late, cutPercent) : 0,
        official: book.has(r.id) ? { amount: book.get(r.id)!.amount, label: book.get(r.id)!.label } : null,
      };
    }),
  };
}

/** Foto struk laporan promo: pelapornya, atau pemeriksa / pengelola promo. */
export async function canOpenPromoPhoto(actor: Actor | null, fileId: string): Promise<boolean> {
  if (!actor) return false;
  const [row] = await db.select({ employeeId: promoSalesReports.employeeId, branchId: promoSalesReports.branchId }).from(promoSalesReports)
    .where(eq(promoSalesReports.photoFileId, fileId)).limit(1);
  if (!row) return false;
  return row.employeeId === actor.personId || can(actor, 'promo.review') || can(actor, 'promo.manage') || can(actor, 'promo.view', { branchId: row.branchId });
}
