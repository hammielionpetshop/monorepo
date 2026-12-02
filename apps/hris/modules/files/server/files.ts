import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { inArray } from 'drizzle-orm';
import { files } from '@petshop/hris-db/schema/files';
import { db } from '@/lib/db';
import type { Actor, ServiceResult, Tx } from '@/modules/access';
import { MAX_UPLOAD_BYTES, detectDocumentMime, detectImageMime, isFileId } from '../rules/detect';

/**
 * Volume berkas HRIS (staging `hammielion-staging_hris_photos`, produksi `hris_photos`). Tidak dipasang di Caddy,
 * jadi berkas hanya keluar lewat route HRIS yang memeriksa hak (spec L2f-1 §3.4).
 */
function uploadDir(): string {
  return process.env.UPLOAD_DIR || path.join(tmpdir(), 'hris-uploads');
}

const fail = (status: 400 | 403 | 404, error: string) => ({ ok: false as const, status, error });

/** Simpan satu foto. Pemakaiannya (lampiran pengajuan) diperiksa pemakainya, bukan di sini. */
export async function saveUpload(actor: Actor | null, file: File | null): Promise<ServiceResult<{ id: string }>> {
  if (!actor || actor.positionId == null) return fail(403, 'Anda tidak berhak mengunggah berkas.');
  return store(actor.accountId, file, detectImageMime, { noun: 'foto', kinds: 'foto (JPG, PNG, atau WebP)' });
}

/**
 * Foto wajah formulir data karyawan: pengunggahnya akun yang BELUM punya jabatan HRIS (sesi formulir).
 * Pemanggil sudah memastikan sesi pusat sah dan akun boleh mengisi formulir.
 */
export async function saveOnboardingPhoto(accountId: number, file: File | null): Promise<ServiceResult<{ id: string }>> {
  return store(accountId, file, detectImageMime, { noun: 'foto', kinds: 'foto (JPG, PNG, atau WebP)' });
}

/** Foto wajah pendaftar lewat link pendaftaran: belum punya akun, jadi pengunggah kosong. */
export async function saveRegistrationPhoto(file: File | null): Promise<ServiceResult<{ id: string }>> {
  return store(null, file, detectImageMime, { noun: 'foto', kinds: 'foto (JPG, PNG, atau WebP)' });
}

/** Simpan satu foto atau PDF. Hanya untuk lampiran Catatan Rapat (spec F4-6 §9 no.8). */
export async function saveDocument(actor: Actor | null, file: File | null): Promise<ServiceResult<{ id: string }>> {
  if (!actor || actor.positionId == null) return fail(403, 'Anda tidak berhak mengunggah berkas.');
  return store(actor.accountId, file, detectDocumentMime, { noun: 'berkas', kinds: 'foto (JPG, PNG, WebP) atau PDF' });
}

async function store(
  uploaderAccountId: number | null, file: File | null, detect: (bytes: Uint8Array) => string | null, words: { noun: string; kinds: string },
): Promise<ServiceResult<{ id: string }>> {
  if (!file || file.size === 0) return fail(400, `Pilih ${words.noun} yang akan diunggah.`);
  if (file.size > MAX_UPLOAD_BYTES) return fail(400, `${words.noun === 'foto' ? 'Foto' : 'Berkas'} terlalu besar. Paling besar 10 MB.`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = detect(bytes);
  if (!mime) return fail(400, `Berkas harus berupa ${words.kinds}.`);
  const id = randomUUID();
  const dir = uploadDir();
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, id), bytes, { flag: 'wx' });
  await db.insert(files).values({
    id, mime, sizeBytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'),
    uploadedByAccountId: uploaderAccountId,
  });
  return { ok: true, data: { id } };
}

/** Foto yang benar-benar ada dan diunggah akun ini (dipakai saat melampirkan; PDF Catatan Rapat tidak ikut). */
export async function filesUploadedBy(tx: Tx, accountId: number, ids: string[]): Promise<string[]> {
  const valid = ids.filter(isFileId);
  if (!valid.length) return [];
  const rows = await tx.select({ id: files.id, by: files.uploadedByAccountId, mime: files.mime }).from(files).where(inArray(files.id, valid));
  return rows.filter((row) => row.by === accountId && row.mime.startsWith('image/')).map((row) => row.id);
}

/** Isi berkas untuk route yang SUDAH memeriksa hak. */
export async function readStoredFile(id: string): Promise<{ mime: string; bytes: Buffer } | null> {
  if (!isFileId(id)) return null;
  const [row] = await db.select({ mime: files.mime }).from(files).where(inArray(files.id, [id]));
  if (!row) return null;
  try {
    return { mime: row.mime, bytes: await readFile(path.join(uploadDir(), id)) };
  } catch {
    return null;
  }
}

/** Buang isi berkas dari volume; barisnya tetap. Aman diulang. Pemanggil yang memutuskan masa simpannya. */
export async function removeStoredBytes(id: string): Promise<void> {
  if (isFileId(id)) await rm(path.join(uploadDir(), id), { force: true });
}
