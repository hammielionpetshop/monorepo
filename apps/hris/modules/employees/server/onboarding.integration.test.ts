import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Actor } from '@/modules/access';

// Formulir data karyawan + email login baru (keputusan owner 2026-12-02) dengan akun pusat sungguhan.
// Jalan bila ROLES_TEST_ADMIN_URL diisi. Nama dan angka karangan (repo publik).
const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL;
const databaseName = `hris_onboarding_svc_${process.pid}_${Date.now()}`;
const root = new URL('../../../../../packages/', import.meta.url);
const requireAuth = createRequire(new URL('auth/package.json', root));

let admin: postgres.Sql;
let sql: postgres.Sql;
let onboarding: typeof import('./onboarding');
let actorOf: (employeeId: number) => Promise<Actor>;
let ids: { gm: number; hr: number; gmAccount: number; branch: number; kasirPosition: number };

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]);
const photo = () => new File([PNG], 'wajah.png', { type: 'image/png' });

const form = (over: Record<string, unknown> = {}) => ({
  name: 'BUDI SANTOSO HILMAN', birthPlace: 'Bekasi', birthDate: '1999-05-06', gender: 'MALE', religion: 'Islam',
  maritalStatus: 'Belum menikah', dependents: 0, education: 'SMA/SMK', nationalId: '3201000000000001', phone: '081200000001',
  address: 'Jl. Contoh No. 1', emergencyContactName: 'Ibu Budi', emergencyContactPhone: '081200000002', emergencyContactRelation: 'Ibu',
  bankName: 'BCA', bankAccountNumber: '1234567890', bankAccountHolder: 'Budi Santoso', branchId: ids.branch, ...over,
});

async function cashierAccount(username: string, extra: Record<string, unknown> = {}) {
  const [row] = await sql`insert into auth.accounts ${sql({ username, email: `${username}@contoh.test`, must_change_password: false, ...extra })} returning id`;
  await sql`insert into auth.account_links (account_id, app_code, local_user_id) values (${row.id}, 'backoffice', ${Number(row.id) + 1000})`;
  return Number(row.id);
}

describe.skipIf(!ADMIN_URL)('formulir data karyawan & email login baru', () => {
  beforeAll(async () => {
    const adminUrl = new URL(ADMIN_URL!);
    adminUrl.pathname = '/postgres';
    admin = postgres(adminUrl.toString(), { max: 1, onnotice: () => {} });
    await admin.unsafe(`create database "${databaseName}"`);
    const url = new URL(ADMIN_URL!);
    url.pathname = `/${databaseName}`;
    sql = postgres(url.toString(), { max: 4, onnotice: () => {} });
    await sql`create schema petshop`;
    await sql`create table petshop.branches (id serial primary key, code varchar(20) not null, name varchar(100) not null, is_active boolean not null default true)`;
    await sql.unsafe(readFileSync(new URL('hris-db/test-stubs/petshop-pos.sql', root), 'utf8'));
    const { drizzle } = requireAuth('drizzle-orm/postgres-js');
    const { migrate } = requireAuth('drizzle-orm/postgres-js/migrator');
    const migrationClient = postgres(url.toString(), { max: 1, onnotice: () => {} });
    await migrate(drizzle(migrationClient), {
      migrationsFolder: fileURLToPath(new URL('auth/src/migrations/', root)), migrationsSchema: 'drizzle', migrationsTable: '__migrations_auth',
    });
    await migrationClient.end();
    const hrisMigrations = new URL('hris-db/src/migrations/', root);
    for (const file of readdirSync(hrisMigrations).filter((f) => f.endsWith('.sql')).sort()) {
      await sql.unsafe(readFileSync(new URL(file, hrisMigrations), 'utf8')).simple();
    }
    const [branch] = await sql`insert into hris.branches (name) values ('Gudang Uji') returning id`;
    const person = async (name: string, position: string) => {
      const [row] = await sql`insert into hris.employees (code, name, joined_on) values (hris.next_employee_code(), ${name}, '2026-01-01') returning id`;
      const [pos] = await sql`select id from hris.positions where name = ${position}`;
      await sql`insert into hris.placements (employee_id, kind, branch_id, position_id, work_status, effective_from)
        values (${row.id}, 'INITIAL', ${branch.id}, ${pos.id}, 'EMPLOYEE', '2026-01-01')`;
      const [account] = await sql`insert into auth.accounts (username, must_change_password, legacy_login_exempt)
        values (${name.toLowerCase().replace(/\s/g, '')}, false, true) returning id`;
      await sql`insert into auth.account_links (account_id, app_code, local_user_id) values (${account.id}, 'hris', ${row.id})`;
      return { employee: Number(row.id), account: Number(account.id) };
    };
    const gm = await person('Gina GM', 'GM');
    const hr = await person('Nadia HR', 'HR');
    const [kasir] = await sql`select id from hris.positions where name = 'Kasir'`;
    ids = { gm: gm.employee, hr: hr.employee, gmAccount: gm.account, branch: Number(branch.id), kasirPosition: Number(kasir.id) };
    // Email lama seseorang sudah memakai alamat yang akan diusulkan → usulan harus mendapat angka 2.
    await cashierAccount('lama', { email: 'budisantoso@hammielion.com' });
    Object.assign(process.env, {
      DATABASE_URL: url.toString(), AUTH_DATABASE_URL: url.toString(), AUTH_COOKIE_ENV: 'local',
      AUTH_CSRF_SECRET: 'rahasia-tes-yang-cukup-panjang-untuk-csrf', AUTH_TRUSTED_ORIGINS: 'http://localhost',
      UPLOAD_DIR: fileURLToPath(new URL(`./.tmp-${databaseName}/`, import.meta.url)),
    });
    onboarding = await import('./onboarding');
    const { loadActor } = await import('@/modules/access');
    const accounts = new Map([[gm.employee, gm.account], [hr.employee, hr.account]]);
    actorOf = (employeeId) => loadActor(accounts.get(employeeId)!, employeeId) as Promise<Actor>;
  }, 300_000);

  afterAll(async () => {
    const { getAuthSql } = await import('@/lib/auth');
    await getAuthSql().end();
    await sql?.end();
    await admin?.unsafe(`drop database if exists "${databaseName}" with (force)`);
    await admin?.end();
    const { rm } = await import('node:fs/promises');
    if (process.env.UPLOAD_DIR?.includes('.tmp-hris_onboarding_svc_')) await rm(process.env.UPLOAD_DIR, { recursive: true, force: true });
  });

  it('kirim: nama dirapikan, email dari 2 kata pertama, duplikat dapat angka; foto wajib; isian wajib', async () => {
    const account = await cashierAccount('kasirbudi');
    expect(await onboarding.submitOnboarding(account, form({ address: '' }), photo())).toMatchObject({ ok: false, error: 'Alamat wajib diisi.' });
    expect(await onboarding.submitOnboarding(account, form(), null)).toMatchObject({ ok: false, status: 400 });
    const sent = await onboarding.submitOnboarding(account, form(), photo());
    expect(sent).toMatchObject({ ok: true, data: { name: 'Budi Santoso Hilman', proposedLoginEmail: 'budisantoso2@hammielion.com' } });
    expect(await onboarding.ownOnboarding(account)).toMatchObject({ status: 'PENDING' });
    expect(await onboarding.submitOnboarding(account, form(), photo())).toMatchObject({ ok: false, status: 409 });
  });

  it('NIK yang sama dari akun kedua (satu orang dua akun) ditolak; nama sama dapat angka berikutnya', async () => {
    const second = await cashierAccount('kasirbudi2');
    expect(await onboarding.submitOnboarding(second, form({ phone: '081200000009' }), photo()))
      .toMatchObject({ ok: false, status: 409, error: expect.stringContaining('NIK') });
    const twin = await onboarding.submitOnboarding(second, form({ nationalId: '3201000000000002', phone: '081200000003' }), photo());
    expect(twin).toMatchObject({ ok: true, data: { proposedLoginEmail: 'budisantoso3@hammielion.com' } });
  });

  it('tandai salah (GM) → HR memperbaiki → kembali menunggu dengan email baru dari nama baru', async () => {
    const gm = await actorOf(ids.gm);
    const hr = await actorOf(ids.hr);
    const list = await onboarding.listOnboarding(gm);
    if (!list.ok) throw new Error(list.error);
    const target = list.data.find((r) => r.proposedLoginEmail === 'budisantoso3@hammielion.com')!;
    expect(await onboarding.markOnboardingNeedsFix(hr, target.id, 'nama salah ketik')).toMatchObject({ ok: false, status: 403 });
    expect(await onboarding.markOnboardingNeedsFix(gm, target.id, 'Nama seharusnya Rizal Maulana')).toMatchObject({ ok: true });
    const fixed = await onboarding.correctOnboarding(hr, target.id, form({ name: 'rizal maulana', nationalId: '3201000000000002', phone: '081200000003' }), null);
    expect(fixed).toMatchObject({ ok: true, data: { proposedLoginEmail: 'rizalmaulana@hammielion.com' } });
    const [row] = await sql`select status, name, fix_note from hris.onboarding_submissions where id = ${target.id}`;
    expect(row).toMatchObject({ status: 'PENDING', name: 'Rizal Maulana', fix_note: null });
  });

  it('setuju: karyawan + penempatan + tautan HRIS + email login baru; HR tidak boleh menyetujui', async () => {
    const gm = await actorOf(ids.gm);
    const hr = await actorOf(ids.hr);
    const list = await onboarding.listOnboarding(gm);
    if (!list.ok) throw new Error(list.error);
    const target = list.data.find((r) => r.proposedLoginEmail === 'budisantoso2@hammielion.com')!;
    const input = { positionId: ids.kasirPosition, workStatus: 'TRAINING' as const, joinedOn: '2026-11-01', branchId: ids.branch };
    expect(await onboarding.approveOnboarding(hr, target.id, input)).toMatchObject({ ok: false, status: 403 });
    const approved = await onboarding.approveOnboarding(gm, target.id, input);
    if (!approved.ok) throw new Error(approved.error);
    const [employee] = await sql`select name, national_id, photo_file_id, joined_on::text from hris.employees where id = ${approved.data.employeeId}`;
    expect(employee).toMatchObject({ name: 'Budi Santoso Hilman', national_id: '3201000000000001', joined_on: '2026-11-01' });
    expect(employee.photo_file_id).toBeTruthy();
    const [account] = await sql`select a.login_email, l.local_user_id from auth.accounts a
      join auth.account_links l on l.account_id = a.id and l.app_code = 'hris' where a.id = ${target.accountId}`;
    expect(account).toMatchObject({ login_email: 'budisantoso2@hammielion.com', local_user_id: approved.data.employeeId });
    expect(await onboarding.approvedEmailNotice(target.accountId)).toBe('budisantoso2@hammielion.com');
    await onboarding.markEmailNoticeSeen(target.accountId);
    expect(await onboarding.approvedEmailNotice(target.accountId)).toBeNull();
    expect(await onboarding.approveOnboarding(gm, target.id, input)).toMatchObject({ ok: false, status: 409 });
  });

  it('email keburu dipakai akun lain saat disetujui → semuanya batal, tidak ada karyawan setengah jadi', async () => {
    const gm = await actorOf(ids.gm);
    const list = await onboarding.listOnboarding(gm);
    if (!list.ok) throw new Error(list.error);
    const target = list.data.find((r) => r.proposedLoginEmail === 'rizalmaulana@hammielion.com')!;
    await sql`update auth.accounts set email = 'rizalmaulana@hammielion.com' where username = 'lama'`;
    const [{ before }] = await sql`select count(*)::int as before from hris.employees`;
    const result = await onboarding.approveOnboarding(gm, target.id, {
      positionId: ids.kasirPosition, workStatus: 'EMPLOYEE', joinedOn: '2026-11-01', branchId: ids.branch,
    });
    expect(result).toMatchObject({ ok: false, status: 409 });
    const [{ after }] = await sql`select count(*)::int as after from hris.employees`;
    expect(after).toBe(before);
    const [row] = await sql`select status from hris.onboarding_submissions where id = ${target.id}`;
    expect(row.status).toBe('PENDING');
  });
});
