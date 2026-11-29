import { asc, inArray, sql } from 'drizzle-orm';
import { taskPics, taskTargetPeople, taskTargets, taskTitleVersions, taskVersions, tasks } from '@petshop/hris-db/schema/tasks';
import { db } from '@/lib/db';
import { can, type Actor, type ActionName } from '@/modules/access';
import { versionOn, type IsoDate, type PhotoNeed, type TaskKind, type TaskMode } from '../rules/tasks';

export type Fail = { ok: false; status: 400 | 403 | 404 | 409; error: string };
export const fail = (status: Fail['status'], error: string): Fail => ({ ok: false, status, error });

/** Nama orang di balik akun pusat. */
export async function accountNames(ids: (number | null)[]): Promise<Map<number, string>> {
  const unique = [...new Set(ids.filter((id): id is number => id != null))];
  if (!unique.length) return new Map();
  const rows = await db.execute<{ account_id: number; name: string }>(sql`
    select l.account_id, e.name from auth.account_links l join hris.employees e on e.id = l.local_user_id
    where l.app_code = 'hris' and l.account_id in (${sql.join(unique.map((id) => sql`${id}`), sql`, `)})`);
  return new Map(rows.map((row) => [Number(row.account_id), row.name]));
}

/** Akun HRIS milik karyawan-karyawan ini (penerima pemberitahuan). */
export async function accountsOfEmployees(employeeIds: number[]): Promise<Map<number, number>> {
  const unique = [...new Set(employeeIds)];
  if (!unique.length) return new Map();
  const rows = await db.execute<{ account_id: number; local_user_id: number }>(sql`
    select account_id, local_user_id from auth.account_links
    where app_code = 'hris' and local_user_id in (${sql.join(unique.map((id) => sql`${id}`), sql`, `)})`);
  return new Map(rows.map((row) => [Number(row.local_user_id), Number(row.account_id)]));
}

export async function employeeNames(ids: number[]): Promise<Map<number, string>> {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map();
  const rows = await db.execute<{ id: number; name: string }>(
    sql`select id, name from hris.employees where id in (${sql.join(unique.map((id) => sql`${id}`), sql`, `)})`,
  );
  return new Map(rows.map((row) => [Number(row.id), row.name]));
}

export type TaskVersionInfo = { version: number; effectiveFrom: IsoDate; titleVersionId: number; titleId: number; name: string; howTo: string | null; photoNeed: PhotoNeed };

export type LoadedTask = {
  id: number; kind: TaskKind | 'ONCE'; mode: TaskMode; inReport: boolean; startsOn: IsoDate; stoppedFrom: IsoDate | null; stopReason: string | null;
  dueDate: IsoDate | null;
  createdByAccountId: number; createdAt: Date;
  versions: TaskVersionInfo[];
  targets: { branchId: number; positionId: number }[];
  /** Sasaran orang tertentu (tugas sekali jalan). */
  people: { employeeId: number; branchId: number }[];
  pics: { id: number; branchId: number; employeeId: number; effectiveFrom: IsoDate }[];
};

/** Tugas beserta versi, sasaran, dan PIC-nya. Tanpa `ids` = semua tugas. */
export async function loadTasks(ids?: number[]): Promise<LoadedTask[]> {
  if (ids && !ids.length) return [];
  const taskRows = ids
    ? await db.select().from(tasks).where(inArray(tasks.id, ids)).orderBy(asc(tasks.id))
    : await db.select().from(tasks).orderBy(asc(tasks.id));
  const taskIds = taskRows.map((task) => task.id);
  if (!taskIds.length) return [];
  const [versions, targets, pics, people] = await Promise.all([
    db.select({
      taskId: taskVersions.taskId, version: taskVersions.version, effectiveFrom: taskVersions.effectiveFrom, photoNeed: taskVersions.photoNeed,
      titleVersionId: taskVersions.titleVersionId, titleId: taskTitleVersions.titleId, name: taskTitleVersions.name, howTo: taskTitleVersions.howTo,
    }).from(taskVersions).innerJoin(taskTitleVersions, sql`${taskTitleVersions.id} = ${taskVersions.titleVersionId}`)
      .where(inArray(taskVersions.taskId, taskIds)).orderBy(asc(taskVersions.version)),
    db.select().from(taskTargets).where(inArray(taskTargets.taskId, taskIds)),
    db.select().from(taskPics).where(inArray(taskPics.taskId, taskIds)).orderBy(asc(taskPics.id)),
    db.select().from(taskTargetPeople).where(inArray(taskTargetPeople.taskId, taskIds)).orderBy(asc(taskTargetPeople.id)),
  ]);
  return taskRows.map((task) => ({
    id: task.id, kind: task.kind as LoadedTask['kind'], dueDate: task.dueDate, mode: task.mode as TaskMode, inReport: task.inReport, startsOn: task.startsOn,
    stoppedFrom: task.stoppedFrom, stopReason: task.stopReason, createdByAccountId: task.createdByAccountId, createdAt: task.createdAt,
    versions: versions.filter((v) => v.taskId === task.id).map((v) => ({
      version: v.version, effectiveFrom: v.effectiveFrom, titleVersionId: v.titleVersionId, titleId: v.titleId, name: v.name, howTo: v.howTo,
      photoNeed: v.photoNeed as PhotoNeed,
    })),
    targets: targets.filter((t) => t.taskId === task.id).map((t) => ({ branchId: t.branchId, positionId: t.positionId })),
    people: people.filter((p) => p.taskId === task.id).map((p) => ({ employeeId: p.employeeId, branchId: p.branchId })),
    pics: pics.filter((p) => p.taskId === task.id).map((p) => ({ id: p.id, branchId: p.branchId, employeeId: p.employeeId, effectiveFrom: p.effectiveFrom })),
  }));
}

/** Versi yang berlaku pada tanggal itu; sebelum mulai = versi pertama (untuk judul di daftar). */
export function currentVersion(task: LoadedTask, on: IsoDate): TaskVersionInfo {
  return versionOn(task.versions, on) ?? task.versions[0];
}

/** Pelaku punya hak ini untuk sedikitnya satu cabang sasaran tugas (lingkup tim). */
export function coversAnyTarget(actor: Actor | null, action: ActionName, task: Pick<LoadedTask, 'targets' | 'people'>): boolean {
  return targetBranches(task).some((branchId) => can(actor, action, { branchId }));
}

/** Cabang sasaran: jabatan per cabang, atau cabang orang-orang sasaran (tugas sekali jalan). */
export function targetBranches(task: Pick<LoadedTask, 'targets' | 'people'>): number[] {
  return [...new Set([...task.targets.map((t) => t.branchId), ...task.people.map((p) => p.branchId)])];
}

/** Pelaku punya hak ini untuk SEMUA cabang sasaran (mengubah tugas lintas cabang hanya oleh yang mencakup semuanya). */
export function coversAllTargets(actor: Actor | null, action: ActionName, task: Pick<LoadedTask, 'targets' | 'people'>): boolean {
  const branches = targetBranches(task);
  return branches.length > 0 && branches.every((branchId) => can(actor, action, { branchId }));
}

/** Penempatan aktif semua orang pada satu tanggal. */
export async function placementsOn(on: IsoDate): Promise<{ employeeId: number; name: string; branchId: number; positionId: number }[]> {
  const rows = await db.execute<{ employee_id: number; employee_name: string; branch_id: number; position_id: number }>(sql`
    select employee_id, employee_name, branch_id, position_id from hris.placements_on(${on}::date) where active order by employee_name`);
  return rows.map((row) => ({ employeeId: Number(row.employee_id), name: row.employee_name, branchId: Number(row.branch_id), positionId: Number(row.position_id) }));
}

/** Akun HRIS Pemilik/GM (jabatan akses penuh) untuk kabar kegagalan mesin Kinerja (spec F4-1 §7). */
export async function ownerAccountIds(): Promise<number[]> {
  const rows = await db.execute<{ account_id: number }>(sql`
    select distinct l.account_id from hris.current_placements cp
    join hris.positions p on p.id = cp.position_id and p.full_access
    join auth.account_links l on l.app_code = 'hris' and l.local_user_id = cp.employee_id
    where cp.active`);
  return rows.map((row) => Number(row.account_id));
}
