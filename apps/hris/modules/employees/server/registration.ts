import { randomBytes, timingSafeEqual } from 'node:crypto';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { hashRegistrationPassword } from '@petshop/auth';
import { onboardingSubmissions, registrationLink } from '@petshop/hris-db/schema/employees';
import { db } from '@/lib/db';
import { can, getOrgLookup, recordAudit, type Actor, type ServiceResult } from '@/modules/access';
import { isRegistrationCode, registrationCodeFrom, validRegistrationPassword } from '../rules/onboarding';
import { submitRegistrationForm, type HireApplicant } from './onboarding';

/*
 * Link pendaftaran karyawan tanpa akun kasir (keputusan owner 2026-12-02). Satu link berkode rahasia yang dibagikan owner;
 * isinya formulir data karyawan yang sama + password pilihan sendiri. Akun pusat baru dibuat saat Owner/GM menyetujui,
 * jadi orang asing yang mendaftar tidak pernah punya akses. Hanya jabatan berhak penuh yang mengatur link.
 */

const fail = (status: 400 | 403 | 404 | 409, error: string) => ({ ok: false as const, status, error });

/** Batas antrean pendaftar yang belum diputuskan; mencegah banjir pendaftaran palsu bila link tersebar. */
export const MAX_OPEN_REGISTRATIONS = 40;
/** Batas kiriman per perangkat/alamat jaringan per jam (di memori; cukup untuk satu server HRIS). */
const ATTEMPTS_PER_HOUR = 10;
const attempts = new Map<string, number[]>();

function throttled(clientKey: string, now = Date.now()): boolean {
  const hourAgo = now - 60 * 60 * 1000;
  const recent = (attempts.get(clientKey) ?? []).filter((t) => t > hourAgo);
  if (recent.length >= ATTEMPTS_PER_HOUR) {
    attempts.set(clientKey, recent);
    return true;
  }
  recent.push(now);
  attempts.set(clientKey, recent);
  if (attempts.size > 5000) attempts.clear();
  return false;
}

/** Hanya untuk tes. */
export function resetRegistrationThrottle(): void {
  attempts.clear();
}

export type RegistrationLinkState = { enabled: boolean; code: string | null; openCount: number; updatedAt: string };

const mayManage = (actor: Actor | null) => !!actor && can(actor, 'registration_link.manage');

async function currentLink() {
  const [row] = await db.select().from(registrationLink).where(eq(registrationLink.id, 1));
  return row ?? null;
}

async function openRegistrations(): Promise<number> {
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(onboardingSubmissions)
    .where(and(eq(onboardingSubmissions.viaRegistration, true), isNull(onboardingSubmissions.employeeId)));
  return row?.n ?? 0;
}

/** Keadaan link untuk halaman Formulir Data Karyawan (hanya jabatan berhak penuh). */
export async function registrationLinkState(actor: Actor | null): Promise<ServiceResult<RegistrationLinkState>> {
  if (!mayManage(actor)) return fail(403, 'Hanya Pemilik/GM yang bisa mengatur link pendaftaran.');
  const row = await currentLink();
  return {
    ok: true,
    data: {
      enabled: !!row?.enabled, code: row?.code ?? null, openCount: await openRegistrations(),
      updatedAt: (row?.updatedAt ?? new Date(0)).toISOString(),
    },
  };
}

/** Nyalakan (kode dibuat bila belum ada), matikan, atau ganti kode (link lama langsung tidak berlaku). */
export async function changeRegistrationLink(actor: Actor | null, change: 'enable' | 'disable' | 'regenerate')
  : Promise<ServiceResult<RegistrationLinkState>> {
  if (!actor || !mayManage(actor)) return fail(403, 'Hanya Pemilik/GM yang bisa mengatur link pendaftaran.');
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(registrationLink).where(eq(registrationLink.id, 1)).for('update');
    const freshCode = registrationCodeFrom(randomBytes(32));
    const next = change === 'disable'
      ? { enabled: false, code: before?.code ?? null }
      : { enabled: true, code: change === 'regenerate' || !before?.code ? freshCode : before.code };
    await tx.insert(registrationLink).values({ id: 1, ...next, updatedByAccountId: actor.accountId, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: registrationLink.id,
        set: { ...next, updatedByAccountId: actor.accountId, updatedAt: new Date() },
      });
    await recordAudit(tx, {
      actorAccountId: actor.accountId, entity: 'registration_link', entityId: 1, action: change,
      before: { enabled: !!before?.enabled, codeChanged: false }, after: { enabled: next.enabled, codeChanged: next.code !== before?.code },
    });
  });
  return registrationLinkState(actor);
}

/** Kode dari link cocok dan link menyala. Perbandingan waktu-tetap. */
export async function registrationOpen(code: unknown): Promise<boolean> {
  if (!isRegistrationCode(code)) return false;
  const row = await currentLink();
  if (!row?.enabled || !row.code) return false;
  const a = Buffer.from(row.code);
  const b = Buffer.from(code);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Cabang aktif untuk halaman pendaftaran (tanpa sesi). */
export async function registrationBranches(): Promise<{ id: number; name: string }[]> {
  const org = await getOrgLookup();
  return org.branches.filter((b) => b.active).map(({ id, name }) => ({ id, name }));
}

/**
 * Kirim pendaftaran (tanpa sesi). Urutan: link berlaku → batas per perangkat → antrean belum penuh → password →
 * formulir (aturan sama dengan formulir akun kasir, NIK/HP ganda ditolak).
 */
export async function submitRegistration(input: {
  code: unknown; data: Record<string, unknown>; password: unknown; photo: File | null; clientKey: string;
}): Promise<ServiceResult<{ proposedLoginEmail: string; name: string }>> {
  if (!(await registrationOpen(input.code))) return fail(404, 'Link pendaftaran tidak berlaku. Minta link terbaru ke Owner/HR.');
  if (throttled(input.clientKey)) return fail(409, 'Terlalu banyak percobaan dari perangkat ini. Coba lagi 1 jam lagi.');
  if (await openRegistrations() >= MAX_OPEN_REGISTRATIONS) {
    return fail(409, 'Antrean pendaftaran sedang penuh. Hubungi Owner/HR.');
  }
  if (!validRegistrationPassword(input.password)) return fail(400, 'Password minimal 8 karakter.');
  const passwordHash = await hashRegistrationPassword(input.password);
  if (!passwordHash) return fail(400, 'Password minimal 8 karakter.');
  return submitRegistrationForm(input.data, passwordHash, input.photo);
}

/**
 * Kirim data karyawan dari link pribadi pelamar Diterima (owner 2026-12-07; tanpa sesi). Pemanggil sudah memastikan link
 * pribadi berlaku dan memberi data lamarannya. Tidak bergantung pada link pendaftaran umum (boleh mati) dan tidak
 * dihitung batas antrean, karena link ini dibuat Owner/GM untuk satu orang.
 */
export async function submitHireRegistration(input: {
  applicant: HireApplicant; data: Record<string, unknown>; password: unknown; photo: File | null; clientKey: string;
}): Promise<ServiceResult<{ proposedLoginEmail: string; name: string }>> {
  if (throttled(input.clientKey)) return fail(409, 'Terlalu banyak percobaan dari perangkat ini. Coba lagi 1 jam lagi.');
  if (!validRegistrationPassword(input.password)) return fail(400, 'Password minimal 8 karakter.');
  const passwordHash = await hashRegistrationPassword(input.password);
  if (!passwordHash) return fail(400, 'Password minimal 8 karakter.');
  return submitRegistrationForm(input.data, passwordHash, input.photo, input.applicant);
}
