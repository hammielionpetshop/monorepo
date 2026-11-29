import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Actor } from '@/modules/access';

// F4-1a Tugas rutin + F4-1b sekali jalan (spec F4-1 §8) pada DB sintetis. Jalan bila ROLES_TEST_ADMIN_URL diisi.
const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL;
const databaseName = `hris_f4_1a_svc_${process.pid}_${Date.now()}`;
const root = new URL('../../../../../packages/', import.meta.url);
const requireAuth = createRequire(new URL('auth/package.json', root));
// JPEG terkecil yang dikenali pemeriksa jenis berkas (penanda awal FF D8 FF).
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xd9]);
const photo = (takenAt: Date) => ({ file: new File([JPEG], 'foto.jpg', { type: 'image/jpeg' }), takenAt });

let admin: postgres.Sql;
let sql: postgres.Sql;
let svc: typeof import('@/modules/tasks');
let actorOf: (employeeId: number) => Promise<Actor>;
let ids: Record<'owner' | 'hr' | 'head' | 'kasir' | 'other', number>;
let branches: { main: number; other: number };
let positions: { kasir: number };

describe.skipIf(!ADMIN_URL)('F4-1a: tugas rutin', () => {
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
    const position = async (name: string) => Number((await sql`select id from hris.positions where name = ${name}`)[0].id);
    positions = { kasir: await position('Kasir') };
    const person = async (name: string, positionName: string, branch = branches.main) => {
      const [row] = await sql`insert into hris.employees (code, name, joined_on, bank_name, bank_account_number)
        values (hris.next_employee_code(), ${name}, '2026-01-01', 'BCA', '1234567890') returning id`;
      await sql`insert into hris.placements (employee_id, kind, branch_id, position_id, work_status, effective_from)
        values (${row.id}, 'INITIAL', ${branch}, ${await position(positionName)}, 'EMPLOYEE', '2026-01-01')`;
      await sql`insert into auth.accounts (id) overriding system value values (${Number(row.id) + 1000})`.catch(async () => {
        await sql`insert into auth.accounts (id) values (${Number(row.id) + 1000})`;
      });
      await sql`insert into auth.account_links (account_id, app_code, local_user_id) values (${Number(row.id) + 1000}, 'hris', ${row.id})`;
      return Number(row.id);
    };
    ids = {
      owner: await person('Elan', 'Pemilik'), hr: await person('Hana', 'HR'), head: await person('Kepi', 'Kepala Toko'),
      kasir: await person('Kiki', 'Kasir'), other: await person('Lala', 'Kasir', branches.other),
    };
    svc = await import('@/modules/tasks');
    const { loadActor } = await import('@/modules/access');
    actorOf = (employeeId) => loadActor(employeeId + 1000, employeeId);
  });

  afterAll(async () => {
    delete process.env.AUTH_COOKIE_ENV;
    await sql?.end();
    await admin?.unsafe(`drop database if exists "${databaseName}" with (force)`);
    await admin?.end();
  });

  let titleId: number;
  let taskId: number;
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());

  it('Master Judul: HR membuat; kepala toko hanya membaca', async () => {
    const input = { name: 'Bersihkan Area Kasir', photoNeed: 'BEFORE_AFTER', howTo: 'Lap meja dan rak depan kasir.' };
    expect(await svc.saveTitle(await actorOf(ids.head), null, input)).toMatchObject({ ok: false, status: 403 });
    const made = await svc.saveTitle(await actorOf(ids.hr), null, input);
    expect(made.ok).toBe(true);
    titleId = (made as { data: { id: number } }).data.id;
    expect((await svc.titlesScreen(await actorOf(ids.head)))!.canManage).toBe(false);
  });

  it('kepala toko membuat tugas hanya untuk cabangnya; masuk rapor hanya HR/Pemilik/GM', async () => {
    const head = await actorOf(ids.head);
    const base = { titleId, kind: 'DAILY', mode: 'INDIVIDUAL', photoNeed: 'BEFORE_AFTER', startsOn: today(), inReport: false, pics: [] };
    expect(await svc.createTask(head, { ...base, targets: [{ branchId: branches.other, positionId: positions.kasir }] })).toMatchObject({ ok: false, status: 403 });
    expect(await svc.createTask(head, { ...base, inReport: true, targets: [{ branchId: branches.main, positionId: positions.kasir }] })).toMatchObject({ ok: false, status: 403 });
    const made = await svc.createTask(head, { ...base, targets: [{ branchId: branches.main, positionId: positions.kasir }] });
    expect(made.ok).toBe(true);
    taskId = (made as { data: { id: number } }).data.id;
    expect((await svc.setInReport(head, taskId, true)).ok).toBe(false);
    expect((await svc.setInReport(await actorOf(ids.hr), taskId, true)).ok).toBe(true);
  });

  it('sasaran per hari: kasir cabang itu terkena, kasir cabang lain tidak', async () => {
    const rows = await svc.coverageRows(today(), today(), { taskIds: [taskId] });
    expect(rows.map((r) => r.employeeId)).toEqual([ids.kasir]);
    const screen = await svc.myTasksScreen(await actorOf(ids.other));
    expect(screen!.cards).toHaveLength(0);
  });

  it('penjaga foto: sebelum → sesudah kurang dari 5 menit ditolak, foto lama ditolak, jumlah harus sama', async () => {
    const kasir = await actorOf(ids.kasir);
    const now = new Date();
    const screen = await svc.myTasksScreen(kasir, now);
    expect(screen!.cards).toHaveLength(1);
    expect(screen!.cards[0].canReport).toBe(true);
    const stale = await svc.submitReport(kasir, { taskId, step: 'BEFORE', reportId: null, note: null, location: null, photos: [photo(new Date(now.getTime() - 3 * 60_000))] }, now);
    expect(stale).toMatchObject({ ok: false, status: 400 });
    const before = await svc.submitReport(kasir, { taskId, step: 'BEFORE', reportId: null, note: null, location: null, photos: [photo(now), photo(now)] }, now);
    expect(before.ok).toBe(true);
    const reportId = (before as { data: { reportId: number } }).data.reportId;
    const soon = new Date(now.getTime() + 60_000);
    expect(await svc.submitReport(kasir, { taskId, step: 'AFTER', reportId, note: null, location: null, photos: [photo(soon), photo(soon)] }, soon))
      .toMatchObject({ ok: false, status: 409 });
    const later = new Date(now.getTime() + 6 * 60_000);
    expect(await svc.submitReport(kasir, { taskId, step: 'AFTER', reportId, note: null, location: null, photos: [photo(later)] }, later))
      .toMatchObject({ ok: false, status: 400 });
    const done = await svc.submitReport(kasir, { taskId, step: 'AFTER', reportId, note: 'Beres', location: { latitude: -7.35, longitude: 108.1, accuracy: 10 }, photos: [photo(later), photo(later)] }, later);
    expect(done).toMatchObject({ ok: true, data: { done: true } });
    // Sudah selesai hari ini: laporan kedua ditolak.
    expect(await svc.submitReport(kasir, { taskId, step: 'BEFORE', reportId: null, note: null, location: null, photos: [photo(later)] }, later))
      .toMatchObject({ ok: false, status: 409 });
  });

  it('laporan tidak bisa diubah atau dihapus langsung di DB; batalkan lalu lapor ulang', async () => {
    const [row] = await sql`select id from hris.task_reports where task_id = ${taskId} and status = 'DONE'`;
    await expect(sql`update hris.task_reports set status = 'WAITING_AFTER' where id = ${row.id}`).rejects.toThrow(/tidak sah/);
    await expect(sql`update hris.task_reports set note = 'ubah' where id = ${row.id}`).rejects.toThrow();
    await expect(sql`delete from hris.task_reports where id = ${row.id}`).rejects.toThrow(/tidak boleh dihapus/);
    await expect(sql`delete from hris.task_report_photos`).rejects.toThrow();
    const kasir = await actorOf(ids.kasir);
    expect((await svc.cancelReport(await actorOf(ids.other), Number(row.id))).ok).toBe(false);
    expect((await svc.cancelReport(kasir, Number(row.id))).ok).toBe(true);
    const screen = await svc.myTasksScreen(kasir);
    expect(screen!.cards[0].canReport).toBe(true);
  });

  it('mesin gugur: rangkaian kemarin tanpa foto sesudah menjadi Gugur, aman diulang', async () => {
    const yesterday = new Date(Date.now() - 86_400_000);
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(yesterday);
    await sql`insert into hris.task_reports (task_id, task_version, branch_id, work_date, reporter_id, status, before_at)
      values (${taskId}, 1, ${branches.main}, ${date}, ${ids.kasir}, 'WAITING_AFTER', ${yesterday})`;
    expect(await svc.runTaskChainFall()).toEqual({ fallen: 1, racksFallen: 0 });
    expect(await svc.runTaskChainFall()).toEqual({ fallen: 0, racksFallen: 0 });
    const notes = await sql`select count(*)::int as n from hris.notifications where kind = 'task.chain_fallen'`;
    expect(notes[0].n).toBe(1);
  });

  it('hentikan mulai tanggal: tugas tidak lagi mengenai siapa pun sejak tanggal itu', async () => {
    const head = await actorOf(ids.head);
    expect(await svc.stopTask(head, taskId, '2026-01-01', 'uji')).toMatchObject({ ok: false, status: 400 });
    expect((await svc.stopTask(head, taskId, today(), 'Tidak dipakai lagi')).ok).toBe(true);
    expect(await svc.coverageRows(today(), today(), { taskIds: [taskId] })).toHaveLength(0);
    const list = await svc.tasksScreen(head);
    expect(list!.rows[0]).toMatchObject({ status: 'STOPPED', inReport: true });
  });

  // ---- F4-1b tugas sekali jalan ----
  let onceId: number;
  const due = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date(Date.now() + 2 * 86_400_000));
  const once = (people: number[]) => ({ titleId, mode: 'INDIVIDUAL', photoNeed: 'ONE', startsOn: today(), dueDate: due(), targets: [], people, pics: [] });

  it('sekali jalan: kepala toko hanya untuk orang di cabangnya; tidak berjatah', async () => {
    const head = await actorOf(ids.head);
    expect(await svc.createOnceTask(head, once([ids.other]))).toMatchObject({ ok: false, status: 403 });
    const made = await svc.createOnceTask(head, once([ids.kasir]));
    expect(made.ok).toBe(true);
    onceId = (made as { data: { id: number } }).data.id;
    expect(await svc.coverageRows(today(), today(), { taskIds: [onceId] })).toHaveLength(0);
    const cards = await svc.myOnceCards(await actorOf(ids.kasir));
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ state: 'OPEN', canReport: true, canFinal: true });
    expect(await svc.myOnceCards(await actorOf(ids.other))).toHaveLength(0);
  });

  it('progres → laporan akhir → revisi → laporan akhir baru → setuju; pemeriksa bukan pelapor', async () => {
    const kasir = await actorOf(ids.kasir);
    const head = await actorOf(ids.head);
    const now = new Date();
    const send = (stage: 'PROGRESS' | 'FINAL') => svc.submitReport(kasir, { taskId: onceId, step: 'ONE', stage, reportId: null, note: stage, location: null, photos: [photo(new Date())] });
    expect((await send('PROGRESS')).ok).toBe(true);
    const first = await send('FINAL');
    expect(first.ok).toBe(true);
    const firstId = (first as { data: { reportId: number } }).data.reportId;
    expect(await send('FINAL')).toMatchObject({ ok: false, status: 409 });
    expect(await svc.reviewFinal(kasir, firstId, 'APPROVED', null)).toMatchObject({ ok: false, status: 403 });
    expect(await svc.reviewFinal(await actorOf(ids.other), firstId, 'APPROVED', null)).toMatchObject({ ok: false, status: 403 });
    expect(await svc.reviewFinal(head, firstId, 'REVISION', ' ')).toMatchObject({ ok: false, status: 400 });
    expect((await svc.reviewScreen(head, now))!.waiting.map((r) => r.reportId)).toEqual([firstId]);
    expect((await svc.reviewFinal(head, firstId, 'REVISION', 'Foto kurang jelas')).ok).toBe(true);
    expect((await svc.reviewFinal(await actorOf(ids.hr), firstId, 'APPROVED', null)).ok).toBe(false);
    // Laporan akhir yang sudah diperiksa tidak bisa dibatalkan (layanan dan penjaga DB).
    expect(await svc.cancelReport(kasir, firstId)).toMatchObject({ ok: false, status: 409 });
    await expect(sql`update hris.task_reports set status = 'CANCELLED', cancelled_at = now() where id = ${firstId}`).rejects.toThrow(/sudah diperiksa/);
    await expect(sql`update hris.task_final_reviews set note = 'ubah'`).rejects.toThrow();
    let card = (await svc.myOnceCards(kasir))[0];
    expect(card).toMatchObject({ state: 'REVISION', revisionNote: 'Foto kurang jelas', canFinal: true, progressCount: 1 });
    const second = await send('FINAL');
    expect(second.ok).toBe(true);
    expect((await svc.reviewFinal(await actorOf(ids.owner), (second as { data: { reportId: number } }).data.reportId, 'APPROVED', null)).ok).toBe(true);
    card = (await svc.myOnceCards(kasir))[0];
    expect(card).toMatchObject({ state: 'APPROVED', late: false, canReport: false });
    expect(await send('PROGRESS')).toMatchObject({ ok: false, status: 409 });
    const notes = await sql`select kind from hris.notifications where kind like 'task.final%' order by id`;
    expect(notes.map((n) => n.kind)).toEqual(['task.final_submitted', 'task.final_revision', 'task.final_submitted', 'task.final_approved']);
  });

  it('pemegang hak memeriksa tidak bisa memeriksa laporannya sendiri', async () => {
    const hr = await actorOf(ids.hr);
    const made = await svc.createOnceTask(hr, once([ids.hr]));
    const id = (made as { data: { id: number } }).data.id;
    const sent = await svc.submitReport(hr, { taskId: id, step: 'ONE', stage: 'FINAL', reportId: null, note: null, location: null, photos: [photo(new Date())] });
    const reportId = (sent as { data: { reportId: number } }).data.reportId;
    expect(await svc.reviewFinal(hr, reportId, 'APPROVED', null)).toMatchObject({ ok: false, status: 403, error: expect.stringMatching(/sendiri/) });
    expect((await svc.reviewScreen(hr))!.waiting.some((r) => r.reportId === reportId)).toBe(false);
  });

  it('ubah tenggat: alasan wajib, berjejak, jejak tidak bisa diubah', async () => {
    const head = await actorOf(ids.head);
    const later = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date(Date.now() + 5 * 86_400_000));
    expect(await svc.changeDue(head, onceId, later, '')).toMatchObject({ ok: false, status: 400 });
    expect(await svc.changeDue(await actorOf(ids.kasir), onceId, later, 'Stok belum datang')).toMatchObject({ ok: false, status: 403 });
    expect((await svc.changeDue(head, onceId, later, 'Stok belum datang')).ok).toBe(true);
    const [row] = await sql`select old_due::text, new_due::text, reason from hris.task_due_changes where task_id = ${onceId}`;
    expect(row).toMatchObject({ old_due: due(), new_due: later, reason: 'Stok belum datang' });
    await expect(sql`delete from hris.task_due_changes`).rejects.toThrow();
    const list = await svc.tasksScreen(head);
    expect(list!.rows.find((r) => r.id === onceId)).toMatchObject({ once: true, dueDate: later });
  });
});
