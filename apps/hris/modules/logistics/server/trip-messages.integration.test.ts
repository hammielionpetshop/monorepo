import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Actor } from '@/modules/access';

// Perbaikan Logistik Tahap 5: pesan kantor ↔ awak trip pada DB sintetis. Jalan bila ROLES_TEST_ADMIN_URL diisi.
vi.mock('@/modules/accounts', () => ({
  activeHrisAccounts: async (ids: number[]) => new Map(ids.map((id) => [id, id + 1000])),
}));

const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL;
const databaseName = `hris_lt11_msg_${process.pid}_${Date.now()}`;
const root = new URL('../../../../../packages/', import.meta.url);
const requireAuth = createRequire(new URL('auth/package.json', root));
const DAY = '2026-11-02';
const GUDANG = { latitude: -7.350564720030627, longitude: 108.10865608125447 };

let admin: postgres.Sql;
let sql: postgres.Sql;
let actorOf: (employeeId: number) => Promise<Actor>;
let ids: Record<'owner' | 'kg' | 'driver' | 'kenek' | 'kenek2' | 'kasir', number>;
let lg: typeof import('@/modules/logistics');
let msg: typeof import('./trip-messages');
let route: Record<string, number>;
let vehicle: Record<string, number>;
let tripId: number;

const at = (clock: string) => vi.setSystemTime(new Date(`${DAY}T${clock}:00+07:00`));
const notes = (kind: string, account: number) =>
  sql`select count(*)::int as n from hris.notifications where kind = ${kind} and recipient_account_id = ${account}`.then((r) => r[0].n);

describe.skipIf(!ADMIN_URL)('Perbaikan Logistik Tahap 5: pesan trip', () => {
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
    // Urutan pnpm db:migrate: logistics lebih dulu, lalu hris (0031 mengisi titik garasi = Gudang).
    for (const folder of [new URL('logistics/src/migrations/', root), new URL('hris-db/src/migrations/', root)]) {
      for (const file of readdirSync(folder).filter((name) => name.endsWith('.sql')).sort()) {
        if (folder.pathname.includes('hris-db') && file.startsWith('0031')) {
          await sql`insert into hris.branches (name, latitude, longitude) values ('Gudang', ${GUDANG.latitude}, ${GUDANG.longitude})`;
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
      owner: await person('Elan', 'Pemilik'), kg: await person('Kepala Gudang Uji', 'Kepala Gudang'), driver: await person('Dedi', 'Driver'),
      kenek: await person('Eko', 'Kenek'), kenek2: await person('Fajar', 'Kenek'), kasir: await person('Kasir Uji', 'Kasir'),
    };
    // Driver menyetir, Kenek jadi kenek: izin otomatis jabatan (KAR-64).
    for (const [position, duty] of [['Driver', 'DRIVE'], ['Kenek', 'ASSIST']]) {
      await sql`insert into hris.setting_values (key, target_kind, target_id, value, effective_from, status, reason)
        select 'position.field_duty_auto', 'POSITION', id, ${sql.json(duty)}, '2026-01-01', 'ACTIVE', 'Uji L6' from hris.positions where name = ${position}`;
    }
    route = Object.fromEntries((await sql`select id, name from logistics.routes`).map((r) => [r.name, Number(r.id)]));
    vehicle = Object.fromEntries((await sql`select id, name from logistics.vehicles`).map((r) => [r.name, Number(r.id)]));
    lg = await import('@/modules/logistics');
    msg = await import('./trip-messages');
    const { loadActor } = await import('@/modules/access');
    actorOf = (employeeId) => loadActor(employeeId + 1000, employeeId);
  });

  afterAll(async () => {
    vi.useRealTimers();
    delete process.env.AUTH_COOKIE_ENV;
    await sql?.end();
    await admin?.unsafe(`drop database if exists "${databaseName}" with (force)`);
    await admin?.end();
  });

  it('kirim pesan: hanya trip Siap Kirim/Berjalan, hanya kantor ber-hak atau awak', async () => {
    const [trip] = await sql`insert into logistics.trips (number, vehicle_id, route_id, status, created_by_account_id)
      values ('TR-261102-9', ${vehicle['L300']}, ${route['Garut']}, 'DRAFT', ${ids.kg + 1000}) returning id`;
    tripId = Number(trip.id);
    await sql`insert into logistics.trip_crew (trip_id, employee_id, role, added_by_account_id) values
      (${tripId}, ${ids.driver}, 'DRIVER', ${ids.kg + 1000}), (${tripId}, ${ids.kenek}, 'ASSISTANT', ${ids.kg + 1000})`;
    expect(await lg.sendTripMessage(await actorOf(ids.kg), tripId, 'Mampir Aina PS dulu')).toMatchObject({ ok: false, status: 409 });
    await sql`update logistics.trips set ready_at = now(), ready_by_account_id = ${ids.kg + 1000} where id = ${tripId}`;
    expect(await lg.sendTripMessage(await actorOf(ids.kasir), tripId, 'Halo awak')).toMatchObject({ ok: false, status: 403 });
    expect(await lg.sendTripMessage(await actorOf(ids.kg), tripId, 'x')).toMatchObject({ ok: false, status: 400 });
    at('08:00');
    expect((await lg.sendTripMessage(await actorOf(ids.kg), tripId, 'Mampir Aina PS dulu sebelum Garut')).ok).toBe(true);
    expect(await notes('logistics.message', ids.driver + 1000)).toBe(1);
    expect(await notes('logistics.message', ids.kenek + 1000)).toBe(1);
    expect(await notes('logistics.message', ids.kg + 1000)).toBe(0);
  });

  it('langkah awak terkunci sampai Sudah saya baca; kantor tidak dikunci', async () => {
    const unread = await lg.myUnreadMessages(ids.driver);
    expect(unread).toHaveLength(1);
    expect(unread[0]).toMatchObject({ tripId, tripNumber: 'TR-261102-9', from: 'Kepala Gudang Uji', at: '08.00' });
    expect(await lg.unreadBlock(await actorOf(ids.driver), tripId)).toMatchObject({ status: 409, error: expect.stringContaining('belum dibaca') });
    expect(await lg.unreadBlock(await actorOf(ids.kg), tripId)).toBeNull();
    // Orang lain tidak bisa menandai dibaca.
    expect(await lg.readTripMessages(await actorOf(ids.kasir), [unread[0].id])).toMatchObject({ ok: false, status: 403 });
    at('08:05');
    expect(await lg.readTripMessages(await actorOf(ids.driver), [unread[0].id])).toMatchObject({ ok: true, data: { read: 1 } });
    expect(await lg.readTripMessages(await actorOf(ids.driver), [unread[0].id])).toMatchObject({ ok: true, data: { read: 0 } });
    expect(await lg.myUnreadMessages(ids.driver)).toHaveLength(0);
    expect(await lg.unreadBlock(await actorOf(ids.driver), tripId)).toBeNull();
    // Kenek belum membaca: tetap terkunci untuk kenek saja.
    expect(await lg.unreadBlock(await actorOf(ids.kenek), tripId)).not.toBeNull();
  });

  it('awak membalas bebas; kantor melihat jam baca, tanda terlambat, dan balasan baru', async () => {
    at('08:20');
    expect((await lg.sendTripMessage(await actorOf(ids.driver), tripId, 'Siap, Aina PS tutup jam 9')).ok).toBe(true);
    expect(await notes('logistics.message_reply', ids.kg + 1000)).toBe(1);
    expect(await notes('logistics.message_reply', ids.owner + 1000)).toBe(1);
    const badges = await msg.messageBadges([tripId]);
    expect(badges.get(tripId)).toEqual({ unread: 1, late: 1, replies: 1 });
    const kg = await actorOf(ids.kg);
    const thread = await msg.tripThread(kg, tripId, true);
    expect(thread.map((m) => m.direction)).toEqual(['OFFICE', 'CREW']);
    expect(thread[0].reads).toEqual([{ name: 'Dedi', at: '08.05' }, { name: 'Eko', at: null }]);
    expect(thread[0].late).toBe(true);
    expect(thread[1]).toMatchObject({ from: 'Dedi', unseen: true });
    expect((await msg.tripThread(kg, tripId, true))[1].unseen).toBe(false);
    // Awak membuka percakapan tidak menandai dilihat kantor.
    await sql`insert into logistics.trip_messages (trip_id, direction, body, sender_account_id, sender_employee_id) values (${tripId}, 'CREW', 'Ban kempes', ${ids.kenek + 1000}, ${ids.kenek})`;
    await msg.tripThread(await actorOf(ids.driver), tripId, false);
    expect((await msg.messageBadges([tripId])).get(tripId)?.replies).toBe(1);
  });

  it('trip selesai: pesan ditutup, pesan lama tidak mengunci; pesan tidak bisa dihapus', async () => {
    await sql`update logistics.trips set status = 'CANCELLED', cancelled_at = now(), cancelled_by_account_id = ${ids.kg + 1000}, cancel_reason = 'Uji', ready_at = null, ready_by_account_id = null where id = ${tripId}`;
    expect(await lg.unreadBlock(await actorOf(ids.kenek), tripId)).toBeNull();
    expect(await lg.sendTripMessage(await actorOf(ids.kg), tripId, 'Masih ada?')).toMatchObject({ ok: false, status: 409 });
    await expect(sql`delete from logistics.trip_messages where trip_id = ${tripId}`).rejects.toThrow();
  });
});
