import { and, asc, eq, gte, isNull, lte } from 'drizzle-orm';
import { inventoryLossWaivers, inventoryLosses } from '@petshop/hris-db/schema/payroll';
import { db } from '@/lib/db';
import { can, getOrgLookup, recordAudit, type Actor, type ChangeAnnounce, type ServiceResult } from '@/modules/access';
import { notify } from '@/modules/notifications';
import { checkReason } from '@/modules/settings';
import { longDate, periodEndOf, periodStartOf, rupiah, type IsoDate } from '../rules/salary';
import { accountOf, loadPeriodPeople, type PayrollPerson } from './data';
import { activeLossWaivers, lossSplitOf } from './losses';
import { isPeriodLocked, slippedSourceKeys } from './slip-state';

// Tiadakan Potongan untuk kehilangan barang (owner 1 Jan 2027): bagian satu orang menjadi Rp0 dan ditanggung kantor,
// bagian orang lain tidak berubah. Hanya sebelum potongannya masuk slip yang ditutup.

const fail = (status: 400 | 403 | 404 | 409, error: string) => ({ ok: false as const, status, error });

async function personOf(employeeId: number, periodStart: IsoDate): Promise<PayrollPerson | null> {
  return (await loadPeriodPeople(periodStart, periodEndOf(periodStart), 'ANY')).find((p) => p.id === employeeId) ?? null;
}

const branchNameOf = async (id: number) => (await getOrgLookup()).branches.find((b) => b.id === id)?.name ?? `Cabang #${id}`;

export async function waiveLossShare(
  actor: Actor | null, input: { lossId: number; employeeId: number; reason: unknown }, announce: ChangeAnnounce,
): Promise<ServiceResult<{ id: number }>> {
  if (!actor?.fullAccess) return fail(403, 'Hanya Pemilik atau GM yang bisa meniadakan potongan.');
  const [loss] = await db.select().from(inventoryLosses).where(eq(inventoryLosses.id, input.lossId));
  if (!loss || loss.status !== 'ACTIVE') return fail(404, 'Kehilangan barang yang berlaku tidak ditemukan.');
  const periodStart = periodStartOf(loss.foundOn);
  const person = await personOf(input.employeeId, periodStart);
  if (!person) return fail(404, 'Karyawan tidak ditemukan.');
  if (!can(actor, 'pay_waiver.manage', person.target)) return fail(403, 'Anda tidak berhak meniadakan potongan orang ini.');
  if (actor.personId === person.id) return fail(403, 'Potongan Anda sendiri ditiadakan oleh Pemilik lain atau GM.');
  const reason = await checkReason(input.reason);
  if (!reason.ok) return fail(400, reason.error);
  if ((await slippedSourceKeys([`loss:${loss.id}`], person.id)).size) return fail(409, 'Sudah masuk slip yang ditutup. Koreksinya lewat slip berikutnya.');
  const share = (await lossSplitOf(loss.branchId, loss.foundOn, loss.amount, loss.id))?.shares.find((s) => s.employeeId === person.id);
  if (share?.waived) return fail(409, 'Potongan ini sudah ditiadakan.');
  if (!share?.amount) return fail(400, 'Bagian orang ini Rp0; tidak ada yang perlu ditiadakan.');
  const what = `potongan kehilangan barang ${await branchNameOf(loss.branchId)} ${longDate(loss.foundOn)}`;
  return db.transaction(async (tx) => {
    const [row] = await tx.insert(inventoryLossWaivers).values({
      lossId: loss.id, employeeId: person.id, reason: reason.reason, createdByAccountId: actor.accountId, createdByEmployeeId: actor.personId,
    }).onConflictDoNothing().returning({ id: inventoryLossWaivers.id });
    if (!row) return fail(409, 'Potongan ini sudah ditiadakan.');
    await recordAudit(tx, {
      actorAccountId: actor.accountId, entity: 'inventory_loss_waiver', entityId: row.id, action: 'inventory_loss_waiver.create',
      before: null, after: { lossId: loss.id, employeeId: person.id, amount: share.amount }, reason: reason.reason,
    });
    const account = await accountOf(person.id);
    if (account) await notify(tx, [account], { kind: 'pay_waiver.created', title: `P${what.slice(1)} ditiadakan.`, entity: 'inventory_loss_waiver', entityId: row.id }, actor.accountId);
    await announce(tx, actor.accountId, {
      what: `meniadakan ${what} ${person.name} (${rupiah(share.amount)}, ditanggung kantor)`, link: `/payroll/waivers?periode=${periodStart}`, entity: 'inventory_loss_waiver', entityId: row.id,
    });
    return { ok: true as const, data: { id: row.id } };
  });
}

export async function cancelLossWaiver(actor: Actor | null, id: number, reasonInput: unknown, announce: ChangeAnnounce): Promise<ServiceResult<object>> {
  if (!actor?.fullAccess) return fail(403, 'Hanya Pemilik atau GM yang bisa membatalkan peniadaan.');
  const reason = await checkReason(reasonInput, 'Alasan pembatalan');
  if (!reason.ok) return fail(400, reason.error);
  const [found] = await db.select({ waiver: inventoryLossWaivers, loss: inventoryLosses }).from(inventoryLossWaivers)
    .innerJoin(inventoryLosses, eq(inventoryLosses.id, inventoryLossWaivers.lossId)).where(eq(inventoryLossWaivers.id, id));
  if (!found || found.waiver.cancelledAt) return fail(404, 'Peniadaan tidak ditemukan atau sudah dibatalkan.');
  const { waiver, loss } = found;
  const periodStart = periodStartOf(loss.foundOn);
  const person = await personOf(waiver.employeeId, periodStart);
  if (!person || !can(actor, 'pay_waiver.manage', person.target)) return fail(403, 'Anda tidak berhak membatalkan peniadaan ini.');
  if (actor.personId === person.id) return fail(403, 'Peniadaan atas potongan Anda sendiri dibatalkan oleh Pemilik lain atau GM.');
  // Slipnya sudah ditutup tanpa potongan ini: membatalkan akan menagihnya lagi di slip berikutnya.
  if (await isPeriodLocked(periodStart, person.id)) return fail(409, 'Slip periode itu sudah ditutup. Koreksinya lewat slip berikutnya.');
  const what = `potongan kehilangan barang ${await branchNameOf(loss.branchId)} ${longDate(loss.foundOn)}`;
  return db.transaction(async (tx) => {
    const updated = await tx.update(inventoryLossWaivers).set({ cancelledAt: new Date(), cancelledByAccountId: actor.accountId, cancelReason: reason.reason })
      .where(and(eq(inventoryLossWaivers.id, id), isNull(inventoryLossWaivers.cancelledAt))).returning({ id: inventoryLossWaivers.id });
    if (!updated.length) return fail(409, 'Peniadaan ini baru saja dibatalkan orang lain.');
    await recordAudit(tx, {
      actorAccountId: actor.accountId, entity: 'inventory_loss_waiver', entityId: id, action: 'inventory_loss_waiver.cancel',
      before: { cancelled: false }, after: { cancelled: true }, reason: reason.reason,
    });
    const account = await accountOf(person.id);
    if (account) await notify(tx, [account], { kind: 'pay_waiver.cancelled', title: `Peniadaan ${what} dibatalkan.`, entity: 'inventory_loss_waiver', entityId: id }, actor.accountId);
    await announce(tx, actor.accountId, {
      what: `membatalkan peniadaan ${what} ${person.name}`, link: `/payroll/waivers?periode=${periodStart}`, entity: 'inventory_loss_waiver', entityId: id,
    });
    return { ok: true as const, data: {} };
  });
}

/** Bagian kehilangan barang satu periode per orang, untuk daftar Tiadakan Potongan. */
export async function lossShareRows(periodStart: IsoDate) {
  const losses = await db.select().from(inventoryLosses).where(and(
    eq(inventoryLosses.status, 'ACTIVE'), gte(inventoryLosses.foundOn, periodStart), lte(inventoryLosses.foundOn, periodEndOf(periodStart)),
  )).orderBy(asc(inventoryLosses.foundOn), asc(inventoryLosses.id));
  const rows: { lossId: number; employeeId: number; foundOn: IsoDate; what: string; amount: number; fullAmount: number; waiverId: number | null; note: string | null }[] = [];
  for (const loss of losses) {
    const [split, waivers, branchName] = await Promise.all([lossSplitOf(loss.branchId, loss.foundOn, loss.amount, loss.id), activeLossWaivers(loss.id), branchNameOf(loss.branchId)]);
    for (const share of split?.shares ?? []) {
      const fullAmount = share.waived ?? share.amount;
      if (!fullAmount) continue;
      const waiver = share.waived ? waivers.find((w) => w.employeeId === share.employeeId) : undefined;
      rows.push({
        lossId: loss.id, employeeId: share.employeeId, foundOn: loss.foundOn, what: `Kehilangan barang ${branchName}`,
        amount: share.amount, fullAmount, waiverId: waiver?.id ?? null, note: waiver?.reason ?? null,
      });
    }
  }
  return rows;
}
