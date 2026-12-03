import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Actor } from '@/modules/access';

// SO-6 Lapor Barang Rusak dari HRIS (spec Penjaga Produk §12, B1) pada DB sintetis. Jalan bila ROLES_TEST_ADMIN_URL
// diisi. Pintu kasir di-mock: tes memeriksa isi kiriman (payload + satu foto per barang) dan penolakan sebelum kirim.
const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL;
const databaseName = `hris_so6_damaged_${process.pid}_${Date.now()}`;
const root = new URL('../../../../../packages/', import.meta.url);
const requireAuth = createRequire(new URL('auth/package.json', root));
const NOW = new Date('2026-12-10T03:00:00Z');

let admin: postgres.Sql;
let sql: postgres.Sql;
let svc: typeof import('./damaged');
let actorOf: (employeeId: number) => Promise<Actor>;
let ids: Record<'hr' | 'ani' | 'budi' | 'tari' | 'dedi', number>;
let branchId: number;
const uploadDir = mkdtempSync(path.join(tmpdir(), 'hris-so6-'));

const calls: { path: string; body: unknown; key: string }[] = [];
let kasirAnswer: { ok: true; data: unknown } | { ok: false; error: string } = { ok: true, data: { id: 77, repeated: false } };
vi.mock('@/modules/accounts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  callBackofficeInternal: vi.fn(async (p: string, body: unknown, key: string) => {
    calls.push({ path: p, body, key });
    if (p.endsWith('/mine')) return { ok: true, data: { reports: [{ id: 77, reason: 'RUSAK', notes: null, reportedAt: '2026-12-10T03:00:00.000Z', status: 'PENDING', rejectionReason: null, items: [{ productName: 'Barang 1', uomCode: 'PCS', qty: 2 }] }] } };
    return kasirAnswer;
  }),
}));

describe.skipIf(!ADMIN_URL)('SO-6: Lapor Barang Rusak dari HRIS', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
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
          await sql`insert into hris.branches (name, latitude, longitude) values ('Gudang', -7.35, 108.1), ('Toko Lain', -7.36, 108.2)`;
        }
        await sql.unsafe(readFileSync(new URL(file, folder), 'utf8')).simple();
      }
    }
    Object.assign(process.env, {
      DATABASE_URL: url.toString(), AUTH_DATABASE_URL: url.toString(), AUTH_COOKIE_ENV: 'local',
      AUTH_CSRF_SECRET: 'rahasia-tes-yang-cukup-panjang-untuk-csrf', AUTH_TRUSTED_ORIGINS: 'http://localhost',
      UPLOAD_DIR: uploadDir,
    });
    branchId = Number((await sql`select id from hris.branches where name = 'Gudang'`)[0].id);
    const other = Number((await sql`select id from hris.branches where name = 'Toko Lain'`)[0].id);
    await sql`update hris.branches set kasir_branch_id = 3 where id = ${branchId}`;
    const position = async (name: string) => Number((await sql`select id from hris.positions where name = ${name}`)[0].id);
    const person = async (name: string, positionId: number, branch = branchId, workStatus = 'EMPLOYEE') => {
      const [row] = await sql`insert into hris.employees (code, name, joined_on, bank_name, bank_account_number)
        values (hris.next_employee_code(), ${name}, '2026-01-01', 'BCA', '1234567890') returning id`;
      await sql`insert into hris.placements (employee_id, kind, branch_id, position_id, work_status, effective_from)
        values (${row.id}, 'INITIAL', ${branch}, ${positionId}, ${workStatus}, '2026-01-01')`;
      await sql`insert into auth.accounts (id) overriding system value values (${Number(row.id) + 1000})`.catch(async () => {
        await sql`insert into auth.accounts (id) values (${Number(row.id) + 1000})`;
      });
      await sql`insert into auth.account_links (account_id, app_code, local_user_id) values (${Number(row.id) + 1000}, 'hris', ${row.id})`;
      return Number(row.id);
    };
    const kasir = await position('Kasir');
    ids = {
      hr: await person('Hana', await position('HR'), other), ani: await person('Ani', kasir), budi: await person('Budi', kasir),
      tari: await person('Tari', kasir, branchId, 'TRAINING'), dedi: await person('Dedi', kasir, other),
    };
    // Barang 1–3 hidup di cabang kasir 3 (stok ≠ 0); barang 9 di cabang kasir lain. Barang 1 punya satuan Dus (isi 12).
    await sql`insert into petshop.units_of_measure (id, code, name, is_base) values (1, 'PCS', 'Pcs', true), (2, 'DUS', 'Dus', false)`;
    for (const i of [1, 2, 3, 9]) {
      await sql`insert into petshop.products (id, sku, name, base_uom_id) values (${i}, ${`SKU${i}`}, ${`Barang ${i}`}, 1)`;
      await sql`insert into petshop.product_stocks (product_id, branch_id, qty) values (${i}, ${i === 9 ? 4 : 3}, 5)`;
    }
    await sql`insert into petshop.product_uom_conversions (product_id, uom_id, ratio) values (1, 2, 12)`;
    svc = await import('./damaged');
    const { loadActor } = await import('@/modules/access');
    actorOf = (employeeId) => loadActor(employeeId + 1000, employeeId);
  }, 300_000);

  afterAll(async () => {
    vi.useRealTimers();
    await sql?.end();
    await admin?.unsafe(`drop database if exists "${databaseName}" with (force)`);
    await admin?.end();
    rmSync(uploadDir, { recursive: true, force: true });
  });

  const photo = async (employeeId: number) => {
    const id = crypto.randomUUID();
    writeFileSync(path.join(uploadDir, id), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
    await sql`insert into hris.files (id, mime, size_bytes, sha256, uploaded_by_account_id) values (${id}, 'image/jpeg', 4, 'x', ${employeeId + 1000})`;
    return id;
  };

  it('layar: barang cabang penempatan beserta satuannya + Laporan Saya; karyawan cabang tanpa kasir tidak bisa', async () => {
    const screen = await svc.damagedScreen(await actorOf(ids.ani));
    expect(screen?.branch?.id).toBe(branchId);
    expect(screen?.products.map((p) => p.productId)).toEqual([1, 2, 3]);
    expect(screen?.products[0].units.map((u) => [u.name, u.ratio])).toEqual([['Pcs', 1], ['Dus', 12]]);
    expect(screen?.reports).toHaveLength(1);
    expect(JSON.stringify(screen)).not.toMatch(/stock_value|sales_30d|"qty":5/);
    expect((await svc.damagedScreen(await actorOf(ids.dedi)))?.branch).toBeNull();
  });

  it('kirim: payload ke kasir memakai cabang kasir, nama pelapor, satu foto per barang; training juga boleh (B1)', async () => {
    calls.length = 0;
    const tari = await actorOf(ids.tari);
    const res = await svc.submitDamaged(tari, {
      reason: 'RUSAK', notes: ' sobek ', clientRef: 'ref-tes-0001',
      items: [{ productId: 1, uomId: 2, qty: 1, fileId: await photo(ids.tari) }, { productId: 2, uomId: 1, qty: 3, fileId: await photo(ids.tari) }],
    });
    expect(res).toMatchObject({ ok: true, data: { id: 77 } });
    const sent = calls.find((c) => c.path === '/api/internal/hris/damaged-goods')!;
    expect(sent.key).toBe('damaged-ref-tes-0001');
    const form = sent.body as FormData;
    expect(JSON.parse(String(form.get('payload')))).toEqual({
      branchId: 3, reason: 'RUSAK', notes: 'sobek', employeeId: ids.tari, employeeName: 'Tari', clientRef: 'ref-tes-0001',
      items: [{ productId: 1, uomId: 2, qty: 1 }, { productId: 2, uomId: 1, qty: 3 }],
    });
    expect(form.get('photo_0')).toBeInstanceOf(Blob);
    expect(form.get('photo_1')).toBeInstanceOf(Blob);
  });

  it('ditolak sebelum kirim: barang cabang lain, satuan salah, foto milik orang lain, barang dobel', async () => {
    calls.length = 0;
    const ani = await actorOf(ids.ani);
    const mine = await photo(ids.ani);
    expect(await svc.submitDamaged(ani, { reason: 'RUSAK', clientRef: 'ref-tes-0002', items: [{ productId: 9, uomId: 1, qty: 1, fileId: mine }] })).toMatchObject({ ok: false, status: 400 });
    expect(await svc.submitDamaged(ani, { reason: 'RUSAK', clientRef: 'ref-tes-0003', items: [{ productId: 2, uomId: 2, qty: 1, fileId: mine }] })).toMatchObject({ ok: false, status: 400 });
    expect(await svc.submitDamaged(ani, { reason: 'EXPIRED', clientRef: 'ref-tes-0004', items: [{ productId: 2, uomId: 1, qty: 1, fileId: await photo(ids.budi) }] })).toMatchObject({ ok: false, status: 400 });
    expect(await svc.submitDamaged(ani, { reason: 'RUSAK', clientRef: 'ref-tes-0005', items: [{ productId: 2, uomId: 1, qty: 1, fileId: mine }, { productId: 2, uomId: 1, qty: 2, fileId: mine }] })).toMatchObject({ ok: false, status: 400 });
    expect(await svc.submitDamaged(await actorOf(ids.dedi), { reason: 'RUSAK', clientRef: 'ref-tes-0006', items: [{ productId: 9, uomId: 1, qty: 1, fileId: await photo(ids.dedi) }] })).toMatchObject({ ok: false, status: 403 });
    expect(calls.filter((c) => c.path === '/api/internal/hris/damaged-goods')).toHaveLength(0);
  });

  it('kasir gagal → pesan jelas, boleh kirim ulang dengan kunci yang sama', async () => {
    kasirAnswer = { ok: false, error: 'Kasir tidak dapat dihubungi.' };
    const ani = await actorOf(ids.ani);
    const input = { reason: 'RUSAK' as const, clientRef: 'ref-tes-0007', items: [{ productId: 3, uomId: 1, qty: 1, fileId: await photo(ids.ani) }] };
    expect(await svc.submitDamaged(ani, input)).toMatchObject({ ok: false, status: 502 });
    kasirAnswer = { ok: true, data: { id: 78, repeated: false } };
    expect(await svc.submitDamaged(ani, input)).toMatchObject({ ok: true, data: { id: 78 } });
    expect(calls.filter((c) => c.key === 'damaged-ref-tes-0007')).toHaveLength(2);
  });
});
