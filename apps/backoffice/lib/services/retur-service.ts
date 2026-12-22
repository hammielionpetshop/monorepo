import { lockProductStocks } from './stock-lock'
import { alias } from 'drizzle-orm/pg-core';
import type { SQL } from 'drizzle-orm';
import { StockService } from './stock-service';
import { cancelGroomingOrdersForReturInTx, restoreGroomingOrdersAfterReturCancelInTx } from './grooming-order-service';
import { markHotelStaysReturnedInTx, restoreHotelStaysAfterReturCancelInTx } from './hotel-stay-service'
import { hitungPemotonganPiutang, hitungPengembalianPiutang } from '../retur-debt';
import { applyDepositToOpenDebtsInTx, lockDepositForTransactionInTx, reapplyDepositForDebtInTx, restoreDepositInTx, restoredDepositForReturn } from './customer-deposit-service';
import { netLineAmount, netRefundAmount } from '../line-net-value';
import {
  db,
  transactions,
  transactionItems,
  returns,
  returnItems,
  products,
  productStocks,
  customerDebts,
  customerDebtWriteOffs,
  auditLogs,
  voidRequests,
  branches,
  users,
  unitsOfMeasure,
  eq,
  and,
  or,
  ne,
  sql,
  like,
  ilike,
  gte,
  lte,
  desc,
  count,
  isNull,
  isNotNull,
  inArray,
} from '../db';
import Big from 'big.js';
import { canRequestRetur, type ReturRequestPayload } from '../retur-request-schema';
import type { Tx } from '../stock-adjustment';

export class ReturError extends Error {
  constructor(
    public readonly code:
      | 'INTER_BRANCH_SALE'
      | 'TRX_VOIDED'
      | 'TRX_NOT_FOUND'
      | 'FOREIGN_BRANCH'
      | 'TRX_NOT_RETURNABLE'
      | 'PARTIAL_PACKAGE'
      | 'PENDING_REQUEST',
    message: string,
  ) {
    super(message);
    this.name = 'ReturError';
  }
}

export const PESAN_RETUR_ANTAR_CABANG =
  'Transaksi ini adalah kiriman antar cabang (hasil konversi Internal PO), jadi tidak bisa diretur dari sini. ' +
  'Barangnya harus dikembalikan lewat transfer internal arah sebaliknya, supaya stok kedua cabang dan hutang antar cabangnya ikut terkoreksi.';

/** Dasar hitung uang kembali satu baris nota — bahan mesin nilai bersih baris. */
export type ReturLineBasis = {
  /** Qty baris di nota. */
  qty: number;
  /** Yang benar-benar dibayar untuk baris ini (sesudah diskon baris & bagian diskon nota). */
  netAmount: number;
  /** Qty yang sudah diretur oleh retur yang masih berlaku. */
  returnedQty: number;
  /** Uang yang sudah dikembalikan untuk baris ini oleh retur yang masih berlaku. */
  refundedAmount: number;
};

/**
 * Nilai bersih tiap baris nota + yang sudah diretur. Retur yang dibatalkan tidak dihitung.
 * Jumlah baris dihitung dari baris nota sendiri (bukan kepala nota): Penjualan Grosir menyimpan
 * kepala nota sebelum potongan baris, jadi memakainya akan memotong dua kali.
 */
export async function loadReturLineBasis(executor: Tx | typeof db, transactionId: number): Promise<Map<number, ReturLineBasis>> {
  const [header] = await executor
    .select({ payableAmount: transactions.payableAmount })
    .from(transactions)
    .where(eq(transactions.id, transactionId))
    .limit(1);
  const lines = await executor
    .select({ id: transactionItems.id, qty: transactionItems.qty, totalPrice: transactionItems.totalPrice })
    .from(transactionItems)
    .where(and(eq(transactionItems.transactionId, transactionId), eq(transactionItems.isRemoved, false)));
  const returned = await executor
    .select({
      transactionItemId: returnItems.transactionItemId,
      qty: sql<string>`COALESCE(SUM(${returnItems.qty}), 0)`,
      refund: sql<string>`COALESCE(SUM(${returnItems.refundAmount}), 0)`,
    })
    .from(returnItems)
    .innerJoin(returns, eq(returns.id, returnItems.returnId))
    .where(and(eq(returns.transactionId, transactionId), isNull(returns.cancelledAt)))
    .groupBy(returnItems.transactionItemId);

  const linesTotal = lines.reduce((sum, l) => sum + Number(l.totalPrice), 0);
  const payable = Number(header?.payableAmount ?? linesTotal);
  const returnedById = new Map(returned.map((r) => [r.transactionItemId, r]));
  return new Map(lines.map((l) => {
    const r = returnedById.get(l.id);
    return [l.id, {
      qty: Number(l.qty),
      netAmount: netLineAmount(Number(l.totalPrice), payable, linesTotal),
      returnedQty: Number(r?.qty ?? 0),
      refundedAmount: Number(r?.refund ?? 0),
    }];
  }));
}

export type TransactionWithReturInfo = {
  id: number;
  trxNumber: string;
  branchId: number;
  createdAt: Date;
  totalAmount: number;
  items: {
    transactionItemId: number;
    productId: number | null;
    productName: string;
    sku: string | null;
    uomId: number;
    qty: number;
    remainingQty: string;
    unitPrice: number;
    cogs: string;
    /** Yang benar-benar dibayar untuk baris ini — dasar uang kembali retur. */
    netAmount: number;
    /** Qty & uang yang sudah diretur (retur yang masih berlaku). */
    returnedQty: number;
    refundedAmount: number;
  }[];
  isFullyReturned: boolean;
  /** Transaksi hasil konversi Internal PO — tidak boleh diretur lewat layar ini. */
  isInterBranch: boolean;
  /** Sisa piutang pelanggan yang masih menempel di transaksi ini; 0 bila bukan penjualan kredit. */
  debtRemaining: number;
};

export type ReturnStatusFilter = '' | 'ACTIVE' | 'CANCELLED';

export type ReturnListFilters = {
  /** null = semua cabang (hanya untuk `branchScope === 'ALL'`) */
  branchId: number | null;
  q: string;
  status: ReturnStatusFilter;
  dateFrom: string;
  dateTo: string;
  page: number;
  limit: number;
};

export type ReturnListRow = {
  id: string;
  returnNumber: string;
  transactionId: number;
  trxNumber: string;
  branchId: number;
  branchName: string;
  processedByName: string;
  reason: string;
  totalRefundAmount: number;
  totalQty: number;
  itemCount: number;
  createdAt: string;
  cancelledAt: string | null;
  cancelledByName: string | null;
  cancelReason: string | null;
};

export type ReturnListResult = {
  data: ReturnListRow[];
  total: number;
  page: number;
  totalPages: number;
  summary: {
    activeCount: number;
    cancelledCount: number;
    activeRefundAmount: number;
  };
};

export type ReturnDetailItem = {
  id: string;
  productId: number;
  productName: string;
  sku: string | null;
  uomName: string;
  qty: number;
  unitPrice: number;
  cogs: number;
  refundAmount: number;
};

export type ReturnDetail = Omit<ReturnListRow, 'totalQty' | 'itemCount'> & {
  processedById: number;
  items: ReturnDetailItem[];
};

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function toIso(value: Date | string | null): string | null {
  if (value === null) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

export class ReturService {
  /**
   * Menghasilkan nomor retur unik dengan format RTN-YYYYMMDD-XXXX.
   * Counter XXXX dihitung berdasarkan jumlah retur pada hari tersebut.
   */
  static async generateReturnNumber() {
    const today = new Date();
    const dateStr = today.toISOString().slice(0, 10).replace(/-/g, '');
    const prefix = `RTN-${dateStr}-`;

    const [row] = await db
      .select({ count: sql<number>`count(*)` })
      .from(returns)
      .where(like(returns.returnNumber, `${prefix}%`));

    const nextId = (Number(row?.count || 0) + 1).toString().padStart(4, '0');
    return `${prefix}${nextId}`;
  }

  /**
   * Mengambil detail transaksi berdasarkan nomor transaksi.
   * Menghitung sisa kuantitas yang bisa diretur per item.
   *
   * `branchId` null = tanpa batas cabang (OWNER/GM dengan `branchScope === 'ALL'`),
   * supaya mereka bisa memproses retur cabang mana pun tanpa harus mengganti cabang
   * aktif lebih dulu. Selain itu selalu dipaksa ke cabang si pemanggil.
   */
  static async getTransactionByTrxNumber(trxNumber: string, branchId: number | null): Promise<TransactionWithReturInfo | null> {
    const trxRows = await db
      .select({
        id: transactions.id,
        trxNumber: transactions.trxNumber,
        branchId: transactions.branchId,
        createdAt: transactions.createdAt,
        totalAmount: transactions.payableAmount,
        sourceIbtId: transactions.sourceIbtId,
      })
      .from(transactions)
      .where(
        branchId === null
          ? eq(transactions.trxNumber, trxNumber)
          : and(
              eq(transactions.trxNumber, trxNumber),
              eq(transactions.branchId, branchId)
            )
      )
      .limit(1);

    if (trxRows.length === 0) return null;

    const trx = trxRows[0];

    // Sisa piutang transaksi ini, supaya layar retur bisa memberi tahu operator berapa yang
    // akan memotong hutang dan berapa yang benar-benar harus dikembalikan tunai.
    const [debtRow] = await db
      .select({
        // Bagian yang sudah diputihkan juga dipotong retur (bukan dikembalikan tunai), jadi ikut dijumlah.
        // Begitu juga bagian yang dibayar deposit (Tahap 4b): kembali ke saldo deposit, bukan uang tunai.
        remaining: sql<string>`COALESCE(SUM(${customerDebts.remainingAmount} + ${customerDebts.writtenOffAmount} + ${customerDebts.depositAppliedAmount}), 0)`,
      })
      .from(customerDebts)
      .where(and(eq(customerDebts.transactionId, trx.id), ne(customerDebts.status, 'VOIDED')));

    const itemRows = await db
      .select({
        transactionItemId: transactionItems.id,
        productId: transactionItems.productId,
        productName: products.name,
        sku: products.sku,
        uomId: transactionItems.uomId,
        qty: transactionItems.qty,
        unitPrice: transactionItems.unitPrice,
        cogs: transactionItems.cogs,
        returnedQty: sql<string>`COALESCE(SUM(CASE WHEN ${returns.cancelledAt} IS NULL AND ${returnItems.id} IS NOT NULL THEN ${returnItems.qty} ELSE 0 END), '0')`,
      })
      .from(transactionItems)
      .leftJoin(products, eq(products.id, transactionItems.productId))
      .leftJoin(returnItems, eq(returnItems.transactionItemId, transactionItems.id))
      .leftJoin(returns, eq(returns.id, returnItems.returnId))
      // Item yang dihapus lewat koreksi transaksi sudah dikembalikan stoknya — tidak bisa diretur lagi
      .where(and(eq(transactionItems.transactionId, trx.id), eq(transactionItems.isRemoved, false)))
      .groupBy(
        transactionItems.id,
        transactionItems.productId,
        products.name,
        products.sku,
        transactionItems.uomId,
        transactionItems.qty,
        transactionItems.unitPrice,
        transactionItems.cogs
      );

    const basis = await loadReturLineBasis(db, trx.id);

    const items = itemRows.map(row => {
      const lineBasis = basis.get(row.transactionItemId);
      const originalQty = new Big(row.qty);
      const returnedQty = new Big(row.returnedQty || '0');
      const remainingQty = originalQty.minus(returnedQty);

      return {
        transactionItemId: row.transactionItemId,
        productId: row.productId,
        productName: row.productName || 'Produk Tidak Ditemukan',
        sku: row.sku,
        uomId: row.uomId,
        qty: row.qty,
        remainingQty: remainingQty.lt(0) ? '0' : remainingQty.toString(),
        unitPrice: row.unitPrice,
        cogs: String(row.cogs ?? 0),
        netAmount: lineBasis?.netAmount ?? 0,
        returnedQty: lineBasis?.returnedQty ?? 0,
        refundedAmount: lineBasis?.refundedAmount ?? 0,
      };
    });

    const isFullyReturned = items.length > 0 && items.every(item => new Big(item.remainingQty).lte(0));

    return {
      id: trx.id,
      trxNumber: trx.trxNumber,
      branchId: trx.branchId,
      createdAt: trx.createdAt,
      totalAmount: trx.totalAmount,
      items,
      isFullyReturned,
      isInterBranch: trx.sourceIbtId !== null,
      debtRemaining: Number(debtRow?.remaining ?? 0),
    };
  }

  /**
   * Menyusun kondisi WHERE bersama untuk daftar & ringkasan retur, supaya keduanya
   * tidak pernah menghitung dari himpunan yang berbeda.
   */
  private static buildListConditions(filters: Omit<ReturnListFilters, 'page' | 'limit'>): SQL[] {
    const conditions: SQL[] = [];

    if (filters.branchId !== null) conditions.push(eq(returns.branchId, filters.branchId));
    if (filters.status === 'ACTIVE') conditions.push(isNull(returns.cancelledAt));
    if (filters.status === 'CANCELLED') conditions.push(isNotNull(returns.cancelledAt));

    if (filters.q) {
      const term = `%${filters.q}%`;
      const match = or(ilike(returns.returnNumber, term), ilike(transactions.trxNumber, term));
      if (match) conditions.push(match);
    }

    if (ISO_DATE_RE.test(filters.dateFrom)) {
      conditions.push(gte(returns.createdAt, new Date(`${filters.dateFrom}T00:00:00.000+07:00`)));
    }
    if (ISO_DATE_RE.test(filters.dateTo)) {
      conditions.push(lte(returns.createdAt, new Date(`${filters.dateTo}T23:59:59.999+07:00`)));
    }

    return conditions;
  }

  /**
   * Riwayat retur dengan filter, paginasi, dan ringkasan.
   * Ringkasan dihitung atas seluruh hasil filter — bukan hanya halaman yang tampil.
   */
  static async listReturns(filters: ReturnListFilters): Promise<ReturnListResult> {
    const { page, limit, ...rest } = filters;
    const conditions = this.buildListConditions(rest);
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const cancelledBy = alias(users, 'return_cancelled_by');

    const [totalRow, summaryRow, rows] = await Promise.all([
      db
        .select({ total: count() })
        .from(returns)
        .innerJoin(transactions, eq(transactions.id, returns.transactionId))
        .where(whereClause),
      db
        .select({
          activeCount: sql<string>`COUNT(*) FILTER (WHERE ${returns.cancelledAt} IS NULL)`,
          cancelledCount: sql<string>`COUNT(*) FILTER (WHERE ${returns.cancelledAt} IS NOT NULL)`,
          activeRefundAmount: sql<string>`COALESCE(SUM(${returns.totalRefundAmount}) FILTER (WHERE ${returns.cancelledAt} IS NULL), 0)`,
        })
        .from(returns)
        .innerJoin(transactions, eq(transactions.id, returns.transactionId))
        .where(whereClause),
      db
        .select({
          id: returns.id,
          returnNumber: returns.returnNumber,
          transactionId: returns.transactionId,
          trxNumber: transactions.trxNumber,
          branchId: returns.branchId,
          branchName: branches.name,
          processedByName: users.name,
          reason: returns.reason,
          totalRefundAmount: returns.totalRefundAmount,
          createdAt: returns.createdAt,
          cancelledAt: returns.cancelledAt,
          cancelledByName: cancelledBy.name,
          cancelReason: returns.cancelReason,
        })
        .from(returns)
        .innerJoin(transactions, eq(transactions.id, returns.transactionId))
        .leftJoin(branches, eq(branches.id, returns.branchId))
        .leftJoin(users, eq(users.id, returns.processedById))
        .leftJoin(cancelledBy, eq(cancelledBy.id, returns.cancelledById))
        .where(whereClause)
        .orderBy(desc(returns.createdAt))
        .limit(limit)
        .offset((page - 1) * limit),
    ]);

    const total = Number(totalRow[0]?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / limit));

    const summary = {
      activeCount: Number(summaryRow[0]?.activeCount ?? 0),
      cancelledCount: Number(summaryRow[0]?.cancelledCount ?? 0),
      activeRefundAmount: Number(summaryRow[0]?.activeRefundAmount ?? 0),
    };

    if (rows.length === 0) {
      return { data: [], total, page, totalPages, summary };
    }

    // Agregat item ditarik terpisah, bukan lewat join: menggabungkannya ke query di atas
    // akan menggandakan baris header dan merusak `totalRefundAmount`.
    const aggRows = await db
      .select({
        returnId: returnItems.returnId,
        itemCount: count(),
        totalQty: sql<string>`COALESCE(SUM(${returnItems.qty}), 0)`,
      })
      .from(returnItems)
      .where(inArray(returnItems.returnId, rows.map((r) => r.id)))
      .groupBy(returnItems.returnId);

    const aggMap = new Map(aggRows.map((a) => [a.returnId, a]));

    const data: ReturnListRow[] = rows.map((r) => {
      const agg = aggMap.get(r.id);
      return {
        id: r.id,
        returnNumber: r.returnNumber,
        transactionId: r.transactionId,
        trxNumber: r.trxNumber,
        branchId: r.branchId,
        branchName: r.branchName ?? '-',
        processedByName: r.processedByName ?? '-',
        reason: r.reason,
        totalRefundAmount: r.totalRefundAmount,
        totalQty: Number(agg?.totalQty ?? 0),
        itemCount: Number(agg?.itemCount ?? 0),
        createdAt: toIso(r.createdAt) ?? '',
        cancelledAt: toIso(r.cancelledAt),
        cancelledByName: r.cancelledByName ?? null,
        cancelReason: r.cancelReason,
      };
    });

    return { data, total, page, totalPages, summary };
  }

  /**
   * Detail satu retur beserta itemnya. `branchId` null = boleh lintas cabang.
   */
  static async getReturnDetail(returnId: string, branchId: number | null): Promise<ReturnDetail | null> {
    const cancelledBy = alias(users, 'return_detail_cancelled_by');

    const conditions: SQL[] = [eq(returns.id, returnId)];
    if (branchId !== null) conditions.push(eq(returns.branchId, branchId));

    const [header] = await db
      .select({
        id: returns.id,
        returnNumber: returns.returnNumber,
        transactionId: returns.transactionId,
        trxNumber: transactions.trxNumber,
        branchId: returns.branchId,
        branchName: branches.name,
        processedById: returns.processedById,
        processedByName: users.name,
        reason: returns.reason,
        totalRefundAmount: returns.totalRefundAmount,
        createdAt: returns.createdAt,
        cancelledAt: returns.cancelledAt,
        cancelledByName: cancelledBy.name,
        cancelReason: returns.cancelReason,
      })
      .from(returns)
      .innerJoin(transactions, eq(transactions.id, returns.transactionId))
      .leftJoin(branches, eq(branches.id, returns.branchId))
      .leftJoin(users, eq(users.id, returns.processedById))
      .leftJoin(cancelledBy, eq(cancelledBy.id, returns.cancelledById))
      .where(and(...conditions))
      .limit(1);

    if (!header) return null;

    const itemRows = await db
      .select({
        id: returnItems.id,
        productId: returnItems.productId,
        productName: products.name,
        sku: products.sku,
        uomName: unitsOfMeasure.name,
        qty: returnItems.qty,
        unitPrice: returnItems.unitPrice,
        cogs: returnItems.cogs,
        refundAmount: returnItems.refundAmount,
      })
      .from(returnItems)
      .leftJoin(products, eq(products.id, returnItems.productId))
      .leftJoin(unitsOfMeasure, eq(unitsOfMeasure.id, returnItems.uomId))
      .where(eq(returnItems.returnId, returnId))
      .orderBy(products.name);

    return {
      id: header.id,
      returnNumber: header.returnNumber,
      transactionId: header.transactionId,
      trxNumber: header.trxNumber,
      branchId: header.branchId,
      branchName: header.branchName ?? '-',
      processedById: header.processedById,
      processedByName: header.processedByName ?? '-',
      reason: header.reason,
      totalRefundAmount: header.totalRefundAmount,
      createdAt: toIso(header.createdAt) ?? '',
      cancelledAt: toIso(header.cancelledAt),
      cancelledByName: header.cancelledByName ?? null,
      cancelReason: header.cancelReason,
      items: itemRows.map((i) => ({
        id: i.id,
        productId: i.productId,
        productName: i.productName ?? 'Produk Tidak Ditemukan',
        sku: i.sku,
        uomName: i.uomName ?? '-',
        qty: i.qty,
        unitPrice: i.unitPrice,
        cogs: i.cogs,
        refundAmount: i.refundAmount,
      })),
    };
  }

  /**
   * Memproses retur dalam satu transaksi database.
   * Mencakup validasi, pencatatan retur, pembalikan stok (FIFO), dan audit log.
   */
  static async processRetur(payload: {
    transactionId: number;
    /** Cabang aktif operator — hanya untuk cek wewenang, bukan tujuan pembalikan stok. */
    actorBranchId: number;
    /** `branchScope === 'ALL'` (OWNER/GM): boleh meretur transaksi cabang mana pun. */
    isPrivileged: boolean;
    processedById: number;
    reason: string;
    items: { transactionItemId: number; qty: string }[];
    /** Validasi saja (wewenang, status, sisa qty) lalu berhenti sebelum menulis apa pun. */
    dryRun?: boolean;
  }) {
    return await db.transaction(async (tx) => {
      // 0. Kiriman antar cabang tidak boleh diretur dari sini. Hutangnya hidup di
      // `inter_branch_payables` yang berkunci `transfer_id`, bukan di transaksi ini, dan
      // barangnya sudah masuk stok cabang penerima saat IBT diterima. Retur di sini hanya
      // akan menambah stok cabang penjual tanpa mengurangi cabang penerima — satu barang
      // fisik tercatat di dua tempat, sementara hutang antar cabangnya tetap utuh.
      const [trxHeader] = await tx
        .select({ branchId: transactions.branchId, sourceIbtId: transactions.sourceIbtId, status: transactions.status })
        .from(transactions)
        .where(eq(transactions.id, payload.transactionId))
        .for('update').limit(1);

      if (!trxHeader) {
        throw new ReturError('TRX_NOT_FOUND', 'Transaksi tidak ditemukan.');
      }
      // Operator non-privileged hanya boleh meretur transaksi cabangnya sendiri; OWNER/GM
      // bebas lintas cabang (lihat getTransactionByTrxNumber).
      if (!payload.isPrivileged && trxHeader.branchId !== payload.actorBranchId) {
        throw new ReturError(
          'FOREIGN_BRANCH',
          'Transaksi ini milik cabang lain — retur hanya bisa diproses dari cabang tersebut atau oleh OWNER/GM.',
        );
      }
      if (trxHeader.sourceIbtId != null) {
        throw new ReturError('INTER_BRANCH_SALE', PESAN_RETUR_ANTAR_CABANG);
      }
      if (trxHeader.status === 'VOIDED') {
        throw new ReturError('TRX_VOIDED', 'Transaksi sudah dibatalkan (void), tidak ada yang bisa diretur.');
      }

      // Stok, baris `returns`, dan audit selalu mengikuti cabang transaksi aslinya —
      // bukan cabang aktif operator. Kalau OWNER meretur nota Toko Depan sambil aktif di
      // Gudang, stoknya harus kembali ke Toko Depan.
      return await ReturService.applyReturInTx(tx, {
        transactionId: payload.transactionId,
        branchId: trxHeader.branchId,
        processedById: payload.processedById,
        reason: payload.reason,
        items: payload.items,
        dryRun: payload.dryRun,
      });
    });
  }

  /**
   * Pastikan paket promo diretur UTUH (P4e). `payloadItems` = baris + qty yang diminta diretur;
   * `basis` memberi qty asli & qty yang sudah diretur tiap baris. Melempar PARTIAL_PACKAGE bila ada
   * paket (baris segrup `promo_package_no`) yang hanya diretur sebagian — baris paketnya tidak
   * lengkap atau qty yang diminta kurang dari sisa yang bisa dikembalikan. Nota tanpa paket promo
   * (mis. kiriman antar cabang) tidak punya `promo_package_no` → fungsi ini langsung lewat.
   */
  private static async assertWholePackageRetur(
    tx: Tx,
    transactionId: number,
    payloadItems: { transactionItemId: number; qty: string }[],
    basis: Map<number, ReturLineBasis>,
  ) {
    const members = await tx
      .select({ id: transactionItems.id, packageNo: transactionItems.promoPackageNo, qty: transactionItems.qty })
      .from(transactionItems)
      .where(and(
        eq(transactionItems.transactionId, transactionId),
        eq(transactionItems.isRemoved, false),
        isNotNull(transactionItems.promoPackageNo),
      ));
    if (members.length === 0) return;

    const groups = new Map<number, { id: number; qty: number }[]>();
    for (const m of members) {
      const list = groups.get(m.packageNo!) ?? [];
      list.push({ id: m.id, qty: Number(m.qty) });
      groups.set(m.packageNo!, list);
    }

    const requested = new Map<number, number>();
    for (const it of payloadItems) requested.set(it.transactionItemId, Number(it.qty));

    for (const [, list] of groups) {
      const touched = list.some((l) => requested.has(l.id));
      if (!touched) continue;
      // Paket tersentuh → tiap barisnya wajib diretur sampai SISA penuhnya (semua baris lengkap).
      for (const line of list) {
        const alreadyReturned = basis.get(line.id)?.returnedQty ?? 0;
        const remaining = line.qty - alreadyReturned;
        const asked = requested.get(line.id) ?? 0;
        if (asked !== remaining) {
          throw new ReturError(
            'PARTIAL_PACKAGE',
            'Barang ini bagian dari paket promo (beli X gratis Y / bundling) — paket promo harus diretur utuh: ' +
            'semua barang syarat berikut hadiah gratisnya sekaligus, tidak bisa sebagian.',
          );
        }
      }
    }
  }

  /**
   * Langkah tulis retur (validasi sisa qty, piutang, baris `returns`, stok balik, audit) di dalam
   * transaksi DB milik pemanggil. Tanpa cek wewenang/status — itu tugas pemanggil: `processRetur`
   * untuk retur biasa, penerimaan IBT untuk selisih kirim nota Bulk Sale antar cabang.
   */
  static async applyReturInTx(tx: Tx, payload: {
    transactionId: number;
    /** Cabang transaksi asli — tujuan stok balik dan pemilik baris `returns`. */
    branchId: number;
    processedById: number;
    reason: string;
    items: { transactionItemId: number; qty: string }[];
    dryRun?: boolean;
  }) {
    const branchId = payload.branchId;
    const itemIds = payload.items.map(i => i.transactionItemId);

    const identities = await tx.select({ productId: transactionItems.productId }).from(transactionItems)
      .where(eq(transactionItems.transactionId, payload.transactionId))
    await lockProductStocks(tx, branchId, identities.map(i => i.productId).filter((id): id is number => id !== null))

    // Fetch transaction item details
    const txItems = await tx
      .select({
        id: transactionItems.id,
        productId: transactionItems.productId,
        uomId: transactionItems.uomId,
        unitPrice: transactionItems.unitPrice,
        cogs: transactionItems.cogs,
        qty: transactionItems.qty,
        isService: transactionItems.isService,
      })
      .from(transactionItems)
      // isRemoved difilter di sini juga, bukan hanya di daftar: item bisa saja dihapus
      // lewat koreksi transaksi setelah layar retur terbuka
      .where(and(inArray(transactionItems.id, itemIds), eq(transactionItems.isRemoved, false)));

    // Map payload items with their details
    const itemsWithDetails = payload.items.map(pItem => {
      const detail = txItems.find(ti => ti.id === pItem.transactionItemId);
      if (!detail) throw new Error(`Item transaksi ${pItem.transactionItemId} tidak ditemukan`);
      if (detail.productId === null) throw new Error(`Produk untuk item ${pItem.transactionItemId} sudah dihapus, tidak dapat diretur`);
      return { ...pItem, ...detail, productId: detail.productId, returnQty: pItem.qty };
    });

    // 1. Lock affected product stocks to prevent race conditions
    const productIds = Array.from(new Set(itemsWithDetails.map(i => i.productId)));
    if (productIds.length > 0) {
      await tx
        .select({ id: productStocks.id })
        .from(productStocks)
        .where(
          and(
            inArray(productStocks.productId, productIds),
            eq(productStocks.branchId, branchId)
          )
        )
        .for('update');
    }

    // 2. Revalidate remainingQty per item + hitung uang kembali.
    //
    // Uang kembali = bagian dari yang BENAR-BENAR DIBAYAR untuk baris itu (mesin nilai bersih
    // baris), bukan qty × harga: baris yang didiskon / gratis / kena diskon total nota tidak
    // boleh mengembalikan lebih dari yang dibayar pelanggan. Retur yang sudah dibatalkan tidak
    // dihitung sebagai "sudah diretur" (sama dengan yang ditampilkan layar retur).
    const basis = await loadReturLineBasis(tx, payload.transactionId);

    // Paket promo (beli X gratis Y / bundling, P4e) harus diretur UTUH: bila nota mengembalikan
    // salah satu baris sebuah paket, semua baris paket itu — barang syarat berikut hadiah
    // gratisnya — harus ikut diretur penuh. Tanpa aturan ini pelanggan bisa meretur barang yang
    // dibeli sambil menahan hadiah gratisnya (atau sebaliknya), atau meretur sebagian saja.
    // Baris segrup ditandai `promo_package_no` saat nota disimpan (satu nomor per paket).
    await ReturService.assertWholePackageRetur(tx, payload.transactionId, payload.items, basis);

    const refundByItem = new Map<number, number>();
    let totalRefundAmount = new Big(0);
    for (const item of itemsWithDetails) {
      const lineBasis = basis.get(item.transactionItemId);
      const alreadyReturned = new Big(lineBasis?.returnedQty ?? 0);
      const originalQty = new Big(item.qty);
      const remainingQty = originalQty.minus(alreadyReturned);

      if (new Big(item.returnQty).gt(remainingQty)) {
        throw new Error(`Kuantitas retur melebihi sisa item yang dapat dikembalikan`);
      }

      const refund = netRefundAmount({
        netAmount: lineBasis?.netAmount ?? 0,
        qty: item.qty,
        returnQty: Number(item.returnQty),
        returnedQtyBefore: lineBasis?.returnedQty ?? 0,
        refundedBefore: lineBasis?.refundedAmount ?? 0,
      });
      refundByItem.set(item.transactionItemId, (refundByItem.get(item.transactionItemId) ?? 0) + refund);
      totalRefundAmount = totalRefundAmount.plus(refund);
    }

    if (payload.dryRun) {
      return {
        returnNumber: '',
        totalRefundAmount: Math.round(totalRefundAmount.toNumber()),
        debtReductionAmount: 0,
        cashRefundAmount: 0,
      };
    }

    // 3. Generate return number with retry logic for race conditions
    let returnNumber = '';
    let attempts = 0;
    while (attempts < 3) {
      const today = new Date();
      const dateStr = today.toISOString().slice(0, 10).replace(/-/g, '');
      const prefix = `RTN-${dateStr}-`;
      const [countRow] = await tx
        .select({ count: sql<number>`count(*)` })
        .from(returns)
        .where(like(returns.returnNumber, `${prefix}%`));
      
      const nextId = (Number(countRow?.count || 0) + 1 + attempts).toString().padStart(4, '0');
      returnNumber = `${prefix}${nextId}`;
      
      // Check if exists (additional safety)
      const [exists] = await tx
        .select({ id: returns.id })
        .from(returns)
        .where(eq(returns.returnNumber, returnNumber))
        .limit(1);
      
      if (!exists) break;
      attempts++;
    }

    const refundBulat = Math.round(totalRefundAmount.toNumber());

    // 4. Potong piutang pelanggan yang terbit dari transaksi ini.
    //
    // Barisnya dikunci lebih dulu, alasannya sama dengan void-service: pencatatan pelunasan
    // hutang membaca lalu menulis `paid_amount`/`remaining_amount` baris yang sama, jadi tanpa
    // kunci, retur dan pelunasan yang berbarengan bisa saling menimpa.
    await lockDepositForTransactionInTx(tx, payload.transactionId);
    const debtRows = await tx
      .select({
        id: customerDebts.id,
        totalAmount: customerDebts.totalAmount,
        paidAmount: customerDebts.paidAmount,
        remainingAmount: customerDebts.remainingAmount,
        writtenOffAmount: customerDebts.writtenOffAmount,
        depositAppliedAmount: customerDebts.depositAppliedAmount,
        customerId: customerDebts.customerId,
        branchId: customerDebts.branchId,
      })
      .from(customerDebts)
      .where(and(eq(customerDebts.transactionId, payload.transactionId), ne(customerDebts.status, 'VOIDED')))
      .for('update');

    const { potongan, totalPotongan } = hitungPemotonganPiutang(debtRows, refundBulat);

    for (const p of potongan) {
      await tx
        .update(customerDebts)
        .set({
          totalAmount: p.totalAmountBaru,
          remainingAmount: p.remainingAmountBaru,
          writtenOffAmount: p.writtenOffAmountBaru,
          depositAppliedAmount: p.depositAppliedAmountBaru,
          status: p.statusBaru,
        })
        .where(eq(customerDebts.id, p.debtId));
    }

    // 5. Insert into returns header
    const [newReturn] = await tx.insert(returns).values({
      returnNumber,
      transactionId: payload.transactionId,
      branchId,
      processedById: payload.processedById,
      reason: payload.reason,
      totalRefundAmount: refundBulat,
      debtReductionAmount: totalPotongan,
    }).returning();

    // Potongan dari bagian yang sudah diputihkan dicatat di buku pemutihan (angka negatif):
    // beban "Piutang diputihkan" di Laba Rugi berkurang sebesar itu.
    for (const p of potongan) {
      if (p.writtenOffCut <= 0) continue;
      const debt = debtRows.find((d) => d.id === p.debtId)!;
      await tx.insert(customerDebtWriteOffs).values({
        debtId: p.debtId,
        customerId: debt.customerId,
        branchId: debt.branchId,
        kind: 'RETURN',
        amount: -p.writtenOffCut,
        reason: `Retur ${returnNumber}`,
        returnId: newReturn.id,
        createdBy: payload.processedById,
      });
    }

    // Deposit Pelanggan 4b: bagian nota yang dulu dibayar deposit kembali ke saldo deposit (bukan tunai),
    // lalu saldo itu langsung membayar nota terbuka lain pelanggan di cabang itu.
    for (const p of potongan) {
      if (p.depositCut <= 0) continue;
      const debt = debtRows.find((d) => d.id === p.debtId)!;
      if (debt.branchId == null) continue;
      await restoreDepositInTx(tx, {
        debtId: p.debtId,
        customerId: debt.customerId,
        branchId: debt.branchId,
        amount: p.depositCut,
        userId: payload.processedById,
        note: `Kembali dari retur ${returnNumber}`,
        returnId: newReturn.id,
      });
      await applyDepositToOpenDebtsInTx(tx, { customerId: debt.customerId, branchId: debt.branchId, userId: payload.processedById });
    }

    // 6. Process each item for stock reversal
    for (const item of itemsWithDetails) {
      const returnQty = new Big(item.returnQty);

      // `item.cogs` adalah total HPP untuk qty ASLI baris ini (bisa lebih besar dari
      // `returnQty` kalau retur parsial), jadi harus dibagi qty asli dulu untuk dapat
      // cost per unit — sama seperti pola di void-service.ts dan transaction-edit-service.ts.
      const costPerUom = item.qty > 0
        ? new Big(item.cogs ?? 0).div(item.qty).toString()
        : '0';

      // Insert into return_items. `cogs` = HPP PORSI yang diretur (dulu tersimpan HPP seluruh
      // baris transaksi; laporan menghitung porsinya sendiri dari transaksi asli, jadi data
      // lama tetap terbaca benar).
      await tx.insert(returnItems).values({
        returnId: newReturn.id,
        transactionItemId: item.transactionItemId,
        productId: item.productId,
        uomId: item.uomId,
        qty: Math.round(new Big(item.returnQty).toNumber()),
        unitPrice: Math.round(new Big(item.unitPrice).toNumber()),
        cogs: Math.round(new Big(costPerUom).times(returnQty).toNumber()),
        refundAmount: refundByItem.get(item.transactionItemId) ?? 0,
      });

      // 7. Stock Reversal Logic — via StockService sebagai single entry point
      // Tambahkan kembali sebagai batch FIFO baru dengan COGS asli dari transaksi.
      // Baris jasa tidak pernah memotong stok → hanya uangnya yang dikembalikan.
      if (item.isService) continue;

      await StockService.addStock(
        tx,
        branchId,
        item.productId,
        item.uomId,
        item.returnQty,
        costPerUom,
        undefined,
        undefined,
        // Nota lama produk yang kini bertanda jasa dulu memotong stok → tetap dikembalikan.
        // Barang retur melunasi utang stok dulu — milik nota ini sendiri lebih dulu (satu aturan
        // pelunasan, keputusan owner 2026-12-03), sisanya baru jadi batch.
        {
          allowServiceProduct: true,
          settleShortfalls: true,
          settleShortfallsReferenceType: 'CUSTOMER_RETURN',
          // returns.id berupa UUID — referensi pelunasan memakai id nota yang diretur.
          settleShortfallsReferenceId: payload.transactionId,
          settleShortfallsPreferTransactionId: payload.transactionId,
        },
      );
    }

    // Baris jasa grooming yang diretur: uangnya kembali, grooming-nya batal (bonus groomer gugur).
    await cancelGroomingOrdersForReturInTx(
      tx,
      itemsWithDetails.filter((i) => i.isService).map((i) => i.transactionItemId),
      returnNumber,
    );
    await markHotelStaysReturnedInTx(tx, itemsWithDetails.filter((i) => i.isService).map((i) => i.transactionItemId));

    // 8. Record Audit Trail
    await tx.insert(auditLogs).values({
      branchId,
      userId: payload.processedById,
      action: 'RETURN_PROCESSED',
      tableName: 'returns',
      recordId: newReturn.id,
      newData: JSON.stringify({
        returnNumber,
        transactionId: payload.transactionId,
        totalRefundAmount: totalRefundAmount.toString(),
        debtReductionAmount: totalPotongan,
        cashRefundAmount: refundBulat - totalPotongan,
        items: payload.items
      }),
    });

    return {
      returnNumber,
      totalRefundAmount: refundBulat,
      debtReductionAmount: totalPotongan,
      // Yang benar-benar harus dikembalikan sebagai uang ke pelanggan. Untuk penjualan
      // kredit yang belum dibayar, angka ini 0 — tidak ada uang yang perlu berpindah.
      cashRefundAmount: refundBulat - totalPotongan,
    };
  }

  /**
   * Ajukan retur ke antrean persetujuan OWNER/GM (`void_requests.kind = 'RETUR'`), seperti void.
   * Stok, piutang, dan laporan baru berubah saat disetujui — lewat `processRetur` yang
   * memvalidasi ulang semuanya. Di sini isiannya diuji kering dulu supaya kesalahan qty /
   * wewenang langsung terlihat oleh pengaju, bukan baru oleh penyetuju.
   */
  static async requestRetur(payload: {
    transactionId: number;
    actorBranchId: number;
    isPrivileged: boolean;
    requestById: number;
    reason: string;
    items: { transactionItemId: number; qty: string }[];
  }) {
    const preview = await this.processRetur({
      transactionId: payload.transactionId,
      actorBranchId: payload.actorBranchId,
      isPrivileged: payload.isPrivileged,
      processedById: payload.requestById,
      reason: payload.reason,
      items: payload.items,
      dryRun: true,
    });

    const itemRows = await db
      .select({
        id: transactionItems.id,
        productName: products.name,
        uomCode: unitsOfMeasure.code,
        unitPrice: transactionItems.unitPrice,
      })
      .from(transactionItems)
      .leftJoin(products, eq(transactionItems.productId, products.id))
      .leftJoin(unitsOfMeasure, eq(transactionItems.uomId, unitsOfMeasure.id))
      .where(inArray(transactionItems.id, payload.items.map(i => i.transactionItemId)));

    const requestPayload: ReturRequestPayload = {
      items: payload.items,
      estimatedRefund: preview.totalRefundAmount,
      display: payload.items.map(item => {
        const row = itemRows.find(r => r.id === item.transactionItemId);
        return {
          transactionItemId: item.transactionItemId,
          productName: row?.productName ?? `Item #${item.transactionItemId}`,
          uomCode: row?.uomCode ?? '',
          qty: item.qty,
          unitPrice: Number(row?.unitPrice ?? 0),
        };
      }),
    };

    return await db.transaction(async (tx) => {
      const [trx] = await tx
        .select({ id: transactions.id, status: transactions.status, branchId: transactions.branchId })
        .from(transactions)
        .where(eq(transactions.id, payload.transactionId))
        .for('update')
        .limit(1);
      if (!trx) throw new ReturError('TRX_NOT_FOUND', 'Transaksi tidak ditemukan.');
      if (!canRequestRetur(trx.status)) {
        throw new ReturError(
          'TRX_NOT_RETURNABLE',
          trx.status === 'PENDING_VOID'
            ? 'Transaksi ini sedang menunggu persetujuan void, jadi tidak bisa diajukan retur.'
            : 'Transaksi sudah dibatalkan (void), tidak ada yang bisa diretur.',
        );
      }

      const [pending] = await tx
        .select({ id: voidRequests.id, kind: voidRequests.kind })
        .from(voidRequests)
        .where(and(eq(voidRequests.transactionId, trx.id), eq(voidRequests.status, 'PENDING')))
        .limit(1);
      if (pending) {
        throw new ReturError(
          'PENDING_REQUEST',
          `Masih ada pengajuan ${pending.kind.toLowerCase()} untuk transaksi ini yang menunggu persetujuan. Tunggu sampai diproses.`,
        );
      }

      const [created] = await tx
        .insert(voidRequests)
        .values({
          transactionId: trx.id,
          requestById: payload.requestById,
          reason: payload.reason,
          kind: 'RETUR',
          payload: requestPayload,
          status: 'PENDING',
        })
        .returning({ id: voidRequests.id });

      await tx.insert(auditLogs).values({
        branchId: trx.branchId,
        userId: payload.requestById,
        action: 'RETUR_REQUESTED',
        tableName: 'void_requests',
        recordId: String(created.id),
        newData: JSON.stringify({ transactionId: trx.id, ...requestPayload }),
      });

      return { requestId: created.id, status: 'PENDING' as const, estimatedRefund: preview.totalRefundAmount };
    });
  }

  static async cancelReturn(payload: {
    returnId: string;
    branchId: number;
    cancelledById: number;
    cancelReason: string;
  }) {
    return await db.transaction((tx) => ReturService.cancelReturnInTx(tx, payload));
  }

  /**
   * Langkah pembatalan retur di dalam transaksi DB milik pemanggil — dipakai `cancelReturn` dan
   * pembatalan Retur Internal (RI5) yang ikut membatalkan retur nota Bulk Sale-nya.
   */
  static async cancelReturnInTx(tx: Tx, payload: {
    returnId: string;
    branchId: number;
    cancelledById: number;
    cancelReason: string;
  }) {
    // Fetch return + validasi kepemilikan branch
    const [ret] = await tx
      .select({
        id: returns.id,
        returnNumber: returns.returnNumber,
        branchId: returns.branchId,
        transactionId: returns.transactionId,
        cancelledAt: returns.cancelledAt,
        debtReductionAmount: returns.debtReductionAmount,
      })
      .from(returns)
      .where(and(eq(returns.id, payload.returnId), eq(returns.branchId, payload.branchId)))
      .limit(1);

    if (!ret) throw new Error('Retur tidak ditemukan');
    if (ret.cancelledAt) throw new Error('Retur sudah dibatalkan sebelumnya');

    // Fetch return items untuk reversal stok
    const items = await tx
      .select({
        productId: returnItems.productId,
        uomId: returnItems.uomId,
        qty: returnItems.qty,
        cogs: returnItems.cogs,
        isService: transactionItems.isService,
        transactionItemId: returnItems.transactionItemId,
      })
      .from(returnItems)
      .innerJoin(transactionItems, eq(transactionItems.id, returnItems.transactionItemId))
      .where(eq(returnItems.returnId, payload.returnId));

    if (items.length === 0) throw new Error('Item retur tidak ditemukan');

    // Pessimistic lock
    const productIds = Array.from(new Set(items.map((i) => i.productId)));
    await lockProductStocks(tx, payload.branchId, productIds);
    await tx
      .select({ id: productStocks.id })
      .from(productStocks)
      .where(and(inArray(productStocks.productId, productIds), eq(productStocks.branchId, payload.branchId)))
      .for('update');

    // Deduct stok kembali (balik penambahan dari retur)
    for (const item of items) {
      // Retur baris jasa tidak menambah stok, jadi pembatalannya juga tidak memotong apa pun.
      if (item.isService) continue;
      await StockService.deductStock(tx, payload.branchId, item.productId, item.uomId, item.qty, false, { allowServiceProduct: true });
    }

    // Retur baris jasa dibatalkan → grooming yang batal karena retur ini pulih.
    await restoreGroomingOrdersAfterReturCancelInTx(tx, items.filter((i) => i.isService).map((i) => i.transactionItemId));
    await restoreHotelStaysAfterReturCancelInTx(tx, items.filter((i) => i.isService).map((i) => i.transactionItemId));

    // Kembalikan piutang yang dulu dipotong retur ini — persis sebesar yang tercatat,
    // bukan dihitung ulang dari keadaan sekarang.
    //
    // Kecuali transaksinya sudah di-void: void sudah menandai hutangnya VOIDED dan
    // mengosongkan sisanya, jadi menambahkannya kembali di sini akan menghidupkan lagi
    // tagihan atas transaksi yang secara resmi tidak pernah terjadi.
    let debtRestored = 0;
    if (ret.debtReductionAmount > 0) {
      const [trxHeader] = await tx
        .select({ status: transactions.status })
        .from(transactions)
        .where(eq(transactions.id, ret.transactionId))
        .limit(1);

      if (trxHeader?.status !== 'VOIDED') {
        await lockDepositForTransactionInTx(tx, ret.transactionId);
        const [debt] = await tx
          .select({
            id: customerDebts.id,
            totalAmount: customerDebts.totalAmount,
            paidAmount: customerDebts.paidAmount,
            remainingAmount: customerDebts.remainingAmount,
            writtenOffAmount: customerDebts.writtenOffAmount,
            depositAppliedAmount: customerDebts.depositAppliedAmount,
            customerId: customerDebts.customerId,
            branchId: customerDebts.branchId,
          })
          .from(customerDebts)
          .where(eq(customerDebts.transactionId, ret.transactionId))
          // Satu transaksi = satu baris hutang; asumsi yang sama dipakai
          // transaction-edit-service saat menyesuaikan nilai hutang.
          .limit(1)
          .for('update');

        if (debt) {
          // Bagian yang dulu memotong jumlah diputihkan kembali ke sana (bukan jadi tagihan lagi);
          // catatan negatifnya di buku pemutihan ikut dibatalkan.
          const cutRows = await tx
            .select({ id: customerDebtWriteOffs.id, amount: customerDebtWriteOffs.amount })
            .from(customerDebtWriteOffs)
            .where(and(eq(customerDebtWriteOffs.returnId, payload.returnId), isNull(customerDebtWriteOffs.voidedAt)));
          const writtenOffPart = cutRows.reduce((n, r) => n - r.amount, 0);
          // Bagian yang dulu kembali ke deposit ditarik lagi dari saldo sebatas saldo yang masih ada;
          // kekurangannya jadi tagihan lagi.
          const depositPart = await restoredDepositForReturn(tx, payload.returnId);
          const depositReapplied = depositPart > 0 && debt.branchId != null
            ? await reapplyDepositForDebtInTx(tx, {
                debtId: debt.id,
                customerId: debt.customerId,
                branchId: debt.branchId,
                amount: depositPart,
                userId: payload.cancelledById,
                note: `Retur dibatalkan: ${payload.cancelReason}`,
              })
            : 0;
          const pulih = hitungPengembalianPiutang(debt, ret.debtReductionAmount, writtenOffPart, depositReapplied);
          await tx
            .update(customerDebts)
            .set({
              totalAmount: pulih.totalAmountBaru,
              remainingAmount: pulih.remainingAmountBaru,
              writtenOffAmount: pulih.writtenOffAmountBaru,
              depositAppliedAmount: pulih.depositAppliedAmountBaru,
              status: pulih.statusBaru,
            })
            .where(eq(customerDebts.id, pulih.debtId));
          if (cutRows.length > 0) {
            await tx
              .update(customerDebtWriteOffs)
              .set({ voidedAt: new Date(), voidedBy: payload.cancelledById, voidReason: `Retur dibatalkan: ${payload.cancelReason}` })
              .where(inArray(customerDebtWriteOffs.id, cutRows.map((r) => r.id)));
          }
          debtRestored = pulih.pengembalian;
        }
      }
    }

    // Soft-delete: tandai return sebagai cancelled
    await tx
      .update(returns)
      .set({
        cancelledAt: new Date(),
        cancelledById: payload.cancelledById,
        cancelReason: payload.cancelReason,
      })
      .where(eq(returns.id, payload.returnId));

    // Audit log
    await tx.insert(auditLogs).values({
      branchId: payload.branchId,
      userId: payload.cancelledById,
      action: 'RETURN_CANCELLED',
      tableName: 'returns',
      recordId: payload.returnId,
      newData: JSON.stringify({
        returnNumber: ret.returnNumber,
        cancelReason: payload.cancelReason,
        debtRestoredAmount: debtRestored,
      }),
    });

    return { returnNumber: ret.returnNumber, debtRestoredAmount: debtRestored };
  }
}
