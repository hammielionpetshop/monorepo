// Jasa grooming menempel ke nota lewat modul ini; tes ini memakai DB tiruan, jadi modulnya ditiru.
vi.mock('@/lib/delivery-method-server', () => ({ getDeliverySettings: vi.fn(async () => ({ required: true, truckFirstBranchIds: [] })) }));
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
vi.mock('@/lib/services/stock-lock', () => ({ lockProductStocks: vi.fn().mockResolvedValue(undefined), lockStockPairs: vi.fn().mockResolvedValue(undefined) }))
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const verifyAccessToken = vi.fn();

const { tables } = vi.hoisted(() => ({
  tables: {
    interBranchTransfers: {},
    interBranchTransferItems: {},
    interBranchPayables: {},
    productStocks: {},
    productStockBatches: {},
    products: {},
    productUomConversions: {},
    transactionItems: {},
    ownerAssignments: {},
    users: {},
    auditLogs: {},
    stockShortfalls: {},
    shifts: {},
    transactionPayments: {},
    paymentMethods: {},
  },
}));

const db = {
  select: vi.fn(),
  transaction: vi.fn(),
};

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: () => ({ value: "token" }) })),
}));

vi.mock("@/lib/auth", () => ({ verifyAccessToken }));

vi.mock("argon2", () => ({ verify: vi.fn(async () => true) }));

vi.mock("@/lib/services/cost-sync-service", () => ({
  syncCostFromInbound: vi.fn().mockResolvedValue("APPLIED"),
}));

const { assertVoidable, performVoidWithinTx } = vi.hoisted(() => ({
  assertVoidable: vi.fn(),
  performVoidWithinTx: vi.fn(),
}));

vi.mock("@/lib/services/void-service", () => ({
  assertVoidable,
  performVoidWithinTx,
  VoidError: class VoidError extends Error {
    constructor(public code: string, message: string) { super(message); }
  },
  IBT_RESETTABLE_STATUSES: ["APPROVED", "PREPARING"],
}));

vi.mock("@/lib/services/stock-service", () => ({
  StockService: { addStock: vi.fn(), deductStock: vi.fn() },
  InsufficientStockError: class extends Error {},
}));

vi.mock("@/lib/db", () => ({
  db,
  ...tables,
  eq: vi.fn((left, right) => ({ op: "eq", left, right })),
  and: vi.fn((...conditions) => ({ op: "and", conditions })),
  sql: Object.assign(
    (strings: TemplateStringsArray, ...values: unknown[]) => ({ op: "sql", strings, values }),
    {},
  ),
  inArray: vi.fn((left, values) => ({ op: "inArray", left, values })),
  ne: vi.fn((left, right) => ({ op: "ne", left, right })),
  gt: vi.fn((left, right) => ({ op: "gt", left, right })),
  asc: vi.fn((col) => ({ op: "asc", col })),
}));

// Chainable non-transaction select mock (awaitable + .limit)
function selectChain(result: unknown[]) {
  const chain: Record<string, unknown> = {
    from: () => chain,
    for: () => chain,
    where: () => chain,
    limit: async () => result,
    then: (resolve: (v: unknown[]) => unknown, reject?: (e: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject),
  };
  return chain;
}

let currentTransfer: any
let currentItems: any[] = []
let currentSold: unknown[] = []
let currentProducts: unknown[] = []
let currentConversions: unknown[] = []
let currentShift: unknown[] = []
let currentNonDebtPayments: unknown[] = []
import { StockService } from '@/lib/services/stock-service'

// Result per-table for tx.select().from(table)...
function txResultFor(table: unknown): unknown[] {
  if (table === tables.interBranchTransfers) return [currentTransfer]; // locked header
  if (table === tables.interBranchTransferItems) return currentItems;
  if (table === tables.transactionItems) return currentSold;
  if (table === tables.products) return currentProducts;
  if (table === tables.productUomConversions) return currentConversions;
  if (table === tables.productStocks) return [{ id: 100, uomId: 1, qty: 10 }];
  if (table === tables.productStockBatches) return [];
  if (table === tables.shifts) return currentShift;
  if (table === tables.transactionPayments) return currentNonDebtPayments;
  return [];
}

function makeTxChain(result: unknown[]) {
  const chain: Record<string, unknown> = {
    innerJoin: () => chain,
    for: () => chain,
    where: () => chain,
    limit: async () => result,
    orderBy: async () => result,
    then: (resolve: (v: unknown[]) => unknown, reject?: (e: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject),
  };
  return chain;
}

function makeTx(updatedTables: unknown[]) {
  return {
    select: () => ({
      from: (table: unknown) => makeTxChain(txResultFor(table)),
    }),
    update: (table: unknown) => {
      updatedTables.push(table);
      return {
        set: () => ({
          where: () => ({
            returning: async () => [{ id: 1, status: "IN_TRANSIT" }],
            then: (resolve: (v: unknown[]) => unknown) => Promise.resolve([{ id: 1 }]).then(resolve),
          }),
        }),
      };
    },
    insert: () => ({ values: async () => [{ id: 1 }] }),
  };
}

function shipRequest(body: unknown) {
  return new Request("http://test.local/api/bo/internal-transfers/1/status", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }) as unknown as NextRequest;
}

const params = Promise.resolve({ id: "1" });

beforeEach(() => {
  vi.clearAllMocks();
  db.select.mockReset(); currentItems = []; currentSold = []; currentProducts = []; currentConversions = [];
  currentShift = []; currentNonDebtPayments = [];
  vi.mocked(StockService.deductStock).mockResolvedValue({ success: true, deductions: [], batchesAfter: [], totalCogs: 1000, shortfallQty: 0, shortfallCostPricePerUnit: null, firstExpiryDate: null });
  verifyAccessToken.mockResolvedValue({
    userId: 7,
    userName: "Gudang",
    branchId: 2,
    branchName: "Gudang",
    role: "MANAGER",
    branchScope: "OWN",
    permissions: [
      "internal_transfer.approve",
      "internal_transfer.stock_check",
      "internal_transfer.receive",
    ],
  });
});

function setupShip({
  convertedTransactionId,
  soldItems = [{ productId: 10, uomId: 1, qty: 5 }],
  productRows = [{ id: 10, baseUomId: 1 }],
  convRows = [] as { productId: number; uomId: number; ratio: number }[],
}: {
  convertedTransactionId: number | null;
  soldItems?: unknown[];
  productRows?: { id: number; baseUomId: number }[];
  convRows?: { productId: number; uomId: number; ratio: number }[];
}) {
  const transfer = {
    id: 1,
    ibtNumber: "IBT-1",
    status: "PREPARING",
    sourceBranchId: 2,
    destinationBranchId: 3,
    convertedTransactionId,
  };
  const items = [
    { id: 1, productId: 10, uomId: 1, qtyRequested: 5, qtyShipped: 0, qtyReceived: 0, costPriceAtTransfer: 1000, expiryDate: null },
  ];
  currentTransfer = transfer; currentItems = items; currentSold = soldItems; currentProducts = productRows; currentConversions = convRows;
  db.select.mockReturnValueOnce(selectChain([transfer])); // transfer lookup


  const updatedTables: unknown[] = [];
  db.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) => cb(makeTx(updatedTables)));
  return updatedTables;
}

describe("PATCH internal-transfers ship — guard dobel-potong stok (G5)", () => {
  it("IBT terkonversi: ship TIDAK memotong stok gudang, status jadi IN_TRANSIT", async () => {
    const updatedTables = setupShip({ convertedTransactionId: 900 });
    const { PATCH } = await import("./route");

    const res = await PATCH(shipRequest({ action: "ship", deliveryMethod: "TRUCK", reason: "HP driver mati", items: [{ itemId: 1, qty: 5 }] }), { params });
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.status).toBe("IN_TRANSIT");
    // qtyShipped (interBranchTransferItems) & status header (interBranchTransfers) tetap di-update
    expect(updatedTables).toContain(tables.interBranchTransferItems);
    expect(updatedTables).toContain(tables.interBranchTransfers);
    // Stok gudang TIDAK dipotong lagi
    expect(updatedTables).not.toContain(tables.productStocks);
    expect(updatedTables).not.toContain(tables.productStockBatches);
  });

  it("IBT non-terkonversi: ship tetap memotong stok gudang", async () => {
    const updatedTables = setupShip({ convertedTransactionId: null });
    const { PATCH } = await import("./route");

    const res = await PATCH(shipRequest({ action: "ship", deliveryMethod: "TRUCK", items: [{ itemId: 1, qty: 5 }] }), { params });

    expect(res.status).toBe(200);
    expect(StockService.deductStock).toHaveBeenCalledWith(expect.anything(), 2, 10, 1, 5, false);
  });

  it("IBT terkonversi: item yang tidak ikut terjual di Bulk Sale tidak ikut terkirim walau client kirim qty>0", async () => {
    // Bulk Sale sama sekali tidak menjual produk 10/uom 1 (mis. stok kosong saat itu) —
    // qty kirim harus 0 walau client (form lama / manipulasi request) mengirim qty:5.
    setupShip({ convertedTransactionId: 900, soldItems: [] });
    const { PATCH } = await import("./route");

    const res = await PATCH(shipRequest({ action: "ship", deliveryMethod: "TRUCK", reason: "HP driver mati", items: [{ itemId: 1, qty: 5 }] }), { params });
    const json = await res.json();

    // totalShipped berakhir 0 untuk semua item -> ditolak dengan SEMUA_QTY_NOL
    expect(res.status).toBe(400);
    expect(json.error).toMatch(/qty kirim lebih dari 0/i);
  });

  it("IBT terkonversi: item yang terjual dengan satuan BEDA dari yang direquest tetap ikut terkirim", async () => {
    // Direquest dalam uom 1 (base, PCS). Kasir menjual dalam uom 2 (DUS, 1 DUS = 5 PCS) —
    // qty kirim harus tetap terhitung lewat konversi ke base, bukan dianggap tidak terjual.
    const updatedTables = setupShip({
      convertedTransactionId: 900,
      soldItems: [{ productId: 10, uomId: 2, qty: 1 }],
      productRows: [{ id: 10, baseUomId: 1 }],
      convRows: [{ productId: 10, uomId: 2, ratio: 5 }],
    });
    const { PATCH } = await import("./route");

    const res = await PATCH(shipRequest({ action: "ship", deliveryMethod: "TRUCK", reason: "HP driver mati", items: [{ itemId: 1, qty: 0 }] }), { params });
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.status).toBe("IN_TRANSIT");
    expect(updatedTables).toContain(tables.interBranchTransferItems);
    // Jalur terkonversi tidak pernah menyentuh stok gudang lagi.
    expect(updatedTables).not.toContain(tables.productStocks);
  });
});

// Merekam tabel + payload tiap update/insert agar bisa diperiksa nilainya, bukan sekadar tabelnya.
type WriteRecord = { table: unknown; values: Record<string, unknown> };

function makeRecordingTx(
  writes: { updates: WriteRecord[]; inserts: WriteRecord[] },
  stockRows: unknown[],
) {
  const resultFor = (table: unknown): unknown[] => {
    if (table === tables.interBranchTransfers) return [currentTransfer];
    if (table === tables.interBranchTransferItems) return currentItems;
  if (table === tables.transactionItems) return currentSold;
  if (table === tables.products) return currentProducts;
    if (table === tables.productStocks) return stockRows;
    return [];
  };
  return {
    select: () => ({ from: (table: unknown) => makeTxChain(resultFor(table)) }),
    update: (table: unknown) => ({
      set: (values: Record<string, unknown>) => {
        writes.updates.push({ table, values });
        return {
          where: () => ({
            returning: async () => [{ id: 1, status: "IN_TRANSIT" }],
            then: (resolve: (v: unknown[]) => unknown) => Promise.resolve([{ id: 1 }]).then(resolve),
          }),
        };
      },
    }),
    insert: (table: unknown) => ({
      values: async (values: Record<string, unknown>) => {
        writes.inserts.push({ table, values });
        return [{ id: 1 }];
      },
    }),
  };
}

describe("PATCH internal-transfers ship — bypass stok kurang mencatat defisit", () => {
  it("kirim 5 padahal stok 2: kekurangan 3 direferensikan ke transfer dan masuk audit", async () => {
    const transfer = {
      id: 1,
      ibtNumber: "IBT-1",
      status: "PREPARING",
      sourceBranchId: 2,
      destinationBranchId: 3,
      convertedTransactionId: null,
    };
    const items = [
      { id: 1, productId: 10, uomId: 1, qtyRequested: 5, qtyShipped: 0, qtyReceived: 0, costPriceAtTransfer: 1000, expiryDate: null },
    ];
    currentTransfer = transfer; currentItems = items;
  db.select.mockReturnValueOnce(selectChain([transfer])); // transfer lookup
    db.select.mockReturnValueOnce(selectChain([{ userId: 99 }])); // ownerAssignments
    db.select.mockReturnValueOnce(selectChain([{ pinHash: "hash" }])); // users (PIN owner)

    vi.mocked(StockService.deductStock).mockResolvedValue({ success: true, deductions: [], batchesAfter: [], totalCogs: 2000, shortfallQty: 3, shortfallCostPricePerUnit: 1000, firstExpiryDate: null });
    const writes = { updates: [] as WriteRecord[], inserts: [] as WriteRecord[] };
    db.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) =>
      cb(makeRecordingTx(writes, [{ id: 100, uomId: 1, qty: 2 }])),
    );

    const { PATCH } = await import("./route");
    const res = await PATCH(
      shipRequest({ action: "ship", deliveryMethod: "TRUCK", items: [{ itemId: 1, qty: 5 }], ownerPin: "123456" }),
      { params },
    );

    expect(res.status).toBe(200);

    expect(StockService.deductStock).toHaveBeenCalledWith(expect.anything(), 2, 10, 1, 5, true);
    const deficit = writes.inserts.find(w => w.table === tables.stockShortfalls);
    expect(deficit?.values).toMatchObject({ sourceType: 'TRANSFER', sourceTransferId: 1, sourceTransferItemId: 1, qtyShort: 3, qtyRemaining: 3 });

    // Kekurangannya tercatat di audit log bypass.
    const audit = writes.inserts.find((w) => w.table === tables.auditLogs);
    expect(audit).toBeDefined();
    expect(audit!.values.action).toBe("INTERNAL_TRANSFER_SHIP_STOCK_BYPASS");
    expect(JSON.parse(audit!.values.newData as string).items).toEqual([
      { productId: 10, qtyShipped: 5, shortInBase: 3 },
    ]);
  });
});

describe("PATCH internal-transfers receive — sekali-jalan (final)", () => {
  it("ditolak — status sudah PARTIALLY_RECEIVED, tidak boleh receive lagi", async () => {
    const transfer = {
      id: 1,
      ibtNumber: "IBT-1",
      status: "PARTIALLY_RECEIVED",
      sourceBranchId: 2,
      destinationBranchId: 3,
      convertedTransactionId: null,
    };
    currentTransfer = transfer; currentItems = [];
  db.select.mockReturnValueOnce(selectChain([transfer])); // transfer lookup

    const { PATCH } = await import("./route");
    const res = await PATCH(
      shipRequest({ action: "receive", items: [{ itemId: 1, qty: 1 }] }),
      { params }
    );
    const json = await res.json();

    expect(res.status).toBe(409);
    expect(json.error).toMatch(/tidak valid untuk status transfer saat ini/i);
  });
});

const OWNER_PAYLOAD = {
  userId: 1,
  userName: "Owner",
  branchId: 2,
  branchName: "Gudang",
  role: "OWNER",
  branchScope: "ALL",
  permissions: ["internal_transfer.approve", "void.approve"],
};

function setupCancel(status: string, convertedTransactionId: number | null) {
  const transfer = {
    id: 1,
    ibtNumber: "IBT-1",
    status,
    sourceBranchId: 2,
    destinationBranchId: 3,
    convertedTransactionId,
  };
  currentTransfer = transfer; currentItems = [];
  db.select.mockReturnValueOnce(selectChain([transfer]));
  const updatedTables: unknown[] = [];
  db.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) => cb(makeTx(updatedTables)));
  return updatedTables;
}

describe("PATCH internal-transfers cancel/reprocess (kanban #42)", () => {
  beforeEach(() => {
    assertVoidable.mockResolvedValue({ id: 900, trxNumber: "TRX-900", branchId: 2, shiftId: 5, status: "COMPLETED" });
    performVoidWithinTx.mockResolvedValue(undefined);
  });

  it("alasan wajib diisi", async () => {
    setupCancel("APPROVED", null);
    const { PATCH } = await import("./route");
    const res = await PATCH(shipRequest({ action: "cancel" }), { params });

    expect(res.status).toBe(400);
    expect(db.transaction).not.toHaveBeenCalled();
  });

  it.each(["APPROVED", "PREPARING"])("IBT non-terkonversi berstatus %s: bisa dicancel", async (status) => {
    const updatedTables = setupCancel(status, null);
    const { PATCH } = await import("./route");
    const res = await PATCH(shipRequest({ action: "cancel", reason: "salah order" }), { params });

    expect(res.status).toBe(200);
    expect(updatedTables).toContain(tables.interBranchTransfers);
    expect(performVoidWithinTx).not.toHaveBeenCalled();
  });

  it("IBT IN_TRANSIT: tetap tidak bisa dicancel", async () => {
    setupCancel("IN_TRANSIT", null);
    const { PATCH } = await import("./route");
    const res = await PATCH(shipRequest({ action: "cancel", reason: "salah order" }), { params });

    expect(res.status).toBe(409);
  });

  it("IBT terkonversi: Manager (tanpa void.approve) ditolak", async () => {
    setupCancel("PREPARING", 900);
    const { PATCH } = await import("./route");
    const res = await PATCH(shipRequest({ action: "cancel", reason: "salah order" }), { params });

    expect(res.status).toBe(403);
    expect(performVoidWithinTx).not.toHaveBeenCalled();
  });

  it.each(["APPROVED", "PREPARING"])("IBT terkonversi %s: cancel oleh Owner me-void nota lalu IBT jadi CANCELLED", async (status) => {
    verifyAccessToken.mockResolvedValue(OWNER_PAYLOAD);
    const updatedTables = setupCancel(status, 900);
    const { PATCH } = await import("./route");
    const res = await PATCH(shipRequest({ action: "cancel", reason: "salah order" }), { params });

    expect(res.status).toBe(200);
    expect(assertVoidable).toHaveBeenCalledWith(900, expect.anything());
    expect(performVoidWithinTx).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ txId: 900, branchId: 2, trxNumber: "TRX-900" }),
    );
    expect(updatedTables).toContain(tables.interBranchTransfers);
  });

  it("reprocess IBT non-terkonversi: ditolak", async () => {
    verifyAccessToken.mockResolvedValue(OWNER_PAYLOAD);
    setupCancel("APPROVED", null);
    const { PATCH } = await import("./route");
    const res = await PATCH(shipRequest({ action: "reprocess", reason: "salah tier" }), { params });

    expect(res.status).toBe(409);
    expect(db.transaction).not.toHaveBeenCalled();
  });

  it("reprocess IBT terkonversi: void nota, tidak dicancel", async () => {
    verifyAccessToken.mockResolvedValue(OWNER_PAYLOAD);
    setupCancel("PREPARING", 900);
    const { PATCH } = await import("./route");
    const res = await PATCH(shipRequest({ action: "reprocess", reason: "salah tier" }), { params });

    expect(res.status).toBe(200);
    expect(performVoidWithinTx).toHaveBeenCalledTimes(1);
  });

  it("nota dibayar tunai & shift sudah ditutup: ditolak, nota tidak di-void", async () => {
    verifyAccessToken.mockResolvedValue(OWNER_PAYLOAD);
    setupCancel("PREPARING", 900);
    currentShift = [{ status: "CLOSED" }];
    currentNonDebtPayments = [{ id: 1 }];
    const { PATCH } = await import("./route");
    const res = await PATCH(shipRequest({ action: "cancel", reason: "salah order" }), { params });
    const json = await res.json();

    expect(res.status).toBe(409);
    expect(json.error).toMatch(/shift/i);
    expect(performVoidWithinTx).not.toHaveBeenCalled();
  });

  it("nota hutang & shift sudah ditutup: tetap boleh dibatalkan", async () => {
    verifyAccessToken.mockResolvedValue(OWNER_PAYLOAD);
    setupCancel("PREPARING", 900);
    currentShift = [{ status: "CLOSED" }];
    currentNonDebtPayments = [];
    const { PATCH } = await import("./route");
    const res = await PATCH(shipRequest({ action: "cancel", reason: "salah order" }), { params });

    expect(res.status).toBe(200);
    expect(performVoidWithinTx).toHaveBeenCalledTimes(1);
  });

  it("void ditolak (mis. piutang sudah dibayar): 409 dengan pesan dari void-service", async () => {
    verifyAccessToken.mockResolvedValue(OWNER_PAYLOAD);
    setupCancel("APPROVED", 900);
    const { VoidError } = await import("@/lib/services/void-service");
    performVoidWithinTx.mockRejectedValueOnce(new (VoidError as any)("DEBT_HAS_PAYMENT", "hutang sudah dibayar"));
    const { PATCH } = await import("./route");
    const res = await PATCH(shipRequest({ action: "cancel", reason: "salah order" }), { params });
    const json = await res.json();

    expect(res.status).toBe(409);
    expect(json.error).toBe("hutang sudah dibayar");
  });
});
