import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Actor } from '@/modules/access';
import type { NoteInput } from '@/modules/meetings';

// F4-6 Catatan Rapat (spec F4-6 §8) pada DB sintetis. Jalan bila ROLES_TEST_ADMIN_URL diisi.
const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL;
const databaseName = `hris_f4_6_svc_${process.pid}_${Date.now()}`;
const root = new URL('../../../../../packages/', import.meta.url);
const requireAuth = createRequire(new URL('auth/package.json', root));

let admin: postgres.Sql;
let sql: postgres.Sql;
let svc: typeof import('@/modules/meetings');
let actorOf: (employeeId: number) => Promise<Actor>;
let ids: Record<'hr' | 'owner' | 'finance' | 'kasir' | 'other', number>;
let branches: { main: number; other: number };
let today: string;
let titleId: number;
let noteId: number;

describe.skipIf(!ADMIN_URL)('F4-6: catatan rapat', () => {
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
      finance: await person('Fina', await position('Finance')), kasir: await person('Kiki', await position('Kasir')), other: await person('Lala', await position('Kasir'), branches.other),
    };
    process.env.UPLOAD_DIR = mkdtempSync(path.join(tmpdir(), 'hris-f46-'));
    svc = await import('@/modules/meetings');
    const { loadActor } = await import('@/modules/access');
    const { todayWib } = await import('@/modules/employees');
    const tasks = await import('@/modules/tasks');
    actorOf = (employeeId) => loadActor(employeeId + 1000, employeeId);
    today = todayWib();
    const title = await tasks.saveTitle(await actorOf(ids.hr), null, { name: 'Rapikan gudang', photoNeed: 'NONE', howTo: null } as never);
    if (!title.ok) throw new Error(title.error);
    titleId = title.data.id;
  });

  afterAll(async () => {
    await (globalThis as { __hrisDb?: { end?: () => Promise<void> } }).__hrisDb?.end?.();
    await sql?.end();
    await admin?.unsafe(`drop database if exists "${databaseName}" with (force)`);
    await admin?.end();
  });

  const input = (extra: Partial<NoteInput> = {}): NoteInput => ({
    title: 'Rapat cabang', metOn: today, body: 'Hasil rapat', target: { kind: 'GROUP', branchIds: [branches.main], positionIds: [] }, fileIds: [], followUps: [], ...extra,
  });
  const followUp = (people: number[], dueDate = today) => ({ titleId, photoNeed: 'NONE', dueDate, targets: [], people });
  const news = async (employeeId: number, kind: string) =>
    Number((await sql`select count(*)::int as n from hris.notifications where recipient_account_id = ${employeeId + 1000} and kind = ${kind}`)[0].n);
  const value = <T,>(result: { ok: true; data: T } | { ok: false; error: string }): T => {
    if (!result.ok) throw new Error(result.error);
    return result.data;
  };

  it('hanya pengelola yang menulis; draf tertutup bagi sasaran', async () => {
    expect(await svc.saveNoteDraft(await actorOf(ids.kasir), null, input())).toMatchObject({ ok: false, status: 403 });
    noteId = value(await svc.saveNoteDraft(await actorOf(ids.hr), null, input({ followUps: [followUp([ids.kasir]), followUp([ids.kasir], '2020-01-01')] }))).id;
    expect(await svc.noteDetail(await actorOf(ids.kasir), noteId, null)).toBeNull();
    expect(await svc.noteDetail(await actorOf(ids.owner), noteId, null)).toMatchObject({ status: 'DRAFT' });
  });

  it('satu tugas tidak sah membatalkan seluruh terbit', async () => {
    const result = await svc.publishNote(await actorOf(ids.hr), noteId);
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining('baris 2') });
    expect(Number((await sql`select count(*)::int as n from hris.tasks`)[0].n)).toBe(0);
    expect((await sql`select status from hris.meeting_notes where id = ${noteId}`)[0].status).toBe('DRAFT');
  });

  it('terbit menyimpan versi, lampiran, penerima, tugas, dan kabar sekaligus', async () => {
    const hr = await actorOf(ids.hr);
    const pdf = value(await svc.uploadNoteFile(hr, new File(['%PDF-1.7 isi'], 'notulen.pdf')));
    expect(pdf.pdf).toBe(true);
    expect(await svc.uploadNoteFile(hr, new File(['<html>'], 'a.pdf'))).toMatchObject({ ok: false, status: 400 });
    expect(await svc.saveNoteDraft(hr, noteId, input({ fileIds: ['3f2b6c1e-aaaa-4bbb-8ccc-0123456789ab'] }))).toMatchObject({ ok: false, status: 400 });
    value(await svc.saveNoteDraft(hr, noteId, input({ fileIds: [pdf.fileId], followUps: [followUp([ids.kasir, ids.other])] })));
    const preview = value(await svc.previewNote(hr, input().target, [followUp([ids.kasir, ids.other])]));
    expect(preview.outsiders.map((p) => p.employeeId)).toEqual([ids.other]);
    value(await svc.publishNote(hr, noteId));
    expect(await svc.publishNote(hr, noteId)).toMatchObject({ ok: false, status: 409 });
    expect(await news(ids.kasir, 'meeting.published')).toBe(1);
    expect(await news(ids.hr, 'meeting.published')).toBe(0);
    expect(await news(ids.other, 'task.once_assigned')).toBe(1);
    expect((await svc.myNotes(await actorOf(ids.kasir)))![0]).toMatchObject({ id: noteId, mark: 'NEW' });
    const detail = await svc.noteDetail(await actorOf(ids.kasir), noteId, null);
    expect(detail!.content!.tasks).toHaveLength(1);
    expect(detail!.content!.files[0]).toMatchObject({ name: 'notulen.pdf', pdf: true });
    expect((await svc.myNotes(await actorOf(ids.kasir)))![0].mark).toBeNull();
    // Cabang lain: tugasnya dapat, isi dan lampirannya tertutup.
    const other = await actorOf(ids.other);
    expect(await svc.noteDetail(other, noteId, null)).toBeNull();
    expect(await svc.canOpenNoteFile(other, pdf.fileId)).toBe(false);
    expect(await svc.canOpenNoteFile(await actorOf(ids.kasir), pdf.fileId)).toBe(true);
    const [task] = await sql`select task_id from hris.meeting_note_tasks where note_id = ${noteId}`;
    const taskId = Number(task.task_id);
    expect(await svc.taskMeetingLinks(other, [taskId])).toEqual({ [taskId]: { title: null, href: null } });
    expect((await svc.taskMeetingLinks(await actorOf(ids.kasir), [taskId]))[taskId].title).toBe('Rapat cabang');
  });

  it('ubah = versi baru berjejak; bersamaan dan tanpa perubahan ditolak; penerima baru tidak melihat versi lama', async () => {
    const hr = await actorOf(ids.hr);
    const current = (await svc.noteEditor(hr, noteId))!.input;
    expect(await svc.reviseNote(hr, noteId, 1, current, 'Tidak ada apa-apa')).toMatchObject({ ok: false, error: expect.stringContaining('Belum ada') });
    const target = { kind: 'PEOPLE' as const, employeeIds: [ids.kasir, ids.other] };
    value(await svc.reviseNote(hr, noteId, 1, { ...current, body: 'Isi baru', target }, 'Isi diperbaiki'));
    expect(await svc.reviseNote(hr, noteId, 1, { ...current, body: 'Lain' }, 'Isi diperbaiki')).toMatchObject({ ok: false, status: 409 });
    expect(await news(ids.kasir, 'meeting.changed')).toBe(1);
    expect(await news(ids.other, 'meeting.published')).toBe(1);
    const kasir = await actorOf(ids.kasir);
    expect((await svc.myNotes(kasir))![0]).toMatchObject({ mark: 'CHANGED', changeSummary: 'Isi diperbaiki' });
    expect((await svc.noteDetail(kasir, noteId, 1))!.content!.body).toBe('Hasil rapat');
    const other = await actorOf(ids.other);
    expect(await svc.noteDetail(other, noteId, 1)).toBeNull();
    expect((await svc.noteDetail(other, noteId, null))!.content).toMatchObject({ body: 'Isi baru', changeSummary: null });
    // Finance (cabang utama) dikeluarkan dari sasaran.
    expect(await svc.noteDetail(await actorOf(ids.finance), noteId, null)).toBeNull();
  });

  it('catatan khusus HR & Pemilik/GM tertutup bagi karyawan; Finance membaca yang ditujukan kepadanya', async () => {
    const hr = await actorOf(ids.hr);
    const office = value(await svc.saveNoteDraft(hr, null, input({ target: { kind: 'OFFICE' } }))).id;
    expect(value(await svc.publishNote(hr, office)).recipients).toBe(2);
    expect(await svc.noteDetail(await actorOf(ids.kasir), office, null)).toBeNull();
    expect((await svc.myNotes(await actorOf(ids.owner)))!.some((n) => n.id === office)).toBe(true);
    const all = value(await svc.saveNoteDraft(hr, null, input({ target: { kind: 'ALL' } }))).id;
    value(await svc.publishNote(hr, all));
    expect((await svc.noteDetail(await actorOf(ids.finance), all, null))!.manager).toBe(false);
  });

  it('konsep Papan tertaut ke catatan', async () => {
    const hr = await actorOf(ids.hr);
    value(await svc.startRuleDraft(hr, noteId));
    expect((await svc.noteDetail(hr, noteId, null))!.content!.rules).toMatchObject([{ title: 'Rapat cabang', label: 'Konsep' }]);
    expect((await svc.noteDetail(await actorOf(ids.kasir), noteId, null))!.content!.rules).toEqual([]);
  });

  it('tarik: penerima hanya melihat judul + alasan, tugas tetap berjalan', async () => {
    value(await svc.withdrawNote(await actorOf(ids.hr), noteId, 'Salah terbit'));
    expect(await svc.noteDetail(await actorOf(ids.kasir), noteId, null)).toMatchObject({ content: null, withdrawn: { reason: 'Salah terbit' } });
    expect((await svc.noteDetail(await actorOf(ids.owner), noteId, 1))!.content!.body).toBe('Hasil rapat');
    expect(Number((await sql`select count(*)::int as n from hris.tasks where stopped_from is null`)[0].n)).toBe(1);
  });

  it('pemicu menolak hapus, ubah versi, dan membalik status', async () => {
    await expect(sql`delete from hris.meeting_notes`).rejects.toThrow();
    await expect(sql`update hris.meeting_note_versions set body = 'x'`).rejects.toThrow();
    await expect(sql`update hris.meeting_notes set status = 'PUBLISHED' where id = ${noteId}`).rejects.toThrow();
  });
});
