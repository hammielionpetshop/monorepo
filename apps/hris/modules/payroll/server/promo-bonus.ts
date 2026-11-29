import { and, asc, eq, inArray, notInArray } from 'drizzle-orm';
import { bonusEntries } from '@petshop/hris-db/schema/payroll';
import { db } from '@/lib/db';
import type { Tx } from '@/modules/access';
import { activeHrisAccounts } from '@/modules/accounts';
import { todayWib } from '@/modules/employees';
import { notify } from '@/modules/notifications';
import { BONUS_STATUS_LABELS, type BonusStatus } from '../rules/bonus';
import { addPeriods, longDate, periodStartOf, rupiah, type IsoDate } from '../rules/salary';
import { isPeriodLocked } from './slip-state';
import { loadPayrollPeople } from './data';

// Pintu tulis Bonus Promo di Buku Bonus (spec F4-5 §7, KIN-26, 71): satu-satunya penulis baris kind PROMO. Nominal
// dihitung modul Penjualan Promo dari capaian yang dipastikan; di sini hanya ditulis. Lahir Disahkan (§9 no.7).

const periodEnd = (periodStart: IsoDate): IsoDate => {
  const [y, m] = addPeriods(periodStart, 1).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 25)).toISOString().slice(0, 10);
};

export const promoOriginKey = (reportId: number) => `PROMO:${reportId}`;

export type PromoRecordInput = {
  reportId: number; employeeId: number; productName: string; unit: string; branchName: string; receiptNo: string;
  /** Periode tanggal nota. */
  periodStart: IsoDate;
  /** Pcs disetujui (sesudah koreksi) dan nominal akhir (sudah dipotong bila Telat). */
  pcs: number; amount: number; late: boolean; cutPercent: number;
  /** Disetujui sesudah capaian dipastikan: masuk slip periode berjalan (KIN-22, 71). */
  followUp: boolean;
  actorAccountId: number;
};

/**
 * Menulis satu baris Bonus Promo untuk satu laporan disetujui (dipanggil di transaksi Pastikan / Setujui susulan).
 * `origin_key` PROMO:<laporan> mencegah dobel (Pastikan dua kali = tanpa baris baru). GM/Pemilik tanpa baris;
 * orang di luar daftar gaji → Ditahan. Mengembalikan id karyawan bila baris lahir (untuk tagihan luar slip).
 */
export async function recordPromoBonus(tx: Tx, input: PromoRecordInput, now: Date = new Date()): Promise<number | null> {
  if (input.pcs <= 0 || input.amount <= 0) return null;
  const today = todayWib(now);
  const person = (await loadPayrollPeople(today)).find((p) => p.id === input.employeeId);
  if (person && (person.isGmPosition || person.isOwnerPosition)) return null;
  const periodStart = input.followUp ? periodStartOf(today) : input.periodStart;
  const notes = [
    input.followUp ? `Bonus susulan (periode asal ${longDate(input.periodStart)})` : null,
    input.late ? `Telat lapor: dipotong ${input.cutPercent}%` : null,
  ].filter(Boolean);
  const [row] = await tx.insert(bonusEntries).values({
    kind: 'PROMO', promoReportId: input.reportId, employeeId: input.employeeId,
    occurredOn: input.followUp ? today : periodEnd(input.periodStart), periodStart,
    kasirBranchId: null, branchName: input.branchName, baseAmount: input.pcs, percent: null, amount: input.amount, fund: 'OFFICE',
    status: person ? 'APPROVED' : 'HELD', originKey: promoOriginKey(input.reportId),
    trxNumber: input.receiptNo, serviceName: input.productName, note: notes.length ? `${notes.join('. ')}.` : null,
    decidedByAccountId: input.actorAccountId, decidedByEmployeeId: null, decidedAt: now,
  }).onConflictDoNothing().returning({ id: bonusEntries.id });
  if (!row) return null;
  const account = (await activeHrisAccounts([input.employeeId])).get(input.employeeId);
  if (account && person) {
    const locked = await isPeriodLocked(periodStart, input.employeeId, tx);
    await notify(tx, [account], {
      kind: 'bonus.promo', title: `Bonus promo ${input.productName}: ${input.pcs} ${input.unit}, ${rupiah(input.amount)}`,
      body: [input.late ? `Telat lapor, dipotong ${input.cutPercent}%.` : null, locked ? 'Masuk slip periode berikutnya.' : `Masuk slip periode ${longDate(periodStart)}.`].filter(Boolean).join(' '),
      link: '/promo-reports', entity: 'bonus_entry', entityId: row.id,
    }, input.actorAccountId);
  }
  return input.employeeId;
}

/** Dipanggil sesudah transaksi yang melahirkan baris Bonus Promo (tagihan luar slip mantan karyawan). */
export async function afterPromoBonus(employeeIds: readonly number[]) {
  if (!employeeIds.length) return;
  await (await import('./off-slip')).syncOffSlipClaimsQuietly([...new Set(employeeIds)]);
}

/** Status baris Buku Bonus per laporan promo (baris terbaru yang tidak Dibatalkan), untuk Laporan Promo Saya. */
export async function promoBookStatus(reportIds: number[]): Promise<Map<number, { status: BonusStatus; label: string; amount: number }>> {
  if (!reportIds.length) return new Map();
  const rows = await db.select({ reportId: bonusEntries.promoReportId, status: bonusEntries.status, amount: bonusEntries.amount })
    .from(bonusEntries).where(and(eq(bonusEntries.kind, 'PROMO'), inArray(bonusEntries.promoReportId, reportIds), notInArray(bonusEntries.status, ['CANCELLED'])))
    .orderBy(asc(bonusEntries.id));
  const out = new Map<number, { status: BonusStatus; label: string; amount: number }>();
  for (const r of rows) {
    if (r.reportId == null) continue;
    const status = r.status as BonusStatus;
    out.set(r.reportId, { status, label: status === 'IN_SLIP' ? 'Masuk slip' : BONUS_STATUS_LABELS[status], amount: r.amount });
  }
  return out;
}
