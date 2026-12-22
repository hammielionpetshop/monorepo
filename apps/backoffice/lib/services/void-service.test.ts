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
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { tables, addStock } = vi.hoisted(() => ({
  tables: {
    transactions: {},
    transactionItems: {},
    productStocks: {},
    products: {},
    productUomConversions: {},
    customerDebts: {},
    auditLogs: {},
    shifts: {},
    interBranchTransfers: {},
    interBranchTransferItems: {},
    voidRequests: {},
    transactionItemDiscounts: {},
    promoBranchUsage: {},
  },
  addStock: vi.fn(),
}))

vi.mock('@/lib/db', () => ({
  db: { transaction: vi.fn() },
  ...tables,
  eq: vi.fn((left, right) => ({ op: 'eq', left, right })),
  and: vi.fn((...conditions) => ({ op: 'and', conditions })),
  inArray: vi.fn((left, values) => ({ op: 'inArray', left, values })),
  sql: vi.fn((strings, ...values) => ({ op: 'sql', strings, values })),
}))

vi.mock('./stock-service', () => ({
  StockService: { addStock },
}))

const { performVoidWithinTx, VoidError } = await import('./void-service')

type UpdateCall = { table: unknown; payload: Record<string, unknown> }
type InsertCall = { table: unknown; payload: Record<string, unknown> }

function chain(result: unknown[]) {
  const obj: Record<string, unknown> = {
    where: () => obj,
    limit: () => Promise.resolve(result),
    for: () => obj,
    then: (resolve: (v: unknown[]) => unknown, reject?: (e: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject),
  }
  return obj
}

function makeTx(opts: {
  currentStatus?: string
  linkedIbtRows?: unknown[]
  debtRows?: unknown[]
  items?: unknown[]
  productRows?: unknown[]
  conversionRows?: unknown[]
  pendingVoidRequests?: unknown[]
}) {
  const updates: UpdateCall[] = []
  const inserts: InsertCall[] = []
  const deletes: unknown[] = []

  const resultFor = (table: unknown): unknown[] => {
    if (table === tables.transactions) return [{ status: opts.currentStatus ?? 'COMPLETED' }]
    if (table === tables.interBranchTransfers) return opts.linkedIbtRows ?? []
    if (table === tables.customerDebts) return opts.debtRows ?? []
    if (table === tables.transactionItems)
      return opts.items ?? [{ productId: 1, uomId: 1, qty: 2, cogs: 1000 }]
    if (table === tables.products) return opts.productRows ?? [{ id: 1, baseUomId: 1 }]
    if (table === tables.productUomConversions) return opts.conversionRows ?? []
    if (table === tables.voidRequests) return opts.pendingVoidRequests ?? []
    return []
  }

  const tx = {
    select: () => ({ from: (table: unknown) => chain(resultFor(table)) }),
    update: (table: unknown) => ({
      set: (payload: Record<string, unknown>) => ({
        where: () => {
          updates.push({ table, payload })
          return Promise.resolve([])
        },
      }),
    }),
    insert: (table: unknown) => ({
      values: (payload: Record<string, unknown>) => {
        inserts.push({ table, payload })
        return Promise.resolve([])
      },
    }),
    delete: (table: unknown) => ({
      where: () => {
        deletes.push(table)
        return Promise.resolve([])
      },
    }),
  }

  return { tx, updates, inserts, deletes }
}

const baseParams = {
  txId: 100,
  branchId: 2,
  trxNumber: 'TRX-TEST-1',
  actorUserId: 7,
}

beforeEach(() => {
  vi.clearAllMocks()
  addStock.mockResolvedValue(undefined)
})

describe('performVoidWithinTx — reset IBT tertaut (item 1a)', () => {
  it('transaksi biasa (tidak tertaut IBT manapun): tidak menyentuh interBranchTransfers sama sekali', async () => {
    const { tx, updates, inserts } = makeTx({ linkedIbtRows: [] })

    await performVoidWithinTx(tx as never, baseParams)

    expect(updates.some((u) => u.table === tables.interBranchTransfers)).toBe(false)

    const trxUpdate = updates.find((u) => u.table === tables.transactions)
    expect(trxUpdate?.payload).toMatchObject({ status: 'VOIDED' })

    const auditInsert = inserts.find((i) => i.table === tables.auditLogs)
    const newData = JSON.parse(auditInsert!.payload.newData as string)
    expect(newData.ibtReset).toBeUndefined()
  })

  it('nota bulk sale hasil pemenuhan IBT berstatus APPROVED: reset ke PENDING_APPROVAL', async () => {
    const { tx, updates, inserts, deletes } = makeTx({
      linkedIbtRows: [{ id: 55, ibtNumber: 'IBT-0001', status: 'APPROVED' }],
    })

    await performVoidWithinTx(tx as never, baseParams)

    // Baris barang tambahan (qtyRequested 0) hasil konversi nota ikut dibuang.
    expect(deletes).toContain(tables.interBranchTransferItems)

    const ibtUpdate = updates.find((u) => u.table === tables.interBranchTransfers)
    expect(ibtUpdate?.payload).toMatchObject({
      convertedTransactionId: null,
      status: 'PENDING_APPROVAL',
      approvedById: null,
    })

    const trxUpdate = updates.find((u) => u.table === tables.transactions)
    expect(trxUpdate?.payload).toMatchObject({ status: 'VOIDED' })

    const auditInsert = inserts.find((i) => i.table === tables.auditLogs)
    const newData = JSON.parse(auditInsert!.payload.newData as string)
    expect(newData.ibtReset).toEqual({ id: 55, ibtNumber: 'IBT-0001' })
  })

  it('IBT tertaut sudah lanjut diproses (mis. IN_TRANSIT): void diblokir, tidak ada mutasi apa pun', async () => {
    const { tx, updates, inserts } = makeTx({
      linkedIbtRows: [{ id: 55, ibtNumber: 'IBT-0002', status: 'IN_TRANSIT' }],
    })

    await expect(performVoidWithinTx(tx as never, baseParams)).rejects.toMatchObject({
      code: 'IBT_ALREADY_PROGRESSED',
    })
    await expect(performVoidWithinTx(tx as never, baseParams)).rejects.toBeInstanceOf(VoidError)

    expect(updates).toHaveLength(0)
    expect(inserts).toHaveLength(0)
    expect(addStock).not.toHaveBeenCalled()
  })

  it('IBT tertaut berstatus PREPARING (disiapkan, belum dikirim): boleh di-void & reset ke PENDING_APPROVAL', async () => {
    const { tx, updates } = makeTx({
      linkedIbtRows: [{ id: 56, ibtNumber: 'IBT-0004', status: 'PREPARING' }],
    })

    await performVoidWithinTx(tx as never, baseParams)

    const ibtUpdate = updates.find((u) => u.table === tables.interBranchTransfers)
    expect(ibtUpdate?.payload).toMatchObject({ convertedTransactionId: null, status: 'PENDING_APPROVAL' })
  })

  it.each(['FULLY_RECEIVED', 'PARTIALLY_RECEIVED'])(
    'IBT tertaut berstatus %s: juga diblokir (bukan cuma IN_TRANSIT)',
    async (status) => {
      const { tx } = makeTx({ linkedIbtRows: [{ id: 55, ibtNumber: 'IBT-0003', status }] })

      await expect(performVoidWithinTx(tx as never, baseParams)).rejects.toMatchObject({
        code: 'IBT_ALREADY_PROGRESSED',
      })
    },
  )
})

describe('performVoidWithinTx — auto-reject pengajuan PENDING basi', () => {
  it('owner void langsung via PIN saat ada pengajuan void PENDING: pengajuan ikut di-REJECTED', async () => {
    const { tx, updates, inserts } = makeTx({
      pendingVoidRequests: [{ id: 9, requestById: 3 }],
    })

    await performVoidWithinTx(tx as never, baseParams)

    const requestUpdate = updates.find((u) => u.table === tables.voidRequests)
    expect(requestUpdate?.payload).toMatchObject({ status: 'REJECTED', approvedById: baseParams.actorUserId })

    const autoRejectAudit = inserts.find(
      (i) => i.table === tables.auditLogs && (i.payload as { action?: string }).action === 'VOID_REQUEST_AUTO_REJECTED',
    )
    expect(autoRejectAudit).toBeDefined()
    expect(JSON.parse(autoRejectAudit!.payload.newData as string)).toMatchObject({
      trxNumber: baseParams.trxNumber,
      requestById: 3,
    })
  })

  it('tidak ada pengajuan PENDING: tidak ada mutasi void_requests tambahan', async () => {
    const { tx, updates, inserts } = makeTx({ pendingVoidRequests: [] })

    await performVoidWithinTx(tx as never, baseParams)

    expect(updates.some((u) => u.table === tables.voidRequests)).toBe(false)
    expect(
      inserts.some((i) => (i.payload as { action?: string }).action === 'VOID_REQUEST_AUTO_REJECTED'),
    ).toBe(false)
  })

  it('dipanggil dari jalur approval (excludeVoidRequestId): pengajuan yang sedang disetujui tidak ikut di-auto-reject', async () => {
    const { tx, updates } = makeTx({
      pendingVoidRequests: [{ id: 9, requestById: 3 }],
    })

    await performVoidWithinTx(tx as never, { ...baseParams, excludeVoidRequestId: 9 })

    expect(updates.some((u) => u.table === tables.voidRequests)).toBe(false)
  })
})
