import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import type { Actor, ServiceResult } from '@/modules/access';
import { callBackofficeInternal } from '@/modules/accounts';
import { listPeopleForModules } from '@/modules/employees';
import { filesUploadedBy, readStoredFile } from '@/modules/files';

// Laporan Barang Rusak lewat HP (Penjaga Produk SO-6, spec docs/work/specs/2026-12-03-penjaga-produk-so-bulanan-design.md
// §12). HRIS TIDAK menyimpan laporan: foto diunggah ke volume HRIS (/api/files), lalu laporan + foto dikirim ke kasir
// lewat pintu internal dan masuk antrean "Approval Barang Rusak" yang sama dengan POS. Stok tidak dibaca/ditampilkan.

type Fail = { ok: false; status: 400 | 403 | 404 | 409 | 502; error: string };
const fail = (status: Fail['status'], error: string): Fail => ({ ok: false, status, error });

/** Alasan laporan baru (K12): "Hilang" dihapus — barang hilang = minus SO penjaganya. */
export const DAMAGED_REASONS = ['RUSAK', 'EXPIRED'] as const;
export type DamagedReason = (typeof DAMAGED_REASONS)[number];
export const DAMAGED_REASON_LABELS: Record<string, string> = { RUSAK: 'Rusak', EXPIRED: 'Kedaluwarsa', HILANG: 'Hilang (data lama)' };

export type DamagedUnit = { uomId: number; name: string; ratio: number };
export type DamagedProduct = { productId: number; sku: string | null; name: string; category: string | null; units: DamagedUnit[] };
export type DamagedReportView = {
  id: number; reason: string; notes: string | null; reportedAt: string; status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  rejectionReason: string | null; items: { productName: string; uomCode: string; qty: number }[];
};
export type DamagedScreen = {
  branch: { id: number; name: string } | null;
  products: DamagedProduct[];
  reports: DamagedReportView[];
  /** Kasir tidak bisa dihubungi saat membaca "Laporan Saya". */
  reportsUnknown: boolean;
};

type BranchRow = { id: number; name: string; kasirBranchId: number };

/** B1: karyawan aktif hari ini; cabang = penempatannya sekarang (harus cabang berkasir). */
async function reporterBranch(actor: Actor): Promise<{ person: { id: number; name: string }; branch: BranchRow } | null> {
  const person = (await listPeopleForModules()).find((p) => p.id === actor.personId && p.activeToday);
  if (!person) return null;
  const rows = await db.execute<{ id: number; name: string; kasir_branch_id: number }>(sql`
    select id, name, kasir_branch_id from hris.branches where id = ${person.branchId} and active and kasir_branch_id is not null`);
  if (!rows[0]) return null;
  return { person: { id: person.id, name: person.name }, branch: { id: Number(rows[0].id), name: rows[0].name, kasirBranchId: Number(rows[0].kasir_branch_id) } };
}

async function branchProductsWithUnits(kasirBranchId: number): Promise<DamagedProduct[]> {
  const rows = await db.execute<{ product_id: number; sku: string | null; name: string; category: string | null }>(sql`
    select product_id, sku, name, category from hris.pos_branch_products where kasir_branch_id = ${kasirBranchId} order by name`);
  const ids = rows.map((r) => Number(r.product_id));
  const units = new Map<number, DamagedUnit[]>();
  if (ids.length) {
    const unitRows = await db.execute<{ product_id: number; uom_id: number; uom_name: string; ratio: number }>(sql`
      select product_id, uom_id, uom_name, ratio from hris.pos_product_unit_ratios
      where product_id in (${sql.join(ids.map((id) => sql`${id}`), sql`, `)}) order by product_id, ratio asc`);
    for (const u of unitRows) {
      const pid = Number(u.product_id);
      units.set(pid, [...(units.get(pid) ?? []), { uomId: Number(u.uom_id), name: u.uom_name, ratio: Number(u.ratio) }]);
    }
  }
  return rows.map((r) => ({ productId: Number(r.product_id), sku: r.sku, name: r.name, category: r.category, units: units.get(Number(r.product_id)) ?? [] }));
}

async function myReports(employeeId: number): Promise<DamagedReportView[] | null> {
  const called = await callBackofficeInternal<{ reports: (DamagedReportView & { photoUrl?: string })[] }>(
    '/api/internal/hris/damaged-goods/mine', { employeeId }, `damaged-mine-${employeeId}-${Date.now()}`,
  );
  if (!called.ok) return null;
  return called.data.reports.map((r) => ({
    id: r.id, reason: r.reason, notes: r.notes, reportedAt: r.reportedAt, status: r.status, rejectionReason: r.rejectionReason,
    items: r.items.map((i) => ({ productName: i.productName, uomCode: i.uomCode, qty: i.qty })),
  }));
}

/** Layar Saya › Lapor Barang Rusak: barang cabang penempatan + "Laporan Saya". */
export async function damagedScreen(actor: Actor | null): Promise<DamagedScreen | null> {
  if (!actor) return null;
  const where = await reporterBranch(actor);
  if (!where) return { branch: null, products: [], reports: [], reportsUnknown: false };
  const [products, reports] = await Promise.all([branchProductsWithUnits(where.branch.kasirBranchId), myReports(where.person.id)]);
  return { branch: { id: where.branch.id, name: where.branch.name }, products, reports: reports ?? [], reportsUnknown: reports === null };
}

export type DamagedSubmit = {
  reason: DamagedReason;
  notes?: string;
  clientRef: string;
  items: { productId: number; uomId: number; qty: number; fileId: string }[];
};

/**
 * Kirim laporan (B1): karyawan aktif, barang milik cabang penempatannya, satuan milik barangnya, satu foto per barang
 * yang diunggah orang itu sendiri. `clientRef` dari HP membuat kirim ulang aman (kasir tidak membuat laporan dobel).
 */
export async function submitDamaged(actor: Actor | null, input: DamagedSubmit): Promise<ServiceResult<{ message: string; id: number }>> {
  if (!actor) return fail(403, 'Anda tidak berhak.');
  const where = await reporterBranch(actor);
  if (!where) return fail(403, 'Hanya karyawan aktif yang ditempatkan di cabang berkasir yang bisa melapor barang rusak.');
  if (!input.items.length || input.items.length > 20) return fail(400, 'Isi 1 sampai 20 barang per laporan.');
  if (new Set(input.items.map((i) => i.productId)).size !== input.items.length) return fail(400, 'Satu barang cukup sekali per laporan.');
  const products = new Map((await branchProductsWithUnits(where.branch.kasirBranchId)).map((p) => [p.productId, p]));
  for (const item of input.items) {
    const p = products.get(item.productId);
    if (!p) return fail(400, 'Barang tidak ditemukan di cabang Anda.');
    if (!p.units.some((u) => u.uomId === item.uomId)) return fail(400, `Satuan tidak cocok untuk ${p.name}.`);
    if (!Number.isInteger(item.qty) || item.qty <= 0) return fail(400, `Jumlah ${p.name} harus lebih dari 0.`);
  }
  const fileIds = input.items.map((i) => i.fileId);
  const mine = new Set(await db.transaction((tx) => filesUploadedBy(tx, actor.accountId, fileIds)));
  if (fileIds.some((id) => !mine.has(id))) return fail(400, 'Foto wajib untuk setiap barang (foto harus diambil dari akun Anda sendiri).');

  const form = new FormData();
  for (const [index, item] of input.items.entries()) {
    const stored = await readStoredFile(item.fileId);
    if (!stored) return fail(400, 'Foto tidak bisa dibaca. Ambil ulang fotonya.');
    form.append(`photo_${index}`, new Blob([new Uint8Array(stored.bytes)], { type: stored.mime }), item.fileId);
  }
  form.append('payload', JSON.stringify({
    branchId: where.branch.kasirBranchId,
    reason: input.reason,
    notes: input.notes?.trim() || undefined,
    employeeId: where.person.id,
    employeeName: where.person.name,
    clientRef: input.clientRef,
    items: input.items.map((i) => ({ productId: i.productId, uomId: i.uomId, qty: i.qty })),
  }));
  const sent = await callBackofficeInternal<{ id: number; repeated: boolean }>('/api/internal/hris/damaged-goods', form, `damaged-${input.clientRef}`);
  if (!sent.ok) return fail(502, `Laporan belum terkirim: ${sent.error} Coba kirim lagi — laporan tidak akan dobel.`);
  return { ok: true, data: { id: sent.data.id, message: 'Laporan terkirim. Kantor akan memutuskan di Back Office; statusnya tampil di Laporan Saya.' } };
}
