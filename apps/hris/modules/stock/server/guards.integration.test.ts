import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Actor } from '@/modules/access';

// Pintu kasir (backoffice) tidak berjalan di tes: catat panggilan dan jawab seperti kasir.
const calls: { path: string; body: Record<string, unknown> }[] = [];
let failNext = false;
// Barang yang kantor minta dihitung ulang (jawaban pintu progress kasir, SO-3).
const wanted = new Set<number>();
vi.mock('@/modules/accounts', async (original) => ({
  ...(await original<typeof import('@/modules/accounts')>()),
  callBackofficeInternal: async (path: string, body: Record<string, unknown>) => {
    calls.push({ path, body });
    if (failNext) { failNext = false; return { ok: false, error: 'Kasir tidak dapat dihubungi.' }; }
    if (path.endsWith('/open')) return { ok: true, data: { soId: 501, soNumber: 'SOB-TES-3' } };
    if (path.endsWith('/progress')) {
      return { ok: true, data: { open: true, items: [...wanted].map((productId) => ({ productId, recountWanted: true, recountDueOn: '2027-01-13', recountNote: 'selisih besar' })) } };
    }
    return { ok: true, data: { itemId: 900 + calls.length } };
  },
}));

// SO-1 Penjaga Produk (spec Penjaga Produk §5.8) pada DB sintetis. Jalan bila ROLES_TEST_ADMIN_URL diisi.
const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL;
const databaseName = `hris_so1_guards_${process.pid}_${Date.now()}`;
const root = new URL('../../../../../packages/', import.meta.url);
const requireAuth = createRequire(new URL('auth/package.json', root));

let admin: postgres.Sql;
let sql: postgres.Sql;
let svc: typeof import('@/modules/stock');
let actorOf: (employeeId: number) => Promise<Actor>;
let ids: Record<'hr' | 'owner' | 'a' | 'b' | 'c', number>;
let branchId: number;

const active = async () => (await sql`select pos_product_id, employee_id from hris.product_guards where branch_id = ${branchId} and ended_at is null order by pos_product_id`)
  .map((r) => [Number(r.pos_product_id), Number(r.employee_id)] as const);
const countBy = (rows: readonly (readonly [number, number])[], employeeId: number) => rows.filter(([, e]) => e === employeeId).length;

describe.skipIf(!ADMIN_URL)('SO-1: penjaga produk', () => {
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
    branchId = Number((await sql`select id from hris.branches where name = 'Singaparna'`)[0].id);
    const other = Number((await sql`select id from hris.branches where name = 'Toko Lain'`)[0].id);
    await sql`update hris.branches set kasir_branch_id = 3 where id = ${branchId}`;
    await sql`update hris.branches set kasir_branch_id = 4 where id = ${other}`;
    const position = async (name: string) => Number((await sql`select id from hris.positions where name = ${name}`)[0].id);
    const ownerPosition = Number((await sql`select id from hris.positions where full_access order by id limit 1`)[0].id);
    const person = async (name: string, positionId: number, branch = branchId) => {
      const [row] = await sql`insert into hris.employees (code, name, joined_on, bank_name, bank_account_number)
        values (hris.next_employee_code(), ${name}, '2026-01-01', 'BCA', '1234567890') returning id`;
      await sql`insert into hris.placements (employee_id, kind, branch_id, position_id, work_status, effective_from)
        values (${row.id}, 'INITIAL', ${branch}, ${positionId}, 'EMPLOYEE', '2026-01-01')`;
      await sql`insert into auth.accounts (id) overriding system value values (${Number(row.id) + 1000})`.catch(async () => {
        await sql`insert into auth.accounts (id) values (${Number(row.id) + 1000})`;
      });
      await sql`insert into auth.account_links (account_id, app_code, local_user_id) values (${Number(row.id) + 1000}, 'hris', ${row.id})`;
      return Number(row.id);
    };
    const kasir = await position('Kasir');
    ids = {
      hr: await person('Hana', await position('HR'), other), owner: await person('Oki', ownerPosition, other),
      a: await person('Ani', kasir), b: await person('Budi', kasir), c: await person('Cici', kasir),
    };
    // 12 barang di kasir cabang 3: stok + batch (nilai stok) dan penjualan berbeda; barang 13 mati (stok 0, tak laku).
    await sql`insert into petshop.units_of_measure (id, code, name, is_base) values (1, 'PCS', 'Pcs', true)`;
    await sql`insert into petshop.categories (id, name) values (1, 'Makanan Kucing')`;
    for (let i = 1; i <= 13; i++) {
      await sql`insert into petshop.products (id, sku, name, base_uom_id, category_id) values (${i}, ${`SKU${i}`}, ${`Barang ${i}`}, 1, 1)`;
      await sql`insert into petshop.product_stocks (product_id, branch_id, qty) values (${i}, 3, ${i === 13 ? 0 : 5})`;
      if (i < 13) await sql`insert into petshop.product_stock_batches (product_id, branch_id, qty_remaining, cost_price) values (${i}, 3, 5, ${i * 1000})`;
    }
    const [trx] = await sql`insert into petshop.transactions (trx_number, payable_amount, branch_id, created_at) values ('TRX-1', 50000, 3, (now() at time zone 'UTC')) returning id`;
    await sql`insert into petshop.transaction_items (transaction_id, product_name, total_price, product_id, qty, discount_amount) values (${trx.id}, 'Barang 1', 50000, 1, 1, 1000)`;
    svc = await import('@/modules/stock');
    const { loadActor } = await import('@/modules/access');
    actorOf = (employeeId) => loadActor(employeeId + 1000, employeeId);
  });

  afterAll(async () => {
    delete process.env.AUTH_COOKIE_ENV;
    await sql?.end();
    await admin?.unsafe(`drop database if exists "${databaseName}" with (force)`);
  });

  it('view: barang hidup dengan bobot; barang mati tidak ikut; tanpa jumlah stok', async () => {
    const rows = await sql`select * from hris.pos_branch_products where kasir_branch_id = 3 order by product_id`;
    expect(rows.map((r) => Number(r.product_id))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(rows[0]).toMatchObject({ category: 'Makanan Kucing' });
    expect([Number(rows[0].sales_30d), Number(rows[0].stock_value)]).toEqual([49000, 5000]);
    expect(Object.keys(rows[0])).not.toContain('qty');
  });

  it('kasir biasa tidak berhak; HR membagi pertama kali dengan pola ular, pratinjau tidak menyimpan', async () => {
    expect((await svc.autoSplit(await actorOf(ids.a), { branchId, reason: '', confirm: true })).ok).toBe(false);
    const hr = await actorOf(ids.hr);
    const preview = await svc.autoSplit(hr, { branchId, reason: '', confirm: false });
    expect(preview.ok && preview.data.preview.keepers.map((k) => k.count)).toEqual([4, 4, 4]);
    expect(preview.ok && [preview.data.preview.moving, ...preview.data.preview.keepers.map((k) => k.moving)]).toEqual([1, 1, 0, 0]);
    expect(await active()).toEqual([]);
    const saved = await svc.autoSplit(hr, { branchId, reason: '', confirm: true });
    expect(saved.ok && saved.data.saved).toBe(true);
    const rows = await active();
    expect(rows).toHaveLength(12);
    // Dua putaran (owner 2026-12-03): putaran 1 barang laku (hanya barang 1) → Ani. Putaran 2: 11 barang jarang laku,
    // sisa putaran terakhir (mundur) jatuh ke yang barang lakunya paling sedikit → urutan Ani, Cici, Budi:
    // barang 12 (stok 60.000) → Ani, 11 (55.000) → Cici. Total tetap 4-4-4 dan tiap orang dapat barang jarang laku.
    expect([1, 12, 11].map((id) => rows.find(([p]) => p === id)?.[1])).toEqual([ids.a, ids.a, ids.c]);
  });

  it('bagi ulang cabang yang sudah berpenjaga hanya Pemilik/GM dan wajib alasan', async () => {
    expect((await svc.autoSplit(await actorOf(ids.hr), { branchId, reason: 'ulang saja', confirm: true })).ok).toBe(false);
    const owner = await actorOf(ids.owner);
    expect((await svc.autoSplit(owner, { branchId, reason: '', confirm: true })).ok).toBe(false);
    expect((await svc.autoSplit(owner, { branchId, reason: 'Bagi ulang awal bulan', confirm: true })).ok).toBe(true);
    expect(await active()).toHaveLength(12);
    const closed = await sql`select count(*)::int as n from hris.product_guards where branch_id = ${branchId} and ended_at is not null`;
    expect(closed[0].n).toBe(12);
  });

  it('pindah manual berjejak; penjaga tujuan harus karyawan cabang; data tidak bisa dihapus', async () => {
    const hr = await actorOf(ids.hr);
    expect((await svc.moveProducts(hr, { branchId, productIds: [1], toEmployeeId: ids.hr, reason: 'Pindah ke HR' })).ok).toBe(false);
    const moved = await svc.moveProducts(hr, { branchId, productIds: [1, 2], toEmployeeId: ids.c, reason: 'Cici pegang rak depan' });
    expect(moved.ok).toBe(true);
    const rows = await active();
    expect(rows.filter(([p]) => p <= 2).map(([, e]) => e)).toEqual([ids.c, ids.c]);
    await expect(sql`delete from hris.product_guards`).rejects.toThrow();
    await expect(sql`update hris.product_guards set employee_id = ${ids.a} where ended_at is null`).rejects.toThrow();
  });

  it('pekerjaan harian: barang baru ke teringan, penjaga keluar dibagi, aman diulang', async () => {
    await sql`insert into petshop.products (id, sku, name, base_uom_id) values (20, 'SKU20', 'Barang Baru', 1)`;
    await sql`insert into petshop.product_stocks (product_id, branch_id, qty) values (20, 3, 2)`;
    await sql`insert into hris.employment_events (employee_id, kind, effective_on, reason_kind, resignation_notice, note, created_by_account_id)
      values (${ids.b}, 'DEACTIVATE', '2026-01-02', 'RESIGNED', 'WITH_NOTICE', 'Berhenti untuk uji penjaga', 1)`;
    const first = await svc.runProductGuardsDaily();
    expect((first.branches as unknown[]).length).toBe(1);
    const rows = await active();
    expect(countBy(rows, ids.b)).toBe(0);
    expect(rows).toHaveLength(13);
    expect(rows.find(([p]) => p === 20)).toBeDefined();
    const again = await svc.runProductGuardsDaily();
    expect(again.branches).toEqual([]);
  });

  it('karyawan baru: menunggu tanggal 26, bisa dibagikan lebih awal oleh kantor', async () => {
    const kasir = Number((await sql`select id from hris.positions where name = 'Kasir'`)[0].id);
    const [row] = await sql`insert into hris.employees (code, name, joined_on) values (hris.next_employee_code(), 'Dedi', current_date) returning id`;
    const dedi = Number(row.id);
    await sql`insert into hris.placements (employee_id, kind, branch_id, position_id, work_status, effective_from)
      values (${dedi}, 'INITIAL', ${branchId}, ${kasir}, 'TRAINING', (now() at time zone 'Asia/Jakarta')::date)`;
    const screen = await svc.guardScreen(await actorOf(ids.hr), { branchId });
    const dediView = screen?.keepers.find((k) => k.employeeId === dedi);
    expect(dediView?.training).toBe(true);
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
    if (!today.endsWith('-26')) {
      expect(dediView?.joinerDueOn).toMatch(/-26$/);
      await svc.runProductGuardsDaily();
      expect(countBy(await active(), dedi)).toBe(0);
    }
    const now = await svc.settleBranchNow(await actorOf(ids.hr), { branchId, joinersNow: true });
    expect(now.ok && now.data.joiner).toBeGreaterThan(0);
    const rows = await active();
    expect(countBy(rows, dedi)).toBeGreaterThanOrEqual(3);
    expect(rows).toHaveLength(13);
  });

  it('mode satu penanggung memindah semua barang; Produk Saya tanpa angka stok', async () => {
    expect((await svc.setGuardMode(await actorOf(ids.hr), { branchId, mode: 'SINGLE', employeeId: ids.a, reason: 'Gudang satu orang' })).ok).toBe(false);
    const res = await svc.setGuardMode(await actorOf(ids.owner), { branchId, mode: 'SINGLE', employeeId: ids.a, reason: 'Gudang satu orang' });
    expect(res.ok).toBe(true);
    expect(countBy(await active(), ids.a)).toBe(13);
    const mine = await svc.myProducts(await actorOf(ids.a));
    expect(mine?.branches[0].products).toHaveLength(13);
    expect(Object.keys(mine!.branches[0].products[0]).sort()).toEqual(['category', 'name', 'productId', 'sku']);
  });

  it('SO-2: hitung buta — belum dibuka ditolak; kantor membuka; hanya penjaga; satuan dikonversi; gagal kirim bisa diulang', async () => {
    await sql`insert into petshop.units_of_measure (id, code, name, is_base) values (2, 'DUS', 'Dus', false)`;
    await sql`insert into petshop.product_uom_conversions (product_id, uom_id, ratio) values (1, 2, 12)`;
    const ani = await actorOf(ids.a);
    const lines = [{ uomId: 2, qty: 2 }, { uomId: 1, qty: 3 }];
    expect(await svc.submitCount(ani, { branchId, productId: 1, lines })).toMatchObject({ ok: false, status: 409 });
    expect((await svc.openCountPeriod(ani, { branchId })).ok).toBe(false);
    expect((await svc.openCountPeriod(await actorOf(ids.hr), { branchId })).ok).toBe(true);
    expect((await svc.openCountPeriod(await actorOf(ids.hr), { branchId })).ok).toBe(true);
    expect(calls.filter((c) => c.path.endsWith('/open'))).toHaveLength(1);

    const screen = await svc.myCountScreen(ani);
    const product = screen?.branches[0].products.find((p) => p.productId === 1);
    expect(product?.units.map((u) => [u.name, u.ratio])).toEqual([['Dus', 12], ['Pcs', 1]]);
    expect(JSON.stringify(screen)).not.toMatch(/stock|sales_30d|weight/i);

    expect(await svc.submitCount(await actorOf(ids.c), { branchId, productId: 1, lines })).toMatchObject({ ok: false, status: 403 });
    failNext = true;
    expect(await svc.submitCount(ani, { branchId, productId: 1, lines })).toMatchObject({ ok: false, status: 502 });
    expect((await svc.myCountScreen(ani))?.branches[0].products.find((p) => p.productId === 1)?.status).toBe('FAILED');
    expect((await svc.submitCount(ani, { branchId, productId: 1, lines })).ok).toBe(true);
    const sent = calls.filter((c) => c.path.endsWith('/count')).at(-1)!.body;
    expect(sent).toMatchObject({ branchId: 3, productId: 1, physicalBaseQty: 27, employeeId: ids.a, employeeName: 'Ani' });
    expect(await svc.submitCount(ani, { branchId, productId: 1, lines })).toMatchObject({ ok: false, status: 409 });
    await expect(sql`update hris.stock_counts set qty_base = 1 where pos_product_id = 1`).rejects.toThrow();

    const office = await svc.guardScreen(await actorOf(ids.hr), { branchId });
    expect(office?.count).toMatchObject({ open: true, soNumber: 'SOB-TES-3' });
    expect(office?.count.byKeeper[ids.a]).toEqual({ sent: 1, failed: 0 });
  });

  it('SO-3: hitung ulang — hanya bila diminta kantor, buta (isian lama tidak ditampilkan), sekali saja', async () => {
    const ani = await actorOf(ids.a);
    const lines = [{ uomId: 1, qty: 25 }];
    const before = (await svc.myCountScreen(ani))?.branches[0].products.find((p) => p.productId === 1);
    expect(before?.recount).toBeNull();
    expect(await svc.submitRecount(ani, { branchId, productId: 2, lines })).toMatchObject({ ok: false, status: 409 });

    wanted.add(1);
    const screen = await svc.myCountScreen(ani);
    expect(screen?.branches[0].recountUnknown).toBe(false);
    expect(screen?.branches[0].products.find((p) => p.productId === 1)?.recount).toMatchObject({ status: 'WANTED', dueOn: '2027-01-13', note: 'selisih besar' });
    expect(await svc.submitRecount(await actorOf(ids.c), { branchId, productId: 1, lines })).toMatchObject({ ok: false, status: 403 });

    failNext = true;
    expect(await svc.submitRecount(ani, { branchId, productId: 1, lines })).toMatchObject({ ok: false, status: 502 });
    expect((await svc.myCountScreen(ani))?.branches[0].products.find((p) => p.productId === 1)?.recount?.status).toBe('FAILED');
    expect((await svc.submitRecount(ani, { branchId, productId: 1, lines })).ok).toBe(true);
    const sent = calls.filter((c) => c.path.endsWith('/recount')).at(-1)!.body;
    expect(sent).toMatchObject({ branchId: 3, productId: 1, physicalBaseQty: 25, employeeId: ids.a });
    wanted.delete(1);
    expect((await svc.myCountScreen(ani))?.branches[0].products.find((p) => p.productId === 1)?.recount?.status).toBe('SENT');
    expect(await svc.submitRecount(ani, { branchId, productId: 1, lines })).toMatchObject({ ok: false, status: 409 });
    await expect(sql`update hris.stock_recounts set qty_base = 1`).rejects.toThrow();
    await expect(sql`delete from hris.stock_recounts`).rejects.toThrow();
  });
});
