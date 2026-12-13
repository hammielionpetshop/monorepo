import { db, sql } from '@/lib/db'

export { cashierLockText, lockApplies } from '@/lib/attendance-lock-text'

// Kunci absen 7 hari tidak masuk, tahap 2: akun kasir ikut terkunci (keputusan owner 12 Des 2026,
// spec docs/work/specs/2026-12-12-hris-kunci-absen-7-hari-design.md). Kuncinya sendiri lahir dan
// dibuka di HRIS (hris.attendance_locks + hris.attendance_lock_openings); backoffice hanya membaca.
//
// Jalur: user kasir → akun pusat (auth.account_links 'backoffice') → karyawan HRIS (tautan 'hris'
// akun yang sama) → kunci yang belum dibuka. User kasir tanpa akun pusat/karyawan HRIS tidak terkunci.

type Executor = Pick<typeof db, 'execute'>

export type CashierLock = { lockId: number; startDate: string }

/**
 * Kunci yang masih berlaku untuk user kasir ini, atau null.
 *
 * Gagal membaca (mis. tabel HRIS belum ada di DB ini atau izin baca belum diberikan) dianggap
 * tidak terkunci: lebih baik satu orang lolos daripada semua kasir terkunci karena salah pasang.
 */
export async function findCashierLock(userId: number, executor: Executor = db): Promise<CashierLock | null> {
  try {
    const rows = (await executor.execute(sql`
      SELECT l.id, l.start_date
      FROM auth.account_links b
      JOIN auth.account_links h ON h.account_id = b.account_id AND h.app_code = 'hris' AND h.revoked_at IS NULL
      JOIN hris.attendance_locks l ON l.employee_id = h.local_user_id
      WHERE b.app_code = 'backoffice' AND b.revoked_at IS NULL AND b.local_user_id = ${userId}
        AND NOT EXISTS (SELECT 1 FROM hris.attendance_lock_openings o WHERE o.lock_id = l.id)
      ORDER BY l.id DESC
      LIMIT 1`)) as Record<string, unknown>[]
    const row = rows[0]
    return row ? { lockId: Number(row.id), startDate: isoDate(row.start_date) } : null
  } catch (error) {
    console.error('Kunci absen kasir tidak terbaca, dianggap tidak terkunci:', error)
    return null
  }
}

function isoDate(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  return String(value).slice(0, 10)
}

const TTL_MS = 30_000
const recent = new Map<number, { at: number; lock: CashierLock | null }>()

/**
 * Untuk pemeriksaan sesi di setiap permintaan: hasil disimpan 30 detik per user supaya tidak
 * menambah satu query di tiap request. Kunci lahir sekali sehari dari job HRIS, jadi tunda 30 detik wajar.
 */
export async function findCashierLockCached(userId: number, now: number = Date.now()): Promise<CashierLock | null> {
  const hit = recent.get(userId)
  if (hit && now - hit.at < TTL_MS) return hit.lock
  const lock = await findCashierLock(userId)
  if (recent.size > 5000) recent.clear()
  recent.set(userId, { at: now, lock })
  return lock
}

/** Dipanggil login yang lolos pemeriksaan kunci: kunci yang baru dibuka tidak boleh menendang sesi barunya dari simpanan lama. */
export function forgetCashierLock(userId: number): void {
  recent.delete(userId)
}
