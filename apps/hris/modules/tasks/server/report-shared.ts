import type { Actor, ServiceResult } from '@/modules/access';
import { saveUpload } from '@/modules/files';
import { NOTE_MAX, canReportTeam, picOn, type IsoDate } from '../rules/tasks';
import type { LoadedTask } from './common';
import { presentToday } from './quota';

// Bagian lapor yang dipakai tugas rutin (reports.ts) dan sekali jalan (once.ts).

/** `dhash` = sidik gambar dari kamera HP (spec F4-2 §6); kosong bila HP tidak mengirim. */
export type PhotoUpload = { file: File; takenAt: Date; dhash?: string | null };

export async function savePhotos(actor: Actor, photos: PhotoUpload[]): Promise<ServiceResult<{ ids: string[] }>> {
  const ids: string[] = [];
  for (const photo of photos) {
    const saved = await saveUpload(actor, photo.file);
    if (!saved.ok) return saved;
    ids.push(saved.data.id);
  }
  return { ok: true, data: { ids } };
}

/** Catatan yang dirapikan; `false` bila terlalu panjang. */
export function cleanNote(note: string | null): string | null | false {
  const clean = note?.trim() || null;
  return clean && clean.length > NOTE_MAX ? false : clean;
}

/**
 * Siapa boleh melapor tugas tim hari ini (KIN-37, keputusan owner F4-1 §9 butir 5): PIC; bila PIC tidak hadir,
 * anggota yang sudah absen masuk.
 */
export async function teamRule(task: LoadedTask, branchId: number, employeeId: number, today: IsoDate, now: Date): Promise<{ pic: number | null; ok: boolean; reason: string | null }> {
  const pic = picOn(task.pics.filter((p) => p.branchId === branchId), today);
  if (!pic) return { pic: null, ok: false, reason: 'Tugas tim ini belum punya PIC di cabang Anda. Hubungi kepala cabang.' };
  if (pic.employeeId === employeeId) return { pic: pic.employeeId, ok: true, reason: null };
  const [picPresent, selfPresent] = await Promise.all([presentToday(pic.employeeId, today, now), presentToday(employeeId, today, now)]);
  const ok = canReportTeam({ isPic: false, picPresent, selfPresent });
  return {
    pic: pic.employeeId, ok,
    reason: ok ? null : picPresent ? 'Tugas tim ini dilapor oleh PIC.' : 'PIC tidak masuk. Absen masuk dulu, lalu Anda boleh melapor untuk tim.',
  };
}
