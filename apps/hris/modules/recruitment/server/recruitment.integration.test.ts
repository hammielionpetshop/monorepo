import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Actor } from '@/modules/access';

// Pelamar Kerja (permintaan owner 2026-12-07) dengan database sungguhan. Jalan bila ROLES_TEST_ADMIN_URL diisi.
// Nama dan nomor karangan (repo publik).
const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL;
const databaseName = `hris_recruitment_svc_${process.pid}_${Date.now()}`;
const root = new URL('../../../../../packages/', import.meta.url);
const requireAuth = createRequire(new URL('auth/package.json', root));

let admin: postgres.Sql;
let sql: postgres.Sql;
let recruitment: typeof import('./recruitment');
let mathTest: typeof import('./math-test');
let firstToken = '';
let gm: Actor;
let hr: Actor;

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]);
const photo = () => new File([PNG], 'wajah.png', { type: 'image/png' });
const form = (over: Record<string, unknown> = {}) => ({
  name: 'sari wulandari', birthPlace: 'Bekasi', birthDate: '2001-03-04', gender: 'FEMALE', religion: 'Islam', maritalStatus: 'Belum menikah',
  education: 'SMA/SMK', phone: '0812 0000 0101', address: 'Jl. Contoh No. 2', position: 'Kasir', noExperience: true, experiences: [], ...over,
});
const today = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

describe.skipIf(!ADMIN_URL)('pelamar kerja', () => {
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
    const [branch] = await sql`insert into hris.branches (name) values ('Toko Uji') returning id`;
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
    const gmPerson = await person('Gina GM', 'GM');
    const hrPerson = await person('Nadia HR', 'HR');
    Object.assign(process.env, {
      DATABASE_URL: url.toString(), AUTH_DATABASE_URL: url.toString(), AUTH_COOKIE_ENV: 'local',
      AUTH_CSRF_SECRET: 'rahasia-tes-yang-cukup-panjang-untuk-csrf', AUTH_TRUSTED_ORIGINS: 'http://localhost',
      UPLOAD_DIR: fileURLToPath(new URL(`./.tmp-${databaseName}/`, import.meta.url)),
    });
    recruitment = await import('./recruitment');
    mathTest = await import('./math-test');
    const { loadActor } = await import('@/modules/access');
    gm = (await loadActor(gmPerson.account, gmPerson.employee)) as Actor;
    hr = (await loadActor(hrPerson.account, hrPerson.employee)) as Actor;
  }, 300_000);

  afterAll(async () => {
    const { getAuthSql } = await import('@/lib/auth');
    await getAuthSql().end();
    await sql?.end();
    await admin?.unsafe(`drop database if exists "${databaseName}" with (force)`);
    await admin?.end();
    const { rm } = await import('node:fs/promises');
    if (process.env.UPLOAD_DIR?.includes('.tmp-hris_recruitment_svc_')) await rm(process.env.UPLOAD_DIR, { recursive: true, force: true });
  });

  it('lowongan bawaan tutup (tanpa tanggal); hanya Owner/GM yang bisa mengatur', async () => {
    expect((await recruitment.publicPosting()).open).toBe(false);
    expect(await recruitment.submitApplication({ data: form(), photo: photo(), clientKey: 'a' })).toMatchObject({ ok: false, status: 409 });
    expect(await recruitment.postingSettings(hr)).toMatchObject({ ok: false, status: 403 });
    const t = today();
    const saved = await recruitment.savePosting(gm, {
      opensOn: t, closesOn: t, positions: ['Kasir', 'Pramuniaga', 'Helper Gudang'], operatingHours: '08.00 – 21.00',
      trainingMonths: 2, trainingWages: ['100', '100'], trainingBonus: '50', notes: '',
    });
    expect(saved.ok).toBe(true);
    expect((await recruitment.publicPosting()).open).toBe(true);
  });

  it('kirim lamaran: foto wajib, salinan penjelasan disimpan, lamaran berjalan dengan nomor sama ditolak', async () => {
    expect(await recruitment.submitApplication({ data: form(), photo: null, clientKey: 'b' })).toMatchObject({ ok: false, status: 400 });
    const sent = await recruitment.submitApplication({ data: form(), photo: photo(), clientKey: 'b' });
    expect(sent).toMatchObject({ ok: true, data: { name: 'Sari Wulandari', testToken: expect.any(String) } });
    firstToken = sent.ok ? sent.data.testToken : '';
    expect(await recruitment.submitApplication({ data: form({ phone: '+62 812-0000-0101' }), photo: photo(), clientKey: 'c' }))
      .toMatchObject({ ok: false, status: 409, error: expect.stringContaining('Cek status') });
    const [row] = await sql`select phone, posting_snapshot from hris.job_applications`;
    expect(row.phone).toBe('081200000101');
    expect(row.posting_snapshot).toMatchObject({ trainingWages: [100, 100], trainingBonus: 50 });
  });

  it('tes matematika: urutan bagian, satu kali, dinilai server, kunci salah ditolak', async () => {
    expect(await mathTest.startTestSection({ token: 'kunci-palsu-yang-cukup-panjang-123', section: 'ADD' })).toMatchObject({ ok: false, status: 403 });
    expect(await mathTest.startTestSection({ token: firstToken, section: 'SUBTRACT' })).toMatchObject({ ok: false, status: 409 });
    const started = await mathTest.startTestSection({ token: firstToken, section: 'ADD' });
    expect(started).toMatchObject({ ok: true, data: { seconds: 70, tierUntil: [20, 45, 70] } });
    expect(await mathTest.startTestSection({ token: firstToken, section: 'ADD' })).toMatchObject({ ok: false, status: 409 });
    const pool = started.ok ? started.data.pool : [];
    const q0 = pool[0][0];
    const q1 = pool[0][1];
    const answers = [
      { tier: 0, index: 0, value: q0.a + q0.b, ms: 1200 },
      { tier: 0, index: 1, value: q1.a + q1.b + 1, ms: 2500 },
      { tier: 0, index: 2, value: 1, ms: 90_000 },
    ];
    expect(await mathTest.finishTestSection({ token: firstToken, section: 'ADD', answers })).toMatchObject({ ok: true });
    expect(await mathTest.finishTestSection({ token: firstToken, section: 'ADD', answers })).toMatchObject({ ok: false, status: 409 });
    expect(await mathTest.startTestSection({ token: firstToken, section: 'SUBTRACT' })).toMatchObject({ ok: true, data: { seconds: 70 } });
    const list = await recruitment.listApplications(gm);
    const tests = list.ok ? list.data[0].tests : [];
    expect(tests.map((t) => [t.section, t.finished, t.answered, t.correct])).toEqual([['ADD', true, 2, 1], ['SUBTRACT', false, 0, 0]]);
  });

  it('cek status: nomor WA + tanggal lahir harus cocok; pesan gagal sama', async () => {
    const wrong = await recruitment.checkApplicationStatus({ phone: '081200000101', birthDate: '2001-03-05', clientKey: 's' });
    const unknown = await recruitment.checkApplicationStatus({ phone: '081299999999', birthDate: '2001-03-04', clientKey: 's' });
    expect(wrong).toMatchObject({ ok: false, status: 404 });
    expect(unknown).toEqual(wrong);
    expect(await recruitment.checkApplicationStatus({ phone: '+62812-0000-0101', birthDate: '2001-03-04', clientKey: 's' }))
      .toMatchObject({ ok: true, data: { status: 'NEW', position: 'Kasir', interviewAt: null } });
  });

  it('Owner/GM memanggil interview: jadwal wajib, tampil ke pelamar; catatan internal tidak tampil', async () => {
    const [{ id }] = await sql`select id from hris.job_applications`;
    expect(await recruitment.updateApplication(hr, { id, status: 'INTERVIEW' })).toMatchObject({ ok: false, status: 403 });
    expect(await recruitment.updateApplication(gm, { id, status: 'INTERVIEW', interviewDate: '2026-12-10', interviewTime: '10:00' }))
      .toMatchObject({ ok: false, status: 400 });
    expect(await recruitment.updateApplication(gm, {
      id, status: 'INTERVIEW', interviewDate: '2026-12-10', interviewTime: '10:00', interviewPlace: 'Toko Uji',
      applicantNote: 'Bawa fotokopi KTP', internalNote: 'Kesan awal baik',
    })).toMatchObject({ ok: true });
    const view = await recruitment.checkApplicationStatus({ phone: '081200000101', birthDate: '2001-03-04', clientKey: 's2' });
    expect(view).toMatchObject({
      ok: true, data: { status: 'INTERVIEW', interviewAt: '2026-12-10T03:00:00.000Z', interviewPlace: 'Toko Uji', applicantNote: 'Bawa fotokopi KTP' },
    });
    expect(JSON.stringify(view)).not.toContain('Kesan awal');
    expect(await recruitment.newApplicationCount(gm)).toBe(0);
  });

  it('sesudah ditolak, nomor yang sama boleh melamar lagi dan ditandai pernah melamar', async () => {
    const [{ id }] = await sql`select id from hris.job_applications`;
    expect(await recruitment.updateApplication(gm, { id, status: 'REJECTED' })).toMatchObject({ ok: true });
    expect(await recruitment.checkApplicationStatus({ phone: '081200000101', birthDate: '2001-03-04', clientKey: 's3' }))
      .toMatchObject({ ok: true, data: { status: 'REJECTED', statusText: 'Mohon maaf, Anda belum lolos untuk saat ini.' } });
    expect(await recruitment.submitApplication({ data: form({ position: 'Pramuniaga' }), photo: photo(), clientKey: 'd' })).toMatchObject({ ok: true });
    const list = await recruitment.listApplications(gm);
    expect(list.ok && list.data.map((r) => [r.position, r.otherApplications])).toEqual([['Pramuniaga', 1], ['Kasir', 1]]);
    expect(await recruitment.listApplications(hr)).toMatchObject({ ok: false, status: 403 });
    expect(await recruitment.newApplicationCount(gm)).toBe(1);
    const photoId = list.ok ? list.data[0].photoFileId : '';
    expect(await recruitment.applicationPhotoAllowed(gm, photoId)).toBe(true);
    expect(await recruitment.applicationPhotoAllowed(hr, photoId)).toBe(false);
  });
});
