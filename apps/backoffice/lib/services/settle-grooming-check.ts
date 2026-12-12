import { db, sql } from '../db'
import {
  closingFromShifts, estafetAllowed, estafetDeadline, type UnfinishedGroomingItem,
} from './settle-grooming-check-rules'

// Pemeriksaan "Grooming belum selesai" sebelum tutup shift. Aturannya di settle-grooming-check-rules.ts,
// spec docs/work/specs/2026-12-12-blokir-settle-grooming-design.md.

type Executor = Pick<typeof db, 'execute'>

const WIB = 'Asia/Jakarta'

function wibParts(now: Date): { date: string; clock: string } {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: WIB, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone: WIB, hour: '2-digit', minute: '2-digit', hour12: false }).format(now)
  return { date, clock: clock.replace(/^24:/, '00:') }
}

function dateText(value: unknown): string {
  const d = value instanceof Date ? value : new Date(String(value))
  if (isNaN(d.getTime())) return '-'
  return new Intl.DateTimeFormat('id-ID', { timeZone: WIB, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(d)
}

/**
 * Semua grooming yang belum beres di cabang, berapa pun umurnya (keputusan owner: grooming lama yang
 * menggantung ikut menahan). Nota dengan beberapa kucing = satu hal. Antar-jemput yang DIPROSES hanya
 * didaftar sendiri bila kucingnya sudah tidak ada yang dikerjakan (kalau masih ada, cukup notanya).
 */
export async function listUnfinishedGrooming(branchId: number, executor: Executor = db): Promise<UnfinishedGroomingItem[]> {
  const orders = (await executor.execute(sql`
    SELECT go.transaction_id, t.trx_number, c.name AS customer_name, MIN(go.received_at) AS since,
           string_agg(p.name, ', ' ORDER BY go.sequence) AS pets
    FROM petshop.grooming_orders go
    JOIN petshop.transactions t ON t.id = go.transaction_id
    JOIN petshop.pets p ON p.id = go.pet_id
    JOIN petshop.customers c ON c.id = go.customer_id
    WHERE go.branch_id = ${branchId} AND go.status = 'DIKERJAKAN'
    GROUP BY go.transaction_id, t.trx_number, c.name
    ORDER BY MIN(go.received_at)`)) as Record<string, unknown>[]

  const holds = (await executor.execute(sql`
    SELECT h.id, h.held_at, c.name AS customer_name,
           (SELECT string_agg(p.name, ', ' ORDER BY l.ord)
              FROM jsonb_array_elements(h.lines) WITH ORDINALITY AS l(line, ord)
              LEFT JOIN petshop.pets p ON p.id = (l.line->>'petId')::int) AS pets
    FROM petshop.grooming_holds h
    JOIN petshop.customers c ON c.id = h.customer_id
    WHERE h.branch_id = ${branchId} AND h.status = 'DITAHAN'
    ORDER BY h.held_at`)) as Record<string, unknown>[]

  const deliveries = (await executor.execute(sql`
    SELECT d.id, t.trx_number, d.created_at, c.name AS customer_name
    FROM petshop.service_deliveries d
    JOIN petshop.transactions t ON t.id = d.transaction_id
    LEFT JOIN petshop.customers c ON c.id = d.customer_id
    WHERE d.branch_id = ${branchId} AND d.status = 'DIPROSES'
      AND NOT EXISTS (
        SELECT 1 FROM petshop.grooming_orders g WHERE g.transaction_id = d.transaction_id AND g.status = 'DIKERJAKAN'
      )
    ORDER BY d.created_at`)) as Record<string, unknown>[]

  return [
    ...orders.map((r): UnfinishedGroomingItem => ({
      key: `ORDER:${r.transaction_id}`, kind: 'ORDER', reference: String(r.trx_number),
      customerName: (r.customer_name as string | null) ?? null, pets: String(r.pets ?? ''), since: dateText(r.since),
    })),
    ...holds.map((r): UnfinishedGroomingItem => ({
      key: `HOLD:${r.id}`, kind: 'HOLD', reference: `TAHAN-${r.id}`,
      customerName: (r.customer_name as string | null) ?? null, pets: String(r.pets ?? ''), since: dateText(r.held_at),
    })),
    ...deliveries.map((r): UnfinishedGroomingItem => ({
      key: `DELIVERY:${r.id}`, kind: 'DELIVERY', reference: String(r.trx_number),
      customerName: (r.customer_name as string | null) ?? null, pets: '', since: dateText(r.created_at),
    })),
  ]
}

/**
 * Jam tutup toko hari ini dari jadwal shift HRIS (jam pulang shift terakhir versi berlaku). Null bila
 * cabang tidak punya jadwal, atau HRIS tidak bisa dibaca (izin belum diterapkan) — keduanya berarti
 * tanpa estafet. Jangan dipanggil di dalam transaksi: kegagalan baca akan membatalkan transaksinya.
 */
export async function branchClosingTime(branchId: number, date: string, executor: Executor = db): Promise<string | null> {
  try {
    const rows = (await executor.execute(sql`
      SELECT DISTINCT ON (s.id) b.id AS hris_branch_id, s.position, v.end_time::text AS end_time
      FROM hris.branches b
      JOIN hris.work_shifts s ON s.branch_id = b.id AND s.active
      JOIN hris.work_shift_versions v ON v.shift_id = s.id
      WHERE b.kasir_branch_id = ${branchId} AND b.active AND b.merged_into_branch_id IS NULL
        AND v.cancelled_at IS NULL AND v.effective_from <= ${date}::date
        AND (v.effective_until IS NULL OR v.effective_until >= ${date}::date)
      ORDER BY s.id, v.effective_from DESC`)) as Record<string, unknown>[]
    return closingFromShifts(rows.map((r) => ({
      hrisBranchId: Number(r.hris_branch_id), position: Number(r.position), endTime: String(r.end_time),
    })))
  } catch (error) {
    console.error('Jam tutup toko dari HRIS tidak terbaca:', error)
    return null
  }
}

export interface GroomingSettleContext {
  closing: string | null
  /** Jam (WIB) mulai estafet tidak boleh lagi. */
  estafetDeadline: string | null
  canForward: boolean
  now: string
}

export async function groomingSettleContext(branchId: number, now = new Date()): Promise<GroomingSettleContext> {
  const { date, clock } = wibParts(now)
  const closing = await branchClosingTime(branchId, date)
  return { closing, estafetDeadline: estafetDeadline(closing), canForward: estafetAllowed(closing, clock), now: clock }
}
