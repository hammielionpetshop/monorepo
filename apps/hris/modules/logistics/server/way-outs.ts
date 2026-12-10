import { and, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { config, tripCrew, trips, wayOuts } from '@petshop/logistics';
import { db } from '@/lib/db';
import { can, type Actor, type ServiceResult } from '@/modules/access';
import { notify } from '@/modules/notifications';
import { reasonProblem, wibClock, wibDate, type IsoDate } from '../rules/trip';
import {
  WAY_OUT_LABELS, WAY_OUT_NOTE_MAX, WAY_OUT_NOTE_MIN, cleanStep, cleanWayOutNote, trialActive, trialUntilProblem, type WayOutKind,
} from '../rules/way-outs';
import { FORBIDDEN, fail, managerAccounts, peopleNames, type Executor } from './data';

// Jalan keluar driver (Perbaikan Logistik Tahap 7, owner 9 Des 2026): sistem masih uji coba, driver tidak boleh menunggu.
// Mode uji coba (Pemilik/GM) membuka foto galeri bila kamera gagal dan Sampai Garasi beralasan bila GPS gagal; "Lanjut tanpa
// sistem" selalu ada saat simpan gagal. Semua dicatat di way_outs dan dicek kantor (pemegang logistics.trip.manage).

const MANAGE = 'logistics.trip.manage';

export type TrialState = { until: IsoDate | null; active: boolean; reason: string | null; byName: string | null };

export async function trialState(today: IsoDate = wibDate(new Date()), executor: Executor = db): Promise<TrialState> {
  const [row] = await executor.select({ until: config.trialUntil, reason: config.trialReason, by: config.trialByAccountId })
    .from(config).where(eq(config.id, 1)).limit(1);
  const until = row?.until ?? null;
  const byName = row?.by ? (await accountNames().catch(() => new Map<number, string>())).get(row.by) ?? null : null;
  return { until, active: trialActive(until, today), reason: row?.reason ?? null, byName };
}

/** Nyalakan (sampai tanggal) atau matikan (null) mode uji coba. Pemilik/GM. */
export async function setTrialMode(actor: Actor | null, until: string | null, reason: string): Promise<ServiceResult> {
  if (!actor || !actor.fullAccess) return fail(403, 'Hanya Pemilik atau GM yang bisa mengatur mode uji coba Logistik.');
  const today = wibDate(new Date());
  if (until !== null) {
    const problem = trialUntilProblem(until, today) ?? reasonProblem(reason);
    if (problem) return fail(400, problem);
  }
  const now = new Date();
  const values = { trialUntil: until, trialReason: until ? reason.trim() : null, trialByAccountId: actor.accountId, trialAt: now };
  const recipients = await managerAccounts();
  await db.transaction(async (tx) => {
    await tx.insert(config).values({ id: 1, ...values }).onConflictDoUpdate({ target: config.id, set: values });
    await notify(tx, recipients, until
      ? { kind: 'logistics.trial_on', title: `Mode uji coba Logistik menyala sampai ${until}`, body: reason.trim(), link: '/logistics/way-outs', entity: 'logistics_trial', entityId: null }
      : { kind: 'logistics.trial_off', title: 'Mode uji coba Logistik dimatikan', body: 'Aturan foto kamera langsung dan titik garasi berlaku penuh lagi.', link: '/logistics/way-outs', entity: 'logistics_trial', entityId: null },
    actor.accountId);
  });
  return { ok: true, data: undefined };
}

type WayOutInput = { kind: WayOutKind; tripId: number; employeeId: number; accountId: number; step: string; problem: string | null; note: string };

/** Catat satu jalan keluar (dipakai juga di dalam transaksi Sampai Garasi). */
export async function insertWayOut(executor: Executor, input: WayOutInput) {
  const [row] = await executor.insert(wayOuts).values({
    kind: input.kind, tripId: input.tripId, employeeId: input.employeeId, accountId: input.accountId, step: cleanStep(input.step),
    problem: input.problem ? input.problem.slice(0, 500) : null, note: input.note, createdAt: new Date(),
  }).returning({ id: wayOuts.id });
  return row.id;
}

/**
 * Awak mencatat jalan keluar dari layar Trip Saya: OFFLINE ("Lanjut tanpa sistem", selalu boleh) atau GALLERY (foto galeri,
 * hanya saat mode uji coba). Hanya awak trip itu yang belum dicopot.
 */
export async function recordWayOut(actor: Actor | null, input: { kind: 'OFFLINE' | 'GALLERY'; tripId: number; step: string; problem?: string | null; note: string }):
Promise<ServiceResult<{ id: number }>> {
  if (!actor) return fail(403, FORBIDDEN);
  const note = cleanWayOutNote(input.note);
  if (!note) return fail(400, `Tulis apa yang terjadi, ${WAY_OUT_NOTE_MIN}–${WAY_OUT_NOTE_MAX} huruf.`);
  const [trip] = await db.select({ id: trips.id, number: trips.number }).from(trips).where(eq(trips.id, input.tripId)).limit(1);
  if (!trip) return fail(404, 'Trip tidak ditemukan.');
  const [crew] = await db.select({ id: tripCrew.id }).from(tripCrew)
    .where(and(eq(tripCrew.tripId, input.tripId), eq(tripCrew.employeeId, actor.personId), isNull(tripCrew.removedAt))).limit(1);
  if (!crew) return fail(403, 'Hanya awak trip ini yang bisa mencatatnya.');
  if (input.kind === 'GALLERY' && !(await trialState()).active) return fail(409, 'Foto dari galeri hanya boleh saat mode uji coba Logistik menyala. Hubungi Kepala Gudang.');
  const recipients = input.kind === 'OFFLINE' ? await managerAccounts() : [];
  const id = await db.transaction(async (tx) => {
    const id = await insertWayOut(tx, {
      kind: input.kind, tripId: input.tripId, employeeId: actor.personId, accountId: actor.accountId, step: input.step, problem: input.problem ?? null, note,
    });
    if (recipients.length) {
      await notify(tx, recipients, {
        kind: 'logistics.way_out', title: `Trip ${trip.number}: ${cleanStep(input.step)} dilanjutkan tanpa sistem`, body: note.slice(0, 200),
        link: '/logistics/way-outs', entity: 'trip', entityId: input.tripId,
      }, actor.accountId);
    }
    return id;
  });
  return { ok: true, data: { id } };
}

export type WayOutRow = {
  id: number; kind: WayOutKind; kindLabel: string; tripId: number | null; tripNumber: string | null; who: string; step: string; problem: string | null;
  note: string; on: string; at: string; checkedBy: string | null; checkedAt: string | null; checkNote: string | null;
};

/** Daftar Jalan keluar driver: Belum dicek / Sudah dicek (100 terbaru). */
export async function wayOutsScreen(actor: Actor | null, tab: 'OPEN' | 'DONE'): Promise<{ rows: WayOutRow[]; canCheck: boolean; open: number; trial: TrialState } | null> {
  if (!actor || !(can(actor, MANAGE) || can(actor, 'logistics.trip.view') || actor.fullAccess)) return null;
  const [rows, names, accounts, trial, open] = await Promise.all([
    db.select({ w: wayOuts, number: trips.number }).from(wayOuts).leftJoin(trips, eq(trips.id, wayOuts.tripId))
      .where(tab === 'OPEN' ? isNull(wayOuts.checkedAt) : isNotNull(wayOuts.checkedAt))
      .orderBy(tab === 'OPEN' ? wayOuts.createdAt : desc(wayOuts.checkedAt)).limit(100),
    peopleNames(), accountNames(), trialState(), countOpenWayOuts(),
  ]);
  return {
    canCheck: can(actor, MANAGE), open, trial,
    rows: rows.map(({ w, number }) => ({
      id: w.id, kind: w.kind as WayOutKind, kindLabel: WAY_OUT_LABELS[w.kind as WayOutKind] ?? w.kind, tripId: w.tripId, tripNumber: number,
      who: names.get(w.employeeId) ?? '-', step: w.step, problem: w.problem, note: w.note, on: wibDate(w.createdAt), at: wibClock(w.createdAt),
      checkedBy: w.checkedByAccountId ? accounts.get(w.checkedByAccountId) ?? '-' : null,
      checkedAt: w.checkedAt ? `${wibDate(w.checkedAt)} ${wibClock(w.checkedAt)}` : null, checkNote: w.checkNote,
    })),
  };
}

/** Kantor menandai sudah dicek (mis. data trip sudah dibetulkan / foto galeri wajar). */
export async function checkWayOut(actor: Actor | null, id: number, note: string | null): Promise<ServiceResult> {
  if (!actor || !can(actor, MANAGE)) return fail(403, FORBIDDEN);
  const text = (note ?? '').trim().slice(0, 500) || null;
  const [row] = await db.update(wayOuts).set({ checkedAt: new Date(), checkedByAccountId: actor.accountId, checkNote: text })
    .where(and(eq(wayOuts.id, id), isNull(wayOuts.checkedAt))).returning({ id: wayOuts.id });
  return row ? { ok: true, data: undefined } : fail(409, 'Catatan ini sudah dicek. Muat ulang halaman.');
}

export async function countOpenWayOuts(executor: Executor = db): Promise<number> {
  const [row] = await executor.select({ n: sql<number>`count(*)::int` }).from(wayOuts).where(isNull(wayOuts.checkedAt));
  return Number(row?.n ?? 0);
}

async function accountNames(): Promise<Map<number, string>> {
  const rows = await db.execute<{ account_id: number; name: string }>(sql`
    select l.account_id, e.name from auth.account_links l join hris.employees e on e.id = l.local_user_id where l.app_code = 'hris'`);
  return new Map(rows.map((r) => [Number(r.account_id), r.name]));
}
