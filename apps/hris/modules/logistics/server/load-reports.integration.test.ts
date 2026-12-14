import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Actor } from '@/modules/access';

// Siapkan Kiriman (dulu Laporan Muat, spec LT1 §15.1; owner 11 Des 2026) pada DB sintetis dengan stub kasir. Jalan bila ROLES_TEST_ADMIN_URL diisi.
vi.mock('@/modules/accounts', () => ({
  activeHrisAccounts: async (ids: number[]) => new Map(ids.map((id) => [id, id + 1000])),
}));

const ADMIN_URL = process.env.ROLES_TEST_ADMIN_URL;
const databaseName = `hris_lt3a_svc_${process.pid}_${Date.now()}`;
const root = new URL('../../../../../packages/', import.meta.url);
const requireAuth = createRequire(new URL('auth/package.json', root));
const DAY = '2026-12-13';
const REASON = 'Salah pilih nota toko';
const jpeg = () => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4])], 'foto.jpg', { type: 'image/jpeg' });

let admin: postgres.Sql;
let sql: postgres.Sql;
let actorOf: (employeeId: number) => Promise<Actor>;
let ids: Record<'tp1' | 'tp2' | 'groomer' | 'gk' | 'gk2' | 'kt' | 'mk' | 'owner' | 'kurir', number>;
let lg: typeof import('@/modules/logistics');
const pos: Record<string, number> = {};
let tpBranch = 0;
let reportId = 0;

describe.skipIf(!ADMIN_URL)('Siapkan Kiriman', () => {
  beforeAll(async () => {
    vi.useFakeTimers({ now: new Date(`${DAY}T09:00:00+07:00`), toFake: ['Date'] });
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
    await sql`insert into petshop.branches (code, name) values ('GDG', 'Gudang'), ('TP', 'Toko Pusat')`;
    for (const folder of [new URL('logistics/src/migrations/', root), new URL('hris-db/src/migrations/', root)]) {
      for (const file of readdirSync(folder).filter((name) => name.endsWith('.sql')).sort()) {
        if (folder.pathname.includes('hris-db') && file.startsWith('0031')) {
          await sql`insert into hris.branches (name, kasir_branch_id) values ('Gudang', 1), ('Toko Pusat', 2)`;
        }
        await sql.unsafe(readFileSync(new URL(file, folder), 'utf8')).simple();
      }
    }
    process.env.DATABASE_URL = url.toString();
    process.env.AUTH_COOKIE_ENV = 'staging';
    const branchId = async (name: string) => Number((await sql`select id from hris.branches where name = ${name}`)[0].id);
    tpBranch = await branchId('Toko Pusat');
    const gudang = await branchId('Gudang');
    const person = async (name: string, position: string, branch: number) => {
      const [row] = await sql`insert into hris.employees (code, name, joined_on) values (hris.next_employee_code(), ${name}, '2026-01-01') returning id`;
      const [p] = await sql`select id from hris.positions where name = ${position}`;
      await sql`insert into hris.placements (employee_id, kind, branch_id, position_id, work_status, effective_from)
        values (${row.id}, 'INITIAL', ${branch}, ${p.id}, 'EMPLOYEE', '2026-01-01')`;
      return Number(row.id);
    };
    ids = {
      tp1: await person('Kasir Pusat', 'Kasir', tpBranch), tp2: await person('Pramu Pusat', 'Pramuniaga', tpBranch),
      groomer: await person('Groomer Pusat', 'Groomer', tpBranch),
      gk: await person('Kasir Gudang', 'Kasir', gudang), gk2: await person('Kasir Gudang 2', 'Kasir', gudang),
      kt: await person('Kepala Toko Pusat', 'Kepala Toko', tpBranch),
      mk: await person('Marketing Uji', 'Marketing', gudang), owner: await person('Elan', 'Pemilik', gudang),
      // Pengantar kurir cabang Toko Pusat yang ditempatkan di Gudang (cabang tambahan hanya ada di kasir).
      kurir: await person('Kurir Gudang', 'Kasir', gudang),
    };
    const customer = async (name: string) => Number((await sql`insert into petshop.customers (code, name) values (${name.slice(-3)}, ${name}) returning id`)[0].id);
    pos.sinar = await customer('Toko Sinar');
    pos.maju = await customer('Toko Maju');
    const sale = async (number: string, branch: number, customerId: number | null, opts: { status?: string; at?: string; method?: string } = {}) => {
      const [row] = await sql`insert into petshop.transactions (trx_number, payable_amount, created_at, branch_id, customer_id, status, revision, delivery_method)
        values (${number}, 150000, ${opts.at ?? '2026-12-12 02:00:00'}::text::timestamp, ${branch}, ${customerId}, ${opts.status ?? 'COMPLETED'}, 1, ${opts.method ?? 'TRUCK'}) returning id`;
      return Number(row.id);
    };
    pos.s1 = await sale('TRX-1', 2, pos.sinar);
    pos.s2 = await sale('TRX-2', 2, pos.sinar);
    pos.s3 = await sale('TRX-3', 2, pos.maju);
    pos.s4 = await sale('TRX-4', 2, pos.maju);
    pos.pickup = await sale('TRX-AMBIL', 2, pos.sinar, { method: 'PICKUP' });
    pos.void = await sale('TRX-VOID', 2, pos.sinar, { status: 'VOIDED' });
    pos.old = await sale('TRX-OLD', 2, pos.sinar, { at: '2026-12-10 02:00:00' });
    pos.walkin = await sale('TRX-UMUM', 2, null);
    pos.gudang = await sale('TRX-GDG', 1, pos.sinar);
    // Tahap 3: nota Diantar kurir cabang; pengantar kasir = petshop.groomers, dipasangkan ke karyawan HRIS.
    const [budi] = await sql`insert into petshop.groomers (name, is_groomer, is_courier) values ('Budi', false, true) returning id`;
    const [lepas] = await sql`insert into petshop.groomers (name, is_groomer, is_courier) values ('Lepas', false, true) returning id`;
    await sql`insert into hris.pos_groomer_links (pos_groomer_id, employee_id, created_by_account_id) values (${budi.id}, ${ids.kurir}, 1)`;
    const courierSale = async (number: string, customerId: number, courier: number) => {
      const id = await sale(number, 2, customerId, { method: 'BRANCH_COURIER' });
      const [item] = await sql`insert into petshop.transaction_items (transaction_id, product_name, total_price) values (${id}, 'Ongkos Kirim', 10000) returning id`;
      await sql`insert into petshop.service_deliveries (branch_id, transaction_id, transaction_item_id, courier_id) values (2, ${id}, ${item.id}, ${courier})`;
      return id;
    };
    pos.k1 = await courierSale('TRX-K1', pos.sinar, Number(budi.id));
    pos.k2 = await courierSale('TRX-K2', pos.sinar, Number(budi.id));
    pos.kx = await courierSale('TRX-KX', pos.sinar, Number(lepas.id));

    lg = await import('@/modules/logistics');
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

  const clockIn = async (employeeId: number, kind: 'IN' | 'OUT' = 'IN') => {
    const [p] = await sql`select position_id, branch_id from hris.current_placements where employee_id = ${employeeId} and active`;
    let [day] = await sql`select id from hris.attendance_days where employee_id = ${employeeId} and work_date = ${DAY}`;
    if (!day) {
      [day] = await sql`insert into hris.attendance_days (employee_id, work_date, branch_id, position_id, shift_source)
        values (${employeeId}, ${DAY}, ${p.branch_id}, ${p.position_id}, 'NONE') returning id`;
    }
    const fileId = randomUUID();
    await sql`insert into hris.files (id, mime, size_bytes, sha256, uploaded_by_account_id) values (${fileId}, 'image/jpeg', 10, 'x', ${employeeId + 1000})`;
    const [attempt] = await sql`insert into hris.attendance_attempts (employee_id, kind, branch_id, result) values (${employeeId}, ${kind}, ${p.branch_id}, 'OK') returning id`;
    await sql`insert into hris.attendance_records (day_id, kind, branch_id, recorded_at, latitude, longitude, distance_m, photo_file_id, attempt_id)
      values (${day.id}, ${kind}, ${p.branch_id}, ${kind === 'IN' ? `${DAY}T08:00:00+07:00` : `${DAY}T08:30:00+07:00`}::timestamptz, 0, 0, 0, ${fileId}, ${attempt.id})`;
  };
  const screen = async (employeeId: number, tab: 'WAITING' | 'DRAFT' | 'DONE' | 'CANCELLED' = 'WAITING') =>
    lg.prepScreen(await actorOf(employeeId), { branchId: null, tab, from: '2026-12-01', to: DAY });
  /** Nomor nota Truk di daftar Belum disiapkan (nota kurir cabang diuji terpisah). */
  const trucks = async (employeeId: number) => (await screen(employeeId))!.waiting.filter((n) => !n.courier).map((n) => n.trxNumber);

  it('daftar otomatis: nota Truk Toko Pusat sejak tanggal mulai, tidak batal; semua karyawan penempatan Toko Pusat', async () => {
    const tp = await screen(ids.groomer);
    expect(tp!.branch?.name).toBe('Toko Pusat');
    expect(tp!.canWork).toBe(true);
    // Owner 12 Des 2026: nota Diantar kurir cabang ikut daftar semua karyawan cabang, sama seperti Truk.
    expect(tp!.waiting.map((n) => [n.trxNumber, n.courier])).toEqual([
      ['TRX-1', false], ['TRX-2', false], ['TRX-3', false], ['TRX-4', false], ['TRX-K1', true], ['TRX-K2', true], ['TRX-KX', true],
    ]);
    expect(tp!.waiting.every((n) => n.canStart)).toBe(true);
    const gudang = await screen(ids.gk);
    expect(gudang!.branch).toBeNull();
    expect(gudang!.helpable.map((b) => b.name)).toEqual(['Toko Pusat']);
    const mk = await screen(ids.mk);
    expect(mk!.branch?.name).toBe('Toko Pusat');
    expect(mk!.canWork).toBe(false);
  });

  it('Mulai siapkan: nota bukan Truk / sebelum tanggal mulai / cabang lain ditolak; satu nota satu kiriman', async () => {
    const tp1 = await actorOf(ids.tp1);
    expect(await lg.startPrep(tp1, pos.pickup)).toMatchObject({ ok: false, status: 400 });
    expect(await lg.startPrep(tp1, pos.old)).toMatchObject({ ok: false, status: 400 });
    expect(await lg.startPrep(tp1, pos.void)).toMatchObject({ ok: false, status: 400 });
    expect(await lg.startPrep(tp1, pos.gudang)).toMatchObject({ ok: false, status: 403 });
    expect(await lg.startPrep(await actorOf(ids.gk), pos.s1)).toMatchObject({ ok: false, status: 403 });
    const made = await lg.startPrep(tp1, pos.s1);
    expect(made.ok).toBe(true);
    reportId = made.ok ? made.data.id : 0;
    const [row] = await sql`select customer_id, status, holder_employee_id from logistics.load_reports where id = ${reportId}`;
    expect(row).toMatchObject({ customer_id: pos.sinar, status: 'DRAFT', holder_employee_id: ids.tp1 });
    // Klik bersamaan: pesan menyebut siapa yang sudah mengambil nota itu.
    expect(await lg.startPrep(await actorOf(ids.tp2), pos.s1)).toMatchObject({ ok: false, status: 409, error: 'Nota TRX-1 sudah diambil oleh Kasir Pusat. Muat ulang daftar.' });
    expect(await trucks(ids.tp1)).toEqual(['TRX-2', 'TRX-3', 'TRX-4']);
    expect((await lg.addLoadNotes(tp1, reportId, [pos.s2])).ok).toBe(true);
    expect(await lg.addLoadNotes(tp1, reportId, [pos.s3])).toMatchObject({ ok: false, status: 400 });
  });

  it('status 3 tingkat untuk Surat Jalan', async () => {
    const { prepStates } = await import('./load-reports');
    const states = await prepStates([pos.s1, pos.s3, pos.old, pos.gudang].map((transactionId) => ({ transactionId, originBranchId: transactionId === pos.gudang ? 1 : 2 })));
    expect(states.get(pos.s1)).toMatchObject({ state: 'PREPARING', holder: 'Kasir Pusat', helpFrom: null });
    expect(states.get(pos.s3)).toEqual({ state: 'WAITING' });
    expect(states.has(pos.old)).toBe(false);
    expect(states.has(pos.gudang)).toBe(false);
  });

  it('teman bantu foto, Ambil alih, Sudah siap butuh foto nota + barang', async () => {
    const tp1 = await actorOf(ids.tp1);
    const tp2 = await actorOf(ids.tp2);
    expect(await lg.addLoadPhoto(tp1, reportId, 'GOODS', jpeg())).toMatchObject({ ok: false, status: 409 });
    expect((await lg.addLoadPhoto(tp1, reportId, 'NOTE', jpeg())).ok).toBe(true);
    expect(await lg.finishLoadReport(tp1, reportId)).toMatchObject({ ok: false, status: 409 });
    expect((await lg.addLoadPhoto(tp2, reportId, 'GOODS', jpeg())).ok).toBe(true);
    expect(await lg.addLoadPhoto(await actorOf(ids.gk), reportId, 'GOODS', jpeg())).toMatchObject({ ok: false, status: 404 });
    expect(await lg.takeOverPrep(tp1, reportId)).toMatchObject({ ok: false, status: 409 });
    expect((await lg.takeOverPrep(tp2, reportId)).ok).toBe(true);
    const detail = await lg.loadReportDetail(tp2, reportId);
    expect(detail).toMatchObject({ holder: 'Pramu Pusat', isHolder: true });
    expect(detail!.events.map((e) => e.label)).toEqual(['Ambil alih', 'Mulai siapkan']);
    const [note] = await sql`select id from logistics.load_report_photos where report_id = ${reportId} and kind = 'NOTE'`;
    expect(await lg.removeLoadPhoto(tp1, reportId, Number(note.id))).toMatchObject({ ok: false, status: 400 });
    expect((await lg.finishLoadReport(tp1, reportId)).ok).toBe(true);
    const { prepStates } = await import('./load-reports');
    expect((await prepStates([{ transactionId: pos.s2, originBranchId: 2 }])).get(pos.s2)).toMatchObject({ state: 'READY', photos: 2, noPhoto: false });
  });

  it('sesudah Sudah siap: foto terkunci, hanya susulan; tidak bisa dibatalkan', async () => {
    const tp1 = await actorOf(ids.tp1);
    const [photo] = await sql`select id from logistics.load_report_photos where report_id = ${reportId} and kind = 'GOODS'`;
    expect(await lg.removeLoadPhoto(tp1, reportId, Number(photo.id))).toMatchObject({ ok: false, status: 409 });
    expect((await lg.addLoadPhoto(tp1, reportId, 'GOODS', jpeg())).ok).toBe(true);
    const late = await sql`select late from logistics.load_report_photos where report_id = ${reportId} order by id`;
    expect(late.map((r) => r.late)).toEqual([false, false, true]);
    expect(await lg.cancelLoadReport(tp1, reportId, REASON)).toMatchObject({ ok: false, status: 409 });
    await expect(sql`delete from logistics.load_report_photos where report_id = ${reportId}`).rejects.toThrow();
  });

  it('yang melihat: Marketing semua; kasir cabang lain tidak', async () => {
    const [photo] = await sql`select id, file_id from logistics.load_report_photos where report_id = ${reportId} order by id limit 1`;
    expect(await lg.openLoadPhoto(await actorOf(ids.mk), Number(photo.id))).toBe(photo.file_id);
    expect(await lg.openLoadPhoto(await actorOf(ids.gk), Number(photo.id))).toBeNull();
    expect((await screen(ids.mk, 'DONE'))!.reports.map((r) => r.id)).toEqual([reportId]);
    expect(await lg.loadReportDetail(await actorOf(ids.gk), reportId)).toBeNull();
  });

  it('Batal siapkan: alasan wajib, nota kembali ke daftar', async () => {
    const tp1 = await actorOf(ids.tp1);
    const made = await lg.startPrep(tp1, pos.s3);
    const id = made.ok ? made.data.id : 0;
    expect(await lg.cancelLoadReport(tp1, id, 'ok')).toMatchObject({ ok: false, status: 400 });
    expect((await lg.cancelLoadReport(tp1, id, REASON)).ok).toBe(true);
    expect(await trucks(ids.tp1)).toEqual(['TRX-3', 'TRX-4']);
  });

  it('Tutup tanpa foto: hanya Kepala Toko / Kepala Gudang / Pemilik, alasan wajib', async () => {
    expect(await lg.closeWithoutPhoto(await actorOf(ids.tp1), { transactionId: pos.s3, reason: REASON })).toMatchObject({ ok: false, status: 403 });
    expect(await lg.closeWithoutPhoto(await actorOf(ids.kt), { transactionId: pos.s3, reason: 'x' })).toMatchObject({ ok: false, status: 400 });
    const closed = await lg.closeWithoutPhoto(await actorOf(ids.kt), { transactionId: pos.s3, reason: REASON });
    expect(closed.ok).toBe(true);
    const { prepStates } = await import('./load-reports');
    expect((await prepStates([{ transactionId: pos.s3, originBranchId: 2 }])).get(pos.s3)).toMatchObject({ state: 'READY', noPhoto: true });
    const started = await lg.startPrep(await actorOf(ids.tp1), pos.s4);
    const id = started.ok ? started.data.id : 0;
    expect((await lg.closeWithoutPhoto(await actorOf(ids.owner), { reportId: id, reason: REASON })).ok).toBe(true);
    expect(await trucks(ids.tp1)).toEqual([]);
  });

  it('Perbantuan: wajib absen Masuk, satu cabang, berakhir saat Pulang atau Selesai bantu', async () => {
    const gk = await actorOf(ids.gk);
    expect(await lg.startHelp(gk, tpBranch)).toMatchObject({ ok: false, status: 409 });
    await clockIn(ids.gk);
    expect((await lg.startHelp(gk, tpBranch)).ok).toBe(true);
    const helping = await screen(ids.gk);
    expect(helping!.help?.branch).toBe('Toko Pusat');
    expect(helping!.canWork).toBe(true);
    const voidless = await sql`insert into petshop.transactions (trx_number, payable_amount, created_at, branch_id, customer_id, status, revision, delivery_method)
      values ('TRX-5', 90000, '2026-12-13 01:00:00'::text::timestamp, 2, ${pos.maju}, 'COMPLETED', 1, 'TRUCK') returning id`;
    const made = await lg.startPrep(gk, Number(voidless[0].id));
    expect(made.ok).toBe(true);
    const [row] = await sql`select l.holder_help_from_branch_id, b.name from logistics.load_reports l join hris.branches b on b.id = l.holder_help_from_branch_id where l.id = ${made.ok ? made.data.id : 0}`;
    expect(row.name).toBe('Gudang');
    expect((await lg.endHelp(gk)).ok).toBe(true);
    expect((await screen(ids.gk))!.canWork).toBe(false);
    // Pulang mengakhiri Perbantuan tanpa tombol.
    const gk2 = await actorOf(ids.gk2);
    await clockIn(ids.gk2);
    expect((await lg.startHelp(gk2, tpBranch)).ok).toBe(true);
    await clockIn(ids.gk2, 'OUT');
    expect((await screen(ids.gk2))!.help).toBeNull();
    expect(await lg.startHelp(await actorOf(ids.tp1), tpBranch)).toMatchObject({ ok: false, status: 400 });
  });

  it('nota Diantar kurir cabang: semua karyawan cabang (owner 12 Des 2026); cabang lain lewat Perbantuan; tidak digabung dengan Truk', async () => {
    const tp1 = await actorOf(ids.tp1);
    const kurir = await actorOf(ids.kurir);
    // Kurir Gudang (dulu pengantar pilihan kasir) tanpa Perbantuan tidak lagi melihat / menyiapkan nota Toko Pusat.
    expect((await screen(ids.kurir))!.branch).toBeNull();
    expect(await lg.startPrep(kurir, pos.kx)).toMatchObject({ ok: false, status: 403 });
    // Kepala Toko melihat nota kurir dan bisa Mulai siapkan (karyawan cabang).
    const kt = (await screen(ids.kt))!.waiting.filter((n) => n.courier);
    expect(kt.map((n) => [n.trxNumber, n.canStart])).toEqual([['TRX-K1', true], ['TRX-K2', true], ['TRX-KX', true]]);
    const made = await lg.startPrep(tp1, pos.k1);
    expect(made.ok).toBe(true);
    const id = made.ok ? made.data.id : 0;
    expect(await lg.startPrep(await actorOf(ids.tp2), pos.k1)).toMatchObject({ ok: false, status: 409, error: 'Nota TRX-K1 sudah diambil oleh Kasir Pusat. Muat ulang daftar.' });
    expect((await lg.loadReportDetail(tp1, id))).toMatchObject({ courier: true, canWork: true, isHolder: true });
    expect((await lg.candidateNotes(tp1, tpBranch, { customerId: pos.sinar, reportId: id }))!.map((n) => n.trxNumber)).toEqual(['TRX-K2', 'TRX-KX']);
    const truck = await sql`insert into petshop.transactions (trx_number, payable_amount, created_at, branch_id, customer_id, status, revision, delivery_method)
      values ('TRX-6', 90000, '2026-12-13 01:00:00'::text::timestamp, 2, ${pos.sinar}, 'COMPLETED', 1, 'TRUCK') returning id`;
    expect(await lg.addLoadNotes(tp1, id, [Number(truck[0].id)])).toMatchObject({ ok: false, status: 400 });
    expect((await lg.addLoadNotes(tp1, id, [pos.k2])).ok).toBe(true);
    expect((await lg.addLoadPhoto(tp1, id, 'NOTE', jpeg())).ok).toBe(true);
    expect((await lg.addLoadPhoto(tp1, id, 'GOODS', jpeg())).ok).toBe(true);
    const { prepAttention } = await import('./load-reports');
    expect(await prepAttention(tp1)).toMatchObject({ mine: 1 });
    expect((await lg.finishLoadReport(tp1, id)).ok).toBe(true);
    // Kasir cabang lain (bukan karyawan Toko Pusat) tidak bisa membuka kirimannya.
    expect(await lg.loadReportDetail(await actorOf(ids.gk2), id)).toBeNull();
    // Kurir Gudang menekan Perbantuan ke Toko Pusat → boleh menyiapkan nota kurir Toko Pusat.
    await clockIn(ids.kurir);
    expect((await lg.startHelp(kurir, tpBranch)).ok).toBe(true);
    const helped = await lg.startPrep(await actorOf(ids.kurir), pos.kx);
    expect(helped.ok).toBe(true);
    const [row] = await sql`select b.name from logistics.load_reports l join hris.branches b on b.id = l.holder_help_from_branch_id where l.id = ${helped.ok ? helped.data.id : 0}`;
    expect(row.name).toBe('Gudang');
  });

  it('Tahap 3: kartu Beranda nota belum disiapkan untuk karyawan cabang; Pemilik tidak', async () => {
    const { prepAttention } = await import('./load-reports');
    expect(await prepAttention(await actorOf(ids.groomer))).toMatchObject({ waiting: 1, mine: 0, branches: ['Toko Pusat'] });
    expect(await prepAttention(await actorOf(ids.owner))).toBeNull();
    expect(await prepAttention(await actorOf(ids.gk2))).toBeNull();
  });

  describe('Alur internal tahap 1 (owner 14 Des 2026)', () => {
    const at = '2026-12-12 03:00:00';
    const transferSale = async (number: string, opts: { status?: string; method?: string; trxStatus?: string } = {}) => {
      const [ibt] = await sql`insert into petshop.inter_branch_transfers (ibt_number, source_branch_id, destination_branch_id, status, delivery_method, created_at)
        values (${`IBT-${number}`}, 2, 1, ${opts.status ?? 'APPROVED'}, ${opts.method ?? 'TRUCK'}, ${at}::text::timestamp) returning id`;
      const [trx] = await sql`insert into petshop.transactions (trx_number, payable_amount, created_at, branch_id, customer_id, status, revision, source_ibt_id)
        values (${`TRX-${number}`}, 90000, ${at}::text::timestamp, 2, ${pos.maju}, ${opts.trxStatus ?? 'COMPLETED'}, 1, ${ibt.id}) returning id`;
      await sql`update petshop.inter_branch_transfers set converted_transaction_id = ${trx.id} where id = ${ibt.id}`;
      return { ibt: Number(ibt.id), trx: Number(trx.id) };
    };
    const truckSale = async (number: string, branch = 2) => Number((await sql`
      insert into petshop.transactions (trx_number, payable_amount, created_at, branch_id, customer_id, status, revision, delivery_method)
      values (${number}, 90000, ${at}::text::timestamp, ${branch}, ${pos.maju}, 'COMPLETED', 1, 'TRUCK') returning id`)[0].id);
    const deliveryNote = async (kind: 'SALE' | 'TRANSFER', docId: number, status: string, origin = 2) => Number((await sql`
      insert into logistics.delivery_notes (kind, doc_id, number, origin_branch_id, customer_id, destination_branch_id, status)
      values (${kind}, ${docId}, ${`N-${kind}-${docId}`}, ${origin}, ${kind === 'SALE' ? pos.maju : null}, ${kind === 'TRANSFER' ? 1 : null}, ${status}) returning id`)[0].id);
    const waiting = async () => (await screen(ids.groomer))!.waiting;
    const shown = async (trxNumber: string) => (await waiting()).some((n) => n.trxNumber === trxNumber);

    it('PO Internal lewat truk masuk daftar sejak notanya dibuat; ambil sendiri, batal, dan sudah diterima tidak', async () => {
      await transferSale('INT-A');
      await transferSale('INT-B', { status: 'IN_TRANSIT' });
      await transferSale('INT-AMBIL', { method: 'PICKUP' });
      await transferSale('INT-VOID', { trxStatus: 'VOIDED' });
      await transferSale('INT-TERIMA', { status: 'FULLY_RECEIVED' });
      const rows = (await waiting()).filter((n) => n.internal);
      expect(rows.map((n) => [n.trxNumber, n.internal])).toEqual([
        ['TRX-INT-A', { number: 'IBT-INT-A' }], ['TRX-INT-B', { number: 'IBT-INT-B' }],
      ]);
      expect((await waiting()).filter((n) => !n.internal).every((n) => n.internal === null)).toBe(true);
    });

    it('PO Internal bisa disiapkan dan statusnya terbaca untuk Surat Jalan', async () => {
      const { transferPrepStates } = await import('./load-reports');
      const { ibt, trx } = await transferSale('INT-SIAP', { status: 'IN_TRANSIT' });
      expect((await transferPrepStates([ibt])).get(ibt)).toEqual({ state: 'WAITING' });
      const made = await lg.startPrep(await actorOf(ids.groomer), trx);
      expect(made.ok).toBe(true);
      expect((await transferPrepStates([ibt])).get(ibt)).toMatchObject({ state: 'PREPARING', holder: 'Groomer Pusat' });
      const detail = await lg.loadReportDetail(await actorOf(ids.groomer), made.ok ? made.data.id : 0);
      expect(detail!.notes[0]).toMatchObject({ internal: 'IBT-INT-SIAP', notTruck: false, voided: false });
    });

    it('masuk trip Draft tetap tampil; sesudah Ambil barang keluar, dan tetap keluar walau Kirim Besok', async () => {
      const { prepStates } = await import('./load-reports');
      const id = await truckSale('TRX-MUAT');
      const note = await deliveryNote('SALE', id, 'ON_TRIP');
      expect(await shown('TRX-MUAT')).toBe(true);
      await sql`insert into logistics.delivery_note_events (note_id, kind) values (${note}, 'LOADED')`;
      expect(await shown('TRX-MUAT')).toBe(false);
      await sql`update logistics.delivery_notes set status = 'WAITING' where id = ${note}`;
      expect(await shown('TRX-MUAT')).toBe(false);
      expect((await prepStates([{ transactionId: id, originBranchId: 2 }])).has(id)).toBe(false);
      expect(await lg.startPrep(await actorOf(ids.groomer), id)).toMatchObject({ ok: false, status: 400 });
    });

    it('surat jalan PO Internal yang Terkirim mengeluarkan notanya', async () => {
      const { ibt } = await transferSale('INT-SAMPAI', { status: 'IN_TRANSIT' });
      expect(await shown('TRX-INT-SAMPAI')).toBe(true);
      await deliveryNote('TRANSFER', ibt, 'DELIVERED');
      expect(await shown('TRX-INT-SAMPAI')).toBe(false);
    });

    it('pesanan yang diproses ulang sesudah dimuat: nota barunya masuk daftar lagi', async () => {
      const { ibt } = await transferSale('INT-ULANG');
      const note = await deliveryNote('TRANSFER', ibt, 'ON_TRIP');
      await sql`insert into logistics.delivery_note_events (note_id, kind, at) values (${note}, 'LOADED', '2026-12-01T00:00:00Z')`;
      expect(await shown('TRX-INT-ULANG')).toBe(true);
    });

    it('nota dari cabang garasi keluar saat trip Berangkat, bukan saat masih Draft', async () => {
      // Toko Pusat dijadikan garasi sementara supaya daftarnya bisa dibaca (Gudang tidak menyalakan Siapkan Kiriman).
      await sql`insert into logistics.config (id, garage_branch_id) values (1, ${tpBranch}) on conflict (id) do update set garage_branch_id = excluded.garage_branch_id`;
      const note = await deliveryNote('SALE', await truckSale('TRX-GARASI'), 'ON_TRIP');
      const [vehicle] = await sql`insert into logistics.vehicles (name, plate) values ('Mobil Uji', 'Z 1 UJI') returning id`;
      const [route] = await sql`insert into logistics.routes (name, kind) values ('Rute Uji', 'DELIVERY') returning id`;
      const [trip] = await sql`insert into logistics.trips (number, vehicle_id, route_id, created_by_account_id) values ('TR-UJI-1', ${vehicle.id}, ${route.id}, 1) returning id`;
      const [visit] = await sql`insert into logistics.trip_visits (trip_id, customer_id, destination_name) values (${trip.id}, ${pos.maju}, 'Toko Maju') returning id`;
      await sql`insert into logistics.trip_visit_notes (visit_id, note_id, added_by_account_id) values (${visit.id}, ${note}, 1)`;
      expect(await shown('TRX-GARASI')).toBe(true);
      const file = randomUUID();
      await sql`insert into hris.files (id, mime, size_bytes, sha256, uploaded_by_account_id) values (${file}, 'image/jpeg', 10, 'x', 1)`;
      await sql`update logistics.trips set status = 'RUNNING', trip_date = ${DAY}, departed_at = now(), departed_by_employee_id = ${ids.gk}, crew_photo_file_id = ${file} where id = ${trip.id}`;
      expect(await shown('TRX-GARASI')).toBe(false);
    });
  });
});
