import { and, eq, like, or, sql } from 'drizzle-orm';
import { payslipLines, payslips } from '@petshop/hris-db/schema/payroll';
import { db } from '@/lib/db';
import { getOrgLookup, hasAction, type Actor, type ChangeAnnounce } from '@/modules/access';
import { placementOn, todayWib } from '@/modules/employees';
import { loadRows, resolveSetting, setSettingsBatch, settingOn, upcomingRows, type AnnounceChoice } from '@/modules/settings';
import type { DeductionInput, SlipLineDetails } from '../rules/payslip';
import { addPeriods, longDate, periodEndOf, rupiah, type IsoDate } from '../rules/salary';
import { SO_BASELINE_PERIODS, SO_MODE_LABELS, isSoBaseline, lateProducts, settleSo, signedValue, type SoLossMode, type SoRow, type SoSettlement } from '../rules/so-variance';
import { periodChoices } from './attendance-pay';
import { loadTimelines, lossHolders, periodOf, type Timeline } from './deduction-data';
import { officePercentOn } from './losses';

// SO-4 Selisih SO Bulanan ke slip gaji (spec Penjaga Produk §10; keputusan owner U1–U7 2026-12-03).
// Barang masuk periode menurut tanggal DISETUJUI (WIB); penjaga = penjaga barang itu saat disetujui (U1).
// Hanya membaca: view kasir `hris.pos_so_monthly_items`, penjagaan, periode hitung, pengaturan. Tidak menulis apa pun.

type ItemRow = {
  item_id: number; branch_id: number; product_id: number; sku: string | null; product_name: string; uom_name: string | null;
  variance_qty: number; cost_value: string | number; decided_on: string; guard_id: number | null; guard_name: string | null;
};

/** Awal hari `date` pukul 00.00 WIB sebagai ekspresi SQL timestamptz. */
const wibStart = (date: IsoDate) => sql`(${date}::date::timestamp at time zone 'Asia/Jakarta')`;

async function kasirBranches(): Promise<{ id: number; name: string }[]> {
  const rows = await db.execute<{ id: number; name: string }>(sql`
    select id, name from hris.branches where kasir_branch_id is not null order by name`);
  return rows.map((r) => ({ id: Number(r.id), name: r.name }));
}

/**
 * Barang SO Bulanan yang disetujui di periode q (tanggal WIB), dengan penjaganya saat disetujui. Barang SO Dasar
 * (`SO_BASELINE_PERIODS`) tidak pernah ikut, kapan pun disetujuinya.
 */
async function approvedRows(q: IsoDate, branchId: number | null = null): Promise<ItemRow[]> {
  const rows = await db.execute<ItemRow>(sql`
    select i.item_id, b.id as branch_id, i.product_id, i.sku, i.product_name, i.uom_name, i.variance_qty, i.cost_value,
      to_char(i.decided_at at time zone 'Asia/Jakarta', 'YYYY-MM-DD') as decided_on, g.employee_id as guard_id, e.name as guard_name
    from hris.pos_so_monthly_items i
    join hris.branches b on b.kasir_branch_id = i.kasir_branch_id
    left join lateral (
      select pg.employee_id from hris.product_guards pg
      where pg.branch_id = b.id and pg.pos_product_id = i.product_id and pg.started_at <= i.decided_at
        and (pg.ended_at is null or pg.ended_at > i.decided_at)
      order by pg.started_at desc, pg.id desc limit 1
    ) g on true
    left join hris.employees e on e.id = g.employee_id
    where i.item_status = 'APPROVED' and i.variance_qty <> 0 and i.decided_at is not null
      and i.so_period_start::text not in (${sql.join(SO_BASELINE_PERIODS.map((p) => sql`${p}`), sql`, `)})
      and i.decided_at >= ${wibStart(q)} and i.decided_at < ${wibStart(addPeriods(q, 1))}
      ${branchId != null ? sql`and b.id = ${branchId}` : sql``}
    order by i.product_name, i.item_id`);
  return [...rows];
}

type Context = { timelines: Timeline[]; ownerPositions: Set<number> };

async function context(): Promise<Context> {
  const [timelines, org] = await Promise.all([loadTimelines(), getOrgLookup()]);
  return { timelines, ownerPositions: new Set(org.positions.filter((p) => p.fullAccess).map((p) => p.id)) };
}

function toSoRow(r: ItemRow, ctx: Context): SoRow {
  const guardId = r.guard_id == null ? null : Number(r.guard_id);
  const placement = guardId == null ? null : placementOn(ctx.timelines.find((t) => t.employeeId === guardId)?.placements ?? [], r.decided_on);
  return {
    itemId: Number(r.item_id), productName: r.product_name, sku: r.sku, uomName: r.uom_name, varianceQty: Number(r.variance_qty),
    costValue: Math.abs(Number(r.cost_value)), decidedOn: r.decided_on, guardId, guardName: r.guard_name,
    guardTraining: placement?.workStatus === 'TRAINING', guardOwner: placement ? ctx.ownerPositions.has(placement.positionId) : false,
  };
}

export type SoBranchResult = {
  branchId: number; branchName: string; periodStart: IsoDate; mode: SoLossMode; modeLabel: string;
  /** Null = persen kantor cabang ini belum diisi: belum ada potongan sampai diisi di Tanggungan Kehilangan. */
  officePercent: number | null;
  rowCount: number;
  settlement: SoSettlement | null;
};

/** Hitungan selisih SO satu cabang satu periode (dihitung saat dibaca). */
export async function soBranchResult(branchId: number, branchName: string, q: IsoDate, ctx?: Context, rows?: ItemRow[]): Promise<SoBranchResult> {
  const c = ctx ?? await context();
  const items = (rows ?? await approvedRows(q, branchId)).filter((r) => Number(r.branch_id) === branchId).map((r) => toSoRow(r, c));
  const mode = (String(await settingOn<string>('payroll.so_loss_mode', q, { branchId })) === 'SHARED' ? 'SHARED' : 'PER_GUARD') as SoLossMode;
  const officePercent = await officePercentOn(branchId, q);
  const base = { branchId, branchName, periodStart: q, mode, modeLabel: SO_MODE_LABELS[mode], officePercent, rowCount: items.length };
  if (officePercent == null || !items.length) return { ...base, settlement: null };
  const period = periodOf(q);
  let holders = mode === 'SHARED' ? await lossHolders(branchId, q, c.timelines) : [];
  // Training tidak menanggung (K10): dibaca pada hari terakhir periode atau hari ini bila periode belum selesai.
  const on = period.end < todayWib() ? period.end : todayWib();
  holders = holders.filter((h) => placementOn(c.timelines.find((t) => t.employeeId === h.employeeId)?.placements ?? [], on)?.workStatus !== 'TRAINING');
  return { ...base, settlement: settleSo({ mode, officePercent, rows: items, periodDays: period.days, holders }) };
}

/** Orang yang terlambat SO Bulanan cabang itu periode q (U5). Kosong bila periodenya belum selesai atau SO tidak dibuka. */
async function lateOf(branchId: number, q: IsoDate, today: IsoDate): Promise<Map<number, number>> {
  const out = new Map<number, number>();
  if (periodEndOf(q) >= today) return out;
  const [period] = await db.execute<{ id: number; kasir_branch_id: number }>(sql`
    select p.id, b.kasir_branch_id from hris.stock_count_periods p join hris.branches b on b.id = p.branch_id
    where p.branch_id = ${branchId} and p.period_start = ${q}`);
  if (!period) return out;
  const end = wibStart(addPeriods(q, 1));
  const [guards, counted, recounts] = await Promise.all([
    db.execute<{ employee_id: number; pos_product_id: number }>(sql`
      select employee_id, pos_product_id from hris.product_guards
      where branch_id = ${branchId} and started_at < ${end} and (ended_at is null or ended_at >= ${end})`),
    db.execute<{ pos_product_id: number }>(sql`
      select pos_product_id from hris.stock_counts where period_id = ${period.id} and status = 'SENT' and sent_at < ${end}`),
    db.execute<{ product_id: number }>(sql`
      select product_id from hris.pos_so_monthly_items
      where kasir_branch_id = ${period.kasir_branch_id} and so_period_start = ${q} and recount_requested_at is not null
        and recount_requested_at < ${end} and (recounted_at is null or recounted_at >= ${end})`),
  ]);
  const countedInTime = new Set(counted.map((r) => Number(r.pos_product_id)));
  const openRecounts = new Set(recounts.map((r) => Number(r.product_id)));
  const byPerson = new Map<number, number[]>();
  for (const g of guards) byPerson.set(Number(g.employee_id), [...(byPerson.get(Number(g.employee_id)) ?? []), Number(g.pos_product_id)]);
  for (const [employeeId, guarded] of byPerson) {
    const late = lateProducts({ guarded, countedInTime, openRecounts });
    if (late.length) out.set(employeeId, late.length);
  }
  return out;
}

async function lateFineOf(branchId: number, q: IsoDate): Promise<number> {
  // SO Dasar: tanpa denda terlambat (keputusan owner 2026-12-07, "tanpa potongan").
  if (isSoBaseline(q)) return 0;
  return Math.max(0, Number(await settingOn<number>('payroll.so_late_fine', q, { branchId })) || 0);
}

/** Jumlah yang sudah terpotong di slip tertutup untuk kunci ini (termasuk susulan `kunci@periode`). */
async function alreadyTaken(employeeId: number, key: string): Promise<number> {
  const [row] = await db.select({ total: sql<number>`coalesce(sum(${payslipLines.amount}), 0)::int` }).from(payslipLines)
    .innerJoin(payslips, eq(payslips.id, payslipLines.payslipId))
    .where(and(eq(payslipLines.employeeId, employeeId), or(eq(payslipLines.sourceKey, key), like(payslipLines.sourceKey, `${key}@%`)),
      eq(payslipLines.status, 'ACTIVE'), eq(payslips.status, 'CLOSED'), sql`${payslipLines.version} = ${payslips.version}`));
  return Number(row?.total ?? 0);
}

const itemsOf = (rows: readonly SoRow[]): NonNullable<SlipLineDetails['items']> =>
  rows.map((r) => ({ name: r.productName, qty: r.varianceQty, unit: r.uomName, value: signedValue(r) }));

/**
 * Baris slip SO-4 satu orang: kelompok (b) selisih SO per cabang per periode sumber, kelompok (a) denda terlambat.
 * Periode sumber yang slipnya sudah ditutup hanya menambah sisa yang belum terpotong (`kunci@periode`, seperti minus kas POS).
 */
export async function soSlipItems(employeeId: number, periods: readonly IsoDate[], periodStart: IsoDate, now: Date = new Date()): Promise<DeductionInput[]> {
  const out: DeductionInput[] = [];
  const today = todayWib(now);
  const branches = await kasirBranches();
  let ctx: Context | null = null;
  for (const q of periods) {
    const origin = q === periodStart ? null : q;
    const rows = await approvedRows(q);
    for (const branch of branches) {
      const own = rows.filter((r) => Number(r.branch_id) === branch.id);
      if (own.length) {
        ctx ??= await context();
        const result = await soBranchResult(branch.id, branch.name, q, ctx, own);
        const share = result.settlement?.people.find((p) => p.employeeId === employeeId);
        if (share && share.amount > 0) {
          const key = `so:${q}:${branch.id}`;
          const done = await alreadyTaken(employeeId, key);
          const amount = share.amount - done;
          if (amount > 0) {
            const shared = result.mode === 'SHARED';
            out.push({
              group: 'b', sourceKey: done ? `${key}@${periodStart}` : key, lineKind: 'SO_VARIANCE',
              label: `Selisih SO Bulanan ${branch.name}${shared ? ' (dibagi rata)' : ''}`, date: periodEndOf(q), amount, originPeriod: origin,
              details: {
                text: `${shared ? 'Selisih cabang' : 'Barang jagaan Anda'}: lebih ${rupiah(share.plus)} − kurang ${rupiah(share.minus)} = ${rupiah(share.net)}`
                  + ` (harga modal); kantor menanggung ${result.officePercent}%.${done ? ` Sudah terpotong ${rupiah(done)} sebelumnya.` : ''}`,
                link: `/deductions/so-variance?periode=${q}`,
                items: itemsOf(share.rows),
              },
            });
          }
        }
      }
      const fine = await lateFineOf(branch.id, q);
      if (fine > 0) {
        const late = (await lateOf(branch.id, q, today)).get(employeeId);
        if (late) {
          out.push({
            group: 'a', sourceKey: `solate:${q}:${branch.id}`, lineKind: 'SO_LATE_FINE', label: `Denda terlambat SO Bulanan ${branch.name}`,
            date: periodEndOf(q), amount: fine, originPeriod: origin,
            details: { text: `${late} barang jagaan belum selesai dihitung sampai ${longDate(periodEndOf(q))}.`, link: `/deductions/so-variance?periode=${q}` },
          });
        }
      }
    }
  }
  return out;
}

// ---- Layar kantor: Potongan › Selisih SO ----

export async function soVarianceScreen(actor: Actor | null, input: { period: string | null }, now: Date = new Date()) {
  if (!hasAction(actor, 'inventory_loss.view') && !hasAction(actor, 'deduction.approve')) return null;
  const today = todayWib(now);
  const periods = periodChoices(today);
  const period = periods.find((p) => p.start === input.period) ?? periods[0];
  const rows = await approvedRows(period.start);
  const ctx = await context();
  const branches = [];
  for (const branch of await kasirBranches()) {
    const result = await soBranchResult(branch.id, branch.name, period.start, ctx, rows.filter((r) => Number(r.branch_id) === branch.id));
    const late = await lateOf(branch.id, period.start, today);
    const fine = await lateFineOf(branch.id, period.start);
    const names = new Map(ctx.timelines.map((t) => [t.employeeId, t.name]));
    branches.push({
      branchId: branch.id, branchName: branch.name, mode: result.modeLabel, officePercent: result.officePercent, rowCount: result.rowCount,
      people: (result.settlement?.people ?? []).map((p) => ({
        employeeId: p.employeeId, name: p.name, plus: p.plus, minus: p.minus, net: p.net, amount: p.amount,
        items: itemsOf(p.rows),
      })),
      officeRows: (result.settlement?.officeRows ?? []).map((r) => ({
        name: r.productName, qty: r.varianceQty, unit: r.uomName, value: signedValue(r),
        why: r.guardId == null ? 'Belum ada penjaga' : r.guardTraining ? `Penjaga training (${r.guardName})` : `Pemilik/GM (${r.guardName})`,
      })),
      office: result.settlement?.office ?? null,
      lateFine: fine,
      late: [...late].map(([employeeId, count]) => ({ employeeId, name: names.get(employeeId) ?? `#${employeeId}`, count })),
    });
  }
  return { period, periods, periodEnded: period.end < today, baseline: isSoBaseline(period.start), branches };
}

// ---- Pengaturan (tab Selisih SO Bulanan di Tanggungan Kehilangan) ----

const SO_KEYS = ['payroll.so_loss_mode', 'payroll.so_late_fine', 'payroll.so_help_bonus', 'payroll.so_help_min_items'] as const;
const SO_KEY_LABELS: Record<(typeof SO_KEYS)[number], string> = {
  'payroll.so_loss_mode': 'Cara menanggung', 'payroll.so_late_fine': 'Denda terlambat', 'payroll.so_help_bonus': 'Bonus Hitung SO', 'payroll.so_help_min_items': 'Minimal barang per tugas',
};

/** Angka semua cabang yang berlaku hari ini dan yang terjadwal. */
export async function soSettingsOf(today: IsoDate) {
  const rows = await loadRows(db, [...SO_KEYS]);
  const own = (key: (typeof SO_KEYS)[number]) => rows.filter((r) => r.key === key && r.targetKind === 'ALL');
  const mode = String(resolveSetting(own('payroll.so_loss_mode'), today)?.value ?? 'PER_GUARD') === 'SHARED' ? 'SHARED' : 'PER_GUARD';
  const fine = Number(resolveSetting(own('payroll.so_late_fine'), today)?.value ?? 0);
  // Tugas Hitung Bantuan gudang (SO-5): bonus per tugas dan minimal barang.
  const helpBonus = Number(resolveSetting(own('payroll.so_help_bonus'), today)?.value ?? 0);
  const helpMin = Number(resolveSetting(own('payroll.so_help_min_items'), today)?.value ?? 20);
  const scheduled = SO_KEYS.flatMap((key) => upcomingRows(own(key), today, 'ALL', null).map((r) => ({
    id: r.id, label: SO_KEY_LABELS[key],
    value: key === 'payroll.so_loss_mode' ? SO_MODE_LABELS[(r.value === 'SHARED' ? 'SHARED' : 'PER_GUARD') as SoLossMode]
      : key === 'payroll.so_help_min_items' ? `${Number(r.value)} barang` : rupiah(Number(r.value)),
    effectiveFrom: r.effectiveFrom,
  })));
  return { mode: mode as SoLossMode, fine, helpBonus, helpMin, scheduled };
}

/** Simpan cara menanggung + denda terlambat + bonus/minimal Tugas Hitung Bantuan (semua cabang), berlaku tanggal 26; wajib diumumkan. */
export async function saveSoSettings(
  actor: Actor | null, input: { mode: unknown; fine: unknown; helpBonus: unknown; helpMin: unknown; effectiveFrom: unknown; reason: unknown }, announce: ChangeAnnounce, announcement?: AnnounceChoice,
) {
  const mode = input.mode === 'SHARED' ? 'SHARED' : input.mode === 'PER_GUARD' ? 'PER_GUARD' : null;
  if (!mode) return { ok: false as const, status: 400 as const, error: 'Pilih cara menanggung.' };
  return setSettingsBatch(actor, {
    values: { 'payroll.so_loss_mode': mode, 'payroll.so_late_fine': Number(input.fine), 'payroll.so_help_bonus': Number(input.helpBonus), 'payroll.so_help_min_items': Number(input.helpMin) },
    effectiveFrom: String(input.effectiveFrom ?? ''), reason: String(input.reason ?? ''),
  }, announce, announcement);
}
