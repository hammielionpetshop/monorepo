import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeInternalHrisAccount } from '@/lib/internal-gate';
import { serviceProductMessage } from '@/lib/service-product-guard';
import {
  assertUnitsBelong, createDamagedReport, damagedReportByClientRef, DamagedReportError, NEW_DAMAGED_REASONS, saveDamagedPhoto,
} from '@/lib/services/damaged-goods-report';

export const dynamic = 'force-dynamic';

const id = z.number().int().positive();
const payloadSchema = z.object({
  branchId: id,
  reason: z.enum(NEW_DAMAGED_REASONS),
  notes: z.string().max(500).optional(),
  employeeId: id,
  employeeName: z.string().min(1).max(150),
  clientRef: z.string().min(8).max(80),
  items: z.array(z.object({ productId: id, uomId: id, qty: z.number().int().positive().max(100_000) })).min(1).max(20),
});

/**
 * Pintu internal HRIS: Laporan Barang Rusak dari HP karyawan (Penjaga Produk SO-6, spec §12). Multipart:
 * `payload` (JSON) + `photo_<i>` satu foto per barang (wajib). Hak melapor (karyawan aktif berpenempatan di cabang,
 * B1) diperiksa HRIS sebelum memanggil. Laporan masuk PENDING ke antrean persetujuan yang sama dengan POS; stok baru
 * dipotong saat disetujui. Jawaban tanpa angka stok.
 */
export async function POST(req: NextRequest) {
  const actor = await authorizeInternalHrisAccount(req);
  if (actor instanceof NextResponse) return actor;
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: 'Data tidak valid.' }, { status: 400 });
  let raw: unknown = null;
  try { raw = JSON.parse(String(form.get('payload') ?? '')); } catch { /* ditolak di bawah */ }
  const parsed = payloadSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'Data laporan tidak valid.' }, { status: 400 });
  const data = parsed.data;
  const photos = data.items.map((_, i) => form.get(`photo_${i}`));
  if (photos.some((p) => !(p instanceof File) || p.size === 0)) {
    return NextResponse.json({ error: 'Foto wajib diisi untuk setiap barang.' }, { status: 400 });
  }
  try {
    // Kiriman ulang (jawaban sebelumnya tidak sampai ke HRIS): kembalikan laporan yang ada tanpa menyimpan foto lagi.
    const same = await damagedReportByClientRef(data.clientRef)
    if (same) return NextResponse.json({ ok: true, id: same.id, status: same.status, repeated: true })
    const serviceMessage = await serviceProductMessage(data.items.map((i) => i.productId));
    if (serviceMessage) return NextResponse.json({ error: serviceMessage }, { status: 400 });
    await assertUnitsBelong(data.items);
    const urls: string[] = [];
    for (const photo of photos as File[]) urls.push(await saveDamagedPhoto(photo));
    const { header, repeated } = await createDamagedReport({
      branchId: data.branchId,
      reason: data.reason,
      notes: data.notes ?? null,
      items: data.items.map((item, i) => ({ ...item, photoUrl: urls[i] })),
      reporter: { kind: 'HRIS', employeeId: data.employeeId, employeeName: data.employeeName },
      clientRef: data.clientRef,
    });
    return NextResponse.json({ ok: true, id: header.id, status: header.status, repeated }, { status: repeated ? 200 : 201 });
  } catch (error) {
    if (error instanceof DamagedReportError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error('Laporan barang rusak HRIS gagal:', error);
    return NextResponse.json({ error: 'Gagal menyimpan laporan barang rusak.' }, { status: 500 });
  }
}
