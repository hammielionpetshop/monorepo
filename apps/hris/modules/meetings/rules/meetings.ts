// Aturan murni Catatan Rapat (spec F4-6 §2, KIN-45 s.d. 47, 85 s.d. 88). Tanpa DB; dites di meetings.test.ts.

export type IsoDate = string;

export const TITLE_MIN = 3;
export const TITLE_MAX = 120;
export const BODY_MAX = 10_000;
export const FILES_MAX = 5;
export const FOLLOWUPS_MAX = 20;
export const CHANGE_MIN = 5;
export const CHANGE_MAX = 200;
export const WITHDRAW_MIN = 5;
export const WITHDRAW_MAX = 300;

export type NoteStatus = 'DRAFT' | 'PUBLISHED' | 'WITHDRAWN' | 'DISCARDED';

export type NoteTarget =
  | { kind: 'ALL' }
  | { kind: 'OFFICE' }
  | { kind: 'GROUP'; branchIds: number[]; positionIds: number[] }
  | { kind: 'PEOPLE'; employeeIds: number[] };

/** Satu baris tugas tindak lanjut (KIN-28): tugas sekali jalan individu. */
export type FollowUp = {
  titleId: number; photoNeed: string; dueDate: IsoDate;
  targets: { branchId: number; positionId: number }[];
  people: number[];
};

export type NoteInput = { title: string; metOn: IsoDate; body: string; target: NoteTarget; fileIds: string[]; followUps: FollowUp[] };

export const CHANGE_PARTS = ['Judul', 'Tanggal', 'Isi', 'Lampiran', 'Sasaran', 'Tindak lanjut'] as const;
export type ChangePart = (typeof CHANGE_PARTS)[number];

const letters = (text: string) => [...text.trim()].length;
const unique = (ids: readonly number[]) => [...new Set(ids)].sort((a, b) => a - b);

/** Bentuk tetap sasaran: daftar unik terurut, supaya bisa dibandingkan. */
export function normalizeTarget(target: NoteTarget): NoteTarget {
  if (target.kind === 'GROUP') return { kind: 'GROUP', branchIds: unique(target.branchIds), positionIds: unique(target.positionIds) };
  if (target.kind === 'PEOPLE') return { kind: 'PEOPLE', employeeIds: unique(target.employeeIds) };
  return { kind: target.kind };
}

export function sameTarget(a: NoteTarget, b: NoteTarget): boolean {
  const x = normalizeTarget(a);
  const y = normalizeTarget(b);
  if (x.kind === 'GROUP' && y.kind === 'GROUP') return x.branchIds.join() === y.branchIds.join() && x.positionIds.join() === y.positionIds.join();
  if (x.kind === 'PEOPLE' && y.kind === 'PEOPLE') return x.employeeIds.join() === y.employeeIds.join();
  return x.kind === y.kind;
}

export function targetProblem(target: NoteTarget): string | null {
  if (target.kind === 'GROUP' && !target.branchIds.length && !target.positionIds.length) return 'Pilih minimal satu cabang atau jabatan.';
  if (target.kind === 'PEOPLE' && !target.employeeIds.length) return 'Pilih minimal satu orang.';
  return null;
}

type Person = { employeeId: number; branchId: number | null; positionId: number | null; manager: boolean };

/** Orang aktif yang termasuk sasaran (cabang dan jabatan dibaca sebagai irisan; daftar kosong di satu sisi = semua). */
export function resolveRecipients(target: NoteTarget, people: readonly Person[]): number[] {
  const hit = people.filter((p) => {
    if (target.kind === 'ALL') return true;
    if (target.kind === 'OFFICE') return p.manager;
    if (target.kind === 'PEOPLE') return target.employeeIds.includes(p.employeeId);
    return (!target.branchIds.length || (p.branchId != null && target.branchIds.includes(p.branchId)))
      && (!target.positionIds.length || (p.positionId != null && target.positionIds.includes(p.positionId)));
  });
  return unique(hit.map((p) => p.employeeId));
}

/** Pemeriksaan ringan untuk draf: boleh belum lengkap, tetapi tidak boleh melewati batas. */
export function draftProblem(input: NoteInput): string | null {
  if (letters(input.title) > TITLE_MAX) return `Judul paling banyak ${TITLE_MAX} huruf.`;
  if (letters(input.body) > BODY_MAX) return `Isi paling banyak ${BODY_MAX} huruf.`;
  if (new Set(input.fileIds).size !== input.fileIds.length) return 'Ada lampiran yang dobel.';
  if (input.fileIds.length > FILES_MAX) return `Lampiran paling banyak ${FILES_MAX}.`;
  if (input.followUps.length > FOLLOWUPS_MAX) return `Tindak lanjut paling banyak ${FOLLOWUPS_MAX} baris sekali simpan.`;
  return null;
}

/** Pemeriksaan penuh sebelum terbit atau terbit perubahan. Baris tindak lanjut diperiksa modul Tugas. */
export function publishProblem(input: NoteInput, today: IsoDate): string | null {
  if (letters(input.title) < TITLE_MIN) return `Judul paling sedikit ${TITLE_MIN} huruf.`;
  if (!isDate(input.metOn)) return 'Tanggal rapat tidak valid.';
  if (input.metOn > today) return 'Tanggal rapat tidak boleh setelah hari ini.';
  if (!letters(input.body)) return 'Isi catatan wajib diisi.';
  return draftProblem(input) ?? targetProblem(input.target);
}

export function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const at = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === value;
}

type Comparable = Pick<NoteInput, 'title' | 'metOn' | 'body' | 'target' | 'fileIds'>;

/** Bagian yang berubah dari versi sebelumnya; kosong = tidak ada perubahan. `followUps` = jumlah baris baru. */
export function changedParts(before: Comparable, after: Comparable, followUps: number): ChangePart[] {
  const out: ChangePart[] = [];
  if (before.title.trim() !== after.title.trim()) out.push('Judul');
  if (before.metOn !== after.metOn) out.push('Tanggal');
  if (normalizeText(before.body) !== normalizeText(after.body)) out.push('Isi');
  if (before.fileIds.join() !== after.fileIds.join()) out.push('Lampiran');
  if (!sameTarget(before.target, after.target)) out.push('Sasaran');
  if (followUps > 0) out.push('Tindak lanjut');
  return out;
}

export function normalizeText(text: string): string {
  return text.replace(/\r\n?/g, '\n').trim();
}

export function changeSummaryProblem(summary: string): string | null {
  const n = letters(summary);
  return n < CHANGE_MIN || n > CHANGE_MAX ? `Tulis apa yang berubah (${CHANGE_MIN}–${CHANGE_MAX} huruf).` : null;
}

export function withdrawProblem(reason: string): string | null {
  const n = letters(reason);
  return n < WITHDRAW_MIN || n > WITHDRAW_MAX ? `Tulis alasan menarik (${WITHDRAW_MIN}–${WITHDRAW_MAX} huruf).` : null;
}

/**
 * Penerima versi berikutnya: yang tetap membawa `since` lamanya, yang baru masuk mulai dari versi ini (isi versi
 * yang dulu bukan untuknya tetap tertutup).
 */
export function nextRecipients(previous: ReadonlyMap<number, number>, ids: readonly number[], version: number): { employeeId: number; since: number }[] {
  return unique(ids).map((employeeId) => ({ employeeId, since: previous.get(employeeId) ?? version }));
}

export type NoteAccess = { manager: boolean; status: NoteStatus; latestVersion: number; since: number | null };

/**
 * Boleh apa pada catatan: FULL = baca isinya, HEADER = catatan ditarik (judul + alasan saja), null = tidak ada.
 * `since` = since_version orang ini pada versi TERAKHIR (null = bukan penerima).
 */
export function noteAccess(access: NoteAccess): 'FULL' | 'HEADER' | null {
  if (access.manager) return 'FULL';
  if (access.since == null) return null;
  if (access.status === 'PUBLISHED') return 'FULL';
  return access.status === 'WITHDRAWN' ? 'HEADER' : null;
}

export function canReadVersion(access: NoteAccess, version: number): boolean {
  if (version < 1 || version > access.latestVersion || noteAccess(access) !== 'FULL') return false;
  return access.manager || version >= access.since!;
}

export type NoteMark = 'NEW' | 'CHANGED' | null;

/** Tanda di layar penerima: belum pernah dibuka = Baru, versi terakhir belum dibuka = Diubah. */
export function noteMark(latestVersion: number, opened: readonly number[]): NoteMark {
  if (!opened.length) return 'NEW';
  return Math.max(...opened) < latestVersion ? 'CHANGED' : null;
}
