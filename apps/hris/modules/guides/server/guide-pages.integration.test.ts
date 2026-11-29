import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Actor } from '@/modules/access';

// F3-5b Panduan Karyawan (spec F3-5 §3.3) pada DB sintetis. Jalan bila ROLES_TEST_ADMIN_URL diisi.
const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL;
const databaseName = `hris_f3_5b_svc_${process.pid}_${Date.now()}`;
const root = new URL('../../../../../packages/', import.meta.url);
const requireAuth = createRequire(new URL('auth/package.json', root));

let admin: postgres.Sql;
let sql: postgres.Sql;
let svc: typeof import('@/modules/guides');
let actorOf: (employeeId: number) => Promise<Actor>;
let ids: Record<'owner' | 'hr' | 'kasir', number>;

describe.skipIf(!ADMIN_URL)('F3-5b: panduan karyawan', () => {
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
          await sql`insert into hris.branches (name, latitude, longitude) values ('Singaparna', -7.35, 108.1)`;
        }
        await sql.unsafe(readFileSync(new URL(file, folder), 'utf8')).simple();
      }
    }
    process.env.DATABASE_URL = url.toString();
    process.env.AUTH_COOKIE_ENV = 'staging';
    const branch = Number((await sql`select id from hris.branches where name = 'Singaparna'`)[0].id);
    const position = async (name: string) => Number((await sql`select id from hris.positions where name = ${name}`)[0].id);
    const person = async (name: string, positionName: string) => {
      const [row] = await sql`insert into hris.employees (code, name, joined_on, bank_name, bank_account_number)
        values (hris.next_employee_code(), ${name}, '2026-01-01', 'BCA', '1234567890') returning id`;
      await sql`insert into hris.placements (employee_id, kind, branch_id, position_id, work_status, effective_from)
        values (${row.id}, 'INITIAL', ${branch}, ${await position(positionName)}, 'EMPLOYEE', '2026-01-01')`;
      return Number(row.id);
    };
    ids = { owner: await person('Elan', 'Pemilik'), hr: await person('Hana', 'HR'), kasir: await person('Kiki', 'Kasir') };
    svc = await import('@/modules/guides');
    const { loadActor } = await import('@/modules/access');
    actorOf = (employeeId) => loadActor(employeeId + 1000, employeeId);
  });

  afterAll(async () => {
    delete process.env.AUTH_COOKIE_ENV;
    await sql?.end();
    await admin?.unsafe(`drop database if exists "${databaseName}" with (force)`);
    await admin?.end();
  });

  const IMG = '0b6b3f7e-1c2d-4e5f-8a9b-0c1d2e3f4a5b';
  const page = (title: string, audiencePositionIds: number[] = [], text = 'Isi awal.') => ({
    title, note: null, audiencePositionIds, blocks: [{ type: 'paragraph', text }, { type: 'image', fileId: IMG, caption: 'Layar' }],
  });
  let pageId: number;

  it('isi awal: halaman tetap Aturan Potongan ada di daftar; hak HR dibenihkan, kasir tidak', async () => {
    const list = await svc.guideListScreen(await actorOf(ids.kasir));
    expect(list.mine.map((p) => p.href)).toEqual(['/guides/deduction-rules']);
    expect(list.canManage).toBe(false);
    expect((await svc.guideListScreen(await actorOf(ids.hr))).canManage).toBe(true);
  });

  it('gambar bukan milik panduan ditolak; kasir tidak bisa menambah', async () => {
    const hr = await actorOf(ids.hr);
    expect(await svc.saveGuidePage(hr, null, page('Cara absen'))).toMatchObject({ ok: false, status: 400 });
    await sql`insert into hris.files (id, mime, size_bytes, sha256, uploaded_by_account_id) values (${IMG}, 'image/jpeg', 10, 'x', ${hr.accountId})`;
    await sql`insert into hris.guide_images (file_id, uploaded_by_account_id) values (${IMG}, ${hr.accountId})`;
    expect(await svc.saveGuidePage(await actorOf(ids.kasir), null, page('Cara absen'))).toMatchObject({ ok: false, status: 403 });
  });

  it('tambah untuk Kasir → kasir melihatnya di atas; simpan → versi naik', async () => {
    const hr = await actorOf(ids.hr);
    const kasirPosition = (await actorOf(ids.kasir)).positionId!;
    const made = await svc.saveGuidePage(hr, null, page('Cara absen', [kasirPosition], 'Versi satu.'));
    expect(made).toMatchObject({ ok: true, data: { version: 1 } });
    pageId = (made as { data: { id: number } }).data.id;
    const kasirList = await svc.guideListScreen(await actorOf(ids.kasir));
    expect(kasirList.mine.map((p) => p.title)).toContain('Cara absen');
    const owner = await svc.guideListScreen(await actorOf(ids.owner));
    expect(owner.others.map((p) => p.title)).toContain('Cara absen'); // Pemilik bukan sasaran: "Halaman lain"
    expect(await svc.saveGuidePage(hr, pageId, page('Cara absen', [kasirPosition], 'Versi dua.'))).toMatchObject({ ok: true, data: { version: 2 } });
  });

  it('kembalikan ke versi 1 → versi 3 berisi isi versi 1, versi 2 tetap ada; versi tidak bisa diubah', async () => {
    const hr = await actorOf(ids.hr);
    expect(await svc.restoreGuideVersion(hr, pageId, 1)).toMatchObject({ ok: true, data: { version: 3 } });
    const editor = await svc.guideEditor(hr, pageId, 2);
    expect(editor!.versions.map((v) => v.version)).toEqual([3, 2, 1]);
    expect(editor!.current!.blocks[0]).toMatchObject({ text: 'Versi satu.' });
    expect(editor!.viewing!.blocks[0]).toMatchObject({ text: 'Versi dua.' });
    await expect(sql`update hris.guide_page_versions set title = 'x' where page_id = ${pageId}`).rejects.toThrow(/tidak boleh diubah/);
    await expect(sql`delete from hris.guide_page_versions where page_id = ${pageId}`).rejects.toThrow(/tidak boleh diubah/);
  });

  it('gambar: kasir bisa membuka selama halaman tampil; sesudah disembunyikan tidak, pengubah tetap bisa', async () => {
    const hr = await actorOf(ids.hr);
    const kasir = await actorOf(ids.kasir);
    expect(await svc.canOpenGuideImage(kasir, IMG)).toBe(true);
    expect((await svc.setGuidePageHidden(hr, pageId, true)).ok).toBe(true);
    expect(await svc.canOpenGuideImage(kasir, IMG)).toBe(false);
    expect(await svc.canOpenGuideImage(hr, IMG)).toBe(true);
    expect(await svc.guidePageView(kasir, pageId)).toBeNull();
    const list = await svc.guideListScreen(kasir);
    expect([...list.mine, ...list.others].some((p) => p.id === pageId)).toBe(false);
  });

  it('halaman tetap: tidak bisa diubah isinya atau disembunyikan, tapi bisa digeser', async () => {
    const hr = await actorOf(ids.hr);
    const builtin = (await svc.guidesManageScreen(hr))!.find((r) => r.automatic)!;
    expect(await svc.saveGuidePage(hr, builtin.id, page('X'))).toMatchObject({ ok: false, status: 400 });
    expect(await svc.setGuidePageHidden(hr, builtin.id, true)).toMatchObject({ ok: false, status: 400 });
    expect((await svc.moveGuidePage(hr, builtin.id, 'down')).ok).toBe(true);
    const rows = await svc.guidesManageScreen(hr);
    expect(rows!.map((r) => r.id)).toEqual([pageId, builtin.id]);
    expect(rows![0].history.map((h) => h.what)).toContain('Disembunyikan');
  });
});
