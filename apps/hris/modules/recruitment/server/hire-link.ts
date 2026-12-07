import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt } from 'drizzle-orm';
import { jobApplications } from '@petshop/hris-db/schema/recruitment';
import { db } from '@/lib/db';
import { can, recordAudit, type Actor, type ServiceResult } from '@/modules/access';
import { hireSubmissionStates, type HireApplicant } from '@/modules/employees';
import { HIRE_LINK_DAYS } from '../rules/applications';

/*
 * Pelamar Diterima → data karyawan (keputusan owner 2026-12-07). Owner/GM membuat link pribadi untuk satu pelamar
 * Diterima dan mengirimnya lewat WA. Link membuka formulir data karyawan yang sudah terisi dari lamaran; sekali pakai,
 * berlaku 7 hari, membuat link baru = link lama mati. Hanya hash kunci yang disimpan.
 */

const fail = (status: 400 | 403 | 404 | 409, error: string) => ({ ok: false as const, status, error });

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

const tokenShapeOk = (token: unknown): token is string =>
  typeof token === 'string' && token.length >= 20 && token.length <= 100 && /^[A-Za-z0-9_-]+$/.test(token);

/** Buat (atau buat ulang) link pribadi untuk pelamar Diterima yang belum mengirim data karyawan. */
export async function createHireLink(actor: Actor | null, id: number): Promise<ServiceResult<{ token: string; expiresAt: string }>> {
  if (!actor || !can(actor, 'recruitment.manage')) return fail(403, 'Hanya Owner/GM yang bisa membuat link data karyawan.');
  const states = await hireSubmissionStates([id]);
  if (states.has(id)) return fail(409, 'Pelamar ini sudah mengirim data karyawan. Lihat di Formulir data karyawan.');
  const token = randomBytes(24).toString('base64url');
  const expiresAt = new Date(Date.now() + HIRE_LINK_DAYS * 24 * 3600_000);
  return db.transaction(async (tx) => {
    const [row] = await tx.select({ status: jobApplications.status, hadLink: jobApplications.hireTokenHash })
      .from(jobApplications).where(eq(jobApplications.id, id)).for('update');
    if (!row) return fail(404, 'Lamaran tidak ditemukan.');
    if (row.status !== 'ACCEPTED') return fail(409, 'Link data karyawan hanya untuk pelamar berstatus Diterima. Simpan statusnya dulu.');
    await tx.update(jobApplications).set({ hireTokenHash: hashToken(token), hireTokenExpiresAt: expiresAt, updatedAt: new Date() })
      .where(eq(jobApplications.id, id));
    await recordAudit(tx, {
      actorAccountId: actor.accountId, entity: 'job_application', entityId: id, action: row.hadLink ? 'hire_link_renew' : 'hire_link',
      after: { expiresAt: expiresAt.toISOString() },
    });
    return { ok: true as const, data: { token, expiresAt: expiresAt.toISOString() } };
  });
}

/** Data lamaran untuk link pribadi yang masih berlaku (pelamar Diterima, belum kedaluwarsa, belum dipakai); null bila tidak. */
export async function hireLinkApplicant(token: unknown): Promise<HireApplicant | null> {
  if (!tokenShapeOk(token)) return null;
  const [row] = await db.select().from(jobApplications).where(and(
    eq(jobApplications.hireTokenHash, hashToken(token)), eq(jobApplications.status, 'ACCEPTED'),
    gt(jobApplications.hireTokenExpiresAt, new Date()),
  ));
  if (!row) return null;
  if ((await hireSubmissionStates([row.id])).has(row.id)) return null;
  return {
    jobApplicationId: row.id,
    photoFileId: row.photoFileId,
    snapshot: {
      name: row.name, birthPlace: row.birthPlace, birthDate: row.birthDate, gender: row.gender, religion: row.religion,
      maritalStatus: row.maritalStatus, education: row.education, phone: row.phone, address: row.address, position: row.position,
    },
  };
}

/** Link sekali pakai: dimatikan begitu data karyawan dari link itu terkirim. */
export async function closeHireLink(applicationId: number): Promise<void> {
  await db.update(jobApplications).set({ hireTokenHash: null, hireTokenExpiresAt: null, updatedAt: new Date() })
    .where(eq(jobApplications.id, applicationId));
}
