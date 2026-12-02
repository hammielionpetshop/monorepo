import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import postgres from 'postgres'
import { passwordLogin, startVerifiedPinSession, validateSession } from '../../auth/src/sessions.ts'
import { accountsWithoutLoginEmail, approveLoginEmail, setLegacyLoginDisabled } from '../../auth/src/login-email.ts'

// Email login baku @hammielion.com + sakelar "matikan login lama" (keputusan owner 2026-12-02). Nama karangan.
const requireAuth = createRequire(new URL('../../auth/package.json', import.meta.url))
const argon2 = requireAuth('argon2')
const { drizzle } = requireAuth('drizzle-orm/postgres-js')
const { migrate } = requireAuth('drizzle-orm/postgres-js/migrator')
const migrationDirectory = new URL('../../auth/src/migrations/', import.meta.url)
const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL
const databaseName = `auth_login_email_test_${process.pid}_${Date.now()}`
const policy = { role: 'KASIR', ttlMs: 86_400_000 }
const password = 'password-uji-lama'
let sql, admin, passwordHash

async function account(username, values = {}, apps = ['backoffice']) {
  const [row] = await sql`insert into auth.accounts ${sql({
    username, email: `${username}@contoh.test`, password_hash: passwordHash, must_change_password: false, ...values,
  })} returning id`
  for (const app of apps) {
    await sql`insert into auth.account_links (account_id, app_code, local_user_id) values (${row.id}, ${app}, ${row.id})`
  }
  return row.id
}

const login = (identifier, appCode = 'backoffice', extra = {}) =>
  passwordLogin(sql, { identifier, password, appCode, backoffice: policy, ...extra })

describe.skipIf(!ADMIN_URL)('email login baru dan sakelar login lama', () => {
  beforeAll(async () => {
    const url = new URL(ADMIN_URL)
    url.pathname = '/postgres'
    admin = postgres(url.toString(), { max: 1, onnotice: () => {} })
    await admin.unsafe(`create database "${databaseName}"`)
    url.pathname = `/${databaseName}`
    sql = postgres(url.toString(), { max: 8, onnotice: () => {} })
    const migrationClient = postgres(url.toString(), { max: 1, onnotice: () => {} })
    await migrate(drizzle(migrationClient), { migrationsFolder: fileURLToPath(migrationDirectory), migrationsSchema: 'drizzle', migrationsTable: '__migrations_auth' })
    await migrationClient.end()
    passwordHash = await argon2.hash(password)
  })

  beforeEach(async () => {
    await sql`truncate auth.recovery_codes, auth.recovery_tickets, auth.recovery_throttles, auth.provisioning_requests, auth.audit_events, auth.login_events,
      auth.session_app_access, auth.sessions, auth.account_links, auth.accounts restart identity`
    await sql`update auth.login_policy set legacy_login_disabled = false, changed_at = null, changed_by_account_id = null`
  })

  afterAll(async () => {
    if (sql) await sql.end()
    if (admin) {
      if (/^auth_login_email_test_\d+_\d+$/.test(databaseName)) await admin.unsafe(`drop database if exists "${databaseName}"`)
      await admin.end()
    }
  })

  it('migrasi membuat satu baris sakelar yang bawaannya MATI', async () => {
    const rows = await sql`select * from auth.login_policy`
    expect(rows).toHaveLength(1)
    expect(rows[0].legacy_login_disabled).toBe(false)
  })

  it('persetujuan: email baru berlaku + tautan HRIS; login lama tetap jalan selama sakelar mati', async () => {
    const owner = await account('pemilik', { legacy_login_exempt: true }, ['backoffice', 'hris'])
    const staff = await account('kasirlama')
    const approved = await approveLoginEmail(sql, { accountId: staff, employeeId: 77, loginEmail: 'budisantoso@hammielion.com', actorAccountId: owner })
    expect(approved).toMatchObject({ ok: true, changed: true })
    const [link] = await sql`select local_user_id from auth.account_links where account_id = ${staff} and app_code = 'hris'`
    expect(link.local_user_id).toBe(77)
    expect((await login('BudiSantoso@hammielion.com')).ok).toBe(true)
    expect((await login('kasirlama')).ok).toBe(true)
    expect((await login('kasirlama@contoh.test')).ok).toBe(true)
    // Aman diulang.
    expect(await approveLoginEmail(sql, { accountId: staff, employeeId: 77, loginEmail: 'budisantoso@hammielion.com', actorAccountId: owner }))
      .toMatchObject({ ok: true, changed: false })
  })

  it('email yang sudah dipakai akun lain (email lama atau email baru) ditolak', async () => {
    const owner = await account('pemilik', {}, ['backoffice', 'hris'])
    await account('lain', { email: 'rizalmaulana@hammielion.com' })
    const staff = await account('staf')
    expect(await approveLoginEmail(sql, { accountId: staff, employeeId: 5, loginEmail: 'rizalmaulana@hammielion.com', actorAccountId: owner }))
      .toMatchObject({ ok: false, code: 'EMAIL_TAKEN' })
    expect(await approveLoginEmail(sql, { accountId: staff, employeeId: 5, loginEmail: 'bukan format@x.com', actorAccountId: owner }))
      .toMatchObject({ ok: false, code: 'INVALID_REQUEST' })
    expect(await approveLoginEmail(sql, { accountId: owner, employeeId: 6, loginEmail: 'pemilikbaru@hammielion.com', actorAccountId: owner }))
      .toMatchObject({ ok: false, code: 'SELF_FORBIDDEN' })
  })

  it('sakelar NYALA: login lama ditolak, email baru & akun dikecualikan tetap masuk, PIN tidak terpengaruh', async () => {
    const owner = await account('pemilik', { legacy_login_exempt: true }, ['backoffice', 'hris'])
    const ready = await account('siap')
    const notReady = await account('belum')
    await approveLoginEmail(sql, { accountId: ready, employeeId: 10, loginEmail: 'siapsedia@hammielion.com', actorAccountId: owner })
    expect((await accountsWithoutLoginEmail(sql)).map((a) => a.username)).toEqual(['belum'])

    expect(await setLegacyLoginDisabled(sql, { disabled: true, actorAccountId: owner })).toMatchObject({ ok: true, changed: true })
    expect(await login('siap')).toMatchObject({ ok: false, code: 'LEGACY_LOGIN_DISABLED' })
    expect(await login('belum@contoh.test')).toMatchObject({ ok: false, code: 'LEGACY_LOGIN_DISABLED' })
    expect((await login('siapsedia@hammielion.com')).ok).toBe(true)
    expect((await login('siapsedia@hammielion.com', 'gateway')).ok).toBe(true)
    expect((await login('pemilik')).ok).toBe(true)
    // Password salah tetap pesan umum (tidak membuka info sakelar) dan tetap dihitung salah.
    expect(await passwordLogin(sql, { identifier: 'belum', password: 'salah-sekali', appCode: 'backoffice', backoffice: policy }))
      .toMatchObject({ ok: false, code: 'INVALID_CREDENTIALS' })
    // Login PIN kasir (adapter backoffice sudah memverifikasi PIN) tidak lewat sakelar.
    const pin = await startVerifiedPinSession(sql, { accountId: notReady, localUserId: notReady, backoffice: policy })
    expect(pin.ok).toBe(true)
    expect(await validateSession(sql, pin.token, 'backoffice')).toMatchObject({ ok: true })

    // Bisa dimatikan lagi.
    expect(await setLegacyLoginDisabled(sql, { disabled: false, actorAccountId: owner })).toMatchObject({ ok: true, changed: true })
    expect((await login('belum')).ok).toBe(true)
    const audit = await sql`select action from auth.audit_events where action = 'LOGIN_POLICY_CHANGED'`
    expect(audit).toHaveLength(2)
  })

  it('menyalakan ditolak bila pelaku sendiri akan terkunci', async () => {
    const actor = await account('gmbaru', {}, ['backoffice', 'hris'])
    expect(await setLegacyLoginDisabled(sql, { disabled: true, actorAccountId: actor })).toMatchObject({ ok: false, code: 'SELF_LOCKOUT' })
    const [row] = await sql`select legacy_login_disabled from auth.login_policy`
    expect(row.legacy_login_disabled).toBe(false)
  })

  it('sesi formulir HRIS: akun kasir tanpa tautan HRIS dapat sesi tanpa akses; dikecualikan & tanpa tanda tetap ditolak', async () => {
    await account('kasirbaru')
    await account('developer', { legacy_login_exempt: true })
    expect(await login('kasirbaru', 'hris')).toMatchObject({ ok: false, code: 'APP_ACCESS_DENIED' })
    const onboarding = await login('kasirbaru', 'hris', { hrisOnboarding: true })
    expect(onboarding.ok).toBe(true)
    expect(await validateSession(sql, onboarding.token, 'hris')).toMatchObject({ ok: false, code: 'ACCESS_EXPIRED' })
    expect(await login('developer', 'hris', { hrisOnboarding: true })).toMatchObject({ ok: false, code: 'APP_ACCESS_DENIED' })
  })
})
