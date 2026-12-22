import type { SQL } from 'drizzle-orm'
import {
  db, hotelStays, pets, customers, products, transactions, transactionItems, branches,
  eq, and, or, ilike, inArray, gte, lt, asc, desc, sql,
} from '../db'
import type { HotelActiveRow, HotelBilledRow, HotelCancelledRow, HotelReportBase } from './hotel-report-summary'
import { hotelDays, hotelTicketNumber, overdueDays, type HotelStayStatus } from '../hotel-stay-rules'
import { netLineAmount } from '../line-net-value'
import { phoneSearchDigits } from '../phone'

// Riwayat Hotel Kucing (Back Office), baca-saja. Uangnya dibaca dari nota, tidak dihitung ulang dari harga.
// Lihat docs/work/specs/2026-12-22-hotel-kucing-design.md bagian 11.

export interface HotelReportFilters {
  /** Batas cabang dari hak akses (scopeFilter); undefined = semua cabang. */
  branchScope?: SQL
  branchId?: number
  /** `to` eksklusif. */
  from: Date
  to: Date
  payment?: 'LUNAS' | 'BELUM'
  q?: string
}

const baseColumns = {
  id: hotelStays.id,
  status: hotelStays.status,
  branchId: hotelStays.branchId,
  branchName: branches.name,
  petName: pets.name,
  petSpecies: pets.species,
  ownerName: customers.name,
  ownerPhone: customers.phone,
  serviceName: products.name,
  checkedInAt: hotelStays.checkedInAt,
}

function baseOf(r: Omit<HotelReportBase, 'ticketNumber' | 'status'> & { status: string }): HotelReportBase {
  return {
    id: r.id, ticketNumber: hotelTicketNumber(r.id), status: r.status as HotelStayStatus, branchId: r.branchId, branchName: r.branchName,
    petName: r.petName, petSpecies: r.petSpecies, ownerName: r.ownerName, ownerPhone: r.ownerPhone,
    serviceName: r.serviceName, checkedInAt: r.checkedInAt,
  }
}

function commonWhere(filters: Pick<HotelReportFilters, 'branchScope' | 'branchId' | 'q'>, withNota: boolean): SQL | undefined {
  const q = filters.q?.trim()
  const digits = phoneSearchDigits(q)
  const like = `%${(q ?? '').replace(/[\\%_]/g, '\\$&')}%`
  return and(
    filters.branchScope,
    filters.branchId ? eq(hotelStays.branchId, filters.branchId) : undefined,
    q
      ? or(
          ilike(pets.name, like),
          ilike(customers.name, like),
          sql`('HOTEL-' || ${hotelStays.id}) ILIKE ${like}`,
          withNota ? ilike(transactions.trxNumber, like) : undefined,
          digits.length >= 3
            ? sql`regexp_replace(regexp_replace(COALESCE(${customers.phone}, ''), '\\D', '', 'g'), '^62', '0') LIKE ${`%${digits}%`}`
            : undefined,
        )
      : undefined,
  )
}

const debtRemaining = sql<number>`COALESCE((
  SELECT SUM(cd.remaining_amount) FROM petshop.customer_debts cd
  WHERE cd.transaction_id = ${hotelStays.transactionId} AND cd.status <> 'VOIDED'
), 0)::integer`

/** Kucing yang sudah keluar dan bernota, menurut tanggal nota. Nota batal tidak ikut: catatannya sudah lepas dari nota. */
export async function listBilledHotelStays(filters: HotelReportFilters): Promise<HotelBilledRow[]> {
  const refundOf = (column: 'qty' | 'refund_amount') => sql<number>`COALESCE((
    SELECT SUM(ri.${sql.raw(column)}) FROM petshop.return_items ri
    JOIN petshop.returns r ON r.id = ri.return_id AND r.cancelled_at IS NULL
    WHERE ri.transaction_item_id = ${hotelStays.transactionItemId}
  ), 0)::integer`
  const rows = await db
    .select({
      ...baseColumns,
      trxNumber: transactions.trxNumber,
      billedAt: transactions.createdAt,
      checkedOutAt: hotelStays.checkedOutAt,
      qty: transactionItems.qty,
      totalPrice: transactionItems.totalPrice,
      payableAmount: transactions.payableAmount,
      // Barang yang dihapus lewat Koreksi tidak ikut membagi diskon nota (sama dengan hitungan retur).
      linesTotal: sql<number>`COALESCE((
        SELECT SUM(ti.total_price) FROM petshop.transaction_items ti
        WHERE ti.transaction_id = ${hotelStays.transactionId} AND ti.is_removed = false
      ), 0)::integer`,
      returnedDays: refundOf('qty'),
      refunded: refundOf('refund_amount'),
      groomingNames: sql<string | null>`(
        SELECT string_agg(p.name, ', ' ORDER BY g.id) FROM petshop.hotel_stay_groomings g
        JOIN petshop.products p ON p.id = g.product_id
        WHERE g.hotel_stay_id = ${hotelStays.id} AND g.status = 'TERCATAT'
      )`,
      debtRemaining,
    })
    .from(hotelStays)
    .innerJoin(transactions, eq(transactions.id, hotelStays.transactionId))
    .innerJoin(transactionItems, eq(transactionItems.id, hotelStays.transactionItemId))
    .innerJoin(branches, eq(branches.id, hotelStays.branchId))
    .innerJoin(pets, eq(pets.id, hotelStays.petId))
    .innerJoin(customers, eq(customers.id, hotelStays.customerId))
    .innerJoin(products, eq(products.id, hotelStays.productId))
    .where(and(
      commonWhere(filters, true),
      inArray(hotelStays.status, ['SELESAI', 'DIRETUR']),
      gte(transactions.createdAt, filters.from),
      lt(transactions.createdAt, filters.to),
      filters.payment === 'LUNAS' ? sql`${debtRemaining} <= 0` : undefined,
      filters.payment === 'BELUM' ? sql`${debtRemaining} > 0` : undefined,
    ))
    .orderBy(desc(transactions.createdAt), asc(hotelStays.id))

  return rows.map((r) => {
    const price = netLineAmount(r.totalPrice, r.payableAmount, Number(r.linesTotal))
    const refunded = Number(r.refunded)
    return {
      ...baseOf(r),
      trxNumber: r.trxNumber, billedAt: r.billedAt, checkedOutAt: r.checkedOutAt,
      days: Number(r.qty), returnedDays: Number(r.returnedDays),
      price, refunded, net: price - refunded,
      groomingNames: r.groomingNames, isPaid: Number(r.debtRemaining) <= 0,
    }
  })
}

/** Kucing yang masih menginap atau perlu nota ulang SEKARANG; tidak bergantung periode. */
export async function listActiveHotelStays(
  filters: Pick<HotelReportFilters, 'branchScope' | 'branchId' | 'q'>, now = new Date(),
): Promise<HotelActiveRow[]> {
  const rows = await db
    .select({ ...baseColumns, plannedOutOn: hotelStays.plannedOutOn, billedDays: hotelStays.billedDays })
    .from(hotelStays)
    .innerJoin(branches, eq(branches.id, hotelStays.branchId))
    .innerJoin(pets, eq(pets.id, hotelStays.petId))
    .innerJoin(customers, eq(customers.id, hotelStays.customerId))
    .innerJoin(products, eq(products.id, hotelStays.productId))
    .where(and(commonWhere(filters, false), inArray(hotelStays.status, ['MENGINAP', 'PERLU_NOTA'])))
    .orderBy(asc(hotelStays.plannedOutOn), asc(hotelStays.id))
  return rows.map((r) => ({
    ...baseOf(r),
    plannedOutOn: r.plannedOutOn,
    days: r.billedDays ?? hotelDays(r.checkedInAt, now),
    overdueDays: r.status === 'MENGINAP' ? overdueDays(r.plannedOutOn, now) : 0,
  }))
}

/** Catatan menginap yang dibatalkan, menurut tanggal batal. */
export async function listCancelledHotelStays(filters: Omit<HotelReportFilters, 'payment'>): Promise<HotelCancelledRow[]> {
  const rows = await db
    .select({ ...baseColumns, cancelledAt: hotelStays.cancelledAt, cancelReason: hotelStays.cancelReason })
    .from(hotelStays)
    .innerJoin(branches, eq(branches.id, hotelStays.branchId))
    .innerJoin(pets, eq(pets.id, hotelStays.petId))
    .innerJoin(customers, eq(customers.id, hotelStays.customerId))
    .innerJoin(products, eq(products.id, hotelStays.productId))
    .where(and(
      commonWhere(filters, false),
      eq(hotelStays.status, 'DIBATALKAN'),
      gte(hotelStays.cancelledAt, filters.from),
      lt(hotelStays.cancelledAt, filters.to),
    ))
    .orderBy(desc(hotelStays.cancelledAt), asc(hotelStays.id))
  return rows.map((r) => ({ ...baseOf(r), cancelledAt: r.cancelledAt, cancelReason: r.cancelReason }))
}
