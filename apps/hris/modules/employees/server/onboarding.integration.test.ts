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
let registration: typeof import('./registration');
let actorOf: (employeeId: number) => Promise<Actor>;
let ids: { gm: number; hr: number; gmAccount: number; branch: number; kasirPosition: number };

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]);
const photo = () => new File([PNG], 'wajah.png', { type: 'image/png' });

const form = (over: Record<string, unknown> = {}) => ({
  name: 'BUDI SANTOSO HILMAN', birthPlace: 'Bekasi', birthDate: '1999-05-06', gender: 'MALE', religion: 'Islam',
  maritalStatus: 'Belum menikah', dependents: 0, education: 'SMA/SMK', nationalId: '3201000000000001', phone: '081200000001',
  address: 'Jl. Contoh No. 1', emergencyContactName: 'Ibu Budi', emergencyContactPhone: '081200000002', emergencyContactRelation: 'Ibu',
  bankName: 'BCA', bankAccountNumber: '1234567890', bankAccountHolder: 'Budi Santoso', branchId: ids.branch, joinedOn: '2026-10-01', ...over,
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
    registration = await import('./registration');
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
    expect(await onboarding.submitOnboarding(account, form({ joinedOn: '' }), photo()))
      .toMatchObject({ ok: false, error: 'Tanggal mulai bekerja wajib diisi.' });
    expect(await onboarding.submitOnboarding(account, form({ joinedOn: '2999-01-01' }), photo())).toMatchObject({ ok: false, status: 400 });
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
    expect(await onboarding.approvedEmailNotice(target.accountId!)).toBe('budisantoso2@hammielion.com');
    await onboarding.markEmailNoticeSeen(target.accountId!);
    expect(await onboarding.approvedEmailNotice(target.accountId!)).toBeNull();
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

  describe('link pendaftaran (karyawan tanpa akun kasir)', () => {
    const regForm = (n: number, over: Record<string, unknown> = {}) => form({
      name: `Sari Wulandari Putri`, nationalId: `32010000000009${String(n).padStart(2, '0')}`, phone: `0812999900${String(n).padStart(2, '0')}`,
      joinedOn: '2025-02-03', ...over,
    });
    const send = (code: unknown, data: Record<string, unknown>, password: unknown = 'rahasia-panjang', key = 'hp-1') =>
      registration.submitRegistration({ code, data, password, photo: photo(), clientKey: key });
    let code = '';

    it('mati bawaan; hanya jabatan berhak penuh yang menyalakan; kode salah/lama ditolak', async () => {
      const gm = await actorOf(ids.gm);
      const hr = await actorOf(ids.hr);
      expect(await registration.registrationLinkState(gm)).toMatchObject({ ok: true, data: { enabled: false, code: null } });
      expect(await registration.changeRegistrationLink(hr, 'enable')).toMatchObject({ ok: false, status: 403 });
      const on = await registration.changeRegistrationLink(gm, 'enable');
      if (!on.ok) throw new Error(on.error);
      expect(on.data.code).toMatch(/^[a-z2-9]{12}$/);
      const old = on.data.code!;
      expect(await send('salahsalah12', regForm(1))).toMatchObject({ ok: false, status: 404 });
      const again = await registration.changeRegistrationLink(gm, 'regenerate');
      if (!again.ok) throw new Error(again.error);
      expect(again.data.code).not.toBe(old);
      expect(await registration.registrationOpen(old)).toBe(false);
      code = again.data.code!;
      expect(await registration.registrationOpen(code)).toBe(true);
    });

    it('kirim: tanpa akun, password di-hash, tanggal mulai bekerja tersimpan; password pendek ditolak', async () => {
      registration.resetRegistrationThrottle();
      expect(await send(code, regForm(1), 'pendek')).toMatchObject({ ok: false, status: 400 });
      const sent = await send(code, regForm(1));
      expect(sent).toMatchObject({ ok: true, data: { name: 'Sari Wulandari Putri', proposedLoginEmail: 'sariwulandari@hammielion.com' } });
      const [row] = await sql`select account_id, via_registration, registration_password_hash, joined_on::text
        from hris.onboarding_submissions where proposed_login_email = 'sariwulandari@hammielion.com'`;
      expect(row).toMatchObject({ account_id: null, via_registration: true, joined_on: '2025-02-03' });
      expect(String(row.registration_password_hash)).toMatch(/^\$argon2/);
      const [file] = await sql`select f.uploaded_by_account_id from hris.files f
        join hris.onboarding_submissions o on o.photo_file_id = f.id where o.proposed_login_email = 'sariwulandari@hammielion.com'`;
      expect(file.uploaded_by_account_id).toBeNull();
      const list = await onboarding.listOnboarding(await actorOf(ids.gm));
      if (!list.ok) throw new Error(list.error);
      const shown = list.data.find((r) => r.proposedLoginEmail === 'sariwulandari@hammielion.com')!;
      expect(shown).toMatchObject({ viaRegistration: true, identity: null });
      expect('registrationPasswordHash' in shown).toBe(false);
    });

    it('setuju: akun pusat baru dengan email login + password pilihan pendaftar; salinan hash dihapus', async () => {
      const gm = await actorOf(ids.gm);
      const list = await onboarding.listOnboarding(gm);
      if (!list.ok) throw new Error(list.error);
      const target = list.data.find((r) => r.proposedLoginEmail === 'sariwulandari@hammielion.com')!;
      const approved = await onboarding.approveOnboarding(gm, target.id, {
        positionId: ids.kasirPosition, workStatus: 'TRAINING', joinedOn: '2025-02-03', branchId: ids.branch,
      });
      if (!approved.ok) throw new Error(approved.error);
      const [row] = await sql`select account_id, registration_password_hash from hris.onboarding_submissions where id = ${target.id}`;
      expect(row.registration_password_hash).toBeNull();
      const [account] = await sql`select a.username, a.email, a.login_email, a.must_change_password, a.is_active, l.local_user_id
        from auth.accounts a join auth.account_links l on l.account_id = a.id and l.app_code = 'hris' where a.id = ${row.account_id}`;
      expect(account).toMatchObject({
        username: null, email: null, login_email: 'sariwulandari@hammielion.com', must_change_password: false, is_active: true,
        local_user_id: approved.data.employeeId,
      });
      const { passwordLogin } = await import('@petshop/auth');
      const { getAuthSql } = await import('@/lib/auth');
      const login = await passwordLogin(getAuthSql(), {
        appCode: 'hris', identifier: 'sariwulandari@hammielion.com', password: 'rahasia-panjang', deviceLabel: 'tes',
      });
      expect(login).toMatchObject({ ok: true });
    });

    it('NIK ganda ditolak; tolak pendaftaran menghapusnya; formulir akun kasir tidak bisa ditolak', async () => {
      registration.resetRegistrationThrottle();
      expect(await send(code, regForm(1, { phone: '081299990099' }))).toMatchObject({ ok: false, status: 409 });
      const sent = await send(code, regForm(2, { name: 'Orang Asing' }));
      if (!sent.ok) throw new Error(sent.error);
      const gm = await actorOf(ids.gm);
      const [row] = await sql`select id from hris.onboarding_submissions where proposed_login_email = ${sent.data.proposedLoginEmail}`;
      expect(await onboarding.rejectRegistration(await actorOf(ids.hr), row.id, 'bukan karyawan kami')).toMatchObject({ ok: false, status: 403 });
      expect(await onboarding.rejectRegistration(gm, row.id, 'bukan karyawan kami')).toMatchObject({ ok: true });
      expect(await sql`select 1 from hris.onboarding_submissions where id = ${row.id}`).toHaveLength(0);
      const [pos] = await sql`select id from hris.onboarding_submissions where not via_registration limit 1`;
      expect(await onboarding.rejectRegistration(gm, pos.id, 'coba tolak')).toMatchObject({ ok: false, status: 409 });
    });

    it('batas percobaan per perangkat; link dimatikan = tidak bisa mendaftar', async () => {
      registration.resetRegistrationThrottle();
      for (let i = 0; i < 10; i += 1) await send(code, regForm(3, { address: '' }), 'rahasia-panjang', 'hp-banjir');
      expect(await send(code, regForm(3), 'rahasia-panjang', 'hp-banjir'))
        .toMatchObject({ ok: false, error: expect.stringContaining('Terlalu banyak percobaan') });
      expect(await send(code, regForm(3), 'rahasia-panjang', 'hp-lain')).toMatchObject({ ok: true });
      await registration.changeRegistrationLink(await actorOf(ids.gm), 'disable');
      expect(await send(code, regForm(4), 'rahasia-panjang', 'hp-lain3')).toMatchObject({ ok: false, status: 404 });
    });
  });
});
