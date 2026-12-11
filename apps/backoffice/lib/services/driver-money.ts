import { db, branches, sql } from '@/lib/db'
import { webUrlsFromEnv } from '@/lib/web-access'
import { buildDriverMoneyTrips, type DriverMoneyRow } from './driver-money-rules'

// Uang Driver (Setoran, tahap 1 baca-saja; spec docs/work/specs/2026-12-11-uang-driver-setoran-design.md).
// Sumber satu-satunya: view `logistics.bo_driver_money` (migrasi logistics 0031). bo_app tidak membaca tabel logistics lain.

/** Uang driver truk & antar sendiri: siap diterima (trip Selesai) dan trip belum selesai (terkunci). */
export async function listDriverMoney(params: { branchId: number | null; now?: Date }) {
  const [rows, branchRows] = await Promise.all([
    // Nama karyawan dari hris.employees (izin kolom id, name saja; roles.sql).
    db.execute(sql`
      SELECT m.source, m.payment_id, m.trip_id, m.trip_number, m.trip_done, m.trip_finished_at, m.store, m.kasir_branch_id,
        m.method, m.bill_amount, m.received_amount, m.proof_file_id, m.stop_id, m.recorded_at, m.notes,
        ce.name AS carrier_name,
        (SELECT string_agg(e.name, ', ' ORDER BY u.ord) FROM unnest(m.crew_employee_ids) WITH ORDINALITY AS u(id, ord)
          JOIN hris.employees e ON e.id = u.id) AS crew_names,
        m.branch_cash_received_at, re.name AS branch_cash_receiver_name
      FROM logistics.bo_driver_money m
      LEFT JOIN hris.employees ce ON ce.id = m.carrier_employee_id
      LEFT JOIN hris.employees re ON re.id = m.branch_cash_receiver_employee_id
      ORDER BY m.recorded_at`),
    db.select({ id: branches.id, name: branches.name }).from(branches),
  ])
  const urls = webUrlsFromEnv()
  return buildDriverMoneyTrips(rows as unknown as DriverMoneyRow[], {
    branchNames: new Map(branchRows.map((b) => [b.id, b.name])),
    webBase: urls.logistik ?? urls.hris ?? null,
    branchId: params.branchId,
    now: params.now ?? new Date(),
  })
}
