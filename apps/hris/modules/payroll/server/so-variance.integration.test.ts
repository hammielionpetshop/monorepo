import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// SO-4 Selisih SO Bulanan ke slip (spec Penjaga Produk §10, U1–U7) pada DB sintetis. Jalan bila ROLES_TEST_ADMIN_URL diisi.
// Periode tes memakai 2027 karena periode 26 Nov 2026 adalah SO Dasar (tanpa potongan, diuji di akhir berkas).
const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL;
const databaseName = `hris_so4_payroll_${process.pid}_${Date.now()}`;
const root = new URL('../../../../../packages/', import.meta.url);
const requireAuth = createRequire(new URL('auth/package.json', root));

let admin: postgres.Sql;
let sql: postgres.Sql;
let svc: typeof import('./so-variance');
let ids: Record<'hr' | 'owner' | 'ani' | 'budi' | 'tari', number>;
let branchId: number;
let ownerActor: import('@/modules/access').Actor;

const P = '2027-11-26';
const NEXT = '2027-12-26';
const AFTER_END = new Date('2027-12-27T03:00:00Z');
const BEFORE_END = new Date('2027-12-20T03:00:00Z');

describe.skipIf(!ADMIN_URL)('SO-4: selisih SO Bulanan ke slip', () => {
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
          await sql`insert into hris.branches (name, latitude, longitude) values ('Singaparna', -7.35, 108.1), ('Kantor Tes', -7.36, 108.2)`;
        }
        await sql.unsafe(readFileSync(new URL(file, folder), 'utf8')).simple();
      }
    }
    process.env.DATABASE_URL = url.toString();
    branchId = Number((await sql`select id from hris.branches where name = 'Singaparna'`)[0].id);
    const other = Number((await sql`select id from hris.branches where name = 'Kantor Tes'`)[0].id);
    await sql`update hris.branches set kasir_branch_id = 3 where id = ${branchId}`;
    const position = async (name: string) => Number((await sql`select id from hris.positions where name = ${name}`)[0].id);
    const ownerPosition = Number((await sql`select id from hris.positions where full_access order by id limit 1`)[0].id);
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
      hr: await person('Hana', await position('HR'), other), owner: await person('Oki', ownerPosition, other),
      ani: await person('Ani', kasir), budi: await person('Budi', kasir), tari: await person('Tari', kasir, branchId, 'TRAINING'),
    };
    // Persen kantor 20% untuk cabang; Kasir ikut menanggung bobot 1 (untuk mode Dibagi rata).
    await sql`insert into hris.setting_values (key, target_kind, target_id, value, effective_from, status, reason) values
      ('payroll.loss_office_percent', 'BRANCH', ${branchId}, '20'::jsonb, ${P}, 'ACTIVE', 'tes'),
      ('position.loss_sharing', 'POSITION', ${kasir}, '"YES"'::jsonb, ${P}, 'ACTIVE', 'tes'),
      ('position.loss_weight', 'POSITION', ${kasir}, '1'::jsonb, ${P}, 'ACTIVE', 'tes')`;
    // Barang 1–7 di kasir cabang 3 dan penjaganya sejak 1 Des 2026 (juga dipakai tes SO Dasar di akhir berkas).
    await sql`insert into petshop.units_of_measure (id, code, name, is_base) values (1, 'PCS', 'Pcs', true)`;
    for (let i = 1; i <= 7; i++) await sql`insert into petshop.products (id, sku, name, base_uom_id) values (${i}, ${`SKU${i}`}, ${`Barang ${i}`}, 1)`;
    const [batch] = await sql`insert into hris.product_guard_batches (branch_id, kind, reason, product_count) values (${branchId}, 'AUTO_SPLIT', 'tes', 7) returning id`;
    const guards: [number, number][] = [[1, ids.ani], [2, ids.ani], [3, ids.ani], [7, ids.ani], [4, ids.budi], [6, ids.budi], [5, ids.tari]];
    for (const [product, employee] of guards) {
      await sql`insert into hris.product_guards (branch_id, pos_product_id, employee_id, batch_id, started_at)
        values (${branchId}, ${product}, ${employee}, ${batch.id}, '2026-12-01T01:00:00Z')`;
    }
    // SO Bulanan periode 26 Nov (waktu kasir UTC tanpa zona; teks di-cast supaya zona waktu mesin tes tidak menggeser).
    await sql`insert into petshop.stock_opnames (id, so_number, branch_id, period_start) values (1, 'SOB-TES', 3, ${P})`;
    const item = (product: number, variance: number, cost: number, status: string, decidedAt: string | null, extra: Partial<{ recount: number; requested: string; recounted: string }> = {}) => sql`
      insert into petshop.stock_opname_items (so_id, product_id, variance_qty, variance_cost_value, is_recounted, recount_variance_qty, item_status, decided_at, recount_requested_at, recounted_at)
      values (1, ${product}, ${variance}, ${cost}, ${extra.recount != null}, ${extra.recount ?? null}, ${status}, ${decidedAt}::text::timestamp, ${extra.requested ?? null}::text::timestamp, ${extra.recounted ?? null}::text::timestamp)`;
    await item(1, -2, 30_000, 'APPROVED', '2027-12-10 03:00:00');
    await item(2, 1, 12_000, 'APPROVED', '2027-12-10 03:00:00');
    await item(3, -1, 5_000, 'APPROVED', '2027-12-24 03:00:00', { recount: -1, requested: '2027-12-15 03:00:00', recounted: '2027-12-20 03:00:00' });
    // Hitung ulang mengubah selisih -5 → -1; nilai modal mengikuti hitungan terakhir.
    await item(4, -5, 4_000, 'APPROVED', '2027-12-12 03:00:00', { recount: -1, requested: '2027-12-11 03:00:00', recounted: '2027-12-12 01:00:00' });
    await item(5, -1, 50_000, 'APPROVED', '2027-12-10 03:00:00');
    await item(6, -3, 9_000, 'PENDING', null);
    // 25 Des 2027 17.30 UTC = 26 Des 00.30 WIB → periode berikutnya (K9).
    await item(7, -1, 1_000, 'APPROVED', '2027-12-25 17:30:00');
    // Hitungan HRIS: semua terkirim sebelum akhir periode kecuali barang 6 (Budi).
    const [period] = await sql`insert into hris.stock_count_periods (branch_id, period_start, kasir_so_id, so_number, opened_by_account_id)
      values (${branchId}, ${P}, 1, 'SOB-TES', 1) returning id`;
    for (const [product, employee] of guards.filter(([p]) => p !== 6)) {
      await sql`insert into hris.stock_counts (period_id, pos_product_id, employee_id, lines, qty_base, status, sent_at)
        values (${period.id}, ${product}, ${employee}, '[]'::jsonb, 1, 'SENT', '2027-12-05T03:00:00Z')`;
    }
    svc = await import('./so-variance');
    const { loadActor } = await import('@/modules/access');
    ownerActor = await loadActor(ids.owner + 1000, ids.owner);
  }, 300_000);

  afterAll(async () => {
    await sql?.end();
    await admin?.unsafe(`drop database if exists "${databaseName}" with (force)`);
  });

  it('view: hanya kolom selisih/nilai, tanpa stok sistem; selisih akhir = hitung ulang', async () => {
    const rows = await sql`select * from hris.pos_so_monthly_items where product_id = 4`;
    expect(Number(rows[0].variance_qty)).toBe(-1);
    expect(Object.keys(rows[0])).not.toContain('system_qty');
  });

  it('Per penjaga: netto barang sendiri − persen kantor 20%; training & barang belum disetujui tidak ikut', async () => {
    const ani = await svc.soSlipItems(ids.ani, [P], P, AFTER_END);
    const line = ani.find((l) => l.lineKind === 'SO_VARIANCE')!;
    // −30.000 + 12.000 − 5.000 = −23.000 → 23.000 × 80% = 18.400.
    expect(line).toMatchObject({ group: 'b', sourceKey: `so:${P}:${branchId}`, amount: 18_400 });
    expect(line.details.items?.map((i) => [i.name, i.qty, i.value])).toEqual([['Barang 1', -2, -30_000], ['Barang 2', 1, 12_000], ['Barang 3', -1, -5_000]]);
    const budi = await svc.soSlipItems(ids.budi, [P], P, AFTER_END);
    expect(budi.find((l) => l.lineKind === 'SO_VARIANCE')?.amount).toBe(3_200);
    expect((await svc.soSlipItems(ids.tari, [P], P, AFTER_END)).filter((l) => l.lineKind === 'SO_VARIANCE')).toEqual([]);
  });

  it('disetujui sesudah 25 Des (WIB) masuk periode berikutnya', async () => {
    const next = await svc.soSlipItems(ids.ani, [NEXT], NEXT, AFTER_END);
    expect(next.map((l) => [l.sourceKey, l.amount])).toEqual([[`so:${NEXT}:${branchId}`, 800]]);
  });

  it('denda terlambat mati selama Rp0; sesudah diisi hanya orang yang terlambat, sesudah periode selesai', async () => {
    expect((await svc.soSlipItems(ids.budi, [P], P, AFTER_END)).some((l) => l.lineKind === 'SO_LATE_FINE')).toBe(false);
    await sql`insert into hris.setting_values (key, target_kind, target_id, value, effective_from, status, reason)
      values ('payroll.so_late_fine', 'BRANCH', ${branchId}, '25000'::jsonb, ${P}, 'ACTIVE', 'tes')`;
    const budi = await svc.soSlipItems(ids.budi, [P], P, AFTER_END);
    expect(budi.find((l) => l.lineKind === 'SO_LATE_FINE')).toMatchObject({ group: 'a', amount: 25_000, sourceKey: `solate:${P}:${branchId}` });
    expect((await svc.soSlipItems(ids.ani, [P], P, AFTER_END)).some((l) => l.lineKind === 'SO_LATE_FINE')).toBe(false);
    expect((await svc.soSlipItems(ids.budi, [P], P, BEFORE_END)).some((l) => l.lineKind === 'SO_LATE_FINE')).toBe(false);
  });

  it('hitung ulang yang belum dikirim sampai akhir periode = terlambat', async () => {
    await sql`update petshop.stock_opname_items set recount_requested_at = '2027-12-21 03:00:00'::text::timestamp, recounted_at = null where product_id = 2`;
    expect((await svc.soSlipItems(ids.ani, [P], P, AFTER_END)).some((l) => l.lineKind === 'SO_LATE_FINE')).toBe(true);
    await sql`update petshop.stock_opname_items set recount_requested_at = null where product_id = 2`;
  });

  it('Dibagi rata: netto cabang (tanpa barang training) dibagi bobot × hari; training tidak ikut menanggung', async () => {
    await sql`insert into hris.setting_values (key, target_kind, target_id, value, effective_from, status, reason)
      values ('payroll.so_loss_mode', 'BRANCH', ${branchId}, '"SHARED"'::jsonb, ${P}, 'ACTIVE', 'tes')`;
    // Lebih 12.000 − kurang (30.000 + 5.000 + 4.000) = 27.000; 80% = 21.600 dibagi Ani & Budi.
    const ani = (await svc.soSlipItems(ids.ani, [P], P, AFTER_END)).find((l) => l.lineKind === 'SO_VARIANCE');
    const budi = (await svc.soSlipItems(ids.budi, [P], P, AFTER_END)).find((l) => l.lineKind === 'SO_VARIANCE');
    expect([ani?.amount, budi?.amount]).toEqual([10_800, 10_800]);
    expect((await svc.soSlipItems(ids.tari, [P], P, AFTER_END)).find((l) => l.lineKind === 'SO_VARIANCE')).toBeUndefined();
  });

  it('layar kantor: hanya yang berhak; rincian per cabang', async () => {
    const { loadActor } = await import('@/modules/access');
    expect(await svc.soVarianceScreen(await loadActor(ids.ani + 1000, ids.ani), { period: P }, AFTER_END)).toBeNull();
    const screen = await svc.soVarianceScreen(ownerActor, { period: P }, AFTER_END);
    const branch = screen!.branches.find((b) => b.branchId === branchId)!;
    expect(branch).toMatchObject({ mode: 'Dibagi rata', officePercent: 20, rowCount: 5, lateFine: 25_000 });
    expect(branch.officeRows.map((r) => r.why)).toEqual(['Penjaga training (Tari)']);
    expect(branch.late.map((l) => l.name)).toEqual(['Budi']);
  });

  it('SO Dasar (periode 26 Nov 2026): tidak pernah dipotong walau disetujui sesudah 25 Des; tanpa denda terlambat', async () => {
    const BASE = '2026-11-26';
    const AFTER_BASE = '2026-12-26';
    await sql`insert into petshop.stock_opnames (id, so_number, branch_id, period_start) values (2, 'SOB-DASAR', 3, ${BASE})`;
    await sql`insert into petshop.stock_opname_items (so_id, product_id, variance_qty, variance_cost_value, item_status, decided_at) values
      (2, 1, -4, 40000, 'APPROVED', '2026-12-10 03:00:00'::text::timestamp),
      (2, 2, -2, 20000, 'APPROVED', '2026-12-27 03:00:00'::text::timestamp)`;
    await sql`insert into hris.setting_values (key, target_kind, target_id, value, effective_from, status, reason)
      values ('payroll.so_late_fine', 'BRANCH', ${branchId}, '25000'::jsonb, ${BASE}, 'ACTIVE', 'tes')`;
    const now = new Date('2027-01-10T03:00:00Z');
    for (const q of [BASE, AFTER_BASE]) {
      const lines = await svc.soSlipItems(ids.ani, [q], q, now);
      expect(lines.filter((l) => l.lineKind === 'SO_VARIANCE' || l.lineKind === 'SO_LATE_FINE')).toEqual([]);
    }
    const screen = await svc.soVarianceScreen(ownerActor, { period: BASE }, now);
    expect(screen!.baseline).toBe(true);
    expect(screen!.branches.find((b) => b.branchId === branchId)).toMatchObject({ rowCount: 0, lateFine: 0 });
    const after = await svc.soVarianceScreen(ownerActor, { period: AFTER_BASE }, now);
    expect(after!.baseline).toBe(false);
    expect(after!.branches.find((b) => b.branchId === branchId)!.rowCount).toBe(0);
  });
});
