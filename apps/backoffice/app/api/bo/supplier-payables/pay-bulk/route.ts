import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/authz";
import { resolvePaidAt } from "@/lib/payment-date";
import { proofPhotoUrlSchema } from "@/lib/proof-photo";
import { loadPendingPriceEstimates } from "@/lib/po-pending-estimate";
import { planSupplierBulkPayment } from "@/lib/supplier-payable-alloc";
import { PaymentSourceError, assertPaymentSource } from "../_source";
import {
  PAYMENT_METHOD_SALDO,
  SYSTEM_PAYMENT_METHODS,
  lockSupplier,
  supplierCreditBalance,
} from "@/lib/services/supplier-return-service";
import {
  db,
  purchaseOrders,
  supplierPayables,
  supplierPayablePayments,
  supplierCreditEntries,
  eq,
  and,
  inArray,
  sql,
} from "@/lib/db";

/**
 * Hutang Supplier Tahap 2 — bayar banyak tagihan satu supplier di satu cabang sekaligus.
 * Spec: docs/work/specs/2026-12-08-hutang-supplier-per-supplier-design.md (Tahap 2).
 * Semua tagihan ditulis dalam satu transaksi: gagal satu = tidak ada yang tersimpan.
 */
const bulkSchema = z.object({
  supplierId: z.number().int().positive(),
  branchId: z.number().int().positive(),
  payableIds: z
    .array(z.number().int().positive())
    .min(1, "Centang dulu tagihan yang dibayar")
    .max(200, "Terlalu banyak tagihan sekaligus (maks. 200)"),
  /** Uang (tunai/transfer) yang dibayarkan; 0 bila seluruhnya dari saldo supplier. */
  amount: z.number().int().min(0, "Nominal tidak boleh minus"),
  useSupplierCredit: z.boolean().optional(),
  /** Saldo yang terlihat di layar saat menyimpan — ditolak bila saldo di server sudah berubah. */
  expectedCredit: z.number().int().min(0).optional(),
  method: z.string().trim().max(20).optional(),
  moneyPlaceId: z.number().int().positive().optional(),
  referenceNumber: z.string().max(100).optional(),
  note: z.string().max(500).optional(),
  proofPhotoUrl: proofPhotoUrlSchema,
  paidDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal bayar tidak valid")
    .optional(),
});

class BulkPayError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function POST(req: Request) {
  try {
    const gate = await requirePermission("payable.pay");
    if (gate instanceof NextResponse) return gate;
    const payload = gate;

    if (!req.headers.get("content-type")?.includes("application/json")) {
      return NextResponse.json(
        { error: "Content-Type harus application/json" },
        { status: 415 },
      );
    }

    const parsed = bulkSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data pembayaran tidak valid" },
        { status: 400 },
      );
    }
    const data = parsed.data;
    const useCredit = data.useSupplierCredit === true;
    const payableIds = [...new Set(data.payableIds)];

    if (payload.branchScope !== "ALL" && data.branchId !== payload.branchId) {
      return NextResponse.json({ error: "Akses ditolak" }, { status: 403 });
    }
    if (!useCredit && data.amount <= 0) {
      return NextResponse.json(
        { error: "Isi nominal yang dibayarkan" },
        { status: 400 },
      );
    }
    const method = data.method?.trim() ?? "";
    if (data.amount > 0) {
      if (!method) {
        return NextResponse.json({ error: "Metode pembayaran wajib diisi" }, { status: 400 });
      }
      if (SYSTEM_PAYMENT_METHODS.includes(method.toUpperCase())) {
        return NextResponse.json({ error: "Metode pembayaran tidak valid" }, { status: 400 });
      }
    }

    const paidAt = resolvePaidAt(data.paidDate, new Date());
    if (!paidAt) {
      return NextResponse.json(
        { error: "Tanggal bayar tidak boleh melewati hari ini" },
        { status: 400 },
      );
    }

    const result = await db.transaction(async (tx) => {
      // Saldo supplier dikunci lebih dulu (urutan kunci sama dengan bayar per tagihan & retur).
      if (useCredit) await lockSupplier(tx, data.supplierId);

      // Kunci baris tagihan saja (FOR UPDATE tanpa join), lalu ambil No. PO & cabangnya.
      const locked = await tx
        .select({
          id: supplierPayables.id,
          poId: supplierPayables.poId,
          supplierId: supplierPayables.supplierId,
          totalAmount: supplierPayables.totalAmount,
          paidAmount: supplierPayables.paidAmount,
          status: supplierPayables.status,
          createdAt: supplierPayables.createdAt,
        })
        .from(supplierPayables)
        .where(inArray(supplierPayables.id, payableIds))
        .for("update");
      const poRows = locked.length === 0 ? [] : await tx
        .select({ id: purchaseOrders.id, poNumber: purchaseOrders.poNumber, branchId: purchaseOrders.branchId })
        .from(purchaseOrders)
        .where(inArray(purchaseOrders.id, locked.map((r) => r.poId)));
      const poById = new Map(poRows.map((po) => [po.id, po]));
      const rows = locked.map((r) => ({
        ...r,
        poNumber: poById.get(r.poId)?.poNumber ?? `#${r.id}`,
        branchId: poById.get(r.poId)?.branchId ?? null,
      }));

      if (rows.length !== payableIds.length)
        throw new BulkPayError("Sebagian tagihan tidak ditemukan, muat ulang halaman", 404);
      for (const r of rows) {
        if (r.supplierId !== data.supplierId || r.branchId !== data.branchId)
          throw new BulkPayError("Tagihan bukan milik supplier/cabang ini", 400);
        if (r.status !== "UNPAID" && r.status !== "PARTIAL")
          throw new BulkPayError(`Tagihan ${r.poNumber} sudah lunas atau ditutup, muat ulang halaman`, 409);
      }
      const pending = await loadPendingPriceEstimates(rows.map((r) => r.poId));
      const waiting = rows.find((r) => (pending.get(r.poId)?.pendingItems ?? 0) > 0);
      if (waiting)
        throw new BulkPayError(`Tagihan ${waiting.poNumber} masih menunggu harga faktur`, 400);

      const balance = useCredit ? await supplierCreditBalance(tx, data.supplierId) : 0;
      const plan = planSupplierBulkPayment(
        rows.map((r) => ({
          id: r.id,
          createdAt: r.createdAt,
          remaining: Math.max(Number(r.totalAmount) - Number(r.paidAmount), 0),
        })),
        data.amount,
        balance,
      );

      if (useCredit && data.expectedCredit !== undefined && plan.creditUsed !== data.expectedCredit)
        throw new BulkPayError("Saldo supplier sudah berubah, muat ulang halaman", 409);
      if (plan.cashOver > 0)
        throw new BulkPayError("Nominal melebihi sisa tagihan yang dicentang", 400);
      if (plan.allocations.length === 0)
        throw new BulkPayError("Tidak ada yang dibayar", 400);

      const sourcePlaceId =
        plan.cashUsed > 0 ? await assertPaymentSource(tx, method, data.moneyPlaceId) : null;

      const poNumberById = new Map(rows.map((r) => [r.id, r.poNumber]));
      const paymentIds: number[] = [];
      for (const a of plan.allocations) {
        const pay = a.credit + a.cash;
        const [updated] = await tx
          .update(supplierPayables)
          .set({
            paidAmount: sql`${supplierPayables.paidAmount} + ${pay}`,
            status: sql`CASE WHEN ${supplierPayables.paidAmount} + ${pay} >= ${supplierPayables.totalAmount} THEN 'PAID' ELSE 'PARTIAL' END`,
          })
          .where(
            and(
              eq(supplierPayables.id, a.payableId),
              sql`${supplierPayables.status} NOT IN ('PAID', 'WAIVED')`,
              sql`${supplierPayables.paidAmount} + ${pay} <= ${supplierPayables.totalAmount}`,
            ),
          )
          .returning({ id: supplierPayables.id });
        if (!updated) throw new BulkPayError("Sisa hutang sudah berubah, muat ulang halaman", 409);

        if (a.credit > 0) {
          const [payment] = await tx
            .insert(supplierPayablePayments)
            .values({
              payableId: a.payableId,
              amount: a.credit,
              method: PAYMENT_METHOD_SALDO,
              referenceNumber: null,
              note: data.note ?? null,
              proofPhotoUrl: null,
              moneyPlaceId: null,
              paidById: payload.userId,
              paidAt,
            })
            .returning({ id: supplierPayablePayments.id });
          await tx.insert(supplierCreditEntries).values({
            supplierId: data.supplierId,
            amount: -a.credit,
            sourceType: "PAKAI",
            payablePaymentId: payment.id,
            note: `Dipakai untuk tagihan ${poNumberById.get(a.payableId)}`,
            createdById: payload.userId,
            createdAt: paidAt,
          });
          paymentIds.push(payment.id);
        }
        if (a.cash > 0) {
          const [payment] = await tx
            .insert(supplierPayablePayments)
            .values({
              payableId: a.payableId,
              amount: a.cash,
              method,
              referenceNumber: data.referenceNumber ?? null,
              note: data.note ?? null,
              proofPhotoUrl: data.proofPhotoUrl ?? null,
              moneyPlaceId: sourcePlaceId,
              paidById: payload.userId,
              paidAt,
            })
            .returning({ id: supplierPayablePayments.id });
          paymentIds.push(payment.id);
        }
      }

      return {
        paymentIds,
        paidBills: plan.allocations.filter((a) => a.remainingAfter === 0).length,
        partialBills: plan.allocations.filter((a) => a.remainingAfter > 0).length,
        creditUsed: plan.creditUsed,
        cashUsed: plan.cashUsed,
        shortBy: plan.shortBy,
      };
    });

    return NextResponse.json(
      { success: true, message: "Pembayaran supplier berhasil dicatat", ...result },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof PaymentSourceError || error instanceof BulkPayError) {
      return NextResponse.json(
        { error: error.message },
        { status: error instanceof BulkPayError ? error.status : 400 },
      );
    }
    console.error("Bulk supplier payment error:", error);
    return NextResponse.json(
      { error: "Gagal mencatat pembayaran supplier" },
      { status: 500 },
    );
  }
}
