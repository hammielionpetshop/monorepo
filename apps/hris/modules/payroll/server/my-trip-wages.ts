import { and, asc, eq, gte, inArray, lte, ne } from 'drizzle-orm';
import { payslips, tripWageValues } from '@petshop/hris-db/schema/payroll';
import { db } from '@/lib/db';
import type { Actor } from '@/modules/access';
import { todayWib } from '@/modules/employees';
import { fleetLabels, ritaseRows, tripNumbers, wageWeekOf } from '@/modules/logistics';
import { valueNote, type ZeroReason } from '../rules/trip-wages';
import { weekKey } from '../rules/wage-week';
import type { IsoDate } from '../rules/salary';

// Upah ritase milik sendiri untuk Trip Saya (Perbaikan Logistik Tahap 6, P8): Rupiah per trip dan total minggu upah berjalan.
// Angkanya dari Buku Upah (`trip_wage_values`) yang sama dengan slip mingguan; tidak menghitung sendiri.

const KIND_LABELS = { RITASE: 'Ritase', SHOPPING: 'Upah belanja' } as const;
const ROLE_LABELS = { DRIVER: 'Driver', ASSISTANT: 'Kenek' } as const;

const dayName = (date: IsoDate) => new Intl.DateTimeFormat('id-ID', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
const shortDate = (date: IsoDate) => new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));

export type MyTripWageLine = {
  key: string; tripId: number | null; tripNumber: string | null; date: IsoDate; dateLabel: string; label: string;
  /** null = sedang dihitung (trip baru selesai, Buku Upah belum menilai). */
  amount: number | null; unrated: boolean; note: string | null;
};

export async function myTripWages(actor: Actor | null, today: IsoDate = todayWib()) {
  if (!actor) return null;
  const week = await wageWeekOf(today);
  const [values, rows] = await Promise.all([
    db.select().from(tripWageValues).where(and(
      eq(tripWageValues.employeeId, actor.personId), ne(tripWageValues.status, 'CANCELLED'),
      gte(tripWageValues.wageDate, week.start), lte(tripWageValues.wageDate, week.end),
    )).orderBy(asc(tripWageValues.wageDate), asc(tripWageValues.id)),
    ritaseRows({ from: week.start, to: week.end }),
  ]);
  const mine = rows.filter((r) => r.employeeId === actor.personId && !r.cancelled);
  const valueOf = new Map(values.map((v) => [v.wageId, v]));
  const [labels, numbers, [slip]] = await Promise.all([
    fleetLabels(),
    tripNumbers([...new Set(mine.map((r) => r.tripId).filter((id): id is number => id != null))]),
    db.select({ id: payslips.id }).from(payslips).where(and(
      eq(payslips.employeeId, actor.personId), eq(payslips.periodStart, week.start), inArray(payslips.kind, ['WEEKLY', 'WEEKLY_EXTRA']),
    )).limit(1),
  ]);
  const lines: MyTripWageLine[] = mine.map((r) => {
    const v = valueOf.get(r.id);
    const route = labels.routes.get(r.routeId)?.name ?? 'rute';
    return {
      key: `w${r.id}`, tripId: r.tripId, tripNumber: r.tripId ? numbers.get(r.tripId) ?? null : null,
      date: r.tripDate, dateLabel: `${dayName(r.tripDate)} ${shortDate(r.tripDate)}`,
      label: `${KIND_LABELS[r.kind]} ${ROLE_LABELS[r.role]} · ${route}${r.manual ? ' · dicatat kantor' : ''}`,
      amount: v ? v.amount : null, unrated: v?.status === 'UNRATED',
      note: v ? valueNote({ status: v.status as 'ACTIVE' | 'UNRATED', zeroReason: v.zeroReason as ZeroReason | null }) : null,
    };
  });
  const byTrip: Record<number, MyTripWageLine[]> = {};
  for (const line of lines) if (line.tripId != null) (byTrip[line.tripId] ??= []).push(line);
  return {
    start: week.start, end: week.end,
    label: `${dayName(week.start)} ${shortDate(week.start)} – ${dayName(week.end)} ${shortDate(week.end)}`,
    ritase: mine.filter((r) => r.kind === 'RITASE').length, shopping: mine.filter((r) => r.kind === 'SHOPPING').length,
    total: lines.reduce((s, l) => s + (l.amount ?? 0), 0),
    unrated: lines.filter((l) => l.unrated).length, counting: lines.filter((l) => l.amount == null).length,
    lines, byTrip,
    slipHref: slip ? `/earnings?periode=${weekKey(week.start)}` : null,
  };
}

export type MyTripWages = NonNullable<Awaited<ReturnType<typeof myTripWages>>>;
