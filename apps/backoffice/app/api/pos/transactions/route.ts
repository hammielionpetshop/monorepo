import { StockConflictError } from '@/lib/services/stock-validation'
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyAccessToken } from "@/lib/auth";
import { hasPermission } from "@/lib/authz";
import { db, shifts, shiftCashierSessions, interBranchTransfers, transactions, customers, eq, and } from "@/lib/db";
import { getPosBranchId } from "@/lib/pos-branch";
import { TransactionService } from "@/lib/services/transaction-service";
import { GroomingOrderError, GROOMING_CONDITION_MAX, DELIVERY_ADDRESS_MAX } from "@/lib/services/grooming-order-service";
import { LineDiscountError } from "@/lib/services/line-discount-service";
import { PromoSaleError } from "@/lib/services/promo-sale-service";
import { MANUAL_DISCOUNT_NOTE_MAX } from "@/lib/manual-discount";
import { DeliveryMethodError, resolveSaleDeliveryMethod } from "@/lib/delivery-method";
import { getDeliverySettings } from "@/lib/delivery-method-server";
import { BelowCostSaleError } from "@/lib/below-cost";

const transactionSchema = z.object({
  branchId: z.number().int().positive(),
  shiftId: z.number().int().positive(),
  cashierId: z.number().int().positive(),
  customerId: z.number().int().nullable().optional(),
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        productName: z.string().optional(),
        uomId: z.number().int().positive(),
        uomCode: z.string().optional(),
        qty: z.number().int().positive(),
        unitPrice: z.number().int().nonnegative(),
        priceTier: z.string(),
        discountAmount: z.number().int().nonnegative(),
        subtotal: z.number().int().nonnegative(),
        isOwnerOverride: z.boolean().optional(),
        // Diskon per barang yang diketik kasir. Aturannya diperiksa mesin diskon manual di
        // TransactionService; `discountAmount` & `subtotal` baris harus cocok dengannya.
        manualDiscount: z
          .object({
            amount: z.number().int().positive('Potongan harus angka rupiah lebih dari 0'),
            reasonCode: z.string().trim().min(1, 'Pilih alasan diskon').max(30),
            reasonNote: z.string().trim().max(MANUAL_DISCOUNT_NOTE_MAX, 'Catatan alasan terlalu panjang').optional().nullable(),
            // Mode PERSEN: persen bulat 1–100 (untuk ditampilkan). Server mencocokkannya dengan
            // amount di mesin diskon (checkManualDiscountLine). Absen = diskon rupiah.
            percent: z.number().int().min(1).max(100).optional().nullable(),
          })
          .optional(),
        // Promo otomatis baris ini menurut layar. Server menghitung ulang dengan mesin promo
        // dan menolak nota bila berbeda (lihat promo-sale-service).
        promo: z
          .object({
            promoId: z.number().int().positive(),
            amount: z.number().int().positive(),
            // Baris hadiah gratis (beli X gratis Y): WAJIB diteruskan apa adanya. Tanpa field ini
            // Zod membuangnya, server mengira baris hadiah = barang beli berpromo, lalu menolak
            // nota dengan "promo sudah tidak berlaku". Lihat promo-judge (giftIdx).
            gift: z.boolean().optional(),
          })
          .optional(),
        // Baris jasa dari tab Grooming: kucing, groomer, dan kondisi kucing saat diterima.
        grooming: z
          .object({
            petId: z.number().int().positive(),
            groomerId: z.number().int().positive(),
            condition: z.string().trim().min(1, 'Kondisi kucing wajib diisi').max(GROOMING_CONDITION_MAX, 'Kondisi kucing terlalu panjang'),
            // Grooming Ditahan yang dibuatkan nota. WAJIB tercantum di sini — tanpa field ini Zod
            // membuangnya dan tahanannya tidak pernah tertutup (lihat grooming-hold-service).
            holdId: z.number().int().positive().optional().nullable(),
            // Grooming yang dikerjakan selama kucing menginap (lihat hotel-stay-service).
            stayGroomingId: z.number().int().positive().optional().nullable(),
          })
          .optional(),
        // Baris Hotel Kucing (Keluar & Bayar). Tanpa ini server menolak jasa penitipan.
        hotel: z.object({ stayId: z.number().int().positive() }).optional().nullable(),
        // Baris ongkir antar (kurir cabang); alamat hanya untuk delivery grooming (tab Grooming). Kurir tahap 3: kasir
        // tidak memilih pengantar — yang mengantar dicatat HRIS Antar Sendiri. Kasir lama yang masih mengirim id diabaikan.
        delivery: z
          .object({
            courierId: z.number().int().positive().optional().nullable(),
            address: z.string().trim().max(DELIVERY_ADDRESS_MAX, 'Alamat terlalu panjang').optional().nullable(),
            freeShipping: z.boolean().optional(),
          })
          .optional(),
      }),
    )
    .min(1),
  payments: z.array(
    z.object({
      paymentMethodId: z.number().int().positive(),
      amount: z.number().int().nonnegative(),
      referenceNumber: z.string().nullable().optional(),
    }),
  ),
  totals: z.object({
    subtotal: z.number().int().nonnegative(),
    discountTotal: z.number().int().nonnegative(),
    grandTotal: z.number().int().nonnegative(),
    itemCount: z.number().int().nonnegative().optional(),
  }),
  amountPaid: z.number().int().nonnegative(),
  change: z.number().int().nonnegative(),
  dueAt: z.string().nullable().optional(),
  // PO Internal (IBT) yang sedang diproses jadi transaksi ini. Ada -> transaksi ditandai
  // saleType BULK & IBT-nya ditautkan/auto-approve oleh TransactionService (jalur sama
  // dengan Bulk Sale di backoffice).
  sourceIbtId: z.number().int().positive().nullable().optional(),
  // Cara kirim nota berpelanggan (Ambil sendiri / Kurir cabang / Truk Gudang). Aturannya di
  // resolveSaleDeliveryMethod; nota Umum & PO Internal diabaikan.
  deliveryMethod: z.string().nullable().optional(),
  // Kunci idempotensi per percobaan checkout. Klien mengirim nilai yang sama saat mengulang
  // pembayaran, jadi request yang sebenarnya sudah tersimpan tidak tercatat dua kali.
  clientRequestId: z
    .string()
    .regex(/^[A-Za-z0-9-]{8,64}$/, "clientRequestId tidak valid")
    .optional(),
});

type ReplayCheck =
  | { kind: "none" }
  | { kind: "replay"; transaction: typeof transactions.$inferSelect }
  | { kind: "conflict" };

async function findExistingByRequestId(
  clientRequestId: string,
  branchId: number,
  cashierId: number,
): Promise<ReplayCheck> {
  const existing = await db.query.transactions.findFirst({
    where: eq(transactions.clientRequestId, clientRequestId),
  });
  if (!existing) return { kind: "none" };
  if (existing.branchId !== branchId || existing.cashierId !== cashierId) {
    return { kind: "conflict" };
  }
  return { kind: "replay", transaction: existing };
}

function replayResponse(check: ReplayCheck) {
  if (check.kind === "conflict") {
    return NextResponse.json(
      { error: "Kunci transaksi sudah dipakai sesi lain, muat ulang halaman kasir" },
      { status: 409 },
    );
  }
  if (check.kind === "replay") {
    return NextResponse.json({
      success: true,
      replayed: true,
      message: "Transaksi ini sudah tersimpan sebelumnya",
      transaction: check.transaction,
    });
  }
  return null;
}

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let replayKey: { clientRequestId: string; branchId: number; cashierId: number } | null = null;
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

    const contentType = req.headers.get("content-type");
    if (!contentType?.includes("application/json")) {
      return NextResponse.json(
        { error: "Content-Type harus application/json" },
        { status: 415 },
      );
    }

    const body = await req.json();
    const result = transactionSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        {
          error:
            result.error.issues[0]?.message ?? "Data transaksi tidak valid",
          details: result.error.format(),
        },
        { status: 400 },
      );
    }

    const effectiveBranchId = getPosBranchId(payload, cookieStore);
    if (result.data.branchId !== effectiveBranchId) {
      return NextResponse.json(
        { error: "Cabang transaksi tidak sesuai dengan sesi POS" },
        { status: 403 },
      );
    }

    if (result.data.cashierId !== payload.userId) {
      return NextResponse.json(
        { error: "ID kasir tidak sesuai dengan sesi login" },
        { status: 403 },
      );
    }

    if (result.data.clientRequestId) {
      replayKey = {
        clientRequestId: result.data.clientRequestId,
        branchId: effectiveBranchId,
        cashierId: payload.userId,
      };
      const replay = replayResponse(
        await findExistingByRequestId(replayKey.clientRequestId, replayKey.branchId, replayKey.cashierId),
      );
      if (replay) return replay;
    }

    const shift = await db.query.shifts.findFirst({
      where: and(
        eq(shifts.id, result.data.shiftId),
        eq(shifts.branchId, effectiveBranchId),
        eq(shifts.status, "OPEN"),
      ),
    });

    if (!shift) {
      return NextResponse.json(
        { error: "Shift tidak aktif untuk cabang POS ini" },
        { status: 400 },
      );
    }

    const activeSession = await db
      .select({ cashierId: shiftCashierSessions.cashierId })
      .from(shiftCashierSessions)
      .where(
        and(
          eq(shiftCashierSessions.shiftId, result.data.shiftId),
          eq(shiftCashierSessions.cashierId, payload.userId),
          eq(shiftCashierSessions.status, "ACTIVE"),
        ),
      )
      .limit(1);

    if (activeSession.length === 0) {
      return NextResponse.json(
        { error: "Kasir tidak aktif pada shift ini" },
        { status: 403 },
      );
    }

    // Transaksi dari PO Internal: gate permission + validasi tautan sumber. Sengaja meniru
    // pre-check di `app/api/bo/bulk-sales/route.ts` — race konversi-dobel yang lolos di sini
    // tetap ditangkap TransactionService (SOURCE_IBT_ALREADY_CONVERTED, dibalas 409 di bawah).
    if (result.data.sourceIbtId) {
      if (!hasPermission(payload, "internal_transfer.process_pos")) {
        return NextResponse.json(
          { error: "Akses ditolak untuk memproses PO Internal di kasir" },
          { status: 403 },
        );
      }

      const [ibt] = await db
        .select({
          id: interBranchTransfers.id,
          sourceBranchId: interBranchTransfers.sourceBranchId,
          status: interBranchTransfers.status,
          convertedTransactionId: interBranchTransfers.convertedTransactionId,
        })
        .from(interBranchTransfers)
        .where(eq(interBranchTransfers.id, result.data.sourceIbtId))
        .limit(1);

      if (!ibt) {
        return NextResponse.json(
          { error: "PO Internal sumber tidak ditemukan" },
          { status: 400 },
        );
      }
      if (ibt.sourceBranchId !== effectiveBranchId) {
        return NextResponse.json(
          { error: "Cabang transaksi harus sama dengan cabang pengirim PO Internal" },
          { status: 400 },
        );
      }
      if (ibt.status === "CANCELLED") {
        return NextResponse.json(
          { error: "PO Internal sudah dibatalkan, tidak bisa diproses" },
          { status: 400 },
        );
      }
      if (ibt.convertedTransactionId) {
        return NextResponse.json(
          { error: "PO Internal ini sudah pernah diproses menjadi transaksi" },
          { status: 409 },
        );
      }
    }

    // Pengaman transfer internal: menjual ke pelanggan cabang internal TANPA lewat "Impor PO
    // Internal" (sourceIbtId kosong) membuat barang keluar sebagai penjualan retail biasa —
    // stok cabang tujuan tidak pernah bertambah dan transfernya tak tercatat. Blokir total;
    // kasir wajib memprosesnya lewat PO Internal. Jalur impor yang sah selalu mengisi
    // sourceIbtId sekaligus pelanggan internalnya, jadi otomatis lolos.
    if (result.data.customerId && !result.data.sourceIbtId) {
      const [cust] = await db
        .select({ isInternalBranch: customers.isInternalBranch })
        .from(customers)
        .where(eq(customers.id, result.data.customerId))
        .limit(1);
      if (cust?.isInternalBranch) {
        return NextResponse.json(
          {
            error:
              'Pelanggan ini cabang internal. Transaksi ke cabang internal harus diproses lewat "Impor PO Internal", bukan penjualan manual — supaya stok cabang tujuan bertambah dan transfernya tercatat.',
          },
          { status: 400 },
        );
      }
    }

    const deliveryMethod = resolveSaleDeliveryMethod({
      customerId: result.data.customerId,
      sourceIbtId: result.data.sourceIbtId,
      hasCourierLine: result.data.items.some((i) => i.delivery != null),
      hasGrooming: result.data.items.some((i) => i.grooming != null || i.hotel != null),
      // Kasir POS: semua nota menjawab langkah Pengiriman, termasuk nota Umum.
      everyNota: true,
      requested: result.data.deliveryMethod,
      required: result.data.sourceIbtId == null && (await getDeliverySettings()).required,
    });

    const transaction = await TransactionService.createTransaction({
      ...result.data,
      branchId: effectiveBranchId,
      cashierId: payload.userId,
      saleType: result.data.sourceIbtId ? "BULK" : "RETAIL",
      // Kasir tidak boleh menjual di bawah modal (promo resmi dikecualikan) — hubungi kantor.
      belowCostPolicy: "REJECT",
      sourceIbtId: result.data.sourceIbtId ?? null,
      deliveryMethod,
      clientRequestId: result.data.clientRequestId ?? null,
      // IBT berhenti di APPROVED (blok atas TransactionService) — ship ke IN_TRANSIT tidak
      // lagi otomatis, kasir mengonfirmasi manual lewat PATCH /api/pos/internal-po/[id]/ship
      // (task kanban #38 Bagian C).
    });

    return NextResponse.json(
      {
        success: true,
        message: "Transaksi berhasil disimpan",
        transaction,
      },
      { status: 201 },
    );
  } catch (error: unknown) {
    if (error instanceof DeliveryMethodError) return NextResponse.json({ error: error.message, code: "DELIVERY_METHOD" }, { status: error.status })
    if (error instanceof StockConflictError) return NextResponse.json({ error: error.message }, { status: 409 })
    if (error instanceof GroomingOrderError) return NextResponse.json({ error: error.message }, { status: error.status })
    if (error instanceof LineDiscountError) return NextResponse.json({ error: error.message }, { status: error.status })
    if (error instanceof BelowCostSaleError) return NextResponse.json({ error: error.message, code: error.code, lines: error.lines }, { status: error.status })
    if (error instanceof PromoSaleError) return NextResponse.json({ error: error.message, code: error.code }, { status: error.status })
    // Race konversi-dobel PO Internal yang lolos pre-check: IBT baru dikonversi transaksi
    // lain saat kita di dalam transaksi DB -> service melempar & rollback. 409, bukan 500.
    if (error instanceof Error && error.message === "SOURCE_IBT_ALREADY_CONVERTED") {
      return NextResponse.json(
        { error: "PO Internal ini baru saja diproses oleh transaksi lain" },
        { status: 409 },
      );
    }
    // Dua request berkunci sama tiba bersamaan: yang kalah menabrak unique index lalu
    // rollback. Kembalikan transaksi pemenangnya, bukan 500 yang memancing kasir mengulang.
    if (replayKey) {
      try {
        const replay = replayResponse(
          await findExistingByRequestId(replayKey.clientRequestId, replayKey.branchId, replayKey.cashierId),
        );
        if (replay) return replay;
      } catch (lookupError) {
        console.error("Replay lookup error:", lookupError);
      }
    }
    console.error("Create transaction API error:", error);
    return NextResponse.json(
      { error: "Gagal menyimpan transaksi" },
      { status: 500 },
    );
  }
}
