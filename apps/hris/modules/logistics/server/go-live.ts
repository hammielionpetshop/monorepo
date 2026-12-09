import { eq, sql, type SQL } from 'drizzle-orm';
import { config } from '@petshop/logistics';
import { db } from '@/lib/db';
import type { Actor, ServiceResult } from '@/modules/access';
import { fail, peopleNames, type Executor } from './data';

// Tanggal mulai pakai Surat Jalan (spec LT1 §12.4, owner 2026-12-09). Kosong = antrean seperti sebelumnya.

export type GoLiveConfig = { goLiveOn: string | null; paidLateDays: number; byName: string | null; at: string | null };

export async function goLiveConfig(executor: Executor = db): Promise<GoLiveConfig> {
  const [row] = await executor.select({
    goLiveOn: config.goLiveOn, paidLateDays: config.paidLateDays, by: config.goLiveByAccountId, at: config.goLiveAt,
  }).from(config).where(eq(config.id, 1)).limit(1);
  if (!row) return { goLiveOn: null, paidLateDays: 3, byName: null, at: null };
  const byName = row.by ? (await peopleNames().catch(() => new Map<number, string>())).get(row.by) ?? null : null;
  return { goLiveOn: row.goLiveOn, paidLateDays: row.paidLateDays, byName, at: row.at ? row.at.toISOString() : null };
}

/**
 * Nota/PO sebelum tanggal mulai pakai yang belum dicek admin (butuh alias `dn` = logistics.delivery_notes).
 * Tanggal kosong = selalu false, jadi semua antrean tetap seperti sebelumnya.
 */
export function preLiveSql(goLiveOn: string | null, dateColumn: SQL): SQL {
  if (!goLiveOn) return sql`false`;
  return sql`(${dateColumn} < ${goLiveOn}::date and dn.cutover_checked_at is null)`;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Atur / kosongkan tanggal mulai pakai (Pemilik/GM). Mengosongkan = jalan keluar: antrean kembali seperti sebelumnya;
 * nota yang sudah dicek tetap pada pilihannya.
 */
export async function setGoLive(actor: Actor | null, goLiveOn: string | null, paidLateDays: number): Promise<ServiceResult> {
  if (!actor || !actor.fullAccess) return fail(403, 'Hanya Pemilik atau GM yang bisa mengatur tanggal mulai pakai Logistik.');
  if (goLiveOn !== null && (!ISO_DATE.test(goLiveOn) || Number.isNaN(Date.parse(`${goLiveOn}T00:00:00Z`)))) return fail(400, 'Tanggal mulai pakai tidak valid.');
  if (!Number.isInteger(paidLateDays) || paidLateDays < 1 || paidLateDays > 30) return fail(400, 'Batas "Lunas, belum dikirim?" 1 sampai 30 hari.');
  const now = new Date();
  await db.insert(config).values({ id: 1, goLiveOn, paidLateDays, goLiveByAccountId: actor.accountId, goLiveAt: now })
    .onConflictDoUpdate({ target: config.id, set: { goLiveOn, paidLateDays, goLiveByAccountId: actor.accountId, goLiveAt: now } });
  return { ok: true, data: undefined };
}
