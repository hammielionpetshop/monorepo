import { POS_SO_CLOSED_MESSAGE, posStockOpnameClosedFor } from "@/lib/pos-stock-opname-switch";
import { cookies } from "next/headers";
import { serviceProductMessage } from '@/lib/service-product-guard'
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyAccessToken } from "@/lib/auth";
import { db } from "@/lib/db";
import { stockOpnames, stockOpnameItems, like, desc, sql } from "@/lib/db";
import { getPosBranchId } from "@/lib/pos-branch";
import { computeItemVariance } from "@/lib/services/stock-opname";
import { resolveSnapshotQty } from "@/lib/so-count-snapshot";

export const dynamic = "force-dynamic";

const submitSchema = z.object({
  shiftId: z.coerce.number().int().positive().optional(),
  type: z.enum(["DAILY", "FULL"]),
  method: z.enum(["MANUAL", "BEST_SELLER", "SOLD_TODAY", "BY_CATEGORY"]).optional(),
  notes: z.string().max(500).optional(),
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        uomId: z.coerce.number().int().positive(),
        physicalQty: z.coerce.number().min(0),
        snapshotToken: z.string().min(1, "Snapshot hitungan wajib ada"),
      }),
    )
    .min(1, "Minimal satu item harus dihitung"),
});

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function generateSONumber(tx: Tx) {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const prefix = `SO-${dateStr}-`;
  // Advisory lock supaya submit bersamaan tidak menghasilkan nomor urut yang sama
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('pos_so_number'))`);
  const [last] = await tx
    .select({ soNumber: stockOpnames.soNumber })
    .from(stockOpnames)
    .where(like(stockOpnames.soNumber, `${prefix}%`))
    .orderBy(desc(stockOpnames.soNumber))
    .limit(1);
  const lastSeq = last
    ? Number.parseInt(last.soNumber.slice(prefix.length), 10)
    : 0;
  const nextSeq = (Number.isNaN(lastSeq) ? 0 : lastSeq) + 1;
  return `${prefix}${String(nextSeq).padStart(4, "0")}`;
}

export async function POST(req: NextRequest) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("accessToken")?.value;
    const payload = token ? await verifyAccessToken(token) : null;

    if (!payload) {
      return NextResponse.json(
        { error: "Sesi tidak valid, silakan login kembali" },
        { status: 401 },
      );
    }

    // Saklar "Sembunyikan SO di POS" (Penjaga Produk SO-6): kasir tidak membuat SO baru di POS lagi.
    if (await posStockOpnameClosedFor(payload.role)) {
      return NextResponse.json({ error: POS_SO_CLOSED_MESSAGE }, { status: 403 });
    }

    const contentType = req.headers.get("content-type");
    if (!contentType?.includes("application/json")) {
      return NextResponse.json(
        { error: "Content-Type harus application/json" },
        { status: 415 },
      );
    }

    const body = await req.json();
    const parsed = submitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data tidak valid" },
        { status: 400 },
      );
    }

    const branchId = getPosBranchId(payload, cookieStore);
    const actorId = payload.userId;
    const { shiftId, type, method, notes, items } = parsed.data;

    const serviceMessage = await serviceProductMessage(items.map((item) => item.productId));
    if (serviceMessage) return NextResponse.json({ error: serviceMessage }, { status: 400 });

    const result = await db.transaction(async (tx) => {
      const soNum = await generateSONumber(tx);
      const [header] = await tx
        .insert(stockOpnames)
        .values({
          soNumber: soNum,
          branchId,
          shiftId: shiftId ?? null,
          type,
          method: method ?? null,
          status: "PENDING",
          createdById: actorId,
          notes: notes ?? null,
        })
        .returning();

      for (const item of items) {
        const systemQtyOverride = await resolveSnapshotQty(item.snapshotToken, {
          branchId: Number(branchId),
          productId: item.productId,
          uomId: item.uomId,
        });

        if (systemQtyOverride === null) {
          throw new Error("INVALID_SNAPSHOT");
        }

        const variance = await computeItemVariance(tx, branchId, {
          productId: item.productId,
          uomId: item.uomId,
          physicalQty: item.physicalQty,
          systemQtyOverride,
        });

        // Selisih & alasan tidak diperlihatkan ke kasir — admin meninjau saat approval
        await tx.insert(stockOpnameItems).values({
          soId: header.id,
          productId: item.productId,
          uomId: item.uomId,
          systemQty: variance.systemQty,
          physicalQty: variance.physicalQty,
          varianceQty: variance.varianceQty,
          varianceCostValue: variance.varianceCostValue,
          varianceReason: null,
        });
      }

      return header;
    });

    return NextResponse.json(
      {
        success: true,
        so: result,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof Error && error.message === "INVALID_SNAPSHOT") {
      return NextResponse.json(
        { error: "Snapshot hitungan tidak valid atau kedaluwarsa, silakan hitung ulang produk tersebut" },
        { status: 400 },
      );
    }
    console.error("POS stock opname submit error:", error);
    return NextResponse.json(
      { error: "Gagal menyimpan stock opname" },
      { status: 500 },
    );
  }
}
