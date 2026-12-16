import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { withHeading } from './heading-test-helpers';
import type { Actor } from '@/modules/access';

// A1 titipan toko (spec 2026-11-08-titipan-toko-design) pada DB sintetis dengan stub kasir. Jalan bila ROLES_TEST_ADMIN_URL diisi.
vi.mock('@/modules/accounts', () => ({
  activeHrisAccounts: async (ids: number[]) => new Map(ids.map((id) => [id, id + 1000])),
}));

const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL;
const databaseName = `hris_a1_svc_${process.pid}_${Date.now()}`;
const root = new URL('../../../../../packages/', import.meta.url);
const requireAuth = createRequire(new URL('auth/package.json', root));
const DAY = '2026-11-06';
const GUDANG = { latitude: -7.350564720030627, longitude: 108.10865608125447 };
const jpeg = () => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4])], 'foto.jpg', { type: 'image/jpeg' });

let admin: postgres.Sql;
let sql: postgres.Sql;
let actorOf: (employeeId: number) => Promise<Actor>;
let ids: Record<'kg' | 'driver' | 'kenek' | 'finance', number>;
let lg: typeof import('@/modules/logistics');
const pos: Record<string, number> = {};
let tripId = 0;

describe.skipIf(!ADMIN_URL)('A1: titipan toko', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ now: new Date(`${DAY}T07:00:00+07:00`), toFake: ['Date'] });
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
    await sql`insert into petshop.branches (code, name) values ('GDG', 'Gudang')`;
    for (const folder of [new URL('logistics/src/migrations/', root), new URL('hris-db/src/migrations/', root)]) {
      for (const file of readdirSync(folder).filter((name) => name.endsWith('.sql')).sort()) {
        if (folder.pathname.includes('hris-db') && file.startsWith('0031')) {
          await sql`insert into hris.branches (name, latitude, longitude, kasir_branch_id) values ('Gudang', ${GUDANG.latitude}, ${GUDANG.longitude}, 1)`;
        }
        await sql.unsafe(readFileSync(new URL(file, folder), 'utf8')).simple();
      }
    }
    process.env.DATABASE_URL = url.toString();
    process.env.AUTH_COOKIE_ENV = 'staging';
    const [{ id: gudang }] = await sql`select id from hris.branches where name = 'Gudang'`;
    const person = async (name: string, position: string) => {
      const [row] = await sql`insert into hris.employees (code, name, joined_on) values (hris.next_employee_code(), ${name}, '2026-01-01') returning id`;
      const [p] = await sql`select id from hris.positions where name = ${position}`;
      await sql`insert into hris.placements (employee_id, kind, branch_id, position_id, work_status, effective_from)
        values (${row.id}, 'INITIAL', ${gudang}, ${p.id}, 'EMPLOYEE', '2026-01-01')`;
      return Number(row.id);
    };
    ids = {
      kg: await person('Kepala Gudang Uji', 'Kepala Gudang'), driver: await person('Dedi', 'Driver'), kenek: await person('Eko', 'Kenek'),
      finance: await person('Fina', 'Finance'),
    };
    for (const [position, duty] of [['Driver', 'DRIVE'], ['Kenek', 'ASSIST']]) {
      await sql`insert into hris.setting_values (key, target_kind, target_id, value, effective_from, status, reason)
        select 'position.field_duty_auto', 'POSITION', id, ${sql.json(duty)}, '2026-01-01', 'ACTIVE', 'Uji LT1b-3' from hris.positions where name = ${position}`;
    }
    const [route] = await sql`select id from logistics.routes where name = 'Garut'`;
    const [vehicle] = await sql`select id from logistics.vehicles where name = 'L300'`;
    const customer = async (name: string) => {
      const [row] = await sql`insert into petshop.customers (code, name, address) values (${name.slice(0, 3).toUpperCase()}, ${name}, 'Jl. Uji') returning id`;
      return Number(row.id);
    };
    const sale = async (number: string, customerId: number, remaining: number | null, status = 'UNPAID') => {
      const [row] = await sql`insert into petshop.transactions (trx_number, payable_amount, created_at, branch_id, customer_id, status, revision, delivery_method)
        values (${number}, 300000, '2026-11-05 02:00:00'::text::timestamp, 1, ${customerId}, 'COMPLETED', 1, 'TRUCK') returning id`;
      if (remaining != null) {
        await sql`insert into petshop.customer_debts (customer_id, transaction_id, total_amount, paid_amount, remaining_amount, status)
          values (${customerId}, ${row.id}, 300000, ${300000 - remaining}, ${remaining}, ${status})`;
      }
      return Number(row.id);
    };
    pos.sinar = await customer('Toko Sinar');
    pos.maju = await customer('Toko Maju');
    pos.depan = await customer('Toko Depan');
    pos.lunas = await customer('Toko Lunas');
    const notes = [
      await sale('TRX-A', pos.sinar, 150000, 'PARTIAL'), await sale('TRX-B', pos.sinar, null),
      await sale('TRX-C', pos.maju, 200000), await sale('TRX-D', pos.depan, 100000), await sale('TRX-E', pos.lunas, 0, 'PAID'),
    ];

    lg = withHeading(await import('@/modules/logistics'));
    const { loadActor } = await import('@/modules/access');
    actorOf = (employeeId) => loadActor(employeeId + 1000, employeeId);
    const kg = await actorOf(ids.kg);
    const made = await lg.createTrip(kg, {
      vehicleId: Number(vehicle.id), routeId: Number(route.id), shoppingRouteIds: [], driverId: ids.driver, assistantIds: [ids.kenek],
      noteKeys: notes.map((id) => `S${id}`),
    });
    tripId = made.ok ? made.data.id : 0;
    await lg.markReady(kg, tripId);
    vi.setSystemTime(new Date(`${DAY}T08:00:00+07:00`));
    await lg.departTrip(await actorOf(ids.driver), tripId, jpeg(), GUDANG);
  });

  afterAll(async () => {
    vi.useRealTimers();
    delete process.env.AUTH_COOKIE_ENV;
    await sql?.end();
    await admin?.unsafe(`drop database if exists "${databaseName}" with (force)`);
    await admin?.end();
  });

  const visitOf = async (destination: string) => (await lg.tripDetailScreen(await actorOf(ids.kg), tripId))!.delivery.visits
    .filter((v) => v.destination === destination).at(-1)!;
  const deliver = async (destination: string, payment: { method?: string; partialAmount?: number; promiseDate?: string; depositAmount?: number } | null, proof: File | null = null) =>
    lg.processVisit(await actorOf(ids.driver), tripId, (await visitOf(destination)).id, { outcome: 'DELIVERED', point: GUDANG, payment }, jpeg(), proof);


  it('Terkirim: titipan nota lama dicatat terpisah, apa pun cara bayar nota yang diantar', async () => {
    expect(await deliver('Toko Maju', { method: 'PARTIAL', partialAmount: 50000, promiseDate: '2026-11-10', depositAmount: 10.5 })).toMatchObject({ ok: false, status: 400 });
    expect((await visitOf('Toko Maju')).status).toBe('OPEN');
    expect((await deliver('Toko Maju', { method: 'TEMPO', promiseDate: '2026-11-10', depositAmount: 50000 })).ok).toBe(true);
    expect((await deliver('Toko Lunas', { depositAmount: 25000 })).ok).toBe(true);
    const rows = await sql`select customer_id, amount, kind from logistics.store_deposits order by id`;
    expect(rows.map((r) => [Number(r.customer_id), Number(r.amount), r.kind])).toEqual([[pos.maju, 50000, 'IN'], [pos.lunas, 25000, 'IN']]);
    const [pay] = await sql`select method, received_amount from logistics.visit_payments where customer_id = ${pos.maju}`;
    expect(pay).toMatchObject({ method: 'TEMPO', received_amount: 0 });
  });

  it('diterima atau ditutup di Back Office: hilang dari yang menunggu; kurang serahnya atas nama driver', async () => {
    const finance = await actorOf(ids.finance);
    const [{ id: majuId }] = await sql`select id from logistics.store_deposits where customer_id = ${pos.maju}`;
    const [{ id: lunasId }] = await sql`select id from logistics.store_deposits where customer_id = ${pos.lunas}`;
    expect(await lg.depositAttention(finance)).toEqual({ toCheck: 2, toRecord: 0 });
    const [receipt] = await sql`insert into petshop.driver_money_receipts (receipt_number, kind, trip_number, carrier_employee_id, expected_amount, received_amount, source, payment_id)
      values ('UD-261106-01', 'CASH', 'TR', ${ids.driver}, 50000, 45000, 'DEPOSIT', ${majuId}) returning id`;
    await sql`insert into petshop.driver_money_receipt_lines (receipt_id, source, payment_id, store, transaction_id, trx_number, paid_amount, cash_amount)
      values (${receipt.id}, 'DEPOSIT', ${majuId}, 'Toko Maju', null, 'TRX-LAMA', 50000, 45000)`;
    await sql`insert into petshop.driver_money_active_marks (source, payment_id, transaction_id, kind, amount) values ('DEPOSIT', ${lunasId}, null, 'DEPOSIT_WRONG', 25000)`;
    expect(await lg.depositAttention(finance)).toEqual({ toCheck: 0, toRecord: 0 });
    const stores = (await lg.depositsScreen(finance))!.stores;
    expect(stores.find((s) => s.customerId === pos.maju)).toMatchObject({ waitingCheck: 0, entries: [{ received: { number: 'UD-261106-01', expected: 50000, actual: 45000 }, closed: false }] });
    expect(stores.find((s) => s.customerId === pos.lunas)).toMatchObject({ waitingCheck: 0, entries: [{ received: null, closed: true }] });
    const { shortHandoverViews } = await import('./short-handovers');
    const [short] = await shortHandoverViews(finance);
    expect(short).toMatchObject({ source: 'DEPOSIT', paymentId: Number(majuId), store: 'Toko Maju', person: 'Dedi', summary: { total: 5000, left: 5000 } });
    const settle = { source: 'DEPOSIT' as const, paymentId: Number(majuId), kind: 'CASH_REPLACED' as const, proofFileId: null, note: 'Diganti tunai driver' };
    expect(await lg.recordShortSettlement(finance, { ...settle, amount: 6000 })).toMatchObject({ ok: false, status: 400 });
    expect((await lg.recordShortSettlement(finance, { ...settle, amount: 5000 })).ok).toBe(true);
    await sql`delete from petshop.driver_money_receipt_lines`;
    await sql`delete from petshop.driver_money_receipts`;
    await sql`delete from petshop.driver_money_active_marks`;
    expect(await lg.depositAttention(finance)).toEqual({ toCheck: 2, toRecord: 0 });
  });

  it('titipan yang sudah diperiksa cara lama tetap menunggu Isi Deposit di kasir (Tahap 3b), saldo dibaca dari kasir', async () => {
    const finance = await actorOf(ids.finance);
    for (const destination of ['Toko Sinar', 'Toko Depan']) await deliver(destination, { method: 'TEMPO', promiseDate: '2026-11-10' });
    vi.setSystemTime(new Date(`${DAY}T15:00:00+07:00`));
    expect((await lg.headHome(await actorOf(ids.driver), tripId, jpeg(), null)).ok).toBe(true);
    const [maju] = await sql`update logistics.store_deposits set actual_amount = 40000, check_note = 'kurang 10 ribu', checked_by_account_id = ${finance.accountId}, checked_at = ${new Date().toISOString()}
      where customer_id = ${pos.maju} returning id`;
    const [waiting] = await sql`select id from logistics.store_deposits where customer_id = ${pos.lunas}`;
    const store = (await lg.depositsScreen(finance))!.stores.find((s) => s.customerId === pos.maju)!;
    expect(store).toMatchObject({ kasir: [], waitingCheck: 0, waitingRecord: 40000 });
    const toRecord = (await lg.depositsToRecord(finance))!;
    expect(toRecord.waiting.map((u) => [u.store, u.kind, u.actual])).toEqual([['Toko Maju', 'IN', 40000]]);
    expect(await lg.depositAttention(finance)).toEqual({ toCheck: 1, toRecord: 1 });
    expect(await lg.voidDeposit(finance, Number(maju.id), 'Salah catat')).toMatchObject({ ok: false, status: 409 });
    expect(await lg.recordDeposit(finance, Number(waiting.id), 'DEP-1')).toMatchObject({ ok: false, status: 409 });
    await expect(sql`delete from logistics.store_deposits`).rejects.toThrow();
  });

  it('Tahap 3b: titipan dicentang otomatis bila Isi Deposit kasir bernominal sama ditemukan', async () => {
    const finance = await actorOf(ids.finance);
    const [debt] = await sql`select d.id from petshop.customer_debts d join petshop.transactions t on t.id = d.transaction_id where t.trx_number = 'TRX-C'`;
    const at = (clock: string) => sql`${`2026-11-06 ${clock}`}::text::timestamp`;
    // Isi Deposit lain nominal (16.00 WIB) → Cocokkan, tidak dicentang.
    await sql`insert into petshop.customer_deposit_entries (customer_id, branch_id, kind, amount, created_by, created_at) values (${pos.maju}, 1, 'TOPUP', 30000, 7, ${at('09:00:00')})`;
    expect(await lg.runKasirRecordCheck()).toEqual({ recorded: 0, unmatched: 1 });
    expect((await lg.depositsToRecord(finance))!.waiting[0].hint).toContain('nominal tidak sama');
    // Satu Isi Deposit Rp40.000 = pelunasan nota terbuka Rp15.000 + sisa saldo Rp25.000, orang dan jam sama.
    await sql`insert into petshop.debt_payments (debt_id, amount, payment_method_id, created_by, note, created_at) values (${debt.id}, 15000, 1, 7, 'Dari isi deposit', ${at('09:30:00')})`;
    await sql`insert into petshop.customer_deposit_entries (customer_id, branch_id, kind, amount, created_by, created_at) values (${pos.maju}, 1, 'TOPUP', 25000, 7, ${at('09:30:00')})`;
    expect(await lg.runKasirRecordCheck()).toEqual({ recorded: 1, unmatched: 0 });
    expect(await lg.runKasirRecordCheck()).toEqual({ recorded: 0, unmatched: 0 });
    const list = (await lg.depositsToRecord(finance))!;
    expect(list.waiting).toEqual([]);
    expect(list.done[0]).toMatchObject({ kind: 'IN', recorded: { auto: true } });
    expect(list.done[0].recorded!.ref).toMatch(/^Otomatis: Isi Deposit Rp\s?40\.000 di kasir$/);
    const store = (await lg.depositsScreen(finance))!.stores.find((s) => s.customerId === pos.maju)!;
    expect(store).toMatchObject({ kasir: [{ branch: 'Gudang', balance: 55000 }], waitingRecord: 0 });
    expect(await lg.depositAttention(finance)).toEqual({ toCheck: 1, toRecord: 0 });
  });

  it('Tahap 3b: Batal kirim yang notanya masih berlaku di kasir; hilang bila dibatalkan di kasir atau Tidak perlu dibatalkan', async () => {
    const finance = await actorOf(ids.finance);
    const drop = async (number: string) => {
      const [note] = await sql`update logistics.delivery_notes set status = 'CANCELLED' where number = ${number} returning id`;
      await sql`insert into logistics.delivery_note_events (note_id, kind, reason, by_account_id, at) values (${note.id}, 'DROPPED', 'Toko tutup permanen', 1, now())`;
    };
    await drop('TRX-B');
    await drop('TRX-E');
    expect((await lg.droppedToRecord()).map((d) => [d.number, d.store, d.source])).toEqual([['TRX-B', 'Toko Sinar', 'TRUCK'], ['TRX-E', 'Toko Lunas', 'TRUCK']]);
    expect(await lg.droppedAttention(finance)).toEqual({ waiting: 2, red: 0 });
    await sql`update petshop.transactions set status = 'VOIDED' where trx_number = 'TRX-E'`;
    const [row] = await lg.droppedToRecord();
    expect(row.number).toBe('TRX-B');
    expect(await lg.keepDroppedNote(finance, { source: 'TRUCK', refId: row.refId, reason: 'ok' })).toMatchObject({ ok: false, status: 400 });
    expect(await lg.keepDroppedNote(await actorOf(ids.driver), { source: 'TRUCK', refId: row.refId, reason: 'Toko ambil sendiri' })).toMatchObject({ ok: false, status: 403 });
    expect((await lg.keepDroppedNote(finance, { source: 'TRUCK', refId: row.refId, reason: 'Toko ambil sendiri' })).ok).toBe(true);
    expect(await lg.keepDroppedNote(finance, { source: 'TRUCK', refId: row.refId, reason: 'Toko ambil sendiri' })).toMatchObject({ ok: false, status: 409 });
    expect(await lg.droppedToRecord()).toEqual([]);
    expect(Array.isArray(await lg.moneyToRecord())).toBe(true);
  });
});
