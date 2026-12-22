// Jasa grooming menempel ke nota lewat modul ini; tes ini memakai DB tiruan, jadi modulnya ditiru.
vi.mock('@/lib/services/hotel-stay-service', () => ({
  lockHotelStaysForNotaInTx: vi.fn(async () => null),
  completeHotelStayInTx: vi.fn(async () => undefined),
  reopenHotelStaysForVoidInTx: vi.fn(async () => 0),
  markHotelStaysReturnedInTx: vi.fn(async () => undefined),
  restoreHotelStaysAfterReturCancelInTx: vi.fn(async () => undefined),
}))
vi.mock('@/lib/services/grooming-order-service', () => ({
  GROOMING_CONDITION_MAX: 500,
  DELIVERY_ADDRESS_MAX: 500,
  attachDeliveryInTx: vi.fn(async () => undefined),
  GroomingOrderError: class GroomingOrderError extends Error { status = 400 },
  attachGroomingOrderInTx: vi.fn(async () => undefined),
  cancelGroomingOrdersForVoidInTx: vi.fn(async () => 0),
  cancelGroomingOrdersForReturInTx: vi.fn(async () => 0),
  restoreGroomingOrdersAfterReturCancelInTx: vi.fn(async () => 0),
}))
// Deposit Pelanggan 4b memakai SQL nyata (kunci advisory, selectDistinct) yang tak didukung DB tiruan di sini;
// perilakunya diuji di customer-deposit-use.integration.test.ts. Tanpa saldo deposit, panggilan ini tidak berbuat apa-apa.
vi.mock('./customer-deposit-service', () => ({
  applyDepositToOpenDebtsInTx: vi.fn().mockResolvedValue({ applied: 0, byDebt: [], balance: 0 }),
  lockDepositForTransactionInTx: vi.fn().mockResolvedValue(undefined),
  restoreDepositInTx: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('./stock-lock', () => ({ lockProductStocks: vi.fn().mockResolvedValue(undefined) }))
import { beforeEach, describe, expect, it, vi } from "vitest";

const { tables, db, deductStock } = vi.hoisted(() => ({
  tables: {
    transactions: {},
    transactionItems: {},
    transactionPayments: {},
    paymentMethods: {},
    customerDebts: {},
    products: {},
    productUomConversions: {},
    productUomCosts: {},
    productStockBatches: {},
    productStocks: {},
    auditLogs: {},
    ownerPriceOverrides: {},
    interBranchTransfers: {},
    interBranchTransferItems: {},
    customerOrders: {},
    stockShortfalls: {},
  },
  db: { transaction: vi.fn() },
  deductStock: vi.fn(),
}));

vi.mock("../db", () => ({
  db,
  ...tables,
  eq: vi.fn((left, right) => ({ op: "eq", left, right })),
  and: vi.fn((...conditions) => ({ op: "and", conditions })),
  inArray: vi.fn((left, values) => ({ op: "inArray", left, values })),
  sql: Object.assign(
    (strings: TemplateStringsArray, ...values: unknown[]) => ({ op: "sql", strings, values }),
    {},
  ),
}));

vi.mock("./stock-service", () => ({
  StockService: { deductStock, addStock: vi.fn() },
}));

import { TransactionService } from "./transaction-service";

// Hasil select per-tabel yang dipakai createTransaction.
function resultFor(table: unknown, ctx: { ibtItems: unknown[]; paymentType: string }): unknown[] {
  if (table === tables.products)
    return [{ id: 10, baseUomId: 1, defaultCostPrice: 0, name: "Produk A", sku: "SKU10" }];
  if (table === tables.productUomConversions) return [];
  if (table === tables.productStockBatches) return [];
  if (table === tables.productUomCosts) return [];
  if (table === tables.productStocks) return [];
  if (table === tables.interBranchTransferItems) return ctx.ibtItems;
  if (table === tables.paymentMethods) return [{ id: 1, type: ctx.paymentType }];
  return [];
}

function thenable(result: unknown[]) {
  const chain: Record<string, unknown> = {
    where: () => chain,
    orderBy: () => chain,
    limit: () => chain,
    then: (resolve: (v: unknown[]) => unknown, reject?: (e: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject),
  };
  return chain;
}

type UpdateCall = { table: unknown; payload: Record<string, unknown> };

function makeTx(opts: {
  ibtItems: unknown[];
  linkResult: unknown[];
  orderLinkResult?: unknown[];
  updates: UpdateCall[];
  insertedItems: unknown[][];
  allInserts?: { table: unknown; values: unknown }[];
  paymentType?: string;
}) {
  const ctx = { ibtItems: opts.ibtItems, paymentType: opts.paymentType ?? "CASH" };
  let nextItemId = 1;
  return {
    select: () => ({ from: (table: unknown) => thenable(resultFor(table, ctx)) }),
    insert: (table: unknown) => ({
      values: (vals: unknown) => {
        if (table === tables.transactionItems) opts.insertedItems.push(vals as unknown[]);
        opts.allInserts?.push({ table, values: vals });
        const itemId = table === tables.transactionItems ? nextItemId++ : 1;
        return {
          returning: async () =>
            table === tables.transactions
              ? [{ id: 99, trxNumber: "TRX-TEST-1" }]
              : [{ id: itemId }],
          then: (resolve: (v: unknown[]) => unknown) => Promise.resolve([{ id: itemId }]).then(resolve),
        };
      },
    }),
    update: (table: unknown) => ({
      set: (payload: Record<string, unknown>) => ({
        where: () => ({
          returning: async () => {
            if (table === tables.interBranchTransfers) return opts.linkResult;
            if (table === tables.customerOrders) return opts.orderLinkResult ?? [{ id: 1 }];
            return [{ id: 1 }];
          },
          then: (resolve: (v: unknown[]) => unknown) => {
            opts.updates.push({ table, payload });
            return Promise.resolve([{ id: 1 }]).then(resolve);
          },
        }),
      }),
    }),
  };
}

function basePayload(overrides: Record<string, unknown> = {}) {
  return {
    branchId: 2,
    shiftId: null,
    cashierId: 7,
    customerId: 151,
    saleType: "BULK",
    items: [
      { productId: 10, uomId: 1, unitPrice: 5000, qty: 2, subtotal: 10000, discountAmount: 0, priceTier: "GROSIR" },
    ],
    payments: [{ paymentMethodId: 1, amount: 10000 }],
    totals: { subtotal: 10000, discountTotal: 0, grandTotal: 10000 },
    change: 0,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  deductStock.mockResolvedValue({ totalCogs: 3000, shortfallQty: 0, deductions: [], success: true });
});

describe("TransactionService.createTransaction — modal toko = harga jual gudang (G7)", () => {
  it("IBT baru dikonversi: costPriceAtTransfer item IBT di-set ke harga jual bulk sale", async () => {
    const updates: UpdateCall[] = [];
    db.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) =>
      cb(
        makeTx({
          ibtItems: [{ id: 1, productId: 10, uomId: 1 }],
          linkResult: [{ id: 55 }], // update menautkan → IBT baru terkonversi
          updates,
          insertedItems: [],
        }),
      ),
    );

    const trx = await TransactionService.createTransaction(basePayload({ sourceIbtId: 55 }));
    expect(trx).toEqual({ id: 99, trxNumber: "TRX-TEST-1" });

    const itemUpdates = updates.filter((u) => u.table === tables.interBranchTransferItems);
    expect(itemUpdates).toHaveLength(1);
    expect(itemUpdates[0].payload).toEqual({ costPriceAtTransfer: 5000 });
  });

  it("IBT sudah terkonversi (race): rollback via throw, tidak commit transaksi", async () => {
    const updates: UpdateCall[] = [];
    db.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) =>
      cb(
        makeTx({
          ibtItems: [{ id: 1, productId: 10, uomId: 1 }],
          linkResult: [], // update tidak menautkan (sudah terkonversi transaksi lain)
          updates,
          insertedItems: [],
        }),
      ),
    );

    await expect(
      TransactionService.createTransaction(basePayload({ sourceIbtId: 55 })),
    ).rejects.toThrow("SOURCE_IBT_ALREADY_CONVERTED");
  });

  it("tanpa sourceIbtId: tidak menyentuh item IBT", async () => {
    const updates: UpdateCall[] = [];
    db.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) =>
      cb(
        makeTx({
          ibtItems: [{ id: 1, productId: 10, uomId: 1 }],
          linkResult: [{ id: 55 }],
          updates,
          insertedItems: [],
        }),
      ),
    );

    await TransactionService.createTransaction(basePayload());

    expect(updates.filter((u) => u.table === tables.interBranchTransferItems)).toHaveLength(0);
    expect(updates.filter((u) => u.table === tables.interBranchTransfers)).toHaveLength(0);
  });

  // Task kanban #38 Bagian C: auto-ship dicabut dari sini. IBT terkonversi berhenti di
  // APPROVED — ship ke IN_TRANSIT sekarang eksklusif lewat PATCH
  // /api/pos/internal-po/[id]/ship (kasir konfirmasi manual), bukan lagi bagian dari
  // pembuatan transaksi.
  it("PO Internal diproses: IBT tidak pernah dinaikkan ke IN_TRANSIT / qtyShipped di sini, apapun payloadnya", async () => {
    const updates: UpdateCall[] = [];
    db.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) =>
      cb(
        makeTx({
          ibtItems: [{ id: 1, productId: 10, uomId: 1, qtyRequested: 10 }],
          linkResult: [{ id: 55 }],
          updates,
          insertedItems: [],
        }),
      ),
    );

    await TransactionService.createTransaction(
      basePayload({ sourceIbtId: 55, autoShipIbt: true } as Record<string, unknown>),
    );

    expect(
      updates.some((u) => u.table === tables.interBranchTransfers && u.payload.status === "IN_TRANSIT"),
    ).toBe(false);
    expect(
      updates.some((u) => u.table === tables.interBranchTransferItems && "qtyShipped" in u.payload),
    ).toBe(false);
  });
});

describe("TransactionService.createTransaction — piutang customer", () => {
  function run(payloadOverrides: Record<string, unknown>) {
    const allInserts: { table: unknown; values: unknown }[] = [];
    db.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) =>
      cb(
        makeTx({
          ibtItems: [],
          linkResult: [{ id: 55 }],
          updates: [],
          insertedItems: [],
          allInserts,
          paymentType: "DEBT",
        }),
      ),
    );
    return TransactionService.createTransaction(basePayload(payloadOverrides)).then(() =>
      allInserts.filter((i) => i.table === tables.customerDebts),
    );
  }

  it("bayar DEBT tanpa IBT: piutang customer tercatat", async () => {
    const debts = await run({});
    expect(debts).toHaveLength(1);
    expect(debts[0].values).toMatchObject({ customerId: 151, totalAmount: 10000, status: "UNPAID" });
  });

  it("bulk sale hasil konversi IBT: tidak dobel ke piutang customer (tagihan ada di hutang internal)", async () => {
    const debts = await run({ sourceIbtId: 55 });
    expect(debts).toHaveLength(0);
  });
});

describe("TransactionService.createTransaction — ledger shortfall (oversell)", () => {
  it("oversell: baris stock_shortfalls tercatat dengan sourceTransactionItemId & sourceTransactionId benar", async () => {
    deductStock.mockResolvedValue({
      totalCogs: 3000,
      shortfallQty: 3,
      shortfallCostPricePerUnit: 1500,
      deductions: [],
      success: true,
    });
    const updates: UpdateCall[] = [];
    const allInserts: { table: unknown; values: unknown }[] = [];
    db.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) =>
      cb(
        makeTx({
          ibtItems: [],
          linkResult: [],
          updates,
          insertedItems: [],
          allInserts,
        }),
      ),
    );

    await TransactionService.createTransaction(basePayload());

    const shortfallInserts = allInserts.filter((i) => i.table === tables.stockShortfalls);
    expect(shortfallInserts).toHaveLength(1);
    expect(shortfallInserts[0].values).toMatchObject({
      productId: 10,
      branchId: 2,
      qtyShort: 3,
      qtyRemaining: 3,
      costPricePerUnit: 1500,
      sourceType: "SALE",
      sourceTransactionId: 99,
      sourceTransactionItemId: 1,
    });
  });

  it("tanpa oversell: tidak ada baris stock_shortfalls yang ditulis", async () => {
    deductStock.mockResolvedValue({ totalCogs: 3000, shortfallQty: 0, deductions: [], success: true });
    const allInserts: { table: unknown; values: unknown }[] = [];
    db.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) =>
      cb(
        makeTx({
          ibtItems: [],
          linkResult: [],
          updates: [],
          insertedItems: [],
          allInserts,
        }),
      ),
    );

    await TransactionService.createTransaction(basePayload());

    expect(allInserts.filter((i) => i.table === tables.stockShortfalls)).toHaveLength(0);
  });
});

describe("TransactionService.createTransaction — guard konversi Order Portal (race)", () => {
  it("order masih PENDING: konversi sukses (transaksi ter-commit)", async () => {
    db.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) =>
      cb(
        makeTx({
          ibtItems: [],
          linkResult: [],
          orderLinkResult: [{ id: 77 }], // update menautkan → order masih PENDING
          updates: [],
          insertedItems: [],
        }),
      ),
    );

    const trx = await TransactionService.createTransaction(basePayload({ sourceOrderId: 77 }));
    expect(trx).toEqual({ id: 99, trxNumber: "TRX-TEST-1" });
  });

  it("order sudah dikonversi (race): rollback via throw, tidak commit transaksi", async () => {
    db.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) =>
      cb(
        makeTx({
          ibtItems: [],
          linkResult: [],
          orderLinkResult: [], // update tidak menautkan (sudah diproses transaksi lain)
          updates: [],
          insertedItems: [],
        }),
      ),
    );

    await expect(
      TransactionService.createTransaction(basePayload({ sourceOrderId: 77 })),
    ).rejects.toThrow("SOURCE_ORDER_ALREADY_CONVERTED");
  });
});
