import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { weeklyPayRates } from '@petshop/hris-db/schema/payroll';
import { db } from '@/lib/db';
import { recordAudit, type Actor, type ChangeAnnounce, type ServiceResult, type Tx } from '@/modules/access';
import { todayWib } from '@/modules/employees';
import { notify } from '@/modules/notifications';
import { checkReason } from '@/modules/settings';
import {
  classifyChange, cleanLines, effectiveChoices, effectiveDateProblem, isPeriodStart, longDate, monthlyTotal, packageOn, periodName, rupiah,
  type IsoDate,
} from '../rules/salary';
import { linesFromTotal, maxDailyRate, rateOn, totalProblem, weeklyRateProblem } from '../rules/weekly-rate';
import {
  accountOf, canSeeSalary, dailyDivisor, directChangeProblem, loadPackages, loadPayrollPeople, loadTypes, type Executor,
} from './data';
import { writePackage } from './write';

type Fail = { ok: false; status: 400 | 403 | 404 | 409; error: string };
const fail = (status: Fail['status'], error: string): Fail => ({ ok: false, status, error });

/** Gagal di tengah transaksi: dilempar supaya baris yang sudah ditulis ikut dibatalkan. */
class Abort extends Error {
  constructor(readonly result: Fail) { super(result.error); }
}
function abort(status: Fail['status'], error: string): never {
  throw new Abort(fail(status, error));
}

export type RateRow = { id: number; employeeId: number; effectiveFrom: IsoDate; dailyRate: number; cancelled: boolean };

export async function loadWeeklyRates(employeeIds: number[], executor: Executor = db): Promise<Map<number, RateRow[]>> {
  const result = new Map<number, RateRow[]>();
  if (!employeeIds.length) return result;
  const rows = await executor.select().from(weeklyPayRates)
    .where(inArray(weeklyPayRates.employeeId, employeeIds)).orderBy(asc(weeklyPayRates.effectiveFrom), asc(weeklyPayRates.id));
  for (const row of rows) {
    const list = result.get(row.employeeId) ?? [];
    list.push({ id: row.id, employeeId: row.employeeId, effectiveFrom: row.effectiveFrom, dailyRate: row.dailyRate, cancelled: row.cancelledAt != null });
    result.set(row.employeeId, list);
  }
  return result;
}

export type WeeklySetupRow = {
  id: number; name: string; code: string; branchName: string; positionName: string;
  /** Per pilihan periode: gaji total & tarif yang berlaku pada tanggal itu (null = belum diisi). */
  byPeriod: Record<IsoDate, { total: number | null; rate: number | null; multiComponent: boolean }>;
};

/**
 * Isian Gaji & Uang Mingguan (gaji 2 jenis tahap 1): gaji total + tarif harian semua orang bergaji bulanan di satu layar.
 * Driver dan kenek (jabatan berslip mingguan) tidak ikut karena `loadPayrollPeople` hanya memuat yang bergaji bulanan.
 */
export async function weeklySetupScreen(actor: Actor | null) {
  const today = todayWib();
  const [people, divisor] = await Promise.all([loadPayrollPeople(today), dailyDivisor(today)]);
  const visible = people.filter((p) => canSeeSalary(actor, p));
  const ids = visible.map((p) => p.id);
  const [packages, rates] = await Promise.all([loadPackages(ids), loadWeeklyRates(ids)]);
  const choices = effectiveChoices(today);
  const rows: WeeklySetupRow[] = visible.map((person) => ({
    id: person.id, name: person.name, code: person.code, branchName: person.branchName, positionName: person.positionName,
    byPeriod: Object.fromEntries(choices.map((from) => {
      const pkg = packageOn(packages.get(person.id) ?? [], from);
      const rate = rateOn(rates.get(person.id) ?? [], from);
      return [from, { total: pkg ? monthlyTotal(pkg.lines) : null, rate: rate ? rate.dailyRate : null, multiComponent: (pkg?.lines.length ?? 0) > 1 }];
    })),
  })).sort((a, b) => a.branchName.localeCompare(b.branchName, 'id') || a.name.localeCompare(b.name, 'id'));
  const editable = visible.filter((p) => !p.ownerOnly || actor?.fullAccess);
  const blocked = await Promise.all(editable.map(async (p) => [p.id, await directChangeProblem(actor, p)] as const));
  return {
    rows, divisor,
    canEditIds: blocked.filter(([, problem]) => !problem).map(([id]) => id),
    choices: choices.map((from, index) => ({ from, label: `${longDate(from)} (${periodName(from)}${index === 0 ? ', periode berjalan' : ''})` })),
  };
}

export type WeeklySetupInput = {
  effectiveFrom: unknown; reason: unknown;
  rows: { employeeId: number; total: number | null; dailyRate: number | null }[];
};

const lockPerson = (tx: Tx, employeeId: number) => tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`salary:${employeeId}`}))`);

/**
 * Simpan isian yang berubah sekaligus (semua atau tidak sama sekali). `total`/`dailyRate` null = tidak diubah.
 * Gaji total memakai aturan Ubah Gaji yang sama (tanggal 26, penurunan hanya periode depan, hanya Pemilik/GM).
 */
export async function saveWeeklySetup(actor: Actor | null, input: WeeklySetupInput, announce: ChangeAnnounce)
  : Promise<ServiceResult<{ message: string }>> {
  if (!actor?.fullAccess) return fail(403, 'Hanya Pemilik atau GM yang bisa mengisi gaji dan tarif harian.');
  if (!isPeriodStart(input.effectiveFrom)) return fail(400, 'Pilih mulai berlaku (tanggal 26 awal periode).');
  const effectiveFrom = input.effectiveFrom;
  const today = todayWib();
  const choices = effectiveChoices(today);
  if (!choices.includes(effectiveFrom)) return fail(400, 'Pilih periode berjalan atau sampai 3 periode ke depan.');
  const reason = await checkReason(input.reason);
  if (!reason.ok) return fail(400, reason.error);
  const changes = input.rows.filter((r) => r.total != null || r.dailyRate != null);
  if (!changes.length) return fail(400, 'Belum ada angka yang diubah.');
  const people = await loadPayrollPeople(today);
  const divisor = await dailyDivisor(effectiveFrom);
  const types = await loadTypes();
  const firstActive = types.find((t) => t.active)?.id ?? null;
  for (const row of changes) {
    const person = people.find((p) => p.id === row.employeeId);
    if (!person || !canSeeSalary(actor, person)) return fail(404, 'Ada orang yang tidak ditemukan di daftar gaji bulanan.');
    const blocked = await directChangeProblem(actor, person);
    if (blocked) return fail(403, `${person.name}: ${blocked}`);
  }

  try {
    return await db.transaction(async (tx) => {
    let lastId = 0;
    const done: string[] = [];
    for (const row of changes) {
      const person = people.find((p) => p.id === row.employeeId)!;
      await lockPerson(tx, person.id);
      const pkgs = (await loadPackages([person.id], tx)).get(person.id) ?? [];
      const current = packageOn(pkgs, effectiveFrom);
      let total = current ? monthlyTotal(current.lines) : null;
      const parts: string[] = [];

      if (row.total != null && row.total !== total) {
        const problem = totalProblem(row.total);
        if (problem) abort(400, `${person.name}: ${problem}`);
        const lines = linesFromTotal(current ? cleanLines(current.lines) : null, row.total, firstActive);
        if (!lines) abort(409, `${person.name}: gajinya terdiri dari beberapa komponen. Ubah lewat Gaji › ${person.name} › Ubah Gaji.`);
        const before = current ? cleanLines(current.lines) : null;
        const dateProblem = effectiveDateProblem(effectiveFrom, today, classifyChange(before, lines));
        if (dateProblem) abort(400, `${person.name}: ${dateProblem}`);
        const id = await writePackage(tx, { employeeId: person.id, effectiveFrom, lines, origin: 'DIRECT', reason: reason.reason, actorAccountId: actor.accountId });
        const account = await accountOf(person.id);
        if (account) await notify(tx, [account], { kind: 'salary.changed', title: `Gaji Anda berubah mulai ${longDate(effectiveFrom)}.`, entity: 'salary_change', entityId: id }, actor.accountId);
        total = row.total;
        lastId = lastId || id;
        parts.push(`gaji ${rupiah(row.total)}`);
      }

      const rates = (await loadWeeklyRates([person.id], tx)).get(person.id) ?? [];
      const currentRate = rateOn(rates, effectiveFrom)?.dailyRate ?? null;
      const newRate = row.dailyRate ?? currentRate;
      // Gaji total turun bisa membuat tarif lama melampaui gaji harian: periksa juga bila hanya gaji yang diubah.
      if (newRate != null) {
        const problem = weeklyRateProblem(newRate, total, divisor);
        if (problem) abort(400, `${person.name}: ${problem}`);
      }
      if (row.dailyRate != null && row.dailyRate !== currentRate) {
        const replaced = await tx.update(weeklyPayRates).set({
          cancelledAt: new Date(), cancelledByAccountId: actor.accountId, cancelReason: 'Diganti isian baru di tanggal yang sama.',
        }).where(and(eq(weeklyPayRates.employeeId, person.id), eq(weeklyPayRates.effectiveFrom, effectiveFrom), isNull(weeklyPayRates.cancelledAt)))
          .returning({ id: weeklyPayRates.id });
        const [inserted] = await tx.insert(weeklyPayRates).values({
          employeeId: person.id, effectiveFrom, dailyRate: row.dailyRate, reason: reason.reason, createdByAccountId: actor.accountId,
        }).returning({ id: weeklyPayRates.id });
        await recordAudit(tx, {
          actorAccountId: actor.accountId, entity: 'weekly_pay_rate', entityId: inserted.id, action: 'salary.weekly_rate',
          before: { dailyRate: currentRate, replaced: replaced.map((r) => r.id) },
          after: { employeeId: person.id, effectiveFrom, dailyRate: row.dailyRate, maxDailyRate: total ? maxDailyRate(total, divisor) : null },
          reason: reason.reason,
        });
        lastId = lastId || inserted.id;
        parts.push(row.dailyRate === 0 ? 'tanpa uang mingguan' : `tarif harian ${rupiah(row.dailyRate)}`);
      }
      if (parts.length) done.push(`${person.name} (${parts.join(', ')})`);
    }
    if (!done.length) abort(400, 'Angka yang diisi sama dengan yang sudah berlaku; tidak ada yang berubah.');
    const when = longDate(effectiveFrom);
    await announce(tx, actor.accountId, {
      what: `mengisi gaji & tarif harian mulai ${when}: ${done.join('; ')}`, link: '/payroll/weekly-rates', entity: 'weekly_pay_rate', entityId: lastId,
    });
    return { ok: true as const, data: { message: `Tersimpan mulai ${when}: ${done.join('; ')}.` } };
    });
  } catch (error) {
    if (error instanceof Abort) return error.result;
    throw error;
  }
}
