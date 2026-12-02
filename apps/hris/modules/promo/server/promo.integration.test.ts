import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Actor } from '@/modules/access';

// F4-5a Penjualan Promo (spec F4-5 §8) pada DB sintetis. Jalan bila ROLES_TEST_ADMIN_URL diisi.
const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL;
const databaseName = `hris_f4_5a_svc_${process.pid}_${Date.now()}`;
const root = new URL('../../../../../packages/', import.meta.url);
const requireAuth = createRequire(new URL('auth/package.json', root));

let admin: postgres.Sql;
let sql: postgres.Sql;
let svc: typeof import('@/modules/promo');
let actorOf: (employeeId: number) => Promise<Actor>;
let ids: Record<'hr' | 'owner' | 'kasir' | 'other', number>;
let branches: { main: number; other: number };
let today: string;
let currentPeriod: string;
let productId: number;

describe.skipIf(!ADMIN_URL)('F4-5a: penjualan promo', () => {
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
    await sql`update hris.branches set kasir_branch_id = 3 where id = ${branches.main}`;
    await sql`update hris.branches set kasir_branch_id = 4 where id = ${branches.other}`;
    const position = async (name: string) => Number((await sql`select id from hris.positions where name = ${name}`)[0].id);
    const ownerPosition = Number((await sql`select id from hris.positions where full_access order by id limit 1`)[0].id);
    const person = async (name: string, positionId: number, branch = branches.main) => {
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
    ids = {
      hr: await person('Hana', await position('HR')), owner: await person('Oki', ownerPosition),
      kasir: await person('Kiki', await position('Kasir')), other: await person('Lala', await position('Kasir'), branches.other),
    };
    // Produk POS 77 bersatuan dasar PCS (1) dan Box isi 12 (2); nota hari ini di kasir cabang 3: 1 Box, retur 2 pcs.
    await sql`insert into petshop.units_of_measure (id, code, name, is_base) values (1, 'PCS', 'Pcs', true), (2, 'BOX', 'Box', false)`;
    await sql`insert into petshop.products (id, sku, name, base_uom_id) values (77, 'RC2', 'Royal Canin 2 kg', 1), (78, 'WH', 'Whiskas', 1)`;
    await sql`insert into petshop.product_uom_conversions (product_id, uom_id, ratio) values (77, 2, 12)`;
    const [trx] = await sql`insert into petshop.transactions (trx_number, payable_amount, branch_id, created_at)
      values ('TRX-1', 100000, 3, (now() at time zone 'UTC')) returning id`;
    const [item] = await sql`insert into petshop.transaction_items (transaction_id, product_name, total_price, product_id, uom_id, qty)
      values (${trx.id}, 'Royal Canin 2 kg', 90000, 77, 2, 1) returning id`;
    await sql`insert into petshop.transaction_items (transaction_id, product_name, total_price, product_id, uom_id, qty) values (${trx.id}, 'Whiskas', 10000, 78, 1, 3)`;
    const [ret] = await sql`insert into petshop.returns (return_number, transaction_id, total_refund_amount) values ('RET-1', ${trx.id}, 15000) returning id`;
    await sql`insert into petshop.return_items (return_id, transaction_item_id, qty, refund_amount, product_id, uom_id) values (${ret.id}, ${item.id}, 2, 15000, 77, 1)`;
    svc = await import('@/modules/promo');
    const { loadActor } = await import('@/modules/access');
    const { todayWib } = await import('@/modules/employees');
    actorOf = (employeeId) => loadActor(employeeId + 1000, employeeId);
    today = todayWib();
    const [y, m, d] = today.split('-').map(Number);
    currentPeriod = new Date(Date.UTC(y, d >= 26 ? m - 1 : m - 2, 26)).toISOString().slice(0, 10);
  });

  afterAll(async () => {
    delete process.env.AUTH_COOKIE_ENV;
    await sql?.end();
    await admin?.unsafe(`drop database if exists "${databaseName}" with (force)`);
  });

  it('view nota: satuan besar jadi satuan dasar, retur dikurangkan', async () => {
    const rows = await sql`select product_id, qty_base, returned_base from hris.pos_receipt_lines where trx_number = 'TRX-1' order by product_id`;
    expect(rows.map((r) => [Number(r.product_id), Number(r.qty_base), Number(r.returned_base)])).toEqual([[77, 12, 2], [78, 3, 0]]);
  });

  it('HR membuat produk (Menunggu tarif), Pemilik/GM mengisi tarif; HR tidak boleh mengisi tarif', async () => {
    const hr = await actorOf(ids.hr);
    const made = await svc.saveProduct(hr, { promoProductId: null, posProductId: 77, fromPeriod: currentPeriod, active: true, positionIds: [], targets: [{ branchId: branches.main, targetPcs: 10 }], reason: 'Promo contoh bulan ini' });
    expect(made.ok).toBe(true);
    productId = made.ok ? made.data.id : 0;
    const before = await svc.reportOptions(await actorOf(ids.kasir), today);
    expect(before.ok && before.data.products).toEqual([]);
    expect((await svc.saveRate(hr, { promoProductId: productId, fromPeriod: currentPeriod, rateMet: 5000, rateUnmet: 2500, reason: 'Tarif awal promo' })).ok).toBe(false);
    const rate = await svc.saveRate(await actorOf(ids.owner), { promoProductId: productId, fromPeriod: currentPeriod, rateMet: 5000, rateUnmet: 2500, reason: 'Tarif awal promo' });
    expect(rate.ok).toBe(true);
    const again = await svc.saveRate(await actorOf(ids.owner), { promoProductId: productId, fromPeriod: currentPeriod, rateMet: 6000, rateUnmet: 2500, reason: 'Naikkan tarif promo' });
    expect(again.ok).toBe(false);
    const change = await svc.saveProduct(hr, { promoProductId: productId, posProductId: null, fromPeriod: currentPeriod, active: true, positionIds: [], targets: [{ branchId: branches.main, targetPcs: 5 }], reason: 'Target terlalu tinggi' });
    expect(change.ok).toBe(false);
  });

  it('kasir memilih nota: pcs sesudah retur; lapor; nota + produk sama ditolak', async () => {
    const kasir = await actorOf(ids.kasir);
    const options = await svc.reportOptions(kasir, today);
    expect(options.ok && options.data.products.map((p) => p.id)).toEqual([productId]);
    const choices = await svc.receiptChoices(kasir, today, productId);
    expect(choices.ok && choices.data.receipts.map((r) => [r.receiptNo, r.pcs, r.reported])).toEqual([['TRX-1', 10, false]]);
    const sent = await svc.submitPromoReport(kasir, { receiptOn: today, promoProductId: productId, receiptNo: 'trx-1', qty: 10, photo: null });
    expect(sent.ok && sent.data.flags).toEqual([]);
    const dup = await svc.submitPromoReport(kasir, { receiptOn: today, promoProductId: productId, receiptNo: 'TRX-1', qty: 1, photo: null });
    expect(dup).toMatchObject({ ok: false, status: 409 });
    const other = await svc.submitPromoReport(await actorOf(ids.other), { receiptOn: today, promoProductId: productId, receiptNo: 'TRX-1', qty: 1, photo: null });
    expect(other).toMatchObject({ ok: false, status: 400 });
    const choicesAfter = await svc.receiptChoices(kasir, today, productId);
    expect(choicesAfter.ok && choicesAfter.data.receipts[0].reported).toBe(true);
  });

  it('nota diketik yang tidak ada → bertanda; batal membebaskan nota itu', async () => {
    const kasir = await actorOf(ids.kasir);
    const sent = await svc.submitPromoReport(kasir, { receiptOn: today, promoProductId: productId, receiptNo: 'XX-9', qty: 2, photo: null });
    expect(sent.ok && sent.data.flags).toEqual(['Nota tidak ditemukan']);
    const id = sent.ok ? sent.data.id : 0;
    expect((await svc.cancelPromoReport(kasir, id)).ok).toBe(true);
    expect((await svc.cancelPromoReport(kasir, id)).ok).toBe(false);
    expect((await svc.submitPromoReport(kasir, { receiptOn: today, promoProductId: productId, receiptNo: 'XX-9', qty: 2, photo: null })).ok).toBe(true);
  });

  it('pemeriksaan: bukan laporan sendiri; koreksi jumlah menyimpan klaim awal; keputusan final', async () => {
    const [report] = await sql`select id from hris.promo_sales_reports where receipt_no = 'TRX-1' and status = 'PENDING'`;
    const reportId = Number(report.id);
    expect(await svc.decidePromoReport(await actorOf(ids.kasir), { reportId, decision: 'APPROVE', qty: null, reason: null })).toMatchObject({ ok: false, status: 403 });
    const hr = await actorOf(ids.hr);
    const screen = await svc.promoReviewScreen(hr, { period: null });
    expect(screen?.waiting.map((c) => c.receiptNo).sort()).toEqual(['TRX-1', 'XX-9']);
    expect(screen?.waiting.find((c) => c.receiptNo === 'TRX-1')?.receipt).toMatchObject({ found: true, pcs: 12, returned: 2 });
    expect((await svc.decidePromoReport(hr, { reportId, decision: 'CORRECT', qty: 8, reason: 'Dua pcs dijual rekan lain' })).ok).toBe(true);
    expect((await svc.decidePromoReport(hr, { reportId, decision: 'APPROVE', qty: null, reason: null })).ok).toBe(false);
    const [row] = await sql`select r.qty_claimed, r.status, d.qty_approved from hris.promo_sales_reports r join hris.promo_report_decisions d on d.report_id = r.id where r.id = ${reportId}`;
    expect([Number(row.qty_claimed), row.status, Number(row.qty_approved)]).toEqual([10, 'APPROVED', 8]);
    const office = await svc.officeScreen(hr, { period: null });
    expect(office?.products[0].progress[0]).toMatchObject({ approvedPcs: 8, pendingPcs: 2, targetPcs: 10, met: false, rateNow: 2500 });
    const mine = await svc.myReportsScreen(await actorOf(ids.kasir));
    expect(mine?.reports.find((r) => r.receiptNo === 'TRX-1')).toMatchObject({ qtyApproved: 8, estimateMet: 40000, estimateUnmet: 20000 });
  });

  it('trigger: tidak dihapus, isi laporan tetap, status hanya lewat keputusan', async () => {
    await expect(sql`delete from hris.promo_products`).rejects.toThrow();
    await expect(sql`update hris.promo_product_versions set active = false`).rejects.toThrow();
    await expect(sql`update hris.promo_rate_versions set rate_met = 1`).rejects.toThrow();
    await expect(sql`update hris.promo_sales_reports set qty_claimed = 99 where receipt_no = 'XX-9'`).rejects.toThrow();
    await expect(sql`update hris.promo_sales_reports set status = 'APPROVED' where receipt_no = 'XX-9' and status = 'PENDING'`).rejects.toThrow();
    await expect(sql`update hris.promo_sales_reports set status = 'PENDING', cancelled_at = null where status = 'CANCELLED'`).rejects.toThrow();
    await expect(sql`delete from hris.promo_report_decisions`).rejects.toThrow();
  });

  it('F4-5b Pastikan ditahan selama ada laporan menunggu', async () => {
    const result = await svc.confirmAchievements(await actorOf(ids.hr), { periodStart: currentPeriod, branchIds: [branches.main] });
    expect(result.ok && result.data).toMatchObject({ confirmed: 0, bonuses: 0, skipped: [{ text: 'Singaparna', reason: '1 laporan belum diperiksa' }] });
    expect([...(await svc.unconfirmedPromoBranches(currentPeriod)).keys()]).toEqual([branches.main]);
  });

  it('F4-5b Pastikan: capaian disalin, satu baris Bonus Promo Disahkan per laporan; dua kali tidak dobel', async () => {
    const hr = await actorOf(ids.hr);
    const [pending] = await sql`select id from hris.promo_sales_reports where receipt_no = 'XX-9' and status = 'PENDING'`;
    expect((await svc.decidePromoReport(hr, { reportId: Number(pending.id), decision: 'REJECT', qty: null, reason: 'Nota tidak ada di kasir' })).ok).toBe(true);
    const first = await svc.confirmAchievements(hr, { periodStart: currentPeriod, branchIds: [branches.main] });
    expect(first.ok && first.data).toMatchObject({ confirmed: 1, bonuses: 1, skipped: [] });
    const [fixed] = await sql`select target_pcs, approved_pcs, met, rate_used from hris.promo_achievements`;
    expect([Number(fixed.target_pcs), Number(fixed.approved_pcs), fixed.met, Number(fixed.rate_used)]).toEqual([10, 8, false, 2500]);
    const rows = await sql`select employee_id, status, base_amount, amount, period_start::text as period_start, fund from hris.bonus_entries where kind = 'PROMO'`;
    expect(rows.map((r) => [Number(r.employee_id), r.status, Number(r.base_amount), Number(r.amount), r.period_start, r.fund]))
      .toEqual([[ids.kasir, 'APPROVED', 8, 20000, currentPeriod, 'OFFICE']]);
    const again = await svc.confirmAchievements(hr, { periodStart: currentPeriod, branchIds: [branches.main] });
    expect(again.ok && again.data.confirmed).toBe(0);
    expect(Number((await sql`select count(*)::int as n from hris.bonus_entries where kind = 'PROMO'`)[0].n)).toBe(1);
    expect((await svc.unconfirmedPromoBranches(currentPeriod)).size).toBe(0);
    const card = await svc.myPromoCard(ids.kasir, currentPeriod);
    expect(card?.items[0]).toMatchObject({ branchPcs: 8, targetPcs: 10, myPcs: 8, confirmed: true, official: 20000 });
  });

  it('F4-5b susulan: disetujui sesudah dipastikan → baris langsung lahir, tercapai tidak berubah', async () => {
    const [trx] = await sql`insert into petshop.transactions (trx_number, payable_amount, branch_id, created_at)
      values ('TRX-2', 30000, 3, (now() at time zone 'UTC')) returning id`;
    await sql`insert into petshop.transaction_items (transaction_id, product_name, total_price, product_id, uom_id, qty) values (${trx.id}, 'Royal Canin 2 kg', 30000, 77, 1, 3)`;
    const sent = await svc.submitPromoReport(await actorOf(ids.kasir), { receiptOn: today, promoProductId: productId, receiptNo: 'TRX-2', qty: 3, photo: null });
    expect(sent.ok).toBe(true);
    const reportId = sent.ok ? sent.data.id : 0;
    expect((await svc.decidePromoReport(await actorOf(ids.hr), { reportId, decision: 'APPROVE', qty: null, reason: null })).ok).toBe(true);
    const [row] = await sql`select status, amount, note from hris.bonus_entries where kind = 'PROMO' and promo_report_id = ${reportId}`;
    expect([row.status, Number(row.amount)]).toEqual(['APPROVED', 7500]);
    expect(row.note).toMatch(/susulan/);
    const [fixed] = await sql`select approved_pcs, met from hris.promo_achievements`;
    expect([Number(fixed.approved_pcs), fixed.met]).toEqual([8, false]);
    await expect(sql`update hris.promo_achievements set met = true`).rejects.toThrow();
    await expect(sql`delete from hris.promo_achievements`).rejects.toThrow();
  });
});
