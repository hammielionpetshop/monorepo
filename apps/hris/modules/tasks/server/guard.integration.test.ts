import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Actor } from '@/modules/access';

// F4-2b Penjagaan laporan (spec F4-2 §8) pada DB sintetis. Jalan bila ROLES_TEST_ADMIN_URL diisi.
const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL;
const databaseName = `hris_f4_2b_svc_${process.pid}_${Date.now()}`;
const root = new URL('../../../../../packages/', import.meta.url);
const requireAuth = createRequire(new URL('auth/package.json', root));
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xd9]);
const photo = (takenAt: Date, dhash: string | null = null, bytes: Uint8Array<ArrayBuffer> = JPEG) => ({ file: new File([bytes], 'foto.jpg', { type: 'image/jpeg' }), takenAt, dhash });
/** JPEG berbeda isi (sha256 lain) supaya hanya sidik dHash yang dibandingkan. */
const jpegVariant = (n: number) => new Uint8Array([...JPEG.slice(0, -2), n, 0xff, 0xd9]);

let admin: postgres.Sql;
let sql: postgres.Sql;
let svc: typeof import('@/modules/tasks');
let actorOf: (employeeId: number) => Promise<Actor>;
let ids: Record<'hr' | 'head' | 'kasir' | 'other', number>;
let branches: { main: number; other: number };

describe.skipIf(!ADMIN_URL)('F4-2b: penjagaan laporan', () => {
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
    for (const folder of [new URL('logistics/src/migrations/', root), new URL('hris-db/src/migrations/', root)]) {
      for (const file of readdirSync(folder).filter((name) => name.endsWith('.sql')).sort()) {
        if (folder.pathname.includes('hris-db') && file.startsWith('0031')) {
          await sql`insert into hris.branches (name, latitude, longitude) values ('Singaparna', -7.35, 108.1), ('Toko Lain', -7.36, 108.2)`;
        }
        await sql.unsafe(readFileSync(new URL(file, folder), 'utf8')).simple();
      }
    }
    process.env.DATABASE_URL = url.toString();
    process.env.AUTH_COOKIE_ENV = 'staging';
    const branchId = async (name: string) => Number((await sql`select id from hris.branches where name = ${name}`)[0].id);
    branches = { main: await branchId('Singaparna'), other: await branchId('Toko Lain') };
    const position = async (name: string) => Number((await sql`select id from hris.positions where name = ${name}`)[0].id);
    const person = async (name: string, positionName: string, branch = branches.main) => {
      const [row] = await sql`insert into hris.employees (code, name, joined_on, bank_name, bank_account_number)
        values (hris.next_employee_code(), ${name}, '2026-01-01', 'BCA', '1234567890') returning id`;
      await sql`insert into hris.placements (employee_id, kind, branch_id, position_id, work_status, effective_from)
        values (${row.id}, 'INITIAL', ${branch}, ${await position(positionName)}, 'EMPLOYEE', '2026-01-01')`;
      await sql`insert into auth.accounts (id) overriding system value values (${Number(row.id) + 1000})`.catch(async () => {
        await sql`insert into auth.accounts (id) values (${Number(row.id) + 1000})`;
      });
      await sql`insert into auth.account_links (account_id, app_code, local_user_id) values (${Number(row.id) + 1000}, 'hris', ${row.id})`;
      return Number(row.id);
    };
    ids = { hr: await person('Hana', 'HR'), head: await person('Kepi', 'Kepala Toko'), kasir: await person('Kiki', 'Kasir'), other: await person('Lala', 'Kasir', branches.other) };
    svc = await import('@/modules/tasks');
    const { loadActor } = await import('@/modules/access');
    actorOf = (employeeId) => loadActor(employeeId + 1000, employeeId);
  });

  afterAll(async () => {
    delete process.env.AUTH_COOKIE_ENV;
    await sql?.end();
    await admin?.unsafe(`drop database if exists "${databaseName}" with (force)`);
    await admin?.end();
  });

  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
  const rackIds: number[] = [];
  const reports: number[] = [];
  const flagsOf = async (reportId: number) => (await sql`select kind from hris.report_flags where report_kind = 'RACK' and report_id = ${reportId} order by kind`).map((r) => r.kind);
  type Shot = ReturnType<typeof photo>;

  async function reportRack(rackId: number, before: Shot, after: Shot, location: { latitude: number; longitude: number; accuracy: number | null } | null) {
    const kasir = await actorOf(ids.kasir);
    const now = new Date();
    const first = await svc.submitRackReport(kasir, { rackId, step: 'BEFORE', reportId: null, note: null, location: null, photos: [{ ...before, takenAt: now }] }, now);
    expect(first.ok).toBe(true);
    const reportId = (first as { data: { reportId: number } }).data.reportId;
    const later = new Date(now.getTime() + 6 * 60_000);
    expect((await svc.submitRackReport(kasir, { rackId, step: 'AFTER', reportId, note: null, location, photos: [{ ...after, takenAt: later }] }, later)).ok).toBe(true);
    return reportId;
  }

  it('tanda dinilai saat laporan selesai: tanpa lokasi, di luar jam shift, foto sama, foto mirip, di luar radius', async () => {
    const hr = await actorOf(ids.hr);
    for (const name of ['A', 'B', 'C', 'D']) {
      const made = await svc.createRack(hr, branches.main, { name, schedule: 'EVERY_WORKDAY', perWeek: null, picEmployeeId: ids.kasir, effectiveFrom: today() });
      rackIds.push((made as { data: { id: number } }).data.id);
    }
    const zero = '0000000000000000';
    const atBranch = { latitude: -7.35, longitude: 108.1, accuracy: 5 };
    // A: sebelum–sesudah foto identik (satu laporan, tidak dibandingkan), tanpa lokasi, tanpa shift terjadwal.
    reports.push(await reportRack(rackIds[0], photo(new Date(), zero), photo(new Date(), zero), null));
    expect(await flagsOf(reports[0])).toEqual(['NO_LOCATION', 'OUTSIDE_SHIFT']);
    // B: foto sama persis dengan A (sha256), lokasi di titik cabang.
    reports.push(await reportRack(rackIds[1], photo(new Date(), zero), photo(new Date(), zero), atBranch));
    expect(await flagsOf(reports[1])).toEqual(['OUTSIDE_SHIFT', 'SAME_PHOTO']);
    // C: isi lain, sidik 6 bit dari A = mirip; lokasi jauh dari cabang.
    reports.push(await reportRack(rackIds[2], photo(new Date(), '000000000000003f', jpegVariant(1)), photo(new Date(), 'ffffffffffffffff', jpegVariant(2)),
      { latitude: -7.5, longitude: 108.3, accuracy: 5 }));
    expect(await flagsOf(reports[2])).toEqual(['OUTSIDE_RADIUS', 'OUTSIDE_SHIFT', 'SIMILAR_PHOTO']);
    // D: isi lain, sidik 7 bit dari semua = tidak mirip.
    reports.push(await reportRack(rackIds[3], photo(new Date(), 'fe00000000000000', jpegVariant(3)), photo(new Date(), 'fe00000000000000', jpegVariant(4)), atBranch));
    expect(await flagsOf(reports[3])).toEqual(['OUTSIDE_SHIFT']);
    const screen = await svc.flaggedScreen(await actorOf(ids.head), { branchId: null, status: null, flag: 'SAME_PHOTO' });
    expect(screen!.rows.map((r) => r.item.id)).toEqual([reports[1]]);
    expect(screen!.rows[0].compare[0].photos.length).toBe(2);
  });

  it('pelapor tidak memutuskan laporannya; kepala hanya mengusulkan; HR menetapkan → tidak dihitung; cabut → dihitung lagi', async () => {
    const [kasir, head, hr] = [await actorOf(ids.kasir), await actorOf(ids.head), await actorOf(ids.hr)];
    const decide = (actor: Actor, decision: 'KEEP' | 'PROPOSE_INVALID' | 'INVALID' | 'REVOKE_INVALID', reason: string | null = null) =>
      svc.decideReport(actor, { reportKind: 'RACK', reportId: reports[1], decision, reason });
    expect(await decide(kasir, 'KEEP')).toMatchObject({ ok: false });
    expect(await decide(head, 'PROPOSE_INVALID')).toMatchObject({ ok: false, status: 409 });
    expect(await decide(head, 'INVALID', 'foto lama')).toMatchObject({ ok: false, status: 409 });
    expect(await decide(head, 'PROPOSE_INVALID', 'Foto sama dengan rak A')).toMatchObject({ ok: true, data: { state: 'PROPOSED' } });
    expect(await svc.flagAttention(hr)).toMatchObject({ proposed: 1 });
    const done = async () => (await svc.rackQuota(today(), today(), today(), { rackIds: [rackIds[1]] }))[0].slots[0].done;
    expect(await done()).toBe(1);
    expect(await decide(hr, 'INVALID', 'Foto dipakai ulang')).toMatchObject({ ok: true, data: { state: 'INVALID' } });
    expect(await done()).toBe(0);
    const [note] = await sql`select kind from hris.notifications where recipient_account_id = ${ids.kasir + 1000} and kind = 'task.report_invalid'`;
    expect(note).toBeTruthy();
    const mine = await svc.myTasksScreen(kasir);
    expect(mine!.history.find((h) => h.id === reports[1] && h.title === 'Rak B')?.guard).toMatchObject({ state: 'INVALID', reason: 'Foto dipakai ulang' });
    expect(await decide(hr, 'REVOKE_INVALID')).toMatchObject({ ok: false, status: 409 });
    expect(await decide(hr, 'REVOKE_INVALID', 'Ternyata rak memang dirapikan')).toMatchObject({ ok: true, data: { state: 'KEPT' } });
    expect(await done()).toBe(1);
  });

  it('kepala cabang mendapat kartu bertanda; Biarkan sah mengeluarkannya dari "perlu diputuskan"', async () => {
    const head = await actorOf(ids.head);
    expect((await svc.flagAttention(head))?.open).toBe(3);
    expect((await svc.decideReport(head, { reportKind: 'RACK', reportId: reports[0], decision: 'KEEP', reason: null })).ok).toBe(true);
    expect((await svc.flagAttention(head))?.open).toBe(2);
    const kept = await svc.flaggedScreen(head, { branchId: null, status: 'kept', flag: null });
    expect(kept!.rows.map((r) => r.item.id).sort((a, b) => a - b)).toEqual([reports[0], reports[1]]);
  });

  it('tanda dan keputusan tidak bisa diubah/dihapus di DB; alasan wajib selain Biarkan sah', async () => {
    await expect(sql`update hris.report_decisions set reason = 'x'`).rejects.toThrow();
    await expect(sql`delete from hris.report_decisions`).rejects.toThrow();
    await expect(sql`update hris.report_flags set kind = 'NO_LOCATION'`).rejects.toThrow();
    await expect(sql`delete from hris.report_flags`).rejects.toThrow();
    await expect(sql`insert into hris.report_decisions (report_kind, report_id, decision, by_account_id) values ('RACK', 1, 'INVALID', 1)`).rejects.toThrow();
  });
});
