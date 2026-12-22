import { loadUomRatios, planIbtPriceSync } from './ibt-bulk-sale-match';
import { db, transactions, transactionItems, transactionPayments, paymentMethods, customerDebts, products, productUomConversions, productUomCosts, stockShortfalls, auditLogs, ownerPriceOverrides, interBranchTransfers, interBranchTransferItems, customerOrders, eq, and, inArray, sql } from '../db';
import { StockService } from './stock-service';
import { lockProductStocks } from './stock-lock'
import { stockQtyBase, StockConflictError, ServiceProductStockError } from './stock-validation'
import { HOTEL_KIND, isServiceKind } from '../product-kind'
import { completeHotelStayInTx, lockHotelStaysForNotaInTx } from './hotel-stay-service'
import { isOngkirKind } from '../ongkir'
import { assertManualDiscounts, recordManualDiscountInTx } from './line-discount-service'
import { judgeSalePromos, recordPromoDiscountInTx, recordPromoUsageInTx } from './promo-sale-service'
import { attachGroomingOrderInTx, attachDeliveryInTx, GroomingOrderError } from './grooming-order-service'
import { lockGroomingHoldForNotaInTx, markGroomingHoldConvertedInTx } from './grooming-hold-service'
import { applyDepositToOpenDebtsInTx } from './customer-deposit-service'
import { BelowCostSaleError, findBelowCostLines, unitCostFor, type BelowCostPolicy } from '../below-cost'

export function generateTrxNumber() {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  return `TRX-${date}-${random}`;
}

/**
 * Nomor acak 4 angka per hari bisa kembar: dengan ±300 transaksi sehari itu terjadi beberapa
 * kali per hari, dan kasir melihat "Gagal menyimpan transaksi" lalu harus mengulang. Tabrakan
 * itu dikenali dari NAMA constraint-nya — unique index lain di tabel ini
 * (`uq_transactions_client_request_id`, kunci idempotensi checkout) berarti hal yang berbeda
 * dan tidak boleh ikut dicoba ulang.
 */
const TRX_NUMBER_CONSTRAINT = 'transactions_trx_number_unique'
const TRX_NUMBER_ATTEMPTS = 5

export function isTrxNumberCollision(error: unknown): boolean {
  let current: unknown = error
  for (let depth = 0; depth < 4 && typeof current === 'object' && current !== null; depth++) {
    const e = current as { code?: unknown; constraint_name?: unknown; constraint?: unknown; cause?: unknown }
    if (e.code === '23505' && (e.constraint_name === TRX_NUMBER_CONSTRAINT || e.constraint === TRX_NUMBER_CONSTRAINT)) return true
    current = e.cause
  }
  return false
}

export class TransactionService {
  /**
   * Simpan transaksi. Bila nomor acaknya kembar, seluruh transaksi DB percobaan itu sudah
   * dibatalkan (belum ada stok/uang yang tercatat), jadi aman diulang dengan nomor baru.
   * Nomor kiriman klien (`localTrxNumber`) tidak diganti — tabrakannya bukan soal angka acak.
   */
  static async createTransaction(payload: any) {
    const maxAttempts = payload.localTrxNumber ? 1 : TRX_NUMBER_ATTEMPTS
    for (let attempt = 1; ; attempt++) {
      try {
        return await TransactionService.createTransactionAttempt(payload)
      } catch (error) {
        if (attempt < maxAttempts && isTrxNumberCollision(error)) continue
        throw error
      }
    }
  }

  private static async createTransactionAttempt(payload: any) {
    // Diskon per barang: server memeriksa ulang dengan mesin diskon manual sebelum apa pun
    // ditulis. Nota tanpa diskon per barang (cara lama: diskon total nota) lewat begitu saja.
    assertManualDiscounts(payload.items, payload.totals, { internalPo: payload.sourceIbtId != null })
    return await db.transaction(async (tx) => {
      const { branchId, shiftId, cashierId, items, payments, totals, amountPaid, change } = payload;

      // 1. Validate Total Payments
      const totalPaymentAmount = payments.reduce((sum: number, p: any) => sum + Number(p.amount), 0);
      if (totalPaymentAmount < Number(totals.grandTotal)) {
        throw new Error('Total pembayaran kurang dari nominal transaksi');
      }

      // 2. Validasi stok TIDAK memblokir — penjualan produk stok 0 diizinkan
      //    (oversell), stok minus tetap tercatat di productStocks. Peringatan
      //    ditampilkan di sisi kasir, bukan di sini.

      // 3. Create Transaction header
      const [trx] = await tx.insert(transactions).values({
        trxNumber: payload.localTrxNumber || generateTrxNumber(),
        branchId,
        shiftId,
        cashierId,
        customerId: payload.customerId || null,
        totalAmount: Math.round(Number(totals.subtotal)),
        discountAmount: Math.round(Number(totals.discountTotal)),
        taxAmount: 0,
        payableAmount: Math.round(Number(totals.grandTotal)),
        paidAmount: Math.round(Number(totalPaymentAmount)),
        changeAmount: Math.round(Number(change)),
        status: 'COMPLETED',
        saleType: payload.saleType === 'BULK' ? 'BULK' : 'RETAIL',
        sourceIbtId: payload.sourceIbtId ?? null,
        sourceOrderId: payload.sourceOrderId ?? null,
        clientRequestId: payload.clientRequestId ?? null,
        // Sudah diputuskan pemanggil lewat resolveSaleDeliveryMethod (lib/delivery-method).
        deliveryMethod: payload.deliveryMethod ?? null,
        createdOffline: payload.createdOffline ?? false,
        offlineTimestamp: payload.offlineTimestamp ?? null,
      }).returning();

      // Tautkan IBT sumber ke transaksi bulk sale hasil konversi (G4) — dipakai G5
      // untuk mencegah pemotongan stok gudang kedua saat ship. Hanya menautkan IBT yang
      // belum terkonversi agar tidak menimpa tautan lama.
      if (payload.sourceIbtId) {
        const linked = await tx
          .update(interBranchTransfers)
          .set({
            convertedTransactionId: trx.id,
            // Diproses via Bulk Sale = otomatis disetujui, tidak ada lagi approval manual
            // (approve hanya dilakukan lewat jalur ini sekarang, lihat internal-transfers/route.ts).
            status: 'APPROVED',
            approvedById: cashierId ?? null,
            // Cara kirim dipilih di layar yang sama dengan konsumen luar; disimpan di PO Internal (nota tetap kosong).
            ...(payload.sourceIbtDeliveryMethod ? { deliveryMethod: payload.sourceIbtDeliveryMethod } : {}),
          })
          .where(
            and(
              eq(interBranchTransfers.id, payload.sourceIbtId),
              sql`${interBranchTransfers.convertedTransactionId} IS NULL`
            )
          )
          .returning({ id: interBranchTransfers.id });

        // Hardening race konversi-dobel: 0 baris tertaut = IBT sudah dikonversi transaksi lain
        // di sela pre-check route → batalkan seluruh bulk sale (rollback) agar stok tak terpotong
        // dua kali. Pre-check di route menangkap kasus umum; guard ini menutup celah balapan.
        if (linked.length === 0) {
          throw new Error('SOURCE_IBT_ALREADY_CONVERTED');
        }

        // G7 — modal toko = harga jual gudang (R2a). Saat IBT baru dikonversi jadi bulk sale,
        // harga tagih tiap item IBT = harga jual nota ini (bukan HPP FIFO gudang), dikonversi ke
        // satuan baris IBT; produk tambahan di nota ikut jadi baris IBT. Lihat planIbtPriceSync.
        {
          const ibtItems = await tx
            .select({
              id: interBranchTransferItems.id,
              productId: interBranchTransferItems.productId,
              uomId: interBranchTransferItems.uomId,
              qtyRequested: interBranchTransferItems.qtyRequested,
            })
            .from(interBranchTransferItems)
            .where(eq(interBranchTransferItems.transferId, payload.sourceIbtId));

          const soldLines = items
            .filter((item: any) => item.productId != null)
            .map((item: any) => ({
              productId: Number(item.productId),
              uomId: Number(item.uomId),
              qty: Math.round(Number(item.qty)),
              lineTotal: Math.round(Number(item.subtotal)),
            }));

          const productIds = Array.from(
            new Set<number>([...ibtItems.map((i) => i.productId), ...soldLines.map((l: { productId: number }) => l.productId)])
          );
          const { ratioMap, baseUomByProduct } = await loadUomRatios(tx, productIds);
          const plan = planIbtPriceSync(ibtItems, soldLines, ratioMap, baseUomByProduct);

          for (const update of plan.updates) {
            await tx
              .update(interBranchTransferItems)
              .set({ costPriceAtTransfer: update.costPriceAtTransfer })
              .where(eq(interBranchTransferItems.id, update.id));
          }
          if (plan.inserts.length > 0) {
            await tx.insert(interBranchTransferItems).values(
              plan.inserts.map((insert) => ({
                transferId: payload.sourceIbtId,
                productId: insert.productId,
                uomId: insert.uomId,
                qtyRequested: 0,
                costPriceAtTransfer: insert.costPriceAtTransfer,
              }))
            );
          }
        }
      }

      // Tautkan customer_orders sumber ke transaksi bulk sale hasil konversi (Inisiatif #3 C5) —
      // hanya menautkan order yang masih PENDING agar tak menimpa order yang sudah diproses/ditolak.
      if (payload.sourceOrderId) {
        const linkedOrder = await tx
          .update(customerOrders)
          .set({
            status: 'CONFIRMED',
            convertedTransactionId: trx.id,
            processedById: cashierId ?? null,
            processedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(customerOrders.id, payload.sourceOrderId),
              eq(customerOrders.status, 'PENDING')
            )
          )
          .returning({ id: customerOrders.id });

        // Hardening race konversi-dobel (analog IBT di atas): 0 baris = order sudah diproses
        // transaksi lain di sela pre-check route → rollback seluruh bulk sale agar stok tak
        // terpotong dua kali & tak ada transaksi yatim tanpa tautan order.
        if (linkedOrder.length === 0) {
          throw new Error('SOURCE_ORDER_ALREADY_CONVERTED');
        }
      }

      // 3. Pre-fetch products, conversions, stock batches, and stock aggregates
      const productIds: number[] = Array.from(new Set(items.map((item: any) => Number(item.productId))));
      
      const fetchedProducts = productIds.length > 0 ? await tx
        .select()
        .from(products)
        .where(inArray(products.id, productIds)) : [];
      const productsMap = new Map(fetchedProducts.map((p: any) => [p.id, p]));

      const fetchedConversions = productIds.length > 0 ? await tx
        .select()
        .from(productUomConversions)
        .where(inArray(productUomConversions.productId, productIds)) : [];
      const conversionsMap = new Map(
        fetchedConversions.map((c: any) => [`${c.productId}_${c.uomId}`, c])
      );

      // Modal cost matrix cabang ini — untuk fallback HPP saat batch FIFO kosong/tanpa modal
      const fetchedUomCosts = productIds.length > 0 ? await tx
        .select()
        .from(productUomCosts)
        .where(
          and(
            eq(productUomCosts.branchId, branchId),
            inArray(productUomCosts.productId, productIds)
          )
        ) : [];
      const uomCostsByProduct = new Map<number, any[]>();
      for (const c of fetchedUomCosts) {
        const arr = uomCostsByProduct.get(c.productId) ?? [];
        arr.push(c);
        uomCostsByProduct.set(c.productId, arr);
      }

      // Larangan jual di bawah modal: dicek sebelum stok/promo disentuh. PO Internal (sumber IBT)
      // dan jasa tidak dicek. Kasir = tolak; Bulk Sale = boleh bila sudah 2× dikonfirmasi; antrean
      // POS desktop = hanya dicatat (penjualannya sudah terjadi di toko).
      const belowCostPolicy: BelowCostPolicy = payload.belowCostPolicy ?? 'REJECT'
      const belowCostLines = payload.sourceIbtId
        ? []
        : findBelowCostLines(
            items.filter((item: any) => !isServiceKind(productsMap.get(Number(item.productId))?.productKind)),
            (line) => {
              const product: any = productsMap.get(line.productId)
              return unitCostFor(
                uomCostsByProduct.get(line.productId) ?? [],
                line.uomId,
                product?.baseUomId ?? null,
                (uomId) => {
                  const ratio = Number((conversionsMap.get(`${line.productId}_${uomId}`) as any)?.ratio)
                  return ratio > 0 ? ratio : null
                },
              )
            },
          )
      if (belowCostLines.length > 0) {
        if (belowCostPolicy === 'REJECT') throw new BelowCostSaleError(belowCostLines)
        await tx.insert(auditLogs).values({
          branchId,
          userId: cashierId ?? null,
          action: 'BELOW_COST_SALE',
          tableName: 'transactions',
          recordId: String(trx.id),
          newData: JSON.stringify({
            trxNumber: trx.trxNumber,
            policy: belowCostPolicy,
            totalLoss: belowCostLines.reduce((sum, l) => sum + l.loss, 0),
            lines: belowCostLines,
          }),
        })
      }

      await lockProductStocks(tx, branchId, productIds)

      // Promo (P2c/P3c): server menghitung ulang dengan jam server, menolak bila berbeda dari
      // layar, dan membaca sisa jatah kuota sambil mengunci `promo_branch_usage` (FOR UPDATE).
      // Lalu pemakaian kuota ditambah di transaksi yang sama — kuncinya baru lepas saat commit,
      // jadi dua kasir yang berebut jatah sama jadi berurutan. Potongan per baris dicatat di loop.
      const { awards: promoAwards, packageNos: promoPackageNos } = await judgeSalePromos(payload, new Date(), tx)
      await recordPromoUsageInTx(tx, { branchId, awards: promoAwards })

      // Item yang terjual melebihi stok (oversell) — dicatat ke audit log untuk ditinjau owner
      const oversellItems: { productId: number; productName: string; sku: string | null; qtyShortBase: number }[] = [];
      // Total qty terjual per produk dalam base UOM — dipakai auto-ship PO Internal (bawah).
      const soldBaseByProduct = new Map<number, number>();
      // Urutan kucing di nota (1, 2, …) — jadi bagian nomor karcis grooming.
      let groomingSequence = 0;
      // Nota grooming: pengantarannya = delivery antar-jemput kucing (alamat wajib). Selain itu
      // ongkir = antar barang (tanpa alamat). Pengantar tidak dipilih kasir (kurir tahap 3).
      // Grooming kucing hotel sudah selesai dan tidak diantar-jemput, jadi tidak dihitung di sini.
      const groomingNota = items.some((i: { grooming?: { stayGroomingId?: number | null } | null }) =>
        i.grooming != null && i.grooming.stayGroomingId == null);
      // Grooming Ditahan yang dibuatkan nota: tahanan dikunci & dicocokkan dengan isi nota di sini,
      // lalu ditandai DIBUATKAN_NOTA setelah semua baris tersimpan (transaksi DB yang sama).
      const groomingHold = groomingNota
        ? await lockGroomingHoldForNotaInTx(tx, { items, branchId, customerId: payload.customerId })
        : null;
      // Keluar & Bayar Hotel Kucing: catatan menginap dikunci dan dicocokkan (hari dihitung server).
      const hotelNota = items.some((i: { hotel?: unknown; grooming?: { stayGroomingId?: number | null } | null }) =>
        i.hotel != null || i.grooming?.stayGroomingId != null)
        ? await lockHotelStaysForNotaInTx(tx, { items, branchId, customerId: payload.customerId })
        : null;

      for (const [itemIndex, item] of items.entries()) {
        const product = productsMap.get(Number(item.productId));
        if (!product) {
          throw new StockConflictError(`Produk ID ${item.productId} tidak ditemukan`);
        }

        // Jasa (grooming): tidak punya stok & modal. Barisnya tetap tercatat sebagai penjualan,
        // tetapi stok, batch, dan utang stok tidak disentuh sama sekali. `isService` disimpan di
        // baris supaya batal nota / retur kelak tahu tidak ada stok yang perlu dikembalikan.
        if (isServiceKind(product.productKind)) {
          if (payload.saleType === 'BULK' || payload.sourceIbtId || payload.sourceOrderId) {
            throw new ServiceProductStockError(`${product.name} adalah produk jasa — tidak bisa dijual lewat Bulk Sale / PO Internal`);
          }
          // Jasa grooming hanya dijual lewat tab Grooming: tiap baris wajib membawa data kucing &
          // groomer (dipakai karcis, riwayat, dan bonus). Ongkir tetap boleh tanpa data — dipakai
          // juga untuk antar barang dari tab Kasir.
          if (product.productKind === 'JASA_GROOMING' && !item.grooming) {
            throw new GroomingOrderError(
              'GROOMING_DATA_REQUIRED',
              `${product.name} adalah jasa grooming — jual lewat tab Grooming supaya data kucing dan groomer-nya tercatat`,
            );
          }
          if (product.productKind === HOTEL_KIND && !item.hotel) {
            throw new GroomingOrderError(
              'HOTEL_DATA_REQUIRED',
              `${product.name} dijual lewat Grooming › Hotel (Keluar & Bayar), supaya kucing dan jumlah harinya tercatat. Hapus baris ini dari keranjang.`,
            );
          }
          if (item.hotel && product.productKind !== HOTEL_KIND) {
            throw new GroomingOrderError('NOT_HOTEL_SERVICE', `${product.name} bukan jasa penitipan`);
          }
          const [serviceItem] = await tx.insert(transactionItems).values({
            transactionId: trx.id,
            productId: item.productId,
            productName: product.name,
            productSku: product.sku,
            uomId: item.uomId,
            qty: Math.round(Number(item.qty)),
            unitPrice: Math.round(Number(item.unitPrice)),
            totalPrice: Math.round(Number(item.subtotal)),
            discountAmount: Math.round(Number(item.discountAmount)),
            priceTier: item.priceTier,
            cogs: 0,
            isService: true,
            promoPackageNo: promoPackageNos[itemIndex] ?? null,
          }).returning({ id: transactionItems.id });
          await recordManualDiscountInTx(tx, { transactionId: trx.id, transactionItemId: serviceItem.id, manualDiscount: item.manualDiscount, cashierId });
          await recordPromoDiscountInTx(tx, { transactionId: trx.id, transactionItemId: serviceItem.id, award: promoAwards[itemIndex], cashierId });
          // Baris dari tab Grooming membawa data kucing & groomer → satu grooming_orders per ekor.
          // Datanya tidak sah = seluruh nota batal (lihat attachGroomingOrderInTx).
          const hotelStay = item.hotel ? hotelNota?.stays.get(item.hotel.stayId) : undefined;
          if (hotelStay) {
            await completeHotelStayInTx(tx, {
              stay: hotelStay, days: Math.round(Number(item.qty)), transactionId: trx.id, transactionItemId: serviceItem.id, branchId, cashierId,
            });
          }
          if (item.grooming) {
            const stayGrooming = item.grooming.stayGroomingId != null ? hotelNota?.groomings.get(item.grooming.stayGroomingId) : undefined;
            groomingSequence += 1;
            await attachGroomingOrderInTx(tx, {
              branchId,
              transactionId: trx.id,
              transactionItemId: serviceItem.id,
              sequence: groomingSequence,
              customerId: payload.customerId,
              productId: Number(item.productId),
              productName: product.name,
              productKind: product.productKind,
              qty: Math.round(Number(item.qty)),
              cashierId,
              grooming: item.grooming,
              ...(groomingHold ? { receivedAt: groomingHold.heldAt, receivedById: groomingHold.heldById } : {}),
              ...(stayGrooming ? { receivedAt: stayGrooming.recordedAt, receivedById: stayGrooming.recordedById, alreadyDone: true } : {}),
            });
          }
          // Setiap ongkir wajib bertanda antar kurir cabang (dipasang layar bayar). Yang mengantar dicatat HRIS Antar
          // Sendiri dan mendapat bonus ongkir (kurir tahap 3).
          if (isOngkirKind(product.productKind) && !item.delivery) {
            throw new GroomingOrderError(
              'COURIER_REQUIRED',
              `${product.name}: ongkos kirim belum bertanda antar. Bila baris ini dari daftar tunggu lama, hapus lalu tambahkan lagi dari daftar produk.`,
            );
          }
          if (item.delivery) {
            await attachDeliveryInTx(tx, {
              branchId,
              transactionId: trx.id,
              transactionItemId: serviceItem.id,
              customerId: payload.customerId,
              productName: product.name,
              productKind: product.productKind,
              cashierId,
              delivery: item.delivery,
              groomingNota,
              lineGross: Math.round(Number(item.qty) * Number(item.unitPrice)),
              lineTotal: Math.round(Number(item.subtotal)),
            });
          }
          continue;
        }

        if (item.grooming || item.delivery || item.hotel) {
          throw new GroomingOrderError('NOT_GROOMING_SERVICE', `${product.name} bukan jasa, jadi tidak bisa diberi data kucing atau pengantaran`);
        }

        const baseUomId = product.baseUomId;
        let ratioToQty = 1;
        if (item.uomId !== baseUomId) {
          const conv = conversionsMap.get(`${item.productId}_${item.uomId}`);
          if (!conv || conv.ratio <= 0) throw new StockConflictError('Konversi satuan produk tidak ditemukan atau tidak valid')
          ratioToQty = Number(conv.ratio);
        }

        const baseQtyToDeduct = stockQtyBase(item.qty, ratioToQty);
        soldBaseByProduct.set(
          Number(item.productId),
          (soldBaseByProduct.get(Number(item.productId)) ?? 0) + baseQtyToDeduct,
        );

        // Modal cost matrix + ratio konversinya (base UOM = 1) untuk fallback HPP
        const uomCostsForFallback = (uomCostsByProduct.get(Number(item.productId)) ?? []).map((c: any) => ({
          uomId: c.uomId,
          costPrice: c.costPrice,
          ratio: c.uomId === baseUomId
            ? 1
            : Number(conversionsMap.get(`${item.productId}_${c.uomId}`)?.ratio) || null,
        }));

        const cogsResult = await StockService.deductStock(
          tx,
          branchId,
          item.productId,
          baseUomId,
          baseQtyToDeduct,
          true,
          {
            product,
            // qty sudah dikonversi ke base UOM (baseQtyToDeduct) dan uomId yang
            // dikirim adalah baseUomId, jadi rasio di dalam deductStock harus 1.
            // Mengirim ratioToQty di sini menyebabkan konversi ganda (qty × ratio²)
            // → HPP & pengurangan stok membengkak untuk satuan non-dasar.
            ratio: 1,
            uomCosts: uomCostsForFallback,

          }
        );

        const qtyShortBase = Number(cogsResult.shortfallQty ?? 0);
        if (qtyShortBase > 0) {
          oversellItems.push({
            productId: Number(item.productId),
            productName: product.name,
            sku: product.sku ?? null,
            qtyShortBase,
          });
        }

        // Insert satu-per-satu (bukan batch di akhir loop) supaya id baris ini sudah ada
        // saat dibutuhkan sebagai sourceTransactionItemId baris stock_shortfalls di bawah.
        const [insertedItem] = await tx.insert(transactionItems).values({
          transactionId: trx.id,
          productId: item.productId,
          productName: product.name,
          productSku: product.sku,
          uomId: item.uomId,
          qty: Math.round(Number(item.qty)),
          unitPrice: Math.round(Number(item.unitPrice)),
          totalPrice: Math.round(Number(item.subtotal)),
          discountAmount: Math.round(Number(item.discountAmount)),
          priceTier: item.priceTier,
          cogs: Math.round(Number(cogsResult.totalCogs)),
          promoPackageNo: promoPackageNos[itemIndex] ?? null,
        }).returning({ id: transactionItems.id });
        await recordManualDiscountInTx(tx, { transactionId: trx.id, transactionItemId: insertedItem.id, manualDiscount: item.manualDiscount, cashierId });
        await recordPromoDiscountInTx(tx, { transactionId: trx.id, transactionItemId: insertedItem.id, award: promoAwards[itemIndex], cashierId });

        if (qtyShortBase > 0) {
          await tx.insert(stockShortfalls).values({
            productId: item.productId,
            branchId,
            qtyShort: qtyShortBase,
            qtyRemaining: qtyShortBase,
            costPricePerUnit: cogsResult.shortfallCostPricePerUnit ?? 0,
            sourceType: 'SALE',
            sourceTransactionId: trx.id,
            sourceTransactionItemId: insertedItem.id,
          });
        }
      }

      if (groomingHold) {
        await markGroomingHoldConvertedInTx(tx, { holdId: groomingHold.id, transactionId: trx.id, branchId, cashierId });
      }

      // Catat kejadian oversell (stok terjual melebihi persediaan) untuk ditinjau owner.
      // qtyShortBase dalam base UOM. authorizedOversell = disetujui PIN di POS desktop.
      if (oversellItems.length > 0) {
        await tx.insert(auditLogs).values({
          branchId,
          userId: cashierId ?? null,
          action: 'OVERSELL',
          tableName: 'transactions',
          recordId: String(trx.id),
          newData: JSON.stringify({
            trxNumber: trx.trxNumber,
            authorizedOversell: payload.authorizedOversell === true,
            items: oversellItems,
          }),
        });
      }

      // 3b. Catat override harga (harga custom di luar harga tier) untuk audit owner.
      if (Array.isArray(payload.priceOverrides) && payload.priceOverrides.length > 0) {
        await tx.insert(ownerPriceOverrides).values(
          payload.priceOverrides.map((override: any) => ({
            transactionId: trx.id,
            productId: Number(override.productId),
            overrideById: payload.overrideById ?? cashierId,
            originalPrice: Math.round(Number(override.originalPrice)),
            overriddenPrice: Math.round(Number(override.overriddenPrice)),
          }))
        );
      }

      // 4. Process Payments
      if (payments.length > 0) {
        const paymentsToInsert = payments.map((payment: any) => ({
          transactionId: trx.id,
          paymentMethodId: payment.paymentMethodId,
          amount: Math.round(Number(payment.amount)),
          referenceNumber: payment.referenceNumber || null,
        }));
        await tx.insert(transactionPayments).values(paymentsToInsert);
      }

      // 5. Catat hutang — baris pembayaran bertipe DEBT dianggap jumlah yang dihutang
      const paymentMethodIds: number[] = Array.from(new Set(payments.map((p: any) => Number(p.paymentMethodId))));
      const methodRows = await tx
        .select({ id: paymentMethods.id, type: paymentMethods.type })
        .from(paymentMethods)
        .where(inArray(paymentMethods.id, paymentMethodIds));
      const typeById = new Map(methodRows.map((m: any) => [m.id, m.type]));

      const debtAmount = payments.reduce(
        (sum: number, p: any) => sum + (typeById.get(Number(p.paymentMethodId)) === 'DEBT' ? Math.round(Number(p.amount)) : 0),
        0
      );

      // Bulk sale hasil konversi IBT tidak dicatat sebagai piutang customer: tagihannya
      // sudah tercatat di inter_branch_payables saat IBT diterima cabang tujuan.
      // Mencatat keduanya membuat satu tagihan muncul dua kali (IBT-20260923-0004).
      if (debtAmount > 0 && !payload.sourceIbtId) {
        if (!payload.customerId) {
          throw new Error('CUSTOMER_REQUIRED_FOR_DEBT');
        }
        const parsedDue = payload.dueAt ? new Date(payload.dueAt) : null;
        const dueAt = parsedDue && !Number.isNaN(parsedDue.getTime()) ? parsedDue : null;
        await tx.insert(customerDebts).values({
          customerId: payload.customerId,
          transactionId: trx.id,
          branchId,
          totalAmount: debtAmount,
          paidAmount: 0,
          remainingAmount: debtAmount,
          status: 'UNPAID',
          dueAt,
          createdBy: cashierId ?? null,
        });
        // Deposit Pelanggan 4b: saldo deposit pelanggan di cabang ini otomatis membayar nota piutang ini dulu.
        await applyDepositToOpenDebtsInTx(tx, {
          customerId: payload.customerId,
          branchId,
          userId: cashierId ?? null,
          note: `Dipakai untuk nota ${trx.trxNumber}`,
        });
      }

      // Ship PO Internal yang terkonversi TIDAK lagi otomatis di sini (task kanban #38
      // Bagian C) — IBT berhenti di APPROVED + convertedTransactionId (blok atas), kasir
      // mengonfirmasi kirim secara manual lewat PATCH /api/pos/internal-po/[id]/ship, yang
      // mengunci qtyShipped dari resolveBulkSaleQtyByItem (re-query, bukan soldBaseByProduct
      // di sini) supaya tetap benar walau dikonfirmasi jauh setelah transaksi ini selesai.

      return trx;
    });
  }
}
