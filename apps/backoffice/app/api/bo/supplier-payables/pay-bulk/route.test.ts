import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: () => ({ value: "token" }) })),
}));

const verifyAccessToken = vi.fn();
vi.mock("@/lib/auth", () => ({ verifyAccessToken }));

const transaction = vi.fn();
vi.mock("@/lib/db", () => ({
  db: { transaction },
  supplierPayables: {},
  purchaseOrders: {},
  supplierPayablePayments: {},
  supplierCreditEntries: {},
  eq: vi.fn(),
  and: vi.fn(),
  inArray: vi.fn(),
  sql: vi.fn(),
}));
vi.mock("@/lib/po-pending-estimate", () => ({ loadPendingPriceEstimates: vi.fn() }));
vi.mock("@/lib/services/supplier-return-service", () => ({
  PAYMENT_METHOD_SALDO: "SALDO SUPPLIER",
  SYSTEM_PAYMENT_METHODS: ["RETUR", "SALDO SUPPLIER", "BATAL RETUR"],
  lockSupplier: vi.fn(),
  supplierCreditBalance: vi.fn(),
}));

function post(body: unknown) {
  return new Request("http://test.local", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const base = { supplierId: 4, branchId: 2, payableIds: [10, 11], amount: 50000, method: "TRANSFER", moneyPlaceId: 5 };

describe("POST bayar hutang supplier sekaligus", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    verifyAccessToken.mockResolvedValue({
      userId: 7,
      branchId: 2,
      role: "FINANCE",
      branchScope: "OWN",
      permissions: ["payable.pay"],
    });
  });

  it("menolak cabang lain untuk pengguna satu cabang", async () => {
    const { POST } = await import("./route");
    const res = await POST(post({ ...base, branchId: 3 }));
    expect(res.status).toBe(403);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("menolak nominal 0 tanpa saldo supplier", async () => {
    const { POST } = await import("./route");
    const res = await POST(post({ ...base, amount: 0 }));
    expect(res.status).toBe(400);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("menolak metode sistem yang diketik manual", async () => {
    const { POST } = await import("./route");
    const res = await POST(post({ ...base, method: "retur" }));
    expect(res.status).toBe(400);
    expect(transaction).not.toHaveBeenCalled();
  });
});
