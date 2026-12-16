// Butuh Postgres sungguhan dengan dua database yang sudah dimigrasi (job CI `db-migrations`).
// Dilewati bila ROLES_TEST_ADMIN_URL kosong, jadi `pnpm test` biasa tidak memerlukannya.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import postgres from 'postgres'
import { applyRoles } from '../src/apply-roles.mjs'

const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL
const PROD_DB = process.env.ROLES_TEST_DB ?? 'petshop_db'
const STAGING_DB = process.env.ROLES_TEST_STAGING_DB ?? 'petshop_staging'
const TEST_PASSWORD = 'roles-test-password'

const allPasswords = Object.fromEntries(
  ['bo_app', 'order_app', 'hris_app', 'finance_app', 'stg_bo_app', 'stg_order_app', 'stg_hris_app', 'stg_finance_app'].map((role) => [
    `${role.toUpperCase()}_DB_PASSWORD`,
    TEST_PASSWORD,
  ]),
)

function dbUrl(db, role) {
  const url = new URL(ADMIN_URL)
  url.pathname = `/${db}`
  if (role) {
    url.username = role
    url.password = TEST_PASSWORD
  }
  return url.toString()
}

const openClients = []
function connectAs(role, db = PROD_DB) {
  const sql = postgres(dbUrl(db, role), { max: 1, onnotice: () => {} })
  openClients.push(sql)
  return sql
}

const silent = () => {}

describe.skipIf(!ADMIN_URL)('roles.sql', () => {
  beforeAll(async () => {
    await applyRoles(dbUrl(PROD_DB), allPasswords, silent)
    await applyRoles(dbUrl(STAGING_DB), allPasswords, silent)
  })
  afterAll(async () => {
    await Promise.all(openClients.map((client) => client.end()))
  })

  it('aman dijalankan ulang', async () => {
    await expect(applyRoles(dbUrl(PROD_DB), allPasswords, silent)).resolves.toBeUndefined()
  })

  it('hris_app tidak bisa membaca maupun menulis petshop', async () => {
    const sql = connectAs('hris_app')
    await expect(sql`select 1 from petshop.branches limit 1`).rejects.toThrow(/permission denied/)
    await expect(sql`insert into petshop.branches (name) values ('x')`).rejects.toThrow(/permission denied/)
  })

  it('finance_app hanya membaca daftar pintu baca, tidak bisa menulis, tidak membaca hash kata sandi', async () => {
    const sql = connectAs('finance_app')
    await expect(sql`select count(*) from petshop.money_places`).resolves.toBeDefined()
    await expect(sql`select count(*) from hris.payslip_payments`).resolves.toBeDefined()
    await expect(sql`select id, is_active from auth.accounts limit 1`).resolves.toBeDefined()
    await expect(sql`select password_hash from auth.accounts limit 1`).rejects.toThrow(/permission denied/)
    // petshop.transactions sengaja dibuka untuk Laba Rugi (F2-6b, roles.sql); app_settings tidak (menyimpan rahasia).
    await expect(sql`select 1 from petshop.transactions limit 1`).resolves.toBeDefined()
    await expect(sql`select 1 from petshop.app_settings limit 1`).rejects.toThrow(/permission denied/)
    await expect(sql`insert into petshop.branches (name) values ('x')`).rejects.toThrow(/permission denied/)
    await expect(sql`update petshop.money_places set name = name`).rejects.toThrow(/permission denied/)
    await expect(sql`delete from hris.payslip_payments`).rejects.toThrow(/permission denied/)
    // Tutup Bulan (F2-6f): boleh menambah penutupan, tidak boleh mengubah/menghapusnya.
    await expect(sql`update petshop.month_closings set note = note`).rejects.toThrow(/permission denied/)
    await expect(sql`delete from petshop.month_closings`).rejects.toThrow(/permission denied/)
  })

  it('hris_app bisa menulis tabel hris', async () => {
    const sql = connectAs('hris_app')
    const result = sql.begin(async (trx) => {
      await trx`insert into hris.job_runs (name) values ('role-test')`
      throw new Error('rollback')
    })
    await expect(result).rejects.toThrow('rollback')
  })

  it('bo_app membaca petshop tetapi tidak tabel hris (selain nama karyawan)', async () => {
    const sql = connectAs('bo_app')
    await expect(sql`select count(*) from petshop.branches`).resolves.toBeDefined()
    await expect(sql`select 1 from hris.job_runs limit 1`).rejects.toThrow(/permission denied/)
  })

  it('bo_app hanya membaca view Uang Driver di logistics, tanpa tabel logistics dan tanpa menulis', async () => {
    const sql = connectAs('bo_app')
    await expect(sql`select count(*) from logistics.bo_driver_money`).resolves.toBeDefined()
    await expect(sql`select count(*) from logistics.bo_store_deposits`).resolves.toBeDefined()
    await expect(sql`select count(*) from logistics.store_deposits`).rejects.toThrow(/permission denied/)
    await expect(sql`select 1 from logistics.visit_payments limit 1`).rejects.toThrow(/permission denied/)
    await expect(sql`delete from logistics.bo_driver_money`).rejects.toThrow(/permission denied/)
    // Nama pembawa uang: hanya kolom id & name karyawan HRIS.
    await expect(sql`select id, name from hris.employees limit 1`).resolves.toBeDefined()
    await expect(sql`select phone from hris.employees limit 1`).rejects.toThrow(/permission denied/)
    // Tahap 4: penanda tindak lanjut kurang serah saja, tanpa nominal / alasan.
    await expect(sql`select money_check_source, money_check_payment_id, status from hris.other_deductions limit 1`).resolves.toBeDefined()
    await expect(sql`select amount from hris.other_deductions limit 1`).rejects.toThrow(/permission denied/)
    await expect(sql`select source, payment_id, voided_at from hris.short_handover_settlements limit 1`).resolves.toBeDefined()
    await expect(sql`select note from hris.short_handover_settlements limit 1`).rejects.toThrow(/permission denied/)
  })

  it('bo_app membaca jadwal shift HRIS (jam tutup toko) tanpa nama dan alasan', async () => {
    const sql = connectAs('bo_app')
    await expect(sql`select id, kasir_branch_id, merged_into_branch_id, active from hris.branches limit 1`).resolves.toBeDefined()
    await expect(sql`select name from hris.branches limit 1`).rejects.toThrow(/permission denied/)
    await expect(sql`select id, branch_id, position, active from hris.work_shifts limit 1`).resolves.toBeDefined()
    await expect(sql`select name from hris.work_shifts limit 1`).rejects.toThrow(/permission denied/)
    await expect(sql`select shift_id, end_time, effective_from, effective_until, cancelled_at from hris.work_shift_versions limit 1`).resolves.toBeDefined()
    await expect(sql`select reason from hris.work_shift_versions limit 1`).rejects.toThrow(/permission denied/)
  })

  it('bo_app membaca bukti PO Internal sudah dibawa truk, tanpa menulis', async () => {
    const sql = connectAs('bo_app')
    await expect(sql`select count(*) from logistics.bo_transfer_departures`).resolves.toBeDefined()
    await expect(sql`insert into logistics.delivery_note_events (note_id, kind) values (0, 'LOADED')`).rejects.toThrow(/permission denied/)
  })

  it('bo_app membaca penanda kunci absen HRIS tanpa catatan pembuka', async () => {
    const sql = connectAs('bo_app')
    await expect(sql`select id, employee_id, start_date from hris.attendance_locks limit 1`).resolves.toBeDefined()
    await expect(sql`select lock_id from hris.attendance_lock_openings limit 1`).resolves.toBeDefined()
    await expect(sql`select note from hris.attendance_lock_openings limit 1`).rejects.toThrow(/permission denied/)
    await expect(sql`insert into hris.attendance_lock_openings (lock_id) values (0)`).rejects.toThrow(/permission denied/)
  })

  it('hris_app membaca penerimaan Uang Driver hanya lewat view logistics', async () => {
    const sql = connectAs('hris_app')
    await expect(sql`select count(*) from logistics.pos_driver_money_lines`).resolves.toBeDefined()
    await expect(sql`select count(*) from logistics.pos_driver_money_closures`).resolves.toBeDefined()
    await expect(sql`select 1 from petshop.driver_money_receipts limit 1`).rejects.toThrow(/permission denied/)
    await expect(sql`select 1 from petshop.driver_money_marks limit 1`).rejects.toThrow(/permission denied/)
  })

  it('order_app tidak bisa membaca hris', async () => {
    const sql = connectAs('order_app')
    await expect(sql`select count(*) from petshop.branches`).resolves.toBeDefined()
    await expect(sql`select 1 from hris.job_runs limit 1`).rejects.toThrow(/permission denied/)
  })

  it('tabel sesi dan audit auth bisa diakses BO/HRIS tetapi ditolak portal', async () => {
    for (const role of ['bo_app', 'hris_app']) {
      const sql = connectAs(role)
      await expect(sql`select 1 from auth.sessions limit 1`).resolves.toBeDefined()
      await expect(sql`select 1 from auth.session_app_access limit 1`).resolves.toBeDefined()
      await expect(sql`select 1 from auth.login_events limit 1`).resolves.toBeDefined()
      await expect(sql`select 1 from auth.audit_events limit 1`).resolves.toBeDefined()
    }
    const portal = connectAs('order_app')
    await expect(portal`select 1 from auth.sessions limit 1`).rejects.toThrow(/permission denied/)
    await expect(portal`select 1 from auth.session_app_access limit 1`).rejects.toThrow(/permission denied/)
    await expect(portal`select 1 from auth.login_events limit 1`).rejects.toThrow(/permission denied/)
    await expect(portal`select 1 from auth.audit_events limit 1`).rejects.toThrow(/permission denied/)
  })

  it('role staging tidak bisa membuka database produksi, dan sebaliknya', async () => {
    await expect(connectAs('stg_bo_app', PROD_DB)`select 1`).rejects.toThrow(/permission denied for database/)
    await expect(connectAs('bo_app', STAGING_DB)`select 1`).rejects.toThrow(/permission denied for database/)
    await expect(connectAs('stg_bo_app', STAGING_DB)`select count(*) from petshop.branches`).resolves.toBeDefined()
  })
})
