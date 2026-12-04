import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Actor } from '@/modules/access';
import { wibInstant } from '../rules/attendance';
import { addDays, mondayOf } from '../rules/schedule';

// Tukar shift (owner 4 Des 2026) pada DB sintetis. Jalan bila ROLES_TEST_ADMIN_URL diisi.
vi.mock('@/modules/accounts', () => ({
  activeHrisAccounts: async (ids: number[]) => new Map(ids.map((id) => [id, id + 1000])),
}));

const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL;
const databaseName = `hris_swap_svc_${process.pid}_${Date.now()}`;
const root = new URL('../../../../../packages/', import.meta.url);
const requireAuth = createRequire(new URL('auth/package.json', root));
const REASON = 'Alasan yang cukup panjang untuk uji';
const POINT = { latitude: -7.350564720030627, longitude: 108.10865608125447, accuracy: 12 };
const FAR = { latitude: -7.33, longitude: 108.2, accuracy: 30 };
// Bait JPEG terkecil yang dikenali pemeriksa berkas.
const photo = () => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1])], 'absen.jpg', { type: 'image/jpeg' });

let admin: postgres.Sql;
let sql: postgres.Sql;
let check: typeof import('./check');
let write: typeof import('./write');
let actorOf: (employeeId: number) => Promise<Actor>;
let day: string;
let at: (time: string, date?: string) => Date;
let pusat: number;
let depan: number;
let codePusat: string;
let codeDepan: string;
let ids: Record<'hr' | 'head' | 'ani' | 'budi' | 'citra' | 'dedi' | 'eka' | 'fani' | 'gudang' | 'owner' | 'foreignHead' | 'hana' | 'ina', number>;

describe.skipIf(!ADMIN_URL)('Tukar shift di cabang dua shift (owner 4 Des 2026)', () => {
  beforeAll(async () => {
    process.env.UPLOAD_DIR = path.join(tmpdir(), `hris-swap-${process.pid}`);
    const adminUrl = new URL(ADMIN_URL!);
    adminUrl.pathname = '/postgres';
    admin = postgres(adminUrl.toString(), { max: 1, onnotice: () => {} });
    await admin.unsafe(`create database "${databaseName}"`);
    const url = new URL(ADMIN_URL!);
    url.pathname = `/${databaseName}`;
    sql = postgres(url.toString(), { max: 2, onnotice: () => {} });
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
    // Aliran logistics ikut (antar sendiri LT3b dibaca absen Pulang dan bonus ongkir); view kasirnya butuh petshop.branches.
    await sql`create table if not exists petshop.branches (id serial primary key, code varchar(20) not null, name varchar(100) not null, is_active boolean not null default true)`;
    for (const folder of [new URL('logistics/src/migrations/', root), new URL('hris-db/src/migrations/', root)]) {
      for (const file of readdirSync(folder).filter((name) => name.endsWith('.sql')).sort()) {
        await sql.unsafe(readFileSync(new URL(file, folder), 'utf8')).simple();
      }
    }
    [{ id: pusat }] = await sql`insert into hris.branches (name, latitude, longitude) values ('Toko Pusat', ${POINT.latitude}, ${POINT.longitude}) returning id`;
    [{ id: depan }] = await sql`insert into hris.branches (name, latitude, longitude) values ('Toko Depan', ${POINT.latitude}, ${POINT.longitude}) returning id`;

    const person = async (name: string, position: string, branchId = pusat) => {
      const [row] = await sql`insert into hris.employees (code, name, joined_on, bank_name, bank_account_number)
        values (hris.next_employee_code(), ${name}, '2026-01-01', 'BCA', '1234567890') returning id`;
      const [pos] = await sql`select id from hris.positions where name = ${position}`;
      await sql`insert into hris.placements (employee_id, kind, branch_id, position_id, work_status, effective_from)
        values (${row.id}, 'INITIAL', ${branchId}, ${pos.id}, 'EMPLOYEE', '2026-01-01')`;
      return Number(row.id);
    };
    ids = {
      owner: await person('Pemilik', 'Pemilik'), hr: await person('Nadia HR', 'HR'), head: await person('Kepala Pusat', 'Kepala Toko'),
      ani: await person('Ani', 'Kasir'), budi: await person('Budi', 'Kasir'), citra: await person('Citra', 'Kasir'),
      dedi: await person('Dedi', 'Pramuniaga'), eka: await person('Eka', 'Pramuniaga'), fani: await person('Fani', 'Pramuniaga'),
      gudang: await person('Gani', 'Pramuniaga'), foreignHead: await person('Kepala Depan', 'Kepala Toko', depan),
      hana: await person('Hana', 'Kasir', depan), ina: await person('Ina', 'Kasir', depan),
    };
    process.env.DATABASE_URL = url.toString();
    check = await import('./check');
    write = await import('./write');
    const { loadActor } = await import('@/modules/access');
    actorOf = (employeeId) => loadActor(employeeId + 1000, employeeId);
    const { todayWib } = await import('@/modules/employees');
    // Semua kejadian di tanggal lampau: hasil langkah lokasi dicap jam server sungguhan, jadi jam uji tidak boleh
    // di depannya (tes sempat gagal bila dijalankan sebelum jam ujinya, mis. tengah malam).
    const today = todayWib();
    day = addDays(today, -3);
    at = (time, date = day) => wibInstant(date, time);

    const hr = await actorOf(ids.hr);
    const shift = async (branchId: number, name: string, startTime: string, endTime: string) => {
      const result = await write.saveShiftVersion(hr, {
        branchId, name, startTime, endTime, breakMinutes: 60, breakStartFrom: '11:00', breakStartUntil: '15:00',
        effectiveFrom: today, effectiveUntil: null, reason: REASON,
      });
      if (!result.ok) throw new Error(result.error);
    };
    await shift(pusat, 'Pagi', '08:00', '17:00');
    await shift(pusat, 'Siang', '12:00', '21:00');
    await shift(depan, 'Sore', '13:00', '21:00');
    // Jam yang sama berlaku mundur sejak `day` (data uji; layar tidak membolehkan jam mundur, KEH-02).
    await sql`insert into hris.work_shift_versions (shift_id, start_time, end_time, break_minutes, break_start_from, break_start_until,
        effective_from, effective_until, reason, created_by_account_id)
      select shift_id, start_time, end_time, break_minutes, break_start_from, break_start_until, ${day}, ${addDays(today, -1)}, reason, created_by_account_id
      from hris.work_shift_versions`;
    for (const branchId of [pusat, depan]) {
      const result = await write.regenerateQr(hr, branchId);
      if (!result.ok) throw new Error(result.error);
    }
    const qr = async (branchId: number) => (await sql`select code from hris.branch_qr_codes where branch_id = ${branchId} and dead_at is null`)[0].code as string;
    codePusat = await qr(pusat);
    codeDepan = await qr(depan);
  });

  afterAll(async () => {
    await sql?.end();
    await admin?.unsafe(`drop database if exists "${databaseName}" with (force)`);
    await admin?.end();
  });

  /** Langkah lengkap sampai Kirim pada jam tertentu. */
  async function fullCheck(employeeId: number, kind: 'IN' | 'RETURN' | 'OUT', now: Date, code = codePusat, point = POINT, extra: { assist?: boolean; shiftId?: number | null } = {}) {
    const actor = await actorOf(employeeId);
    const located = await check.checkLocation(actor, { code, kind, ...point, ...extra }, now);
    if (!located.ok) return located;
    return check.submitAttendance(actor, { attemptId: located.data.attemptId, kind, photo: photo() }, now);
  }

  async function shiftId(name: string) {
    return Number((await sql`select id from hris.work_shifts where branch_id = ${pusat} and name = ${name}`)[0].id);
  }

  async function assign(employeeId: number, name: string) {
    await sql`insert into hris.shift_assignments (employee_id, branch_id, week_start, shift_id, origin, created_by_account_id)
      values (${employeeId}, ${pusat}, ${mondayOf(day)}, ${await shiftId(name)}, 'MANUAL', ${ids.hr + 1000})`;
  }

  async function swapCheck(employeeId: number, now: Date, swap: { swapShiftId?: number | null; swapReason?: string | null } = {}) {
    const actor = await actorOf(employeeId);
    const scanned = await check.scanQr(actor, { code: codePusat, kind: 'IN' }, now);
    if (!scanned.ok) return scanned;
    const located = await check.checkLocation(actor, { code: codePusat, kind: 'IN', ...POINT }, now);
    if (!located.ok) return located;
    return check.submitAttendance(actor, { attemptId: located.data.attemptId, kind: 'IN', photo: photo(), ...swap }, now);
  }

  it('jadwal Siang datang pagi: tombol Masuk terbuka, wajib pilih shift lain + alasan; telat dari shift pilihan', async () => {
    await assign(ids.ani, 'Siang');
    const screen = await check.attendanceScreen(await actorOf(ids.ani), at('08:03'));
    expect(screen).toMatchObject({ tracked: true, state: { status: 'NOT_IN' } });
    const swap = (screen as { swap: { scheduledId: number; options: { id: number; opensAt: string | null }[] } }).swap;
    expect(swap.scheduledId).toBe(await shiftId('Siang'));
    expect(swap.options.find((row) => row.id === swap.scheduledId)?.opensAt).toBe('10.00');
    // Tanpa memilih shift lain: ditolak dengan petunjuk.
    const plain = await swapCheck(ids.ani, at('08:03'));
    expect(plain).toMatchObject({ ok: false, status: 409 });
    expect((plain as { error: string }).error).toContain('pilih shift itu');
    // Alasan terlalu pendek ditolak.
    expect(await swapCheck(ids.ani, at('08:03'), { swapShiftId: await shiftId('Pagi'), swapReason: 'tukar' })).toMatchObject({ ok: false, status: 400 });
    const ok = await swapCheck(ids.ani, at('08:03'), { swapShiftId: await shiftId('Pagi'), swapReason: REASON });
    expect(ok).toMatchObject({ ok: true });
    expect((ok as { data: { warning?: string } }).data.warning).toContain('shift Pagi');
    const [dayRow] = await sql`select id, shift_id, shift_source, late_minutes from hris.attendance_days where employee_id = ${ids.ani}`;
    expect(dayRow).toMatchObject({ shift_id: await shiftId('Pagi'), shift_source: 'SWAP_CHOSEN', late_minutes: 3 });
    const [audit] = await sql`select action, reason from hris.audit_events where entity = 'attendance_day' and entity_id = ${dayRow.id}`;
    expect(audit).toMatchObject({ action: 'shift_swap', reason: REASON });
    const notes = await sql`select kind from hris.notifications where kind = 'attendance.shift_swap'`;
    expect(notes.length).toBeGreaterThan(0);
  });

  it('jadwal Pagi datang siang: tanpa tukar telat besar; dengan tukar telat dari 12.00', async () => {
    await assign(ids.budi, 'Pagi');
    await assign(ids.citra, 'Pagi');
    expect(await swapCheck(ids.budi, at('12:02'))).toMatchObject({ ok: true });
    expect(await swapCheck(ids.citra, at('12:02'), { swapShiftId: await shiftId('Siang'), swapReason: REASON })).toMatchObject({ ok: true });
    const rows = await sql`select employee_id, shift_source, late_minutes from hris.attendance_days where employee_id in (${ids.budi}, ${ids.citra}) order by employee_id`;
    expect(rows).toEqual([
      { employee_id: ids.budi, shift_source: 'ASSIGNMENT', late_minutes: 242 },
      { employee_id: ids.citra, shift_source: 'SWAP_CHOSEN', late_minutes: 2 },
    ]);
  });

  it('shift pilihan belum buka tetap ditolak; shift dari cabang lain ditolak', async () => {
    await assign(ids.dedi, 'Pagi');
    expect(await swapCheck(ids.dedi, at('07:00'), { swapShiftId: await shiftId('Siang'), swapReason: REASON })).toMatchObject({ ok: false, status: 409 });
    const [sore] = await sql`select id from hris.work_shifts where branch_id = ${depan}`;
    expect(await swapCheck(ids.dedi, at('08:00'), { swapShiftId: Number(sore.id), swapReason: REASON })).toMatchObject({ ok: false, status: 400 });
    expect(await swapCheck(ids.dedi, at('08:00'))).toMatchObject({ ok: true });
  });
});
