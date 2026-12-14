import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'

import { verifyAccessToken } from '@/lib/auth'
import { hasPermission } from '@/lib/authz'
import { db, interBranchTransfers, eq } from '@/lib/db'
import { getPosBranchId } from '@/lib/pos-branch'
import { DeliveryMethodError, resolveShipDeliveryMethod } from '@/lib/delivery-method'
import { getDeliverySettings } from '@/lib/delivery-method-server'
import { MANUAL_SHIP_REASON_MIN, WAITING_DRIVER_MESSAGE, saveTruckChoice, shipConvertedTransferInTx } from '@/lib/services/internal-transfer-ship'

export const dynamic = 'force-dynamic'

/**
 * Konfirmasi pengiriman PO Internal yang sudah dijual via Bulk Sale (task kanban #38
 * Bagian C) — sebelumnya ini otomatis terjadi tepat setelah transaksi dibuat
 * (`TransactionService.createTransaction`, lihat riwayat "autoShipIbt"); sekarang kasir
 * yang mengonfirmasi secara manual, dan IBT tetap terlihat ("Menunggu Pengiriman") di
 * antara kedua momen itu.
 *
 * Qty yang dikirim dikunci ke qty yang benar-benar terjual (`resolveBulkSaleQtyByItem`,
 * dicocokkan lewat base UOM) — sama seperti perilaku ship untuk IBT terkonversi di
 * `PATCH /api/bo/internal-transfers/[id]/status`. Tidak memotong stok gudang: sudah
 * dipotong FIFO oleh transaksi Bulk Sale itu sendiri (mitigasi dobel-potong R1/G5).
 *
 * Dikirim truk Gudang tidak menjadi Dalam perjalanan dari sini; lihat lib/services/internal-transfer-ship.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get('accessToken')?.value
    const payload = token ? await verifyAccessToken(token) : null
    if (!payload) {
      return NextResponse.json({ error: 'Sesi tidak valid, silakan login kembali' }, { status: 401 })
    }
    if (!hasPermission(payload, 'internal_transfer.process_pos')) {
      return NextResponse.json({ error: 'Akses ditolak untuk memproses PO Internal di kasir' }, { status: 403 })
    }

    const { id } = await params
    const transferId = parseInt(id)
    if (isNaN(transferId)) {
      return NextResponse.json({ error: 'ID tidak valid' }, { status: 400 })
    }

    const branchId = getPosBranchId(payload, cookieStore)


    const [transfer] = await db
      .select({
        id: interBranchTransfers.id,
        sourceBranchId: interBranchTransfers.sourceBranchId,
        status: interBranchTransfers.status,
        convertedTransactionId: interBranchTransfers.convertedTransactionId,
        deliveryMethod: interBranchTransfers.deliveryMethod,
      })
      .from(interBranchTransfers)
      .where(eq(interBranchTransfers.id, transferId))
      .limit(1)

    if (!transfer) {
      return NextResponse.json({ error: 'PO Internal tidak ditemukan' }, { status: 404 })
    }
    if (transfer.sourceBranchId !== branchId) {
      return NextResponse.json({ error: 'PO Internal ini bukan permintaan ke cabang Anda' }, { status: 403 })
    }
    if (!transfer.convertedTransactionId) {
      return NextResponse.json(
        { error: 'PO Internal ini belum diproses jadi transaksi, tidak ada yang bisa dikonfirmasi kirim' },
        { status: 409 },
      )
    }
    if (transfer.status !== 'APPROVED') {
      return NextResponse.json(
        { error: `PO Internal dengan status '${transfer.status}' tidak bisa dikonfirmasi kirim dari sini` },
        { status: 409 },
      )
    }

    // Cara kirim yang sudah dipilih di Bulk Sale/kasir dipakai; belum ada = wajib dipilih saat Kirim
    // (Ambil sendiri / Dikirim truk Gudang) — lib/delivery-method.
    const body = (await req.json().catch(() => ({}))) as { deliveryMethod?: string | null; manualReason?: string | null }
    let deliveryMethod: string | null
    try {
      deliveryMethod = resolveShipDeliveryMethod(transfer.deliveryMethod, body?.deliveryMethod ?? null, (await getDeliverySettings()).required)
    } catch (error) {
      if (error instanceof DeliveryMethodError) return NextResponse.json({ error: error.message }, { status: error.status })
      throw error
    }

    // Truk Gudang: status mengikuti barangnya (alur internal tahap 2). Kasir hanya mencatat pilihannya; Dalam perjalanan
    // datang dari driver. Tanpa kabar driver hanya lewat jalan manual beralasan (Kepala Toko / GM / Owner).
    const isTruck = deliveryMethod === 'TRUCK'
    const manualReason = typeof body?.manualReason === 'string' ? body.manualReason.trim() : ''
    if (isTruck && !manualReason) {
      if (transfer.deliveryMethod != null) return NextResponse.json({ error: WAITING_DRIVER_MESSAGE }, { status: 409 })
      const saved = await saveTruckChoice(transferId)
      if (!saved) throw new Error('STATUS_SUDAH_BERUBAH')
      return NextResponse.json({ ...saved, awaitingDriver: true })
    }
    if (isTruck) {
      if (!hasPermission(payload, 'internal_transfer.approve')) {
        return NextResponse.json({ error: 'Hanya Kepala Toko, GM, atau Owner yang bisa mengubahnya tanpa driver.' }, { status: 403 })
      }
      if (manualReason.length < MANUAL_SHIP_REASON_MIN || manualReason.length > 500) {
        return NextResponse.json({ error: `Alasan wajib diisi, ${MANUAL_SHIP_REASON_MIN} sampai 500 huruf.` }, { status: 400 })
      }
    }
    const updated = await db.transaction((tx) => shipConvertedTransferInTx(
      tx, transferId, deliveryMethod,
      isTruck ? { action: 'IBT_SHIPPED_MANUAL', userId: payload.userId, data: { reason: manualReason } } : null,
    ))
    if (!updated) throw new Error('STATUS_SUDAH_BERUBAH')

    return NextResponse.json(updated)
  } catch (error) {
    if (error instanceof Error && error.message === 'STATUS_SUDAH_BERUBAH') {
      return NextResponse.json({ error: 'Status PO Internal sudah berubah, silakan refresh' }, { status: 409 })
    }
    console.error('PATCH /api/pos/internal-po/[id]/ship error:', error)
    return NextResponse.json({ error: 'Gagal mengonfirmasi pengiriman PO Internal' }, { status: 500 })
  }
}
