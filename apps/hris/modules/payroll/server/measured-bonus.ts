import { and, asc, eq, inArray, like, ne, notInArray, sql } from 'drizzle-orm';
import { bonusEntries } from '@petshop/hris-db/schema/payroll';
import { db } from '@/lib/db';
import { hasAction, recordAudit, type Actor, type ChangeAnnounce, type ServiceResult, type Tx } from '@/modules/access';
import { activeHrisAccounts } from '@/modules/accounts';
import { todayWib } from '@/modules/employees';
import { notify } from '@/modules/notifications';
import { BONUS_STATUS_LABELS, type BonusStatus } from '../rules/bonus';
import { measuredOriginPrefix, planMeasured } from '../rules/measured-bonus';
import { addPeriods, longDate, periodStartOf, rupiah, type IsoDate } from '../rules/salary';
import { isPeriodLocked } from './attendance-pay';
import { loadPayrollPeople } from './data';
import { disciplineFundProblem } from './funds';

// Pintu tulis Bonus Terukur di Buku Bonus (spec F4-4 §6–§7): satu-satunya penulis baris kind MEASURED. Nominal dibaca
// dari hasil penilaian resmi yang baru ditulis modul Kinerja di transaksi yang sama (spec F4-4 §6).

type Fail = { ok: false; status: 400 | 403 | 404 | 409; error: string };
const fail = (status: Fail['status'], error: string): Fail => ({ ok: false, status, error });

const periodEnd = (periodStart: IsoDate): IsoDate => {
  const [y, m] = addPeriods(periodStart, 1).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 25)).toISOString().slice(0, 10);
};

async function tell(tx: Tx, employeeId: number, actorAccountId: number, entityId: number, title: string, body: string) {
  const account = (await activeHrisAccounts([employeeId])).get(employeeId);
  if (account) await notify(tx, [account], { kind: 'bonus.measured', title, body, link: '/notifications', entity: 'bonus_entry', entityId }, actorAccountId);
}

export type MeasuredRecordInput = {
  /** Hasil penilaian resmi (`measured_bonus_results`) yang menjadi asal baris. */
  resultId: number; ruleId: number; ruleName: string; employeeId: number; periodStart: IsoDate; span: string; daysMet: number | null;
  /** Nominal hasil penilaian (0 = tidak ada bonus) dan sumber dana versi aturan yang dipakai. */
  amount: number; fund: string;
  actorAccountId: number; branchName: string;
  /** Diisi saat Catatan Koreksi rapor: alasan baris lama ditolak/dibatalkan, dan orangnya diberi tahu perubahannya. */
  correctionReason: string | null;
};

/**
 * Menyamakan Buku Bonus dengan hasil penilaian `resultId` (dipanggil di transaksi Tetapkan / Catatan Koreksi).
 * GM dan Pemilik tidak pernah menerima (GAJ-83); orang di luar daftar gaji bulanan → Ditahan.
 */
export async function recordMeasuredBonus(tx: Tx, input: MeasuredRecordInput, now: Date = new Date()): Promise<void> {
  const result = { ...input, id: input.resultId };
  const today = todayWib(now);
  const person = (await loadPayrollPeople(today)).find((p) => p.id === result.employeeId);
  const barred = person ? person.isGmPosition || person.isOwnerPosition : false;
  const desired = barred ? 0 : result.amount;
  const prefix = measuredOriginPrefix(result.ruleId, result.employeeId, result.periodStart);
  const rows = await tx.select().from(bonusEntries)
    .where(and(eq(bonusEntries.kind, 'MEASURED'), sql`(${bonusEntries.originKey} = ${prefix} or ${like(bonusEntries.originKey, `${prefix}:%`)})`))
    .orderBy(asc(bonusEntries.id));
  const plan = planMeasured(rows.map((r) => ({ id: r.id, status: r.status as BonusStatus, amount: r.amount })), desired);
  const reason = input.correctionReason ?? 'Dinilai ulang saat rapor ditetapkan.';
  const decided = { decidedByAccountId: input.actorAccountId, decidedByEmployeeId: null, decidedAt: now };
  if (plan.reject.length) {
    await tx.update(bonusEntries).set({ status: 'REJECTED', reason, ...decided }).where(and(inArray(bonusEntries.id, plan.reject), inArray(bonusEntries.status, ['PENDING', 'HELD'])));
  }
  if (plan.cancel.length) {
    await tx.update(bonusEntries).set({ status: 'CANCELLED', reason, ...decided }).where(and(inArray(bonusEntries.id, plan.cancel), eq(bonusEntries.status, 'APPROVED')));
  }
  const origin = `periode asal ${longDate(result.periodStart)}`;
  const current = periodStartOf(today);
  const used = new Set(rows.map((r) => r.originKey));
  const key = used.has(prefix) ? `${prefix}:${result.id}` : prefix;
  const base = { kind: 'MEASURED', employeeId: result.employeeId, kasirBranchId: null, branchName: input.branchName, percent: null, fund: result.fund,
    measuredRuleId: result.ruleId, measuredResultId: result.id, serviceName: input.ruleName, replacesId: rows.at(-1)?.id ?? null };
  const notes: string[] = [];
  if (plan.create) {
    const late = plan.create.late;
    const [row] = await tx.insert(bonusEntries).values({
      ...base, occurredOn: late ? today : periodEnd(result.periodStart), periodStart: late ? current : result.periodStart,
      baseAmount: result.span === 'DAY' ? result.daysMet ?? 0 : 1, amount: plan.create.amount,
      status: person ? 'PENDING' : 'HELD', originKey: key,
      note: late ? `Bonus susulan (${origin}). ${input.correctionReason ?? ''}`.trim() : input.correctionReason ? `Dinilai ulang: ${input.correctionReason}` : null,
    }).returning({ id: bonusEntries.id });
    notes.push(`${late ? 'bonus susulan' : 'bonus'} ${rupiah(plan.create.amount)} menunggu pengesahan`);
    if (input.correctionReason) await tell(tx, result.employeeId, input.actorAccountId, row.id, `Bonus Terukur "${base.serviceName}" ${longDate(result.periodStart)} berubah`, `${notes.join('; ')}. Alasan: ${input.correctionReason}`);
  }
  if (plan.correction != null) {
    const [row] = await tx.insert(bonusEntries).values({
      ...base, occurredOn: today, periodStart: current, baseAmount: plan.correction, amount: plan.correction, status: 'APPROVED', flag: 'CORRECTION',
      originKey: `${prefix}:${result.id}:fix`, note: `Koreksi Bonus Terukur (${origin}): ${reason}`, ...decided,
    }).returning({ id: bonusEntries.id });
    await tell(tx, result.employeeId, input.actorAccountId, row.id, `Koreksi Bonus Terukur "${base.serviceName}" −${rupiah(-plan.correction)}`, `${origin}; masuk slip periode ${longDate(current)}. Alasan: ${reason}`);
  }
  if (input.correctionReason && !plan.create && plan.correction == null && (plan.reject.length || plan.cancel.length)) {
    await tell(tx, result.employeeId, input.actorAccountId, rows.at(-1)!.id, `Bonus Terukur "${base.serviceName}" ${longDate(result.periodStart)} batal`, `Sesudah koreksi rapor syaratnya tidak lagi terpenuhi. Alasan: ${input.correctionReason}`);
  }
}

// ---- Persetujuan Bonus › tab Bonus Terukur (KIN-64) ----

export type MeasuredEntry = {
  id: number; resultId: number | null; employeeId: number; name: string; amount: number; baseAmount: number; status: BonusStatus; statusLabel: string; fund: string;
  periodStart: IsoDate; note: string | null; reason: string | null; flag: string | null;
  sentence: string; days: { day: IsoDate; value: number; met: boolean }[]; unit: string | null;
};
export type MeasuredGroup = { ruleId: number; name: string; entries: MeasuredEntry[] };

/**
 * Baris Bonus Terukur periode itu, dikelompokkan per aturan (nama aturan tersimpan di `service_name`). Angka bukti dan
 * rincian hari diisi halaman dari modul Kinerja (`measuredEvidence`), karena modul Gaji tidak membaca tabel Kinerja.
 */
export async function measuredApprovalGroups(periodStart: IsoDate, hidden: Set<number>, names: Map<number, string>): Promise<MeasuredGroup[]> {
  const rows = (await db.select().from(bonusEntries)
    .where(and(eq(bonusEntries.kind, 'MEASURED'), eq(bonusEntries.periodStart, periodStart), ne(bonusEntries.status, 'CANCELLED')))
    .orderBy(asc(bonusEntries.id))).filter((r) => !hidden.has(r.employeeId));
  const groups = new Map<number, MeasuredGroup>();
  for (const r of rows) {
    const ruleId = r.measuredRuleId!;
    const group = groups.get(ruleId) ?? { ruleId, name: r.serviceName ?? `#${ruleId}`, entries: [] };
    group.entries.push({
      id: r.id, resultId: r.measuredResultId, employeeId: r.employeeId, name: names.get(r.employeeId) ?? `#${r.employeeId}`, amount: r.amount, baseAmount: r.baseAmount,
      status: r.status as BonusStatus, statusLabel: BONUS_STATUS_LABELS[r.status as BonusStatus], fund: r.fund, periodStart: r.periodStart,
      note: r.note, reason: r.reason, flag: r.flag, sentence: '-', days: [], unit: null,
    });
    groups.set(ruleId, group);
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, 'id'));
}

/**
 * Sahkan Bonus Terukur (HR `bonus.approve`, spec F4-4 §9 no.6): baris Menunggu satu aturan satu periode, tidak untuk
 * dirinya sendiri. Sumber Dana Disiplin dicek terhadap Tersedia di transaksi berkunci — kurang → ditolak seluruhnya.
 */
export async function approveMeasured(
  actor: Actor | null, ids: number[], announce: ChangeAnnounce, hidden: Set<number>, now: Date = new Date(),
): Promise<ServiceResult<{ total: number; count: number }>> {
  if (!hasAction(actor, 'bonus.approve')) return fail(403, 'Anda tidak berhak memutus bonus.');
  const unique = [...new Set(ids)];
  if (!unique.length) return fail(400, 'Tidak ada bonus yang dipilih.');
  const rows = await db.select().from(bonusEntries).where(inArray(bonusEntries.id, unique));
  const stale = () => fail(409, 'Daftar bonus berubah sejak layar dibuka. Muat ulang halaman, lalu ulangi.');
  if (rows.length !== unique.length || rows.some((r) => r.kind !== 'MEASURED' || r.status !== 'PENDING')) return stale();
  const first = rows[0];
  if (rows.some((r) => r.measuredRuleId !== first.measuredRuleId || r.periodStart !== first.periodStart)) return fail(400, 'Pengesahan Bonus Terukur per aturan per periode.');
  if (rows.some((r) => r.employeeId === actor!.personId)) return fail(403, 'Bonus Anda sendiri disahkan orang lain.');
  if (rows.some((r) => hidden.has(r.employeeId))) return fail(403, 'Bonus orang ini diputuskan Pemilik atau GM.');
  const total = rows.reduce((n, r) => n + r.amount, 0);
  const fromDiscipline = rows.filter((r) => r.fund === 'DISCIPLINE_FUND').reduce((n, r) => n + r.amount, 0);
  const ruleName = first.serviceName ?? 'Bonus Terukur';
  const result = await db.transaction(async (tx) => {
    if (fromDiscipline > 0) {
      const short = await disciplineFundProblem(tx, fromDiscipline);
      if (short) return fail(409, short);
    }
    const done = await tx.update(bonusEntries).set({ status: 'APPROVED', decidedByAccountId: actor!.accountId, decidedByEmployeeId: actor!.personId, decidedAt: now })
      .where(and(inArray(bonusEntries.id, unique), eq(bonusEntries.status, 'PENDING'))).returning({ id: bonusEntries.id });
    if (done.length !== unique.length) tx.rollback();
    await recordAudit(tx, { actorAccountId: actor!.accountId, entity: 'bonus_entry', entityId: first.id, action: 'bonus.approve_measured', before: { status: 'PENDING', ids: unique }, after: { status: 'APPROVED', total, rule: first.measuredRuleId } });
    for (const r of rows) {
      const locked = await isPeriodLocked(r.periodStart, r.employeeId);
      const what = r.baseAmount > 1 ? `${r.baseAmount} hari, ${rupiah(r.amount)}` : rupiah(r.amount);
      await tell(tx, r.employeeId, actor!.accountId, r.id, `Bonus Terukur "${ruleName}" disahkan: ${what}.`, locked ? 'Masuk slip periode berikutnya.' : `Masuk slip periode ${longDate(r.periodStart)}.`);
    }
    if (actor!.fullAccess) {
      await announce(tx, actor!.accountId, { what: `mengesahkan Bonus Terukur "${ruleName}" periode ${longDate(first.periodStart)} (${rows.length} orang, ${rupiah(total)})`, link: `/bonuses/approvals?periode=${first.periodStart}&tab=measured`, entity: 'bonus_entry', entityId: first.id });
    }
    return { ok: true as const, data: { total, count: rows.length } };
  }).catch((error: unknown) => {
    if (error instanceof Error && /rollback/i.test(error.message)) return stale();
    throw error;
  });
  if (result.ok) await (await import('./off-slip')).syncOffSlipClaimsQuietly([...new Set(rows.map((r) => r.employeeId))]);
  return result;
}

// ---- Status di Buku Bonus untuk layar Kinerja (F4-4b) ----

/** Status baris Buku Bonus per hasil penilaian (baris terbaru yang tidak Dibatalkan). */
export async function measuredBookStatus(resultIds: number[]): Promise<Map<number, { status: BonusStatus; label: string; amount: number }>> {
  if (!resultIds.length) return new Map();
  const rows = await db.select({ resultId: bonusEntries.measuredResultId, status: bonusEntries.status, amount: bonusEntries.amount, id: bonusEntries.id })
    .from(bonusEntries).where(and(inArray(bonusEntries.measuredResultId, resultIds), notInArray(bonusEntries.status, ['CANCELLED'])))
    .orderBy(asc(bonusEntries.id));
  const out = new Map<number, { status: BonusStatus; label: string; amount: number }>();
  for (const r of rows) {
    if (r.resultId == null) continue;
    const status = r.status as BonusStatus;
    const label = status === 'PENDING' ? 'Menunggu pengesahan' : status === 'IN_SLIP' ? 'Masuk slip' : BONUS_STATUS_LABELS[status];
    out.set(r.resultId, { status, label, amount: r.amount });
  }
  return out;
}
