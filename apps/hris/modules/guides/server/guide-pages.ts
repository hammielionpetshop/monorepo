import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { guideImages, guidePages, guidePageVersions } from '@petshop/hris-db/schema/guides';
import { db } from '@/lib/db';
import { auditTrail, getOrgLookup, hasAction, recordAudit, type Actor, type ServiceResult, type Tx } from '@/modules/access';
import { saveUpload } from '@/modules/files';
import {
  BUILTIN_PAGES, arrangeGuideList, checkGuideBlocks, guidePageProblem, guideSearchText, isBuiltinPage,
  type GuideBlock, type GuidePageInput,
} from '../rules/guide-pages';
import { moveInOrder } from '../rules/report-guides';
import { accountNameMap } from './report-guides';

// Panduan Karyawan (spec F3-5 §3): baca untuk semua akun HRIS, ubah untuk pemegang `guide.manage`
// (HR, Admin HR, Pemilik/GM). Ubah isi = versi baru; sembunyikan/urutkan tercatat di audit_events.

type Fail = { ok: false; status: 400 | 403 | 404 | 409; error: string };
const fail = (status: Fail['status'], error: string): Fail => ({ ok: false, status, error });
const ENTITY = 'guide_page';
const FORBIDDEN = 'Anda tidak berhak mengubah Panduan Karyawan.';
const SYSTEM_NAME = 'Sistem (isi awal)';

type PageRow = typeof guidePages.$inferSelect;
type VersionRow = typeof guidePageVersions.$inferSelect;

export function canManageGuides(actor: Actor | null): boolean {
  return hasAction(actor, 'guide.manage');
}

export function guideImageUrl(fileId: string): string {
  return `/api/guides/images/${fileId}`;
}

async function positionNames(): Promise<Map<number, string>> {
  const org = await getOrgLookup();
  return new Map(org.positions.map((p) => [p.id, p.name]));
}

function audienceLabel(ids: readonly number[], names: Map<number, string>): string {
  if (!ids.length) return 'Semua';
  return ids.map((id) => names.get(id) ?? `Jabatan #${id}`).join(', ');
}

/** Halaman berurutan beserta versi yang tampil (halaman tetap tanpa versi). */
async function pagesWithCurrent(tx: Pick<typeof db, 'select'> = db): Promise<{ page: PageRow; current: VersionRow | null }[]> {
  const rows = await tx.select({ page: guidePages, current: guidePageVersions }).from(guidePages)
    .leftJoin(guidePageVersions, and(eq(guidePageVersions.pageId, guidePages.id), eq(guidePageVersions.version, guidePages.currentVersion)))
    .orderBy(asc(guidePages.sortOrder), asc(guidePages.id));
  return rows;
}

function titleOf(page: PageRow, current: VersionRow | null): string {
  if (isBuiltinPage(page.builtin)) return BUILTIN_PAGES[page.builtin].title;
  return current?.title ?? '';
}

export type GuideListItem = {
  id: number; title: string; href: string; audience: string; hidden: boolean; automatic: boolean; searchText: string; updatedAt: string | null;
};
export type GuideListScreen = { mine: GuideListItem[]; others: GuideListItem[]; canManage: boolean };

/** BER-L10 Panduan Karyawan: daftar untuk akun ini (jabatan saya di atas). */
export async function guideListScreen(actor: Actor): Promise<GuideListScreen> {
  const canManage = canManageGuides(actor);
  const [rows, names] = await Promise.all([pagesWithCurrent(), positionNames()]);
  const items = rows.map(({ page, current }) => {
    const title = titleOf(page, current);
    const audiencePositionIds = current?.audiencePositionIds ?? [];
    const automatic = isBuiltinPage(page.builtin);
    return {
      id: page.id, hidden: page.hidden, audiencePositionIds,
      item: {
        id: page.id, title, hidden: page.hidden, automatic,
        href: automatic ? BUILTIN_PAGES[page.builtin as keyof typeof BUILTIN_PAGES].href : `/guides/${page.id}`,
        audience: audienceLabel(audiencePositionIds, names),
        searchText: guideSearchText(title, (current?.blocks as GuideBlock[] | undefined) ?? []),
        updatedAt: current?.createdAt.toISOString() ?? null,
      } satisfies GuideListItem,
    };
  });
  const { mine, others } = arrangeGuideList(items, actor.positionId, canManage);
  return { mine: mine.map((x) => x.item), others: others.map((x) => x.item), canManage };
}

export type GuideView = { title: string; audience: string; blocks: (GuideBlock & { url?: string })[]; updatedAt: string; hidden: boolean };

function withImageUrls(blocks: GuideBlock[]): GuideView['blocks'] {
  return blocks.map((block) => (block.type === 'image' ? { ...block, url: guideImageUrl(block.fileId) } : block));
}

/** Satu halaman. `redirect` = halaman tetap punya alamat sendiri; null = tidak ada / tersembunyi untuk akun ini. */
export async function guidePageView(actor: Actor, id: number): Promise<{ redirect: string } | { view: GuideView } | null> {
  const [row] = (await pagesWithCurrent()).filter((r) => r.page.id === id);
  if (!row) return null;
  if (row.page.hidden && !canManageGuides(actor)) return null;
  if (isBuiltinPage(row.page.builtin)) return { redirect: BUILTIN_PAGES[row.page.builtin].href };
  if (!row.current) return null;
  const names = await positionNames();
  return {
    view: {
      title: row.current.title, audience: audienceLabel(row.current.audiencePositionIds, names), hidden: row.page.hidden,
      blocks: withImageUrls(row.current.blocks as GuideBlock[]), updatedAt: row.current.createdAt.toISOString(),
    },
  };
}

// ---- Layar ubah (BER-L26) ----

const ACTION_LABELS: Record<string, string> = {
  'guide_page.hide': 'Disembunyikan',
  'guide_page.show': 'Ditampilkan',
  'guide_page.move': 'Urutan digeser',
};

export type GuideManageRow = {
  id: number; title: string; audience: string; hidden: boolean; automatic: boolean; version: number | null; updatedAt: string | null;
  history: { what: string; by: string; at: string }[];
};

/** Daftar semua halaman (termasuk tersembunyi) untuk pengubah panduan. */
export async function guidesManageScreen(actor: Actor | null): Promise<GuideManageRow[] | null> {
  if (!canManageGuides(actor)) return null;
  const rows = await pagesWithCurrent();
  const [trail, names, positions] = await Promise.all([auditTrail(ENTITY, rows.map((r) => r.page.id)), accountNameMap(), positionNames()]);
  const history = new Map<number, GuideManageRow['history']>();
  for (const event of trail) {
    if (event.entityId == null || !ACTION_LABELS[event.action]) continue;
    const list = history.get(event.entityId) ?? [];
    list.push({ what: ACTION_LABELS[event.action], by: event.actorAccountId ? names.get(event.actorAccountId) ?? 'Akun lain' : 'Sistem', at: event.at });
    history.set(event.entityId, list);
  }
  return rows.map(({ page, current }) => ({
    id: page.id, title: titleOf(page, current), audience: audienceLabel(current?.audiencePositionIds ?? [], positions),
    hidden: page.hidden, automatic: isBuiltinPage(page.builtin), version: page.currentVersion,
    updatedAt: current?.createdAt.toISOString() ?? null, history: history.get(page.id) ?? [],
  }));
}

export type GuideVersionItem = { version: number; title: string; note: string | null; by: string; at: string };
export type GuideEditor = {
  id: number | null;
  current: { version: number; title: string; audiencePositionIds: number[]; blocks: (GuideBlock & { url?: string })[] } | null;
  versions: GuideVersionItem[];
  /** Isi versi lama yang sedang dilihat (?version=N). */
  viewing: { version: number; title: string; audience: string; blocks: (GuideBlock & { url?: string })[] } | null;
  hidden: boolean;
  positionOptions: { id: number; name: string }[];
};

/** Layar ubah satu halaman (id null = halaman baru). null = tidak berhak / tidak ada / halaman tetap. */
export async function guideEditor(actor: Actor | null, id: number | null, viewVersion: number | null = null): Promise<GuideEditor | null> {
  if (!canManageGuides(actor)) return null;
  const org = await getOrgLookup();
  const positionOptions = org.positions.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name }));
  if (id == null) return { id: null, current: null, versions: [], viewing: null, hidden: false, positionOptions };
  const [page] = await db.select().from(guidePages).where(eq(guidePages.id, id));
  if (!page || page.builtin || page.currentVersion == null) return null;
  const rows = await db.select().from(guidePageVersions).where(eq(guidePageVersions.pageId, id)).orderBy(desc(guidePageVersions.version));
  const current = rows.find((v) => v.version === page.currentVersion);
  if (!current) return null;
  const names = await accountNameMap();
  const positions = new Map(org.positions.map((p) => [p.id, p.name]));
  const old = viewVersion != null ? rows.find((v) => v.version === viewVersion) ?? null : null;
  return {
    id,
    hidden: page.hidden,
    current: {
      version: current.version, title: current.title, audiencePositionIds: current.audiencePositionIds,
      blocks: withImageUrls(current.blocks as GuideBlock[]),
    },
    versions: rows.map((v) => ({
      version: v.version, title: v.title, note: v.note,
      by: v.createdByAccountId ? names.get(v.createdByAccountId) ?? 'Akun lain' : SYSTEM_NAME, at: v.createdAt.toISOString(),
    })),
    viewing: old && {
      version: old.version, title: old.title, audience: audienceLabel(old.audiencePositionIds, positions),
      blocks: withImageUrls(old.blocks as GuideBlock[]),
    },
    positionOptions,
  };
}

async function guideImageSet(tx: Tx, ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const rows = await tx.select({ id: guideImages.fileId }).from(guideImages).where(inArray(guideImages.fileId, ids));
  return new Set(rows.map((r) => r.id));
}

function rawImageIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((b) => {
    const fileId = (b as { type?: unknown; fileId?: unknown })?.type === 'image' ? (b as { fileId?: unknown }).fileId : null;
    return typeof fileId === 'string' && /^[0-9a-f-]{36}$/i.test(fileId.trim()) ? [fileId.trim().toLowerCase()] : [];
  });
}

type RawPageInput = { title: string; audiencePositionIds: number[]; blocks: unknown; note: string | null };

async function cleanInput(tx: Tx, input: RawPageInput): Promise<{ ok: true; value: GuidePageInput } | Fail> {
  const title = input.title.trim();
  const note = input.note?.trim() || null;
  const problem = guidePageProblem({ title, note });
  if (problem) return fail(400, problem);
  const known = await guideImageSet(tx, rawImageIds(input.blocks));
  const checked = checkGuideBlocks(input.blocks, (fileId) => known.has(fileId));
  if (checked.problem != null) return fail(400, checked.problem);
  const org = await getOrgLookup();
  const valid = new Set(org.positions.map((p) => p.id));
  const audiencePositionIds = [...new Set(input.audiencePositionIds)].filter((pid) => valid.has(pid)).sort((a, b) => a - b);
  return { ok: true, value: { title, note, audiencePositionIds, blocks: checked.blocks } };
}

async function lockedPage(tx: Tx, id: number): Promise<PageRow | Fail> {
  const [page] = await tx.select().from(guidePages).where(eq(guidePages.id, id)).for('update');
  if (!page) return fail(404, 'Halaman panduan tidak ditemukan.');
  if (page.builtin) return fail(400, 'Halaman ini otomatis dari Pengaturan; isinya tidak bisa diubah di sini.');
  return page;
}

async function addVersion(tx: Tx, page: PageRow, actor: Actor, value: GuidePageInput, now: Date): Promise<number> {
  // Versi baru = nomor terbesar + 1 (bukan current + 1: sesudah Kembalikan, current bisa lebih kecil dari yang terbesar).
  const [{ max }] = await tx.select({ max: sql<number>`coalesce(max(${guidePageVersions.version}), 0)::int` }).from(guidePageVersions)
    .where(eq(guidePageVersions.pageId, page.id));
  const next = max + 1;
  await tx.insert(guidePageVersions).values({ pageId: page.id, version: next, ...value, createdByAccountId: actor.accountId, createdAt: now });
  await tx.update(guidePages).set({ currentVersion: next }).where(eq(guidePages.id, page.id));
  return next;
}

/** Tambah halaman (id null, langsung tampil) atau simpan versi baru halaman yang ada. */
export async function saveGuidePage(actor: Actor | null, id: number | null, input: RawPageInput, now: Date = new Date())
  : Promise<ServiceResult<{ id: number; version: number }>> {
  if (!actor || !canManageGuides(actor)) return fail(403, FORBIDDEN);
  return db.transaction(async (tx) => {
    const clean = await cleanInput(tx, input);
    if (!clean.ok) return clean;
    if (id == null) {
      const [{ max }] = await tx.select({ max: sql<number>`coalesce(max(${guidePages.sortOrder}), 0)::int` }).from(guidePages);
      const [page] = await tx.insert(guidePages).values({ sortOrder: max + 1, hidden: false, currentVersion: 1, createdAt: now }).returning();
      await tx.insert(guidePageVersions).values({ pageId: page.id, version: 1, ...clean.value, createdByAccountId: actor.accountId, createdAt: now });
      return { ok: true as const, data: { id: page.id, version: 1 } };
    }
    const page = await lockedPage(tx, id);
    if ('ok' in page) return page;
    const version = await addVersion(tx, page, actor, clean.value, now);
    return { ok: true as const, data: { id, version } };
  });
}

/** Kembalikan ke versi lama = versi baru berisi salinan versi itu; riwayat tidak ditulis ulang. */
export async function restoreGuideVersion(actor: Actor | null, id: number, version: number, now: Date = new Date())
  : Promise<ServiceResult<{ version: number }>> {
  if (!actor || !canManageGuides(actor)) return fail(403, FORBIDDEN);
  return db.transaction(async (tx) => {
    const page = await lockedPage(tx, id);
    if ('ok' in page) return page;
    if (version === page.currentVersion) return fail(400, 'Versi itu sudah yang tampil sekarang.');
    const [old] = await tx.select().from(guidePageVersions).where(and(eq(guidePageVersions.pageId, id), eq(guidePageVersions.version, version)));
    if (!old) return fail(404, 'Versi itu tidak ditemukan.');
    const next = await addVersion(tx, page, actor, {
      title: old.title, audiencePositionIds: old.audiencePositionIds, blocks: old.blocks as GuideBlock[], note: `Dikembalikan ke versi ${version}`,
    }, now);
    return { ok: true as const, data: { version: next } };
  });
}

/** Sembunyikan / tampilkan (tidak ada hapus). Halaman tetap selalu tampil. */
export async function setGuidePageHidden(actor: Actor | null, id: number, hidden: boolean): Promise<ServiceResult<object>> {
  if (!actor || !canManageGuides(actor)) return fail(403, FORBIDDEN);
  return db.transaction(async (tx) => {
    const page = await lockedPage(tx, id);
    if ('ok' in page) return page;
    if (page.hidden === hidden) return { ok: true as const, data: {} };
    await tx.update(guidePages).set({ hidden }).where(eq(guidePages.id, id));
    await recordAudit(tx, {
      actorAccountId: actor.accountId, entity: ENTITY, entityId: id, action: hidden ? 'guide_page.hide' : 'guide_page.show',
      before: { hidden: page.hidden }, after: { hidden },
    });
    return { ok: true as const, data: {} };
  });
}

/** Geser satu halaman naik/turun (termasuk halaman tetap); urutan dinomori ulang 1..n. */
export async function moveGuidePage(actor: Actor | null, id: number, direction: 'up' | 'down'): Promise<ServiceResult<object>> {
  if (!actor || !canManageGuides(actor)) return fail(403, FORBIDDEN);
  return db.transaction(async (tx) => {
    const rows = await tx.select().from(guidePages).orderBy(asc(guidePages.sortOrder), asc(guidePages.id)).for('update');
    if (!rows.some((row) => row.id === id)) return fail(404, 'Halaman panduan tidak ditemukan.');
    const next = moveInOrder(rows, id, direction);
    if (!next) return { ok: true as const, data: {} };
    for (const [index, row] of next.entries()) {
      if (row.sortOrder !== index + 1) await tx.update(guidePages).set({ sortOrder: index + 1 }).where(eq(guidePages.id, row.id));
    }
    await recordAudit(tx, { actorAccountId: actor.accountId, entity: ENTITY, entityId: id, action: 'guide_page.move', before: null, after: { direction } });
    return { ok: true as const, data: {} };
  });
}

/** Unggah gambar panduan (sudah dikompres di browser); hanya berkas ini yang boleh dipakai blok gambar. */
export async function uploadGuideImage(actor: Actor | null, file: File | null): Promise<ServiceResult<{ id: string; url: string }>> {
  if (!actor || !canManageGuides(actor)) return fail(403, FORBIDDEN);
  const saved = await saveUpload(actor, file);
  if (!saved.ok) return saved;
  await db.insert(guideImages).values({ fileId: saved.data.id, uploadedByAccountId: actor.accountId });
  return { ok: true, data: { id: saved.data.id, url: guideImageUrl(saved.data.id) } };
}

/**
 * Boleh dibuka? Pengubah panduan: semua gambar panduan. Akun lain: hanya gambar yang dipakai versi tampil
 * dari halaman yang tidak disembunyikan (spec F3-5 §3.2).
 */
export async function canOpenGuideImage(actor: Actor | null, fileId: string): Promise<boolean> {
  if (!actor) return false;
  const [image] = await db.select({ id: guideImages.fileId }).from(guideImages).where(eq(guideImages.fileId, fileId));
  if (!image) return false;
  if (canManageGuides(actor)) return true;
  const used = await db.select({ id: guidePages.id }).from(guidePages)
    .innerJoin(guidePageVersions, and(eq(guidePageVersions.pageId, guidePages.id), eq(guidePageVersions.version, guidePages.currentVersion)))
    .where(and(eq(guidePages.hidden, false), sql`${guidePageVersions.blocks} @> ${JSON.stringify([{ type: 'image', fileId }])}::jsonb`))
    .limit(1);
  return used.length > 0;
}

