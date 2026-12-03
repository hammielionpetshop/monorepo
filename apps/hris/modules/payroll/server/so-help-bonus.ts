import { and, eq, inArray, notInArray } from 'drizzle-orm';
import { bonusEntries } from '@petshop/hris-db/schema/payroll';
import { db } from '@/lib/db';
import type { Tx } from '@/modules/access';
import { activeHrisAccounts } from '@/modules/accounts';
import { todayWib } from '@/modules/employees';
import { notify } from '@/modules/notifications';
import { addPeriods, longDate, periodStartOf, rupiah, type IsoDate } from '../rules/salary';
import { isPeriodLocked } from './slip-state';
import { loadPayrollPeople } from './data';

// Pintu tulis Bonus Hitung SO di Buku Bonus (spec Penjaga Produk §11, SO-5): satu-satunya penulis baris kind SO_HELP.
// Nominal dan pembagiannya dihitung modul stock; di sini hanya ditulis. Lahir Disahkan (K13). Tidak pernah hangus (G4):
// dikecualikan dari GAJ-58 di slip, dan mantan karyawan dibayar lewat tagihan luar slip.

export const soHelpOriginKey = (taskId: number, employeeId: number) => `SO_HELP:${taskId}:${employeeId}`;

export type SoHelpRecordInput = {
  taskId: number; employeeId: number; branchName: string; soNumber: string;
  /** Barang yang dihitung orang ini di tugas itu, dan jumlah barang tugas. */
  items: number; totalItems: number; amount: number;
  actorAccountId: number | null;
};

/**
 * Menulis satu baris Bonus Hitung SO (dipanggil di transaksi penyelesaian tugas). `origin_key` SO_HELP:<tugas>:<orang>
 * mencegah dobel. Periode = periode berjalan; bila slip orang itu untuk periode berjalan sudah ditutup → periode berikutnya.
 * GM/Pemilik tanpa baris. Mengembalikan id karyawan bila baris lahir (untuk tagihan luar slip).
 */
export async function recordSoHelpBonus(tx: Tx, input: SoHelpRecordInput, now: Date = new Date()): Promise<number | null> {
  if (input.amount <= 0) return null;
  const today = todayWib(now);
  const person = (await loadPayrollPeople(today, { includeWeekly: true })).find((p) => p.id === input.employeeId);
  if (person && (person.isGmPosition || person.isOwnerPosition)) return null;
  let periodStart: IsoDate = periodStartOf(today);
  if (await isPeriodLocked(periodStart, input.employeeId, tx)) periodStart = addPeriods(periodStart, 1);
  const [row] = await tx.insert(bonusEntries).values({
    kind: 'SO_HELP', stockHelpTaskId: input.taskId, employeeId: input.employeeId, occurredOn: today, periodStart,
    kasirBranchId: null, branchName: input.branchName, baseAmount: input.items, percent: null, amount: input.amount, fund: 'OFFICE',
    status: 'APPROVED', originKey: soHelpOriginKey(input.taskId, input.employeeId),
    trxNumber: input.soNumber, serviceName: `Tugas Hitung Bantuan #${input.taskId}`,
    note: input.items < input.totalItems ? `Dibagi: ${input.items} dari ${input.totalItems} barang dihitung orang ini.` : null,
    decidedByAccountId: input.actorAccountId, decidedByEmployeeId: null, decidedAt: now,
  }).onConflictDoNothing().returning({ id: bonusEntries.id });
  if (!row) return null;
  const account = (await activeHrisAccounts([input.employeeId])).get(input.employeeId);
  if (account) {
    await notify(tx, [account], {
      kind: 'bonus.so_help', title: `Bonus Hitung SO ${rupiah(input.amount)} (${input.items} barang, ${input.branchName})`,
      body: `Semua barang Tugas Hitung Bantuan #${input.taskId} sudah disetujui kantor. Masuk slip periode ${longDate(periodStart)}.`,
      link: '/stock/count', entity: 'bonus_entry', entityId: row.id,
    }, input.actorAccountId);
  }
  return input.employeeId;
}

/** Baris Bonus Hitung SO yang hidup per tugas (untuk layar Hitung SO / Penjaga Produk). */
export async function soHelpBonusesOf(taskIds: number[]): Promise<Map<number, { employeeId: number; amount: number; status: string }[]>> {
  const out = new Map<number, { employeeId: number; amount: number; status: string }[]>();
  if (!taskIds.length) return out;
  const rows = await db.select({ taskId: bonusEntries.stockHelpTaskId, employeeId: bonusEntries.employeeId, amount: bonusEntries.amount, status: bonusEntries.status })
    .from(bonusEntries).where(and(eq(bonusEntries.kind, 'SO_HELP'), inArray(bonusEntries.stockHelpTaskId, taskIds), notInArray(bonusEntries.status, ['CANCELLED'])));
  for (const r of rows) {
    if (r.taskId == null) continue;
    out.set(r.taskId, [...(out.get(r.taskId) ?? []), { employeeId: r.employeeId, amount: r.amount, status: r.status }]);
  }
  return out;
}

/** Dipanggil sesudah transaksi yang melahirkan Bonus Hitung SO (tagihan luar slip mantan karyawan, G4). */
export async function afterSoHelpBonus(employeeIds: readonly number[]) {
  if (!employeeIds.length) return;
  await (await import('./off-slip')).syncOffSlipClaimsQuietly([...new Set(employeeIds)]);
}
