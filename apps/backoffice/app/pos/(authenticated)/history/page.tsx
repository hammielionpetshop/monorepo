import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { verifyAccessTokenCached } from '@/lib/auth-cache'
import { getPosBranchId } from '@/lib/pos-branch'
import { getReceiptStoreInfo } from '@/lib/receipt-info'
import {
  db,
  transactions,
  transactionItems,
  transactionPayments,
  products,
  unitsOfMeasure,
  paymentMethods,
  customers,
  interBranchTransfers,
  eq,
  and,
  asc,
  desc,
  inArray,
  gte,
  lte,
  ilike,
  or,
  count,
  sql,
} from '@/lib/db'
import { transactionHasProduct, transactionHasCustomer, transactionSuspectedDouble, doubleInputTwinsQuery } from '@/lib/transaction-search'
import TransactionHistoryClient from '@/components/pos/transaction-history-client'
import { freeShippingOfItemSql } from '@/lib/ongkir-server'
import { promoNameOfItemSql } from '@/lib/promo/promo-server'
import { manualDiscountPercentOfItemSql } from '@/lib/manual-discount-server'
import { deliveryPrintLine, type DeliveryPrintLine } from '@/lib/delivery-method'
import { findCashierOpenShift } from '@/lib/services/pos-drawer-shift'

export interface TransactionListItem {
  id: number
  trxNumber: string
  createdAt: string
  payableAmount: number
  paidAmount: number
  changeAmount: number
  status: string
  discountAmount: number
  totalAmount: number
  shiftId: number
  customerName: string | null
  revision: number
  // No. nota kembaran yang terindikasi double input (kosong = tidak ada)
  doubleInputTwins: string[]
}

export interface TransactionItemDetail {
  id: number
  productId: number | null
  productName: string
  uomId: number
  uomCode: string
  qty: number
  unitPrice: number
  totalPrice: number
  discountAmount: number
  priceTier: string
  /** Untuk cetak ulang struk lewat mesin ongkir. */
  productKind?: string | null
  ongkirFree?: boolean
  /** Nama promo yang berlaku di baris ini (P2e) — dicetak di bawah barangnya saat cetak ulang. */
  promoName?: string | null
  /** Persen diskon manual (mode PERSEN) — dicetak "Diskon 10%" saat cetak ulang. Null = diskon rupiah. */
  discountPercent?: number | null
}

export interface TransactionPaymentDetail {
  id: number
  paymentMethodId: number
  paymentMethodName: string
  amount: number
}

export interface TransactionWithDetails extends TransactionListItem {
  items: TransactionItemDetail[]
  payments: TransactionPaymentDetail[]
  /** Cara kirim terbaru untuk cetak ulang struk (nota PO Internal: dari PO Internal-nya). */
  delivery?: DeliveryPrintLine | null
}

interface DbTransactionRow {
  id: number
  trxNumber: string
  createdAt: Date
  payableAmount: number
  paidAmount: number
  changeAmount: number
  status: string
  discountAmount: number
  totalAmount: number
  shiftId: number
  customerName: string | null
  revision: number
}

// Fungsi helper untuk memvalidasi format tanggal YYYY-MM-DD
const isValidDateString = (str?: string): boolean => {
  if (!str) return false
  const reg = /^\d{4}-\d{2}-\d{2}$/
  if (!reg.test(str)) return false
  const d = new Date(str + 'T00:00:00')
  return !isNaN(d.getTime())
}

// Fungsi helper untuk mendapatkan tanggal hari ini (WIB / GMT+7)
const getTodayString = (): string => {
  const tzOffset = 7 * 60 * 60 * 1000 // WIB offset
  const localTime = new Date(Date.now() + tzOffset)
  return localTime.toISOString().split('T')[0]
}

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; mode?: string; q?: string; page?: string; dobel?: string }>
}) {
  const cookieStore = await cookies()
  const token = cookieStore.get('accessToken')?.value

  let payload: any = null
  try {
    payload = token ? await verifyAccessTokenCached(token) : null
  } catch (error) {
    console.error('Error verifying access token:', error)
    redirect('/pos/login')
  }

  if (!payload || !payload.branchId || !payload.userId) {
    redirect('/pos/login')
  }

  const branchId = getPosBranchId(payload, cookieStore)
  const storeInfo = await getReceiptStoreInfo(branchId)
  const params = (await searchParams) || {}
  const mode = params.mode === 'date' ? 'date' : 'shift'
  const fromParam = params.from
  const toParam = params.to
  const qParam = params.q || ''
  const dobelOnly = params.dobel === '1'

  const PAGE_SIZE = 20
  const parsedPage = parseInt(params.page ?? '1', 10)
  const currentPage = Number.isNaN(parsedPage) || parsedPage < 1 ? 1 : parsedPage
  // Pencarian memuat semua hasil yang cocok, jadi pagination hanya aktif saat tidak mencari
  const isPaginated = !qParam.trim()

  // Kolom select dipakai ulang di mode shift & date
  const txColumns = {
    id: transactions.id,
    trxNumber: transactions.trxNumber,
    createdAt: transactions.createdAt,
    payableAmount: transactions.payableAmount,
    paidAmount: transactions.paidAmount,
    changeAmount: transactions.changeAmount,
    status: transactions.status,
    discountAmount: transactions.discountAmount,
    totalAmount: transactions.totalAmount,
    shiftId: transactions.shiftId,
    customerName: customers.name,
    revision: transactions.revision,
  }

  // Satu kotak pencarian melayani tiga hal: nomor struk, nama produk di dalam nota, dan
  // nama customer. Kasir mengetik "bolt" atau "bu ani" tanpa perlu tahu nomor notanya.
  const searchCondition = (term: string) =>
    or(
      ilike(transactions.trxNumber, `%${term}%`),
      transactionHasProduct(term),
      transactionHasCustomer(term),
    )!

  // Multi laci Tahap 2: nota shift laci tempat kasir ini bergabung.
  const { shift: activeShift } = await findCashierOpenShift(db, branchId, payload.userId)

  // Mode shift membutuhkan shift aktif
  if (mode === 'shift' && !activeShift) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[calc(100vh-64px-44px)] p-6 text-center">
        <div className="text-5xl mb-4">⚠️</div>
        <h2 className="text-xl font-bold text-foreground mb-2">Tidak Ada Shift Aktif</h2>
        <p className="text-base text-muted-foreground max-w-sm">
          Tidak ada shift aktif untuk cabang ini. Hubungi manager untuk membuka shift terlebih dahulu.
        </p>
      </div>
    )
  }

  let txList: DbTransactionRow[]
  let totalCount = 0

  if (mode === 'shift' && activeShift) {
    const conditions = [
      eq(transactions.shiftId, activeShift.id),
      eq(transactions.branchId, branchId),
      inArray(transactions.status, ['COMPLETED', 'VOIDED', 'PENDING_VOID']),
    ]
    if (qParam.trim()) {
      conditions.push(searchCondition(qParam.trim()))
    }
    if (dobelOnly) conditions.push(transactionSuspectedDouble())
    const whereClause = and(...conditions)

    if (isPaginated) {
      // Query default: semua transaksi di shift aktif (lintas kasir yang join shift ini), dipaginasi
      const [countResult, rows] = await Promise.all([
        db.select({ total: count() }).from(transactions).where(whereClause),
        db
          .select(txColumns)
          .from(transactions)
          .leftJoin(customers, eq(transactions.customerId, customers.id))
          .where(whereClause)
          .orderBy(desc(transactions.createdAt))
          .limit(PAGE_SIZE)
          .offset((currentPage - 1) * PAGE_SIZE),
      ])
      totalCount = Number(countResult[0]?.total ?? 0)
      txList = rows
    } else {
      // Mode pencarian: muat semua hasil yang cocok
      const rows = await db
        .select(txColumns)
        .from(transactions)
        .leftJoin(customers, eq(transactions.customerId, customers.id))
        .where(whereClause)
        .orderBy(desc(transactions.createdAt))
        .limit(10000)
      txList = rows
      totalCount = rows.length
    }
  } else {
    // Mode date: query berdasarkan rentang tanggal, tanpa filter shiftId
    const todayStr = getTodayString()
    const resolvedFrom = isValidDateString(fromParam) ? fromParam! : todayStr
    const resolvedTo = isValidDateString(toParam) ? toParam! : todayStr

    const fromDate = new Date(resolvedFrom + 'T00:00:00.000+07:00')
    const toDate = new Date(resolvedTo + 'T23:59:59.999+07:00')

    const conditions = [
      eq(transactions.branchId, branchId),
      eq(transactions.cashierId, payload.userId),
      inArray(transactions.status, ['COMPLETED', 'VOIDED', 'PENDING_VOID']),
    ]
    conditions.push(gte(transactions.createdAt, fromDate))
    conditions.push(lte(transactions.createdAt, toDate))

    if (qParam.trim()) {
      conditions.push(searchCondition(qParam.trim()))
    }
    if (dobelOnly) conditions.push(transactionSuspectedDouble())
    const whereClause = and(...conditions)

    if (isPaginated) {
      const [countResult, rows] = await Promise.all([
        db.select({ total: count() }).from(transactions).where(whereClause),
        db
          .select(txColumns)
          .from(transactions)
          .leftJoin(customers, eq(transactions.customerId, customers.id))
          .where(whereClause)
          .orderBy(desc(transactions.createdAt))
          .limit(PAGE_SIZE)
          .offset((currentPage - 1) * PAGE_SIZE),
      ])
      totalCount = Number(countResult[0]?.total ?? 0)
      txList = rows
    } else {
      const rows = await db
        .select(txColumns)
        .from(transactions)
        .leftJoin(customers, eq(transactions.customerId, customers.id))
        .where(whereClause)
        .orderBy(desc(transactions.createdAt))
        .limit(10000)
      txList = rows
      totalCount = rows.length
    }
  }

  const totalPages = isPaginated ? Math.max(1, Math.ceil(totalCount / PAGE_SIZE)) : 1

  const txIds = txList.map((t) => t.id)

  const [allItems, allPayments, twinRows, deliveryRows] = await Promise.all([
    txIds.length > 0
      ? db
          .select({
            id: transactionItems.id,
            transactionId: transactionItems.transactionId,
            productId: transactionItems.productId,
            productName: sql<string>`COALESCE(${transactionItems.productName}, ${products.name})`,
            uomId: transactionItems.uomId,
            uomCode: unitsOfMeasure.code,
            qty: transactionItems.qty,
            unitPrice: transactionItems.unitPrice,
            totalPrice: transactionItems.totalPrice,
            discountAmount: transactionItems.discountAmount,
            priceTier: transactionItems.priceTier,
            productKind: products.productKind,
            ongkirFree: freeShippingOfItemSql(transactionItems.id),
            promoName: promoNameOfItemSql(transactionItems.id),
            discountPercent: manualDiscountPercentOfItemSql(transactionItems.id),
          })
          .from(transactionItems)
          .leftJoin(products, eq(transactionItems.productId, products.id))
          .leftJoin(unitsOfMeasure, eq(transactionItems.uomId, unitsOfMeasure.id))
          // Item yang dihapus lewat koreksi barisnya dipertahankan demi mutasi stok,
          // tapi tidak boleh muncul di nota
          .where(
            and(
              inArray(transactionItems.transactionId, txIds),
              eq(transactionItems.isRemoved, false),
            ),
          )
          // Urutan baris struk = urutan input kasir; tanpa ORDER BY, join membuat urutannya acak
          .orderBy(asc(transactionItems.id))
      : Promise.resolve([]),
    txIds.length > 0
      ? db
          .select({
            id: transactionPayments.id,
            transactionId: transactionPayments.transactionId,
            paymentMethodId: transactionPayments.paymentMethodId,
            paymentMethodName: paymentMethods.name,
            amount: transactionPayments.amount,
          })
          .from(transactionPayments)
          .leftJoin(paymentMethods, eq(transactionPayments.paymentMethodId, paymentMethods.id))
          .where(inArray(transactionPayments.transactionId, txIds))
      : Promise.resolve([]),
    txIds.length > 0
      ? (db.execute(doubleInputTwinsQuery(txIds)) as unknown as Promise<{ id: number; twin_trx_number: string }[]>)
      : Promise.resolve([]),
    txIds.length > 0
      ? db
          .select({
            id: transactions.id,
            sourceIbtId: transactions.sourceIbtId,
            saleMethod: transactions.deliveryMethod,
            transferMethod: interBranchTransfers.deliveryMethod,
          })
          .from(transactions)
          .leftJoin(interBranchTransfers, eq(transactions.sourceIbtId, interBranchTransfers.id))
          .where(inArray(transactions.id, txIds))
      : Promise.resolve([]),
  ])

  const deliveryByTxId = new Map(
    deliveryRows.map((r) => [
      r.id,
      deliveryPrintLine({ fromTransfer: r.sourceIbtId != null, saleMethod: r.saleMethod, transferMethod: r.transferMethod }),
    ]),
  )

  const twinsByTxId = new Map<number, string[]>()
  for (const t of twinRows) {
    const list = twinsByTxId.get(t.id) ?? []
    list.push(t.twin_trx_number)
    twinsByTxId.set(t.id, list)
  }

  const itemsByTxId = new Map<number, TransactionItemDetail[]>()
  for (const item of allItems) {
    const list = itemsByTxId.get(item.transactionId) ?? []
    list.push({
      id: item.id,
      productId: item.productId,
      productName: item.productName ?? 'Produk Tidak Dikenal',
      uomId: item.uomId,
      uomCode: item.uomCode ?? '-',
      qty: item.qty,
      unitPrice: item.unitPrice,
      totalPrice: item.totalPrice,
      discountAmount: item.discountAmount,
      priceTier: item.priceTier,
      productKind: item.productKind,
      ongkirFree: item.ongkirFree === true,
      promoName: item.promoName ?? null,
      discountPercent: item.discountPercent ?? null,
    })
    itemsByTxId.set(item.transactionId, list)
  }

  const paymentsByTxId = new Map<number, TransactionPaymentDetail[]>()
  for (const payment of allPayments) {
    const list = paymentsByTxId.get(payment.transactionId) ?? []
    list.push({
      id: payment.id,
      paymentMethodId: payment.paymentMethodId,
      paymentMethodName: payment.paymentMethodName ?? '-',
      amount: payment.amount,
    })
    paymentsByTxId.set(payment.transactionId, list)
  }

  // Dipakai dialog koreksi untuk menampilkan pilihan satuan pada item yang ditambahkan
  const uomList = await db
    .select({ id: unitsOfMeasure.id, code: unitsOfMeasure.code })
    .from(unitsOfMeasure)

  const transactionsWithDetails: TransactionWithDetails[] = txList.map((tx) => ({
    ...tx,
    createdAt: tx.createdAt.toISOString(),
    items: itemsByTxId.get(tx.id) ?? [],
    payments: paymentsByTxId.get(tx.id) ?? [],
    doubleInputTwins: twinsByTxId.get(tx.id) ?? [],
    delivery: deliveryByTxId.get(tx.id) ?? null,
  }))

  return (
    <TransactionHistoryClient
      transactions={transactionsWithDetails}
      branchName={payload.branchName}
      storeInfo={storeInfo}
      cashierName={payload.userName}
      activeShiftId={activeShift?.id ?? null}
      currentMode={mode}
      currentFrom={mode === 'date' && isValidDateString(fromParam) ? fromParam : undefined}
      currentTo={mode === 'date' && isValidDateString(toParam) ? toParam : undefined}
      currentQ={qParam}
      currentDobel={dobelOnly}
      currentPage={currentPage}
      totalPages={totalPages}
      totalCount={totalCount}
      uoms={uomList}
    />
  )
}
