import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Actor } from '@/modules/access';
import { wibInstant } from '../rules/attendance';
import { addDays } from '../rules/schedule';

// Absen tanpa QR (owner 2 Des 2026): cabang dikenali dari GPS, perbantuan ditanya, sakelar wajib QR per cabang.
// DB sintetis; jalan bila ROLES_TEST_ADMIN_URL diisi.
vi.mock('@/modules/accounts', () => ({
  activeHrisAccounts: async (ids: number[]) => new Map(ids.map((id) => [id, id + 1000])),
}));

const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL;
const databaseName = `hris_attendance_gps_${process.pid}_${Date.now()}`;
const root = new URL('../../../../../packages/', import.meta.url);
const requireAuth = createRequire(new URL('auth/package.json', root));
const REASON = 'Alasan yang cukup panjang untuk uji';
const PUSAT = { latitude: -7.350564720030627, longitude: 108.10865608125447, accuracy: 12 };
// ±220 m ke timur: di luar radius 100 m Toko Pusat.
const DEPAN = { latitude: -7.350564720030627, longitude: 108.11065608125447, accuracy: 12 };
const FAR = { latitude: -7.33, longitude: 108.2, accuracy: 30 };
const photo = () => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1])], 'absen.jpg', { type: 'image/jpeg' });

let admin: postgres.Sql;
let sql: postgres.Sql;
let check: typeof import('./check');
let actorOf: (employeeId: number) => Promise<Actor>;
let day: string;
let at: (time: string) => Date;
let pusat: number;
let depan: number;
let gudang: number;
let ids: Record<'hr' | 'ani' | 'budi' | 'citra' | 'dedi' | 'eka' | 'gani' | 'hana' | 'fani' | 'jaja', number>;

describe.skipIf(!ADMIN_URL)('Absen tanpa QR (GPS + foto)', () => {
  beforeAll(async () => {
    process.env.UPLOAD_DIR = path.join(tmpdir(), `hris-absen-gps-${process.pid}`);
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
    for (const folder of [new URL('logistics/src/migrations/', root), new URL('hris-db/src/migrations/', root)]) {
      for (const file of readdirSync(folder).filter((name) => name.endsWith('.sql')).sort()) {
        await sql.unsafe(readFileSync(new URL(file, folder), 'utf8')).simple();
      }
    }
    [{ id: pusat }] = await sql`insert into hris.branches (name, latitude, longitude) values ('Toko Pusat', ${PUSAT.latitude}, ${PUSAT.longitude}) returning id`;
    [{ id: depan }] = await sql`insert into hris.branches (name, latitude, longitude) values ('Toko Depan', ${DEPAN.latitude}, ${DEPAN.longitude}) returning id`;
    // Gudang satu lokasi dengan Toko Pusat (titik sama, seperti data owner).
    [{ id: gudang }] = await sql`insert into hris.branches (name, latitude, longitude) values ('Gudang', ${PUSAT.latitude}, ${PUSAT.longitude}) returning id`;

    const person = async (name: string, position: string, branchId = pusat) => {
      const [row] = await sql`insert into hris.employees (code, name, joined_on, bank_name, bank_account_number)
        values (hris.next_employee_code(), ${name}, '2026-01-01', 'BCA', '1234567890') returning id`;
      const [pos] = await sql`select id from hris.positions where name = ${position}`;
      await sql`insert into hris.placements (employee_id, kind, branch_id, position_id, work_status, effective_from)
        values (${row.id}, 'INITIAL', ${branchId}, ${pos.id}, 'EMPLOYEE', '2026-01-01')`;
      return Number(row.id);
    };
    ids = {
      hr: await person('Nadia HR', 'HR'), ani: await person('Ani', 'Kasir'), budi: await person('Budi', 'Kasir'),
      citra: await person('Citra', 'Kasir'), dedi: await person('Dedi', 'Pramuniaga'), eka: await person('Eka', 'Pramuniaga'),
      gani: await person('Gani', 'Pramuniaga', gudang), hana: await person('Hana', 'Kasir', depan),
      fani: await person('Fani', 'Pramuniaga'), jaja: await person('Jaja', 'Pramuniaga'),
    };
    process.env.DATABASE_URL = url.toString();
    check = await import('./check');
    const write = await import('./write');
    const { loadActor } = await import('@/modules/access');
    actorOf = (employeeId) => loadActor(employeeId + 1000, employeeId);
    const { todayWib } = await import('@/modules/employees');
    const today = todayWib();
    day = addDays(today, -3);
    at = (time) => wibInstant(day, time);

    const hr = await actorOf(ids.hr);
    const shift = async (branchId: number, name: string, startTime: string, endTime: string) => {
      const result = await write.saveShiftVersion(hr, {
        branchId, name, startTime, endTime, breakMinutes: 60, breakStartFrom: '11:00', breakStartUntil: '15:00',
        effectiveFrom: today, effectiveUntil: null, reason: REASON,
      });
      if (!result.ok) throw new Error(result.error);
    };
    await shift(pusat, 'Pagi', '08:00', '17:00');
    await shift(depan, 'Sore', '13:00', '21:00');
    await shift(gudang, 'Pagi', '08:00', '17:00');
    await sql`insert into hris.work_shift_versions (shift_id, start_time, end_time, break_minutes, break_start_from, break_start_until,
        effective_from, effective_until, reason, created_by_account_id)
      select shift_id, start_time, end_time, break_minutes, break_start_from, break_start_until, ${day}, ${addDays(today, -1)}, reason, created_by_account_id
      from hris.work_shift_versions`;
  });

  afterAll(async () => {
    await sql?.end();
    await admin?.unsafe(`drop database if exists "${databaseName}" with (force)`);
    await admin?.end();
  });

  async function gpsCheck(employeeId: number, kind: 'IN' | 'RETURN' | 'OUT', now: Date, point: typeof PUSAT, answer: { branchId?: number; assist?: boolean; shiftId?: number | null } = {}) {
    const actor = await actorOf(employeeId);
    const found = await check.findBranch(actor, { kind, ...point }, now);
    if (!found.ok) return found;
    const branchId = answer.branchId ?? (found.data.mode === 'GO' ? found.data.branchId : 0);
    const located = await check.checkLocationAtBranch(actor, { kind, ...point, branchId, assist: answer.assist ?? false, shiftId: answer.shiftId ?? null }, now);
    if (!located.ok) return located;
    return check.submitAttendance(actor, { attemptId: located.data.attemptId, kind, photo: photo() }, now);
  }

  async function recordsOf(employeeId: number) {
    return sql`select r.kind, r.needs_review, r.branch_id, a.qr_code_id from hris.attendance_records r
      join hris.attendance_days d on d.id = r.day_id join hris.attendance_attempts a on a.id = r.attempt_id
      where d.employee_id = ${employeeId} order by r.id`;
  }

  it('isi awal: wajib QR = Tidak', async () => {
    const [row] = await sql`select value from hris.setting_values where key = 'attendance.qr_required' and target_kind = 'ALL'`;
    expect(row.value).toBe('NO');
  });

  it('di cabang sendiri: langsung tanpa pertanyaan, masuk dan pulang tercatat tanpa QR', async () => {
    const found = await check.findBranch(await actorOf(ids.ani), { kind: 'IN', ...PUSAT }, at('08:00'));
    expect(found).toMatchObject({ ok: true, data: { mode: 'GO', branchId: pusat } });
    expect(await gpsCheck(ids.ani, 'IN', at('08:00'), PUSAT)).toMatchObject({ ok: true });
    expect(await gpsCheck(ids.ani, 'OUT', at('17:00'), PUSAT)).toMatchObject({ ok: true });
    const rows = await recordsOf(ids.ani);
    expect(rows.map((row) => [row.kind, row.needs_review, row.branch_id, row.qr_code_id])).toEqual([['IN', false, pusat, null], ['OUT', false, pusat, null]]);
  });

  it('tanpa lokasi ditolak dan tercatat', async () => {
    const result = await check.findBranch(await actorOf(ids.eka), { kind: 'IN', latitude: null, longitude: null, accuracy: null }, at('08:00'));
    expect(result).toMatchObject({ ok: false, status: 400 });
    const rows = await sql`select result from hris.attendance_attempts where employee_id = ${ids.eka}`;
    expect(rows.map((row) => row.result)).toEqual(['NO_LOCATION']);
  });

  it('dekat dua cabang termasuk cabang asal: cabang asal dipakai tanpa tanya', async () => {
    expect(await check.findBranch(await actorOf(ids.gani), { kind: 'IN', ...PUSAT }, at('08:00')))
      .toMatchObject({ ok: true, data: { mode: 'GO', branchId: gudang } });
    expect(await check.findBranch(await actorOf(ids.budi), { kind: 'IN', ...PUSAT }, at('08:00')))
      .toMatchObject({ ok: true, data: { mode: 'GO', branchId: pusat } });
  });

  it('di cabang lain: ditanya perbantuan; Ya + pilih shift = tercatat perbantuan di cabang itu', async () => {
    const found = await check.findBranch(await actorOf(ids.budi), { kind: 'IN', ...DEPAN }, at('13:00'));
    expect(found).toMatchObject({ ok: true, data: { mode: 'ASK', homeBranchId: pusat, choices: [{ branchId: depan, matchedShift: null, qrRequired: false }] } });
    const shiftId = found.ok && found.data.mode === 'ASK' ? found.data.choices[0].shiftOptions[0].id : 0;
    expect(await gpsCheck(ids.budi, 'IN', at('13:00'), DEPAN, { branchId: depan, assist: true })).toMatchObject({ ok: false });
    expect(await gpsCheck(ids.budi, 'IN', at('13:05'), DEPAN, { branchId: depan, assist: true, shiftId })).toMatchObject({ ok: true });
    const [dayRow] = await sql`select branch_id, shift_source from hris.attendance_days where employee_id = ${ids.budi}`;
    expect(dayRow).toMatchObject({ branch_id: depan, shift_source: 'ASSIST_CHOSEN' });
    const [assist] = await sql`select answer, target_branch_id from hris.branch_assists where employee_id = ${ids.budi}`;
    expect(assist).toMatchObject({ answer: 'ASSIST', target_branch_id: depan });
    // Pulang harus di cabang tempat masuk.
    expect(await check.checkLocationAtBranch(await actorOf(ids.budi), { kind: 'OUT', ...PUSAT, branchId: pusat, assist: false, shiftId: null }, at('21:00')))
      .toMatchObject({ ok: false, status: 409 });
    expect(await check.findBranch(await actorOf(ids.budi), { kind: 'OUT', ...DEPAN }, at('21:00'))).toMatchObject({ ok: true, data: { mode: 'GO', branchId: depan } });
  });

  it('bukan perbantuan padahal di cabang lain: tercatat di cabang asal bertanda diperiksa', async () => {
    expect(await gpsCheck(ids.citra, 'IN', at('08:00'), DEPAN, { branchId: pusat, assist: false })).toMatchObject({ ok: true });
    const [row] = await recordsOf(ids.citra);
    expect(row).toMatchObject({ kind: 'IN', needs_review: true, branch_id: pusat, qr_code_id: null });
  });

  it('di luar semua cabang: cabang asal, bertanda diperiksa', async () => {
    expect(await check.findBranch(await actorOf(ids.dedi), { kind: 'IN', ...FAR }, at('08:00'))).toMatchObject({ ok: true, data: { mode: 'GO', branchId: pusat } });
    expect(await gpsCheck(ids.dedi, 'IN', at('08:00'), FAR)).toMatchObject({ ok: true });
    const [row] = await recordsOf(ids.dedi);
    expect(row.needs_review).toBe(true);
  });

  it('mengaku perbantuan padahal tidak di cabang itu: ditolak dan percobaannya tidak bisa dikirim', async () => {
    const actor = await actorOf(ids.hana);
    const result = await check.checkLocationAtBranch(actor, { kind: 'IN', ...FAR, branchId: pusat, assist: true, shiftId: null }, at('08:00'));
    expect(result).toMatchObject({ ok: false, status: 409 });
    const [attempt] = await sql`select id, result from hris.attendance_attempts where employee_id = ${ids.hana} order by id desc limit 1`;
    expect(attempt.result).toBe('WRONG_BRANCH');
    expect(await check.submitAttendance(actor, { attemptId: Number(attempt.id), kind: 'IN', photo: photo() }, at('08:00'))).toMatchObject({ ok: false, status: 400 });
  });

  it('cabang wajib QR: GPS mengarahkan ke pindai, jalur tanpa QR ditolak', async () => {
    await sql`insert into hris.setting_values (key, target_kind, target_id, value, effective_from, status, reason)
      values ('attendance.qr_required', 'BRANCH', ${depan}, '"YES"'::jsonb, '2026-01-01', 'ACTIVE', ${REASON})`;
    const actor = await actorOf(ids.hana);
    expect(await check.findBranch(actor, { kind: 'IN', ...DEPAN }, at('13:00'))).toMatchObject({ ok: true, data: { mode: 'QR', branchName: 'Toko Depan' } });
    expect(await check.checkLocationAtBranch(actor, { kind: 'IN', ...DEPAN, branchId: depan, assist: false, shiftId: null }, at('13:00')))
      .toMatchObject({ ok: false, status: 409 });
    // Perbantuan ke cabang wajib QR: pilihan ditandai, layar beralih ke pindai.
    const found = await check.findBranch(await actorOf(ids.eka), { kind: 'IN', ...DEPAN }, at('13:00'));
    expect(found).toMatchObject({ ok: true, data: { mode: 'ASK', choices: [{ branchId: depan, qrRequired: true }] } });
  });

  it('empat langkah: sedang istirahat, Pulang tetap bisa dengan peringatan teguran', async () => {
    const actor = await actorOf(ids.fani);
    expect(await gpsCheck(ids.fani, 'IN', at('08:00'), PUSAT)).toMatchObject({ ok: true });
    expect(await check.startBreak(actor, PUSAT, at('12:00'))).toMatchObject({ ok: true });
    const screen = await check.attendanceScreen(actor, at('13:30'));
    expect(screen).toMatchObject({ tracked: true, breakApplies: true, breakWindow: { from: '11:00', until: '15:00' }, state: { status: 'ON_BREAK', buttons: ['RETURN', 'OUT'] } });
    expect(screen.tracked && screen.breakEndsAt).toBe(at('13:00').toISOString());
    const out = await gpsCheck(ids.fani, 'OUT', at('17:00'), PUSAT);
    expect(out).toMatchObject({ ok: true });
    expect(out.ok && out.data.warning).toContain('berpotensi terkena teguran');
  });

  it('selesai istirahat lewat batas: tercatat dengan peringatan, tidak ditolak', async () => {
    const actor = await actorOf(ids.jaja);
    expect(await gpsCheck(ids.jaja, 'IN', at('08:00'), PUSAT)).toMatchObject({ ok: true });
    expect(await check.startBreak(actor, PUSAT, at('12:00'))).toMatchObject({ ok: true });
    const back = await gpsCheck(ids.jaja, 'RETURN', at('13:20'), PUSAT);
    expect(back.ok && back.data.warning).toContain('lewat batas 20 menit');
    expect(await check.attendanceScreen(actor, at('13:30'))).toMatchObject({ breakOverMinutes: 20 });
  });

  it('kemarin belum absen pulang: tampil di layar hari ini', async () => {
    const next = wibInstant(addDays(day, 1), '10:00');
    expect(await check.attendanceScreen(await actorOf(ids.dedi), next)).toMatchObject({ tracked: true, missedOutDate: day });
    expect(await check.attendanceScreen(await actorOf(ids.fani), next)).toMatchObject({ tracked: true, missedOutDate: null });
  });

  it('jabatan tanpa istirahat: baris istirahat disembunyikan (tes terakhir: mengubah aturan Pramuniaga)', async () => {
    await sql`insert into hris.setting_values (key, target_kind, target_id, value, effective_from, status, reason)
      select 'position.break_required', 'POSITION', id, '"NO"'::jsonb, '2026-01-01', 'ACTIVE', ${REASON} from hris.positions where name = 'Pramuniaga'`;
    expect(await check.attendanceScreen(await actorOf(ids.gani), at('08:00'))).toMatchObject({ tracked: true, breakApplies: false, breakWindow: null });
    expect(await check.attendanceScreen(await actorOf(ids.ani), at('08:00'))).toMatchObject({ tracked: true, breakApplies: true });
  });
});
