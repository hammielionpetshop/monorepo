import { eq, sql } from 'drizzle-orm';
import { taskPhotoPurges } from '@petshop/hris-db/schema/tasks';
import { db } from '@/lib/db';
import { todayWib } from '@/modules/employees';
import { removeStoredBytes } from '@/modules/files';
import { notify } from '@/modules/notifications';
import { settingOn } from '@/modules/settings';
import { ownerAccountIds } from './common';

// Buang foto laporan tugas & rak (spec F4-3 §7, keputusan F4-1 §9 no.4): isi berkas dibuang sekian hari sesudah rapor
// pelapor untuk periode laporan itu ditetapkan; pelapor tanpa rapor: sesudah tanggal buka tutup slip periode itu.
// Baris laporan, sidik foto, dan tanda tetap.

const BATCH = 2000;

export async function runTaskPhotoPurge(now: Date = new Date()): Promise<Record<string, unknown>> {
  const today = todayWib(now);
  const [days, openDay] = await Promise.all([
    settingOn<number>('tasks.photo_retention_after_report_days', today),
    settingOn<number>('payroll.slip_close_open_day', today),
  ]);
  const keep = Number(days) || 60;
  const open = Number(openDay) || 29;
  const rows = await db.execute<{ file_id: string }>(sql`
    select p.file_id from (
      select tp.file_id, r.reporter_id, r.work_date from hris.task_report_photos tp join hris.task_reports r on r.id = tp.report_id
      union all
      select rp.file_id, r.reporter_id, r.work_date from hris.rack_report_photos rp join hris.rack_reports r on r.id = rp.report_id
    ) p
    left join lateral (
      select min(pr.finalized_at) as at from hris.performance_reports pr
      where pr.employee_id = p.reporter_id and pr.period_start = hris.period_start_of(p.work_date)
    ) f on true
    where not exists (select 1 from hris.task_photo_purges x where x.file_id = p.file_id)
      and coalesce(
        f.at,
        ((hris.period_start_of(p.work_date) + interval '1 month' + (${open} - 26) * interval '1 day')::timestamp at time zone 'Asia/Jakarta')
      ) <= ${now.toISOString()}::timestamptz - ${keep} * interval '1 day'
    limit ${BATCH}`);
  for (const { file_id: fileId } of rows) {
    await removeStoredBytes(fileId);
    await db.insert(taskPhotoPurges).values({ fileId }).onConflictDoNothing();
  }
  return { purged: rows.length, keepDays: keep };
}

/** Mesin harian 03.00 WIB; gagal diberitahukan ke Pemilik/GM (PRD Fase 4 §9). */
export async function runTaskPhotoPurgeGuarded(): Promise<Record<string, unknown>> {
  try {
    return await runTaskPhotoPurge();
  } catch (error) {
    const owners = await ownerAccountIds().catch(() => []);
    await db.transaction((tx) => notify(tx, owners, {
      kind: 'task.job_failed', title: 'Mesin buang foto tugas gagal jalan',
      body: `Foto laporan tugas/rak lewat masa simpan belum dibuang: ${error instanceof Error ? error.message : String(error)}`.slice(0, 900),
      link: '/tasks',
    }, null)).catch(() => undefined);
    throw error;
  }
}

/** Foto ini sudah dibuang karena masa simpan. */
export async function taskPhotoPurged(fileId: string): Promise<boolean> {
  const [row] = await db.select({ fileId: taskPhotoPurges.fileId }).from(taskPhotoPurges).where(eq(taskPhotoPurges.fileId, fileId));
  return !!row;
}
