import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Actor } from '@/modules/access';

// SO-5 Tugas Hitung Bantuan gudang + Bonus Hitung SO (spec Penjaga Produk §11, G1–G7) pada DB sintetis.
// Jalan bila ROLES_TEST_ADMIN_URL diisi. Hitungan dikirim langsung ke tabel (pintu kasir tidak dipanggil).
const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL;
const databaseName = `hris_so5_help_${process.pid}_${Date.now()}`;
const root = new URL('../../../../../packages/', import.meta.url);
const requireAuth = createRequire(new URL('auth/package.json', root));
const NOW = new Date('2026-12-10T03:00:00Z');
const P = '2026-11-26';

let admin: postgres.Sql;
let sql: postgres.Sql;
let svc: typeof import('./help');
let actorOf: (employeeId: number) => Promise<Actor>;
let ids: Record<'hr' | 'ani' | 'budi' | 'tari' | 'dedi', number>;
let branchId: number;
let periodId: number;
let taskId: number;

describe.skipIf(!ADMIN_URL)('SO-5: Tugas Hitung Bantuan gudang', () => {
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
    // Gudang bermode Satu penanggung (Ani); barang 1–30 dijaga Ani.
    await sql`insert into hris.product_guard_modes (branch_id, mode, employee_id, reason, created_by_account_id) values (${branchId}, 'SINGLE', ${ids.ani}, 'gudang', 1)`;
    await sql`insert into petshop.units_of_measure (id, code, name, is_base) values (1, 'PCS', 'Pcs', true)`;
    const [batch] = await sql`insert into hris.product_guard_batches (branch_id, kind, reason, product_count) values (${branchId}, 'MODE', 'tes', 30) returning id`;
    for (let i = 1; i <= 30; i++) {
      await sql`insert into petshop.products (id, sku, name, base_uom_id) values (${i}, ${`SKU${i}`}, ${`Barang ${i}`}, 1)`;
      await sql`insert into hris.product_guards (branch_id, pos_product_id, employee_id, batch_id) values (${branchId}, ${i}, ${ids.ani}, ${batch.id})`;
    }
    await sql`insert into petshop.stock_opnames (id, so_number, branch_id, period_start) values (1, 'SOB-TES', 3, ${P})`;
    const [period] = await sql`insert into hris.stock_count_periods (branch_id, period_start, kasir_so_id, so_number, opened_by_account_id)
      values (${branchId}, ${P}, 1, 'SOB-TES', 1) returning id`;
    periodId = Number(period.id);
    await sql`insert into hris.setting_values (key, target_kind, target_id, value, effective_from, status, reason)
      values ('payroll.so_help_bonus', 'BRANCH', ${branchId}, '30000'::jsonb, ${P}, 'ACTIVE', 'tes')`;
    svc = await import('./help');
    const { loadActor } = await import('@/modules/access');
    actorOf = (employeeId) => loadActor(employeeId + 1000, employeeId);
  }, 300_000);

  afterAll(async () => {
    vi.useRealTimers();
    await sql?.end();
    await admin?.unsafe(`drop database if exists "${databaseName}" with (force)`);
    await admin?.end();
  });

  const range = (n: number, from = 1) => Array.from({ length: n }, (_, i) => i + from);
  const count = (product: number, employee: number) => sql`insert into hris.stock_counts (period_id, pos_product_id, employee_id, lines, qty_base, status, sent_at)
    values (${periodId}, ${product}, ${employee}, '[]'::jsonb, 1, 'SENT', now()) returning id`;

  it('buat tugas: hanya kepala gudang, minimal 20 barang, helper cabang ini; nominal dikunci', async () => {
    expect(await svc.createHelpTask(await actorOf(ids.budi), { branchId, helperId: ids.tari, productIds: range(20) })).toMatchObject({ ok: false, status: 403 });
    const ani = await actorOf(ids.ani);
    expect(await svc.createHelpTask(ani, { branchId, helperId: ids.budi, productIds: range(19) })).toMatchObject({ ok: false, status: 400 });
    expect(await svc.createHelpTask(ani, { branchId, helperId: ids.dedi, productIds: range(20) })).toMatchObject({ ok: false, status: 400 });
    const made = await svc.createHelpTask(ani, { branchId, helperId: ids.budi, productIds: range(20) });
    expect(made.ok).toBe(true);
    taskId = made.ok ? made.data.taskId : 0;
    expect((await sql`select bonus_amount, status from hris.stock_help_tasks where id = ${taskId}`)[0]).toMatchObject({ bonus_amount: 30_000, status: 'OPEN' });
    // Barang yang sudah ditugaskan tidak bisa masuk tugas lain.
    expect(await svc.createHelpTask(ani, { branchId, helperId: ids.tari, productIds: range(20, 5) })).toMatchObject({ ok: false, status: 400 });
  });

  it('yang boleh menghitung: helper untuk barang tugas, penjaga untuk sisanya', async () => {
    expect(await svc.counterAllowed(ids.budi, branchId, periodId, 3)).toBeNull();
    expect(await svc.counterAllowed(ids.ani, branchId, periodId, 3)).toMatch(/helper lain/);
    expect(await svc.counterAllowed(ids.ani, branchId, periodId, 25)).toBeNull();
    expect(await svc.counterAllowed(ids.budi, branchId, periodId, 25)).toMatch(/bukan penjaga/);
    expect((await svc.helperAssignments(ids.budi)).get(branchId)?.length).toBe(20);
  });

  it('ganti helper: kepala gudang sebelum ada hitungan; sesudahnya hanya kantor (G5)', async () => {
    const ani = await actorOf(ids.ani);
    expect((await svc.changeHelper(ani, { taskId, toEmployeeId: ids.tari, reason: 'Budi pegang bongkaran' })).ok).toBe(true);
    for (const p of range(9)) await count(p, ids.tari);
    expect(await svc.changeHelper(ani, { taskId, toEmployeeId: ids.budi, reason: 'Tari sakit hari ini' })).toMatchObject({ ok: false, status: 409 });
    expect(await svc.cancelHelpTask(ani, { taskId, reason: 'tidak jadi dibantu' })).toMatchObject({ ok: false, status: 409 });
    expect((await svc.changeHelper(await actorOf(ids.hr), { taskId, toEmployeeId: ids.budi, reason: 'Tari sakit, dilanjut Budi' })).ok).toBe(true);
    expect((await sql`select by_role from hris.stock_help_task_moves where task_id = ${taskId} order by id`).map((r) => r.by_role)).toEqual(['GUARD', 'OFFICE']);
  });

  it('selesai saat semua barang disetujui: bonus dibagi sebanding barang terakhir dihitung, tidak dobel', async () => {
    for (const p of range(11, 10)) await count(p, ids.budi);
    // Barang 1 dihitung ulang oleh Budi → penghitung terakhir Budi (Tari 8, Budi 12).
    const [first] = await sql`select id from hris.stock_counts where period_id = ${periodId} and pos_product_id = 1`;
    await sql`insert into hris.stock_recounts (count_id, employee_id, lines, qty_base, status, sent_at) values (${first.id}, ${ids.budi}, '[]'::jsonb, 1, 'SENT', now())`;
    for (const p of range(19)) await sql`insert into petshop.stock_opname_items (so_id, product_id, item_status) values (1, ${p}, 'APPROVED')`;
    await sql`insert into petshop.stock_opname_items (so_id, product_id, item_status) values (1, 20, 'PENDING')`;
    expect((await svc.settleHelpTasks({ actorAccountId: null })).done).toBe(0);
    await sql`update petshop.stock_opname_items set item_status = 'APPROVED' where product_id = 20`;
    expect((await svc.settleHelpTasks({ actorAccountId: null })).done).toBe(1);
    const rows = await sql`select employee_id, amount, base_amount, status, kind, period_start::text from hris.bonus_entries where stock_help_task_id = ${taskId} order by amount desc`;
    expect(rows.map((r) => [Number(r.employee_id), r.amount, r.base_amount, r.status, r.kind, r.period_start])).toEqual([
      [ids.budi, 18_000, 12, 'APPROVED', 'SO_HELP', P], [ids.tari, 12_000, 8, 'APPROVED', 'SO_HELP', P],
    ]);
    expect((await svc.settleHelpTasks({ actorAccountId: null })).done).toBe(0);
    expect(await sql`select id from hris.bonus_entries where stock_help_task_id = ${taskId}`).toHaveLength(2);
    expect(await svc.changeHelper(await actorOf(ids.hr), { taskId, toEmployeeId: ids.tari, reason: 'sudah selesai harusnya' })).toMatchObject({ ok: false, status: 409 });
  });

  it('layar: kepala gudang melihat tugas dan barang yang masih bisa ditugaskan; bukan kepala gudang kosong', async () => {
    const screens = await svc.myHelpScreens(await actorOf(ids.ani));
    expect(screens).toHaveLength(1);
    expect(screens[0]).toMatchObject({ branchId, open: true, minItems: 20, bonusAmount: 30_000 });
    expect(screens[0].available.map((p) => p.productId)).toEqual(range(10, 21));
    expect(screens[0].tasks[0]).toMatchObject({ id: taskId, status: 'DONE', items: 20, untouched: false });
    expect(await svc.myHelpScreens(await actorOf(ids.budi))).toEqual([]);
  });
});
