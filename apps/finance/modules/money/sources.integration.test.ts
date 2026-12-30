import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { balanceBoard, flowReport } from './rules';
import { loadLines, loadPlaces, loadUnplaced } from './sources';

// Pembaca Finance terhadap DB worktree lokal (spec F2-6 §3.6). Data disiapkan sebagai pemilik DB, dibaca sebagai
// finance_app (baca saja). Dilewati bila FINANCE_TEST_ADMIN_URL / FINANCE_TEST_DATABASE_URL kosong.
const ADMIN_URL = process.env.FINANCE_TEST_ADMIN_URL;
const READER_URL = process.env.FINANCE_TEST_DATABASE_URL;
const local = (u?: string) => !!u && ['localhost', '127.0.0.1'].includes(new URL(u).hostname) && /\/petshop_wt_[a-z0-9_]+$/.test(new URL(u).pathname);

describe.skipIf(!local(ADMIN_URL) || !local(READER_URL))('Pembaca Finance (DB lokal)', () => {
  const admin = postgres(ADMIN_URL ?? 'postgres://x@localhost/x', { max: 1, onnotice: () => {} });
  const reader = postgres(READER_URL ?? 'postgres://x@localhost/x', {
    max: 1,
    types: { date: { to: 1082, from: [1082], serialize: (v: string) => v, parse: (v: string) => v } },
    connection: { default_transaction_read_only: true },
  });
  const run = randomUUID().slice(0, 8);
  let bank = 0;
  let cash = 0;
  let branchName = '';
  let unplacedSupplierBefore = 0;

  beforeAll(async () => {
    const [b] = await admin`insert into petshop.branches (code, name) values (${`FN${run}`}, ${`Toko Fin ${run}`}) returning id, name`;
    branchName = b.name;
    const [role] = await admin`insert into petshop.roles (name) values (${`FN${run}`}) returning id`;
    const [user] = await admin`insert into petshop.users (name, role_id, branch_id) values (${`FN${run}`}, ${role.id}, ${b.id}) returning id`;
    [{ id: bank }] = await admin`insert into petshop.money_places (name, kind, branch_id, bank_name, account_number, held_by)
      values (${`Rek Fin ${run}`}, 'BANK', ${b.id}, 'BCA', '123', 'FINANCE') returning id`;
    [{ id: cash }] = await admin`insert into petshop.money_places (name, kind, branch_id, held_by)
      values (${`Brankas Fin ${run}`}, 'CASH', ${b.id}, 'FINANCE') returning id`;
    await admin`insert into petshop.money_place_opening_balances (money_place_id, amount, created_by) values (${bank}, 10000000, ${user.id})`;
    const [cat] = await admin`insert into petshop.cash_flow_categories (name, type, report_kind) values (${`Listrik ${run}`}, 'EXPENSE', 'COST') returning id`;
    await admin`insert into petshop.cash_flow_entries (type, category_id, branch_id, amount, occurred_on, for_month, money_place_id, created_by)
      values ('EXPENSE', ${cat.id}, ${b.id}, 300000, '2026-12-09', '2026-12-01', ${bank}, ${user.id})`;
    // Batal: tidak dibaca.
    await admin`insert into petshop.cash_flow_entries (type, category_id, branch_id, amount, occurred_on, for_month, money_place_id, created_by, cancelled_at, cancelled_by, cancel_reason)
      values ('EXPENSE', ${cat.id}, ${b.id}, 999, '2026-12-09', '2026-12-01', ${bank}, ${user.id}, now(), ${user.id}, 'salah')`;
    // Tanpa Tempat Uang: masuk kotak "Belum masuk saldo".
    await admin`insert into petshop.cash_flow_entries (type, category_id, branch_id, amount, occurred_on, for_month, created_by)
      values ('EXPENSE', ${cat.id}, ${b.id}, 7000, '2026-12-10', '2026-12-01', ${user.id})`;
    const [tr] = await admin`insert into petshop.money_transfers (from_money_place_id, to_money_place_id, amount, occurred_on, created_by)
      values (${bank}, ${cash}, 2000000, '2026-12-11', ${user.id}) returning id`;
    await admin`insert into petshop.money_movements (from_money_place_id, to_money_place_id, amount, occurred_on, source_type, source_id, created_by)
      values (${bank}, ${cash}, 2000000, '2026-12-11', 'TRANSFER', ${tr.id}, ${user.id})`;
    // Bayar supplier: yang dibatalkan tidak mengurangi saldo dan tidak masuk "belum masuk saldo".
    const [supplier] = await admin`insert into petshop.suppliers (name) values (${`Supplier Fin ${run}`}) returning id`;
    const [po] = await admin`insert into petshop.purchase_orders (po_number, branch_id, supplier_id, status, total_amount, created_by_id)
      values (${`PO-FIN-${run}`}, ${b.id}, ${supplier.id}, 'COMPLETED', 500000, ${user.id}) returning id`;
    const [payable] = await admin`insert into petshop.supplier_payables (po_id, supplier_id, total_amount, paid_amount, status)
      values (${po.id}, ${supplier.id}, 500000, 100000, 'PARTIAL') returning id`;
    [{ amount: unplacedSupplierBefore }] = await admin`select coalesce(sum(amount), 0)::int as amount from petshop.supplier_payable_payments
      where money_place_id is null and cancelled_at is null and method in ('CASH', 'TRANSFER', 'CEK') and paid_at between '2026-12-04 17:00' and '2026-12-31 16:59:59'`;
    for (const [amount, place, cancelled] of [[100_000, bank, false], [400_000, bank, true], [5_000, null, true]] as const) {
      await admin`insert into petshop.supplier_payable_payments (payable_id, amount, method, money_place_id, paid_by_id, paid_at, cancelled_at, cancelled_by_id, cancel_reason)
        values (${payable.id}, ${amount}, 'TRANSFER', ${place}, ${user.id}, '2026-12-13 03:00', ${cancelled ? '2026-12-14 03:00' : null}, ${cancelled ? user.id : null}, ${cancelled ? 'salah catat' : null})`;
    }
    // Bensin Logistik: yang menyebut Tempat Uang mengurangi saldo; catatan lama tanpa Tempat Uang dilaporkan terpisah.
    const [vehicle] = await admin`insert into logistics.vehicles (name, plate) values (${`Mobil ${run}`}, ${`Z ${run}`}) returning id`;
    for (const [amount, place] of [[285_000, bank], [4_000, null]] as const) {
      await admin`insert into logistics.fuel_fills (vehicle_id, driver_employee_id, filled_on, amount, receipt_file_id, no_request_reason, recorded_by_account_id, money_place_id)
        values (${vehicle.id}, 1, '2026-12-12', ${amount}, ${randomUUID()}, 'Driver lupa minta', 1, ${place})`;
    }
  });

  afterAll(async () => {
    await Promise.all([admin.end(), reader.end()]);
  });

  it('membaca saldo awal, Arus Kas, Pindah Dana; batal tidak dibaca; tanpa tempat dilaporkan terpisah', async () => {
    const places = (await loadPlaces(reader)).filter((p) => p.branchName === branchName);
    expect(places.map((p) => [p.kind, p.opening]).sort()).toEqual([['BANK', 10_000_000], ['CASH', null]].sort());
    const lines = await loadLines(reader, '2026-12-31');
    const mine = lines.filter((l) => l.placeId === bank || l.placeId === cash);
    expect(mine.map((l) => [l.kind, l.amount]).sort()).toEqual([
      ['CASHFLOW_OUT', -300_000], ['FUEL', -285_000], ['SUPPLIER', -100_000], ['TRANSFER_IN', 2_000_000], ['TRANSFER_OUT', -2_000_000],
    ]);
    const board = balanceBoard(places, lines, '2026-12-31');
    expect(board.total).toBe(9_315_000);
    const flow = flowReport(places, lines, '2026-12-01');
    expect(flow).toMatchObject({ outTotal: 685_000, transferIn: 0, transferOut: 0, closing: 9_315_000 });
    const unplaced = await loadUnplaced(reader, '2026-12-31');
    expect(unplaced.find((u) => u.key === 'CASHFLOW')?.amount).toBeGreaterThanOrEqual(7000);
    expect(unplaced.find((u) => u.key === 'SUPPLIER')?.amount).toBe(unplacedSupplierBefore);
    const [{ total: oldFuel }] = await admin`select coalesce(sum(amount), 0)::int as total from logistics.fuel_expenses where money_place_id is null and filled_on >= '2026-12-05' and filled_on <= '2026-12-31'`;
    expect(unplaced.find((u) => u.key === 'FUEL')?.amount).toBe(oldFuel);
  });

  it('finance_app ditolak menulis', async () => {
    await expect(reader`update petshop.money_places set name = name where id = ${bank}`).rejects.toThrow();
    await expect(reader.unsafe('delete from petshop.cash_flow_entries where id = -1')).rejects.toThrow();
  });
});
