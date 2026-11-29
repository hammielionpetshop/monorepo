import { and, eq, isNull, sql } from 'drizzle-orm';
import { criteriaGroups, criteriaItems, salesTargets } from '@petshop/hris-db/schema/performance';
import { db } from '@/lib/db';
import { can, getOrgLookup, recordAudit, type Actor, type ServiceResult } from '@/modules/access';
import { canWriteRules, createDraft } from '@/modules/announcements';
import { todayWib } from '@/modules/employees';
import { earliestFromPeriod, periodLabel, periodOf, shiftPeriod, weightsProblem, type CriteriaItem, type IsoDate } from '../rules/measures';
import { loadGroups, loadMeasures } from './compute';

// Simpan Kriteria Rapor dan Target Omzet (spec F4-3 §4–§5, KIN-L07, L08). Hanya `performance.criteria.manage`.

type Fail = { ok: false; status: 400 | 403 | 404 | 409; error: string };
const fail = (status: Fail['status'], error: string): Fail => ({ ok: false, status, error });

export const REASON_MAX = 500;
const PERIOD = /^\d{4}-\d{2}-26$/;

function guard(actor: Actor | null): actor is Actor {
  return !!actor && can(actor, 'performance.criteria.manage');
}

const itemsText = (items: readonly { name: string; weight: number }[]) => items.map((i) => `${i.name} ${i.weight}`).join(', ');

/**
 * Siapkan draf Papan Perubahan Aturan (KIN-L07 langkah 3, KIN-51) bila pelaku boleh menulis aturan; terbitnya tetap
 * lewat Papan. Gagal menyiapkan draf tidak membatalkan simpan.
 */
async function prepareDraft(actor: Actor, input: { title: string; before: string; after: string; target: { branchIds: number[]; positionIds: number[] }; fromPeriod: IsoDate }) {
  if (!canWriteRules(actor)) return null;
  const today = todayWib();
  const result = await createDraft(actor, {
    title: input.title, beforeText: input.before, afterText: input.after, askWhom: 'HR', changeKind: 'UNFAVORABLE', affectsMoney: false,
    target: { all: false, branchIds: input.target.branchIds, positionIds: input.target.positionIds },
    publishesAt: null, effectiveOn: input.fromPeriod > today ? input.fromPeriod : today, supersedesAnnouncementId: null,
  });
  return result.ok ? result.value.id : null;
}

export type CriteriaInput = { positionId: number; branchId: number | null; fromPeriod: IsoDate; items: CriteriaItem[]; reason: string | null };

export async function saveCriteria(actor: Actor | null, input: CriteriaInput): Promise<ServiceResult<{ id: number; draftId: number | null }>> {
  if (!guard(actor)) return fail(403, 'Hanya HR, Pemilik, atau GM yang mengubah kriteria rapor.');
  const problem = weightsProblem(input.items);
  if (problem) return fail(400, problem);
  if (!PERIOD.test(input.fromPeriod)) return fail(400, 'Pilih periode mulai berlaku.');
  const reason = input.reason?.trim() || null;
  if (reason && reason.length > REASON_MAX) return fail(400, `Alasan paling banyak ${REASON_MAX} huruf.`);
  const [org, measures, groups] = await Promise.all([getOrgLookup(), loadMeasures(), loadGroups()]);
  const position = org.positions.find((p) => p.id === input.positionId && p.active);
  if (!position) return fail(400, 'Jabatan tidak ditemukan.');
  if (position.fullAccess) return fail(400, 'Jabatan Pemilik/GM tidak punya rapor.');
  const branch = input.branchId == null ? null : org.branches.find((b) => b.id === input.branchId && b.active);
  if (input.branchId != null && !branch) return fail(400, 'Cabang tidak ditemukan.');
  const active = new Map(measures.map((m) => [m.code, m]));
  for (const item of input.items) {
    const m = active.get(item.measureCode);
    if (!m) return fail(400, 'Ukuran tidak dikenal.');
    if (m.state !== 'ACTIVE') return fail(400, `Ukuran ${m.name} belum menyala: ${m.waitingNote ?? 'belum bisa dipilih'}`);
  }
  const current = periodOf(todayWib()).start;
  const sameScope = groups.filter((g) => g.positionId === input.positionId && g.branchId === input.branchId);
  const earliest = earliestFromPeriod(current, sameScope.length > 0);
  if (input.fromPeriod < earliest) {
    return fail(400, sameScope.length
      ? `Kriteria yang sudah ada hanya bisa diubah mulai periode berikutnya (${periodLabel(earliest)}).`
      : `Periode paling awal ${periodLabel(earliest)}.`);
  }
  if (sameScope.length && !reason) return fail(400, 'Tulis alasan perubahan kriteria.');
  const id = await db.transaction(async (tx) => {
    const [group] = await tx.insert(criteriaGroups).values({
      positionId: input.positionId, branchId: input.branchId, fromPeriod: input.fromPeriod, reason, createdByAccountId: actor.accountId,
    }).returning({ id: criteriaGroups.id });
    await tx.insert(criteriaItems).values(input.items.map((i) => ({ groupId: group.id, measureCode: i.measureCode, weight: i.weight })));
    await recordAudit(tx, {
      actorAccountId: actor.accountId, entity: 'criteria_group', entityId: group.id, action: 'criteria.save',
      after: { positionId: input.positionId, branchId: input.branchId, fromPeriod: input.fromPeriod, items: input.items, reason },
    });
    return group.id;
  });
  const named = (items: readonly CriteriaItem[]) => items.map((i) => ({ name: active.get(i.measureCode)?.name ?? i.measureCode, weight: i.weight }));
  const previous = sameScope.filter((g) => g.fromPeriod < input.fromPeriod).sort((a, b) => (a.fromPeriod < b.fromPeriod ? 1 : -1))[0];
  const scopeName = `${position.name} ${branch ? branch.name : 'semua cabang'}`;
  const draftId = await prepareDraft(actor, {
    title: `Kriteria rapor ${scopeName} mulai periode ${periodLabel(input.fromPeriod)}`,
    before: previous ? `Rapor dinilai dari: ${itemsText(named(previous.items))}.` : 'Belum ada rapor untuk jabatan ini.',
    after: `Rapor dinilai dari: ${itemsText(named(input.items))} (bobot, jumlah 100). Angka dan rumus tiap ukuran bisa dibaca di Kinerja Saya.`,
    target: { branchIds: input.branchId != null ? [input.branchId] : [], positionIds: [input.positionId] }, fromPeriod: input.fromPeriod,
  });
  if (draftId) await db.update(criteriaGroups).set({ announcementDraftId: draftId }).where(eq(criteriaGroups.id, id));
  return { ok: true, data: { id, draftId } };
}

export async function stopCriteria(actor: Actor | null, id: number, fromPeriod: IsoDate, reasonInput: string): Promise<ServiceResult<{ id: number }>> {
  if (!guard(actor)) return fail(403, 'Hanya HR, Pemilik, atau GM yang mengubah kriteria rapor.');
  const reason = reasonInput.trim();
  if (!reason) return fail(400, 'Tulis alasan menonaktifkan kriteria.');
  if (reason.length > REASON_MAX) return fail(400, `Alasan paling banyak ${REASON_MAX} huruf.`);
  if (!PERIOD.test(fromPeriod)) return fail(400, 'Pilih periode mulai nonaktif.');
  const next = shiftPeriod(periodOf(todayWib()).start, 1);
  return db.transaction(async (tx) => {
    const [group] = await tx.select().from(criteriaGroups).where(eq(criteriaGroups.id, id)).for('update');
    if (!group) return fail(404, 'Kelompok kriteria tidak ditemukan.');
    if (group.stoppedFromPeriod) return fail(409, 'Kelompok kriteria ini sudah dinonaktifkan.');
    const earliest = group.fromPeriod >= next ? shiftPeriod(group.fromPeriod, 1) : next;
    if (fromPeriod < earliest) return fail(400, `Nonaktif paling cepat mulai periode ${periodLabel(earliest)}.`);
    await tx.update(criteriaGroups).set({ stoppedFromPeriod: fromPeriod, stoppedByAccountId: actor.accountId, stopReason: reason })
      .where(and(eq(criteriaGroups.id, id), isNull(criteriaGroups.stoppedFromPeriod)));
    await recordAudit(tx, { actorAccountId: actor.accountId, entity: 'criteria_group', entityId: id, action: 'criteria.stop', after: { fromPeriod, reason } });
    return { ok: true as const, data: { id } };
  });
}

export type TargetInput = { branchId: number; periodStart: IsoDate; amount: number; reason: string | null };

export async function saveTarget(actor: Actor | null, input: TargetInput): Promise<ServiceResult<{ id: number; draftId: number | null }>> {
  if (!guard(actor)) return fail(403, 'Hanya HR, Pemilik, atau GM yang mengubah target omzet.');
  if (!PERIOD.test(input.periodStart)) return fail(400, 'Pilih periode.');
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) return fail(400, 'Target omzet harus lebih dari nol rupiah.');
  const reason = input.reason?.trim() || null;
  if (reason && reason.length > REASON_MAX) return fail(400, `Alasan paling banyak ${REASON_MAX} huruf.`);
  const org = await getOrgLookup();
  const branch = org.branches.find((b) => b.id === input.branchId && b.active);
  if (!branch) return fail(400, 'Cabang tidak ditemukan.');
  const current = periodOf(todayWib()).start;
  if (input.periodStart < current) return fail(400, 'Target periode yang sudah lewat tidak bisa diubah.');
  const existing = await db.select({ id: salesTargets.id, amount: salesTargets.amount }).from(salesTargets)
    .where(and(eq(salesTargets.branchId, input.branchId), eq(salesTargets.periodStart, input.periodStart))).orderBy(sql`${salesTargets.id} desc`).limit(1);
  const before = existing[0] ? Number(existing[0].amount) : null;
  if (before != null && input.periodStart === current) return fail(400, `Target periode berjalan sudah diisi; perubahan berlaku mulai periode berikutnya (${periodLabel(shiftPeriod(current, 1))}).`);
  if (before != null && !reason) return fail(400, 'Tulis alasan mengubah target.');
  const id = await db.transaction(async (tx) => {
    const [row] = await tx.insert(salesTargets).values({
      branchId: input.branchId, periodStart: input.periodStart, amount: input.amount, reason, createdByAccountId: actor.accountId,
    }).returning({ id: salesTargets.id });
    await recordAudit(tx, { actorAccountId: actor.accountId, entity: 'sales_target', entityId: row.id, action: 'sales_target.save', before: before == null ? undefined : { amount: before }, after: { ...input, reason } });
    return row.id;
  });
  const rp = (n: number) => `Rp${n.toLocaleString('id-ID')}`;
  const draftId = await prepareDraft(actor, {
    title: `Target omzet ${branch.name} periode ${periodLabel(input.periodStart)}`,
    before: before != null ? `Target omzet ${rp(before)}.` : 'Belum ada target omzet.',
    after: `Target omzet ${rp(input.amount)}. Dipakai ukuran "Target omzet" di rapor jabatan yang kriterianya memakainya.`,
    target: { branchIds: [input.branchId], positionIds: [] }, fromPeriod: input.periodStart,
  });
  return { ok: true, data: { id, draftId } };
}
