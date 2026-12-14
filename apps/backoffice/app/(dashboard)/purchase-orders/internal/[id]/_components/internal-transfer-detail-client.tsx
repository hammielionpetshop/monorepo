'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { formatWIB } from '@petshop/shared'
import { BranchOption, InternalTransferDetail } from './types'
import ReceivingNotePrint from '@/app/pos/(authenticated)/incoming-transfers/_components/receiving-note-print'
import { filterShippedSjItems } from '@/lib/internal-transfer-sj'
import { printGoodsReceipt } from '@/lib/print-goods-receipt'
import { warmUpQz } from '@/lib/print-receipt'
import { isUnfulfilled } from '@/lib/ibt-fulfillment'
import { RECEIVED_WITH_SHORTAGE_LABEL, receiveShortQty } from '@/lib/ibt-receive-shortage'
import ReceiveShortageNotice from '@/app/pos/(authenticated)/internal-order/_components/receive-shortage-notice'
import { NewBadge } from '@/components/ui/new-badge'
import type { TransferItem } from './types'
import InternalTransferEditForm from './internal-transfer-edit-form'
import { ChangeDeliveryDialog, ChosenTransferDelivery, TransferDeliveryPicker } from '@/components/delivery/delivery-method-picker'
import { TRANSFER_CHOICE_MESSAGE, deliveryPrintLine, transferDeliveryLabel, type TransferDeliveryChoice } from '@/lib/delivery-method'

const PRINT_STYLES = `
@media print {
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body > * { display: none !important; }
  #surat-jalan-print { display: block !important; }
  @page {
    size: A4;
    margin: 12mm 14mm;
  }
}
#surat-jalan-print {
  display: none;
  font-family: 'Courier New', Courier, monospace;
  font-size: 11pt;
  color: #000;
  line-height: 1.4;
}
#surat-jalan-print .sj-header {
  text-align: center;
  border-bottom: 2px solid #000;
  padding-bottom: 6pt;
  margin-bottom: 8pt;
}
#surat-jalan-print .sj-title {
  font-size: 16pt;
  font-weight: bold;
  letter-spacing: 2px;
}
#surat-jalan-print .sj-subtitle {
  font-size: 10pt;
}
#surat-jalan-print .sj-meta {
  display: flex;
  justify-content: space-between;
  margin-bottom: 8pt;
  font-size: 10pt;
}
#surat-jalan-print .sj-section {
  border: 1px solid #000;
  padding: 6pt 8pt;
  margin-bottom: 8pt;
  display: flex;
  gap: 24pt;
}
#surat-jalan-print .sj-field { flex: 1; }
#surat-jalan-print .sj-label { font-size: 9pt; text-transform: uppercase; }
#surat-jalan-print .sj-value { font-weight: bold; font-size: 11pt; }
#surat-jalan-print .sj-arrow {
  display: flex;
  align-items: center;
  font-size: 18pt;
  padding: 0 4pt;
}
#surat-jalan-print table {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 8pt;
  font-size: 10pt;
}
#surat-jalan-print table th {
  border: 1px solid #000;
  padding: 4pt 6pt;
  text-align: left;
  background: #f0f0f0;
  font-size: 9pt;
  text-transform: uppercase;
}
#surat-jalan-print table td {
  border: 1px solid #000;
  padding: 4pt 6pt;
}
#surat-jalan-print table td.right { text-align: right; }
#surat-jalan-print .sj-notes {
  border: 1px solid #000;
  padding: 6pt 8pt;
  margin-bottom: 12pt;
  font-size: 10pt;
  min-height: 28pt;
}
#surat-jalan-print .sj-signatures {
  display: flex;
  gap: 8pt;
  margin-top: 12pt;
}
#surat-jalan-print .sj-sig {
  flex: 1;
  border: 1px solid #000;
  padding: 6pt 8pt;
  text-align: center;
}
#surat-jalan-print .sj-sig-title { font-size: 9pt; font-weight: bold; text-transform: uppercase; }
#surat-jalan-print .sj-sig-space { height: 44pt; }
#surat-jalan-print .sj-sig-name { border-top: 1px solid #000; padding-top: 4pt; font-size: 9pt; }
#surat-jalan-print .sj-footer {
  margin-top: 8pt;
  font-size: 8pt;
  text-align: right;
  color: #555;
}
`

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  DRAFT: { label: 'Draft', color: 'bg-gray-100 text-gray-600' },
  PENDING_APPROVAL: { label: 'Menunggu Approval', color: 'bg-yellow-100 text-yellow-800' },
  APPROVED: { label: 'Disetujui', color: 'bg-blue-100 text-blue-800' },
  PREPARING: { label: 'Sedang Disiapkan', color: 'bg-indigo-100 text-indigo-800' },
  IN_TRANSIT: { label: 'Dalam Pengiriman', color: 'bg-orange-100 text-orange-800' },
  PARTIALLY_RECEIVED: { label: RECEIVED_WITH_SHORTAGE_LABEL, color: 'bg-amber-100 text-amber-800' },
  FULLY_RECEIVED: { label: 'Diterima Penuh', color: 'bg-green-100 text-green-800' },
  CANCELLED: { label: 'Dibatalkan', color: 'bg-red-100 text-red-700' },
}

interface Props {
  transfer: InternalTransferDetail
  role: string
  currentBranchId: number | null
  permissions: string[]
  branchScope: 'ALL' | 'OWN'
  allBranches: BranchOption[]
  /** Saklar "Wajib pilih cara kirim" (Pengaturan Cabang). */
  deliveryRequired: boolean
}

const REQUESTER_EDITABLE_STATUSES = ['DRAFT', 'PENDING_APPROVAL']
const APPROVER_EDITABLE_STATUSES = ['APPROVED', 'PREPARING']

export function InternalTransferDetailClient({
  transfer,
  role,
  currentBranchId,
  permissions,
  branchScope,
  allBranches,
  deliveryRequired,
}: Props) {
  const router = useRouter()
  // Cara kirim saat Kirim (sama dengan konsumen luar: Ambil sendiri / Dikirim truk Gudang) + Ubah cara kirim.
  // Sudah dipilih di Bulk Sale/kasir = hanya ditampilkan, tidak ditanya lagi.
  const [shipMethod, setShipMethod] = useState<TransferDeliveryChoice | null>(null)
  const shipAsksMethod = deliveryRequired && transfer.deliveryMethod == null
  // Sudah jadi nota + truk Gudang: status berubah sendiri saat driver mengambil; dari sini hanya bila driver lupa, beralasan.
  const [manualReason, setManualReason] = useState('')
  const waitsForDriver =
    transfer.convertedTransactionId != null && transfer.deliveryMethod === 'TRUCK' && ['APPROVED', 'PREPARING'].includes(transfer.status)
  const [changingDelivery, setChangingDelivery] = useState(false)
  const [loading, setLoading] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [showEditForm, setShowEditForm] = useState(false)
  const [showShipForm, setShowShipForm] = useState(false)
  // IBT terkonversi Bulk Sale: qty kirim dikunci ke qty yang benar-benar terjual
  // (bulkSaleQty), bukan qty yang direquest — server juga menegakkan ini di [id]/status/route.ts.
  const [shipQty, setShipQty] = useState<Record<number, number>>(
    () => Object.fromEntries(
      transfer.items.map((i) => [
        i.id,
        transfer.convertedTransactionId != null ? (i.bulkSaleQty ?? 0) : i.qtyRequested,
      ])
    )
  )
  const [stockMap, setStockMap] = useState<Record<number, number>>({})
  const [stockLoading, setStockLoading] = useState(false)
  const [showReceiveForm, setShowReceiveForm] = useState(false)
  const [receiveQty, setReceiveQty] = useState<Record<number, number>>(
    () => Object.fromEntries(transfer.items.map((i) => [i.id, Math.max(0, i.qtyShipped - i.qtyReceived)]))
  )
  const [receiveNotes, setReceiveNotes] = useState<Record<number, string>>(() => ({}))
  const [showPinChallenge, setShowPinChallenge] = useState(false)
  const [ownerPin, setOwnerPin] = useState('')
  const [pinError, setPinError] = useState('')
  const [cancelMode, setCancelMode] = useState<'cancel' | 'reprocess' | null>(null)
  const [cancelReason, setCancelReason] = useState('')

  async function openShipForm() {
    setShowShipForm(true)
    // G8 — IBT jalur bulk sale: validasi stok nyata terjadi di transaksi bulk sale (FIFO),
    // pengiriman ini tidak memotong stok gudang lagi (G5). Lewati cek stok di konfirmasi.
    if (transfer.convertedTransactionId != null) return
    setStockLoading(true)
    try {
      const res = await fetch(`/api/bo/internal-transfers/${transfer.id}/stock-check`)
      if (res.ok) {
        const data: { itemId: number; currentQty: number }[] = await res.json()
        setStockMap(Object.fromEntries(data.map((d) => [d.itemId, d.currentQty])))
      }
    } finally {
      setStockLoading(false)
    }
  }

  const statusInfo = STATUS_LABELS[transfer.status] ?? {
    label: transfer.status,
    color: 'bg-gray-100 text-gray-600',
  }

  const shippedValue = transfer.items.reduce((sum, i) => sum + i.qtyShipped * i.costPriceAtTransfer, 0)
  const receivedValue = transfer.items.reduce((sum, i) => sum + i.qtyReceived * i.costPriceAtTransfer, 0)
  const hasShipped = ['IN_TRANSIT', 'PARTIALLY_RECEIVED', 'FULLY_RECEIVED'].includes(transfer.status)
  const hasReceived = ['PARTIALLY_RECEIVED', 'FULLY_RECEIVED'].includes(transfer.status)

  // Item yang diminta tapi tidak jadi dikirim (stok cabang pengirim kosong) — hanya bermakna
  // setelah tahap kirim. Dipakai untuk sub-label status, banner penegasan, dan chip baris.
  const unfulfilledItems = hasShipped ? transfer.items.filter(isUnfulfilled) : []
  const unfulfilledCount = unfulfilledItems.length

  // Deep-link ke Mutasi Stok cabang pengirim untuk membuktikan stok item ini memang tidak bergerak:
  // rentang dari tanggal transfer s/d hari ini (WIB).
  function stockLogsHref(item: TransferItem) {
    const params = new URLSearchParams()
    params.set('q', item.productSku || item.productName || '')
    params.set('branchId', String(transfer.sourceBranchId))
    const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' })
    params.set('from', fmt.format(new Date(transfer.createdAt)))
    params.set('to', fmt.format(new Date()))
    return `/inventory/stock-logs?${params.toString()}`
  }

  const isManagerRole = ['OWNER', 'GM', 'MANAGER'].includes(role)
  const isGlobalRole = ['OWNER', 'GM'].includes(role)
  const isSourceBranchUser = isGlobalRole || currentBranchId === transfer.sourceBranchId
  const isDestinationBranchUser = isGlobalRole || currentBranchId === transfer.destinationBranchId
  const canManageSource = isManagerRole && isSourceBranchUser
  const canProcessStock = ['OWNER', 'GM', 'MANAGER', 'GUDANG'].includes(role) && isSourceBranchUser
  const canReceive = ['OWNER', 'GM', 'MANAGER', 'GUDANG', 'FINANCE'].includes(role) && isDestinationBranchUser
  // Bulk sale hanya untuk OWNER/GM/MANAGER cabang pengirim (gudang), saat IBT masih pending & belum terkonversi.
  const isConvertedToBulkSale = transfer.convertedTransactionId != null
  const canBulkSaleRole = ['OWNER', 'GM', 'MANAGER'].includes(role) && isSourceBranchUser
  const canProcessViaBulkSale =
    canBulkSaleRole && !isConvertedToBulkSale && ['PENDING_APPROVAL', 'APPROVED'].includes(transfer.status)
  // Selama barang belum dikirim, transfer masih bisa dibatalkan. Yang sudah jadi nota Bulk Sale
  // ikut me-void notanya, jadi gate-nya `void.approve` (Owner/GM) — cermin route status.
  const isBeforeShipping = ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PREPARING'].includes(transfer.status)
  const canCancelPlain = canManageSource && !isConvertedToBulkSale && isBeforeShipping
  const canCancelConverted =
    isConvertedToBulkSale &&
    ['APPROVED', 'PREPARING'].includes(transfer.status) &&
    permissions.includes('void.approve') &&
    canAccessBranch(transfer.sourceBranchId)

  // Dua fase edit — cermin gate PATCH /api/bo/internal-transfers/[id]: fase requester (belum
  // disetujui) butuh `internal_transfer.manage` + akses cabang tujuan; fase approver (sudah
  // disetujui/disiapkan) butuh `internal_transfer.approve` + akses cabang pengirim, karena di
  // fase itu cabang pengirim sudah mulai memproses permintaannya.
  function canAccessBranch(targetBranchId: number) {
    return branchScope === 'ALL' || currentBranchId === targetBranchId
  }
  const canEditRequesterPhase =
    permissions.includes('internal_transfer.manage') && canAccessBranch(transfer.destinationBranchId)
  const canEditApproverPhase =
    permissions.includes('internal_transfer.approve') && canAccessBranch(transfer.sourceBranchId)
  const canEdit =
    (REQUESTER_EDITABLE_STATUSES.includes(transfer.status) && canEditRequesterPhase) ||
    (APPROVER_EDITABLE_STATUSES.includes(transfer.status) && canEditApproverPhase)

  async function callAction(action: string, label: string) {
    if (!confirm(`Konfirmasi: ${label}?`)) return
    setLoading(action)
    setErrorMsg(null)
    try {
      const res = await fetch(`/api/bo/internal-transfers/${transfer.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Terjadi kesalahan')
      setSuccessMsg('Status berhasil diperbarui')
      setTimeout(() => setSuccessMsg(null), 3000)
      router.refresh()
    } catch (err: any) {
      setErrorMsg(err.message)
      setTimeout(() => setErrorMsg(null), 5000)
    } finally {
      setLoading(null)
    }
  }

  function openCancelDialog(mode: 'cancel' | 'reprocess') {
    setCancelReason('')
    setErrorMsg(null)
    setCancelMode(mode)
  }

  async function handleCancelSubmit() {
    if (!cancelMode) return
    const action = cancelMode
    setLoading(action)
    setErrorMsg(null)
    try {
      const res = await fetch(`/api/bo/internal-transfers/${transfer.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, reason: cancelReason.trim() }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Terjadi kesalahan')
      setCancelMode(null)
      setSuccessMsg(action === 'cancel' ? 'Transfer dibatalkan' : 'Transfer dikembalikan ke Menunggu Persetujuan')
      setTimeout(() => setSuccessMsg(null), 3000)
      router.refresh()
    } catch (err: any) {
      setErrorMsg(err.message)
      setTimeout(() => setErrorMsg(null), 5000)
    } finally {
      setLoading(null)
    }
  }

  // True jika ada item yang qty kirimnya melebihi stok sistem (butuh bypass PIN Owner)
  const hasShortage = transfer.items.some((i) => {
    const stock = stockMap[i.id]
    return stock !== undefined && (shipQty[i.id] ?? 0) > stock
  })
  // IBT terkonversi: pengiriman tidak memotong stok gudang lagi, jadi kekurangan stok
  // tidak relevan & tidak perlu otorisasi PIN.
  const shortageNeedsAuth = hasShortage && !isConvertedToBulkSale

  function handleShipClick() {
    if (shipAsksMethod && !shipMethod) {
      setErrorMsg(TRANSFER_CHOICE_MESSAGE)
      setTimeout(() => setErrorMsg(null), 5000)
      return
    }
    // IBT terkonversi bulk sale: stok gudang sudah dipotong saat bulk sale, pengiriman
    // tidak memotong stok lagi → lewati tantangan PIN stok-kurang.
    if (hasShortage && !isConvertedToBulkSale) {
      setOwnerPin('')
      setPinError('')
      setShowPinChallenge(true)
      return
    }
    handleShipSubmit()
  }

  async function handleShipSubmit(pin?: string) {
    setLoading('ship')
    setErrorMsg(null)
    setPinError('')
    try {
      const res = await fetch(`/api/bo/internal-transfers/${transfer.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ship',
          items: transfer.items.map((i) => ({ itemId: i.id, qty: shipQty[i.id] ?? 0 })),
          ...(pin ? { ownerPin: pin } : {}),
          deliveryMethod: shipAsksMethod ? shipMethod : null,
          ...(waitsForDriver ? { reason: manualReason.trim() } : {}),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        // Saat challenge PIN aktif, tampilkan error di dalam dialog
        if (showPinChallenge) {
          setPinError(data.error || 'Terjadi kesalahan')
          return
        }
        throw new Error(data.error || 'Terjadi kesalahan')
      }
      setSuccessMsg(
        data.awaitingDriver
          ? 'Cara kirim disimpan. Status berubah jadi Dalam Pengiriman saat driver mengambil barang'
          : pin
          ? 'Barang ditandai dikirim (stok kurang — diotorisasi PIN Owner)'
          : 'Barang berhasil ditandai dikirim'
      )
      setShowPinChallenge(false)
      setShowShipForm(false)
      setTimeout(() => setSuccessMsg(null), 3000)
      router.refresh()
    } catch (err: any) {
      setErrorMsg(err.message)
      setTimeout(() => setErrorMsg(null), 5000)
    } finally {
      setLoading(null)
    }
  }

  async function handleReceiveSubmit() {
    // Validasi client-side: notes wajib untuk item yang diterima lebih sedikit dari yang dikirim
    for (const item of transfer.items) {
      const qty = receiveQty[item.id] ?? 0
      const sisaKirim = item.qtyShipped - item.qtyReceived
      if (qty < sisaKirim && !receiveNotes[item.id]?.trim()) {
        setErrorMsg(`Alasan wajib diisi untuk "${item.productName}" karena qty terima (${qty}) kurang dari sisa kirim (${sisaKirim})`)
        setTimeout(() => setErrorMsg(null), 6000)
        return
      }
    }
    setLoading('receive')
    setErrorMsg(null)
    try {
      const res = await fetch(`/api/bo/internal-transfers/${transfer.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'receive',
          items: transfer.items.map((i) => ({
            itemId: i.id,
            qty: receiveQty[i.id] ?? 0,
            notes: receiveNotes[i.id] || undefined,
          })),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Terjadi kesalahan')
      setSuccessMsg('Penerimaan berhasil dikonfirmasi — stok cabang diperbarui')
      setShowReceiveForm(false)
      setTimeout(() => setSuccessMsg(null), 3000)
      router.refresh()
    } catch (err: any) {
      setErrorMsg(err.message)
      setTimeout(() => setErrorMsg(null), 5000)
    } finally {
      setLoading(null)
    }
  }

  const [printMode, setPrintMode] = useState<'surat-jalan' | 'bpb' | null>(null)

  // Sambungkan QZ Tray sejak halaman dibuka supaya "Cetak Ulang BPB" langsung lewat jalur raw.
  useEffect(() => {
    warmUpQz()
  }, [])

  // Cara kirim terbaru PO Internal ini (ikut Ubah cara kirim) untuk Surat Jalan A4.
  const sjDelivery = deliveryPrintLine({ fromTransfer: true, transferMethod: transfer.deliveryMethod })

  function printSuratJalan() {
    // Surat Jalan tetap A4 lewat dialog browser — bukan dokumen termal.
    setPrintMode('surat-jalan')
    setTimeout(() => window.print(), 50)
  }

  // Cetak ulang BPB: coba raw ESC/POS via QZ Tray (termal, tanpa dialog), fallback ke browser.
  function reprintBpb() {
    setPrintMode('bpb')
    void printGoodsReceipt(
      {
        ibtNumber: transfer.ibtNumber,
        sourceBranchName: transfer.sourceBranchName,
        destinationBranchName: transfer.destinationBranchName ?? '-',
        receivedByName: transfer.receivedByName ?? '-',
        receivedAt: new Date(transfer.receivedAt ?? transfer.updatedAt),
        items: transfer.items.map((i) => ({
          productName: i.productName,
          productSku: i.productSku,
          uomCode: i.uomCode,
          qtyShipped: i.qtyShipped,
          qtyReceived: i.qtyReceived,
          notes: i.receiveNotes,
        })),
        isReprint: true,
      },
      () => setTimeout(() => window.print(), 50)
    )
  }

  const showPrint = ['IN_TRANSIT', 'PARTIALLY_RECEIVED', 'FULLY_RECEIVED'].includes(transfer.status)
  const showReprintBpb = ['PARTIALLY_RECEIVED', 'FULLY_RECEIVED'].includes(transfer.status)

  const printDate = formatWIB(new Date(), {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  })
  const transferDate = formatWIB(transfer.createdAt, {
    day: 'numeric', month: 'long', year: 'numeric',
  })

  return (
    <div className="space-y-6">
      {/* Surat Jalan (A4) — hanya dirender & dicetak saat mode surat-jalan aktif */}
      {printMode === 'surat-jalan' && (
      <>
      {/* Print styles injected into head */}
      <style dangerouslySetInnerHTML={{ __html: PRINT_STYLES }} />

      {/* Surat Jalan — hanya muncul saat print */}
      <div id="surat-jalan-print">
        <div className="sj-header">
          <div className="sj-title">SURAT JALAN</div>
          <div className="sj-subtitle">Transfer Internal Antar Cabang</div>
        </div>

        <div className="sj-meta">
          <div>
            <span>No. Dokumen: </span>
            <strong>{transfer.ibtNumber}</strong>
          </div>
          <div>
            <span>Tanggal: </span>
            <strong>{transferDate}</strong>
          </div>
        </div>

        {sjDelivery && (
          <div className="sj-meta">
            <div>
              <span>Cara kirim: </span>
              {sjDelivery.bold ? <strong>{sjDelivery.text}</strong> : <span>{sjDelivery.text}</span>}
            </div>
          </div>
        )}

        <div className="sj-section">
          <div className="sj-field">
            <div className="sj-label">Cabang Pengirim</div>
            <div className="sj-value">{transfer.sourceBranchName ?? '-'}</div>
          </div>
          <div className="sj-arrow">→</div>
          <div className="sj-field">
            <div className="sj-label">Cabang Penerima</div>
            <div className="sj-value">{transfer.destinationBranchName ?? '-'}</div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th style={{ width: '28pt' }}>No</th>
              <th>Nama Produk</th>
              <th style={{ width: '60pt' }}>SKU</th>
              <th className="right" style={{ width: '36pt' }}>Qty</th>
              <th style={{ width: '36pt' }}>Satuan</th>
              <th className="right" style={{ width: '36pt' }}>Terima</th>
            </tr>
          </thead>
          <tbody>
            {/* Hanya item yang benar-benar dikirim (qtyShipped > 0) yang tercetak — item yang
                qty kirimnya dikosongkan approver (mis. stok habis) bukan bagian dari pengiriman
                fisik ini, jadi tidak ikut Surat Jalan. */}
            {filterShippedSjItems(transfer.items).map((item, idx) => (
              <tr key={item.id}>
                <td>{idx + 1}</td>
                <td>{item.productName ?? '-'}</td>
                <td style={{ fontFamily: 'monospace' }}>{item.productSku ?? '-'}</td>
                <td className="right">{item.qtyShipped}</td>
                <td>{item.uomCode ?? '-'}</td>
                <td className="right"></td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="sj-notes">
          <div style={{ fontSize: '9pt', fontWeight: 'bold', marginBottom: '4pt' }}>CATATAN:</div>
          <div>{transfer.notes || ''}</div>
        </div>

        <div className="sj-signatures">
          <div className="sj-sig">
            <div className="sj-sig-title">Pengirim</div>
            <div className="sj-sig-space" />
            <div className="sj-sig-name">( _________________________ )</div>
          </div>
          <div className="sj-sig">
            <div className="sj-sig-title">Kurir / Pengantar</div>
            <div className="sj-sig-space" />
            <div className="sj-sig-name">( _________________________ )</div>
          </div>
          <div className="sj-sig">
            <div className="sj-sig-title">Penerima</div>
            <div className="sj-sig-space" />
            <div className="sj-sig-name">( _________________________ )</div>
          </div>
        </div>

        <div className="sj-footer">
          Dicetak pada: {printDate} &nbsp;|&nbsp; Pemohon: {transfer.requestedByName ?? '-'}
        </div>
      </div>
      </>
      )}

      {/* BPB (thermal) — cetak ulang bukti penerimaan */}
      {printMode === 'bpb' && (
        <ReceivingNotePrint
          ibtNumber={transfer.ibtNumber}
          sourceBranchName={transfer.sourceBranchName}
          destinationBranchName={transfer.destinationBranchName ?? '-'}
          receivedByName={transfer.receivedByName ?? '-'}
          receivedAt={new Date(transfer.receivedAt ?? transfer.updatedAt)}
          items={transfer.items.map((i) => ({
            productName: i.productName,
            productSku: i.productSku,
            uomCode: i.uomCode,
            qtyShipped: i.qtyShipped,
            qtyReceived: i.qtyReceived,
            notes: i.receiveNotes,
          }))}
          isReprint
        />
      )}

      <Link
        href="/purchase-orders/internal"
        className="text-sm text-muted-foreground hover:text-foreground"
      >
        ← Kembali ke daftar transfer internal
      </Link>

      {successMsg && (
        <div
          role="status"
          aria-live="polite"
          className="bg-green-50 border border-green-200 text-green-800 px-4 py-3 rounded-md text-sm"
        >
          {successMsg}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          aria-live="assertive"
          className="bg-destructive/10 border border-destructive/20 text-destructive px-4 py-3 rounded-md text-sm"
        >
          {errorMsg}
        </div>
      )}

      {transfer.cancelHistory.length > 0 && (
        <div
          className={`px-4 py-3 rounded-md text-sm space-y-1.5 border ${
            transfer.status === 'CANCELLED'
              ? 'bg-red-50 border-red-300 text-red-900'
              : 'bg-muted/40 border-border text-foreground'
          }`}
        >
          <p className="font-medium">
            {transfer.status === 'CANCELLED' ? 'Transfer ini dibatalkan' : 'Riwayat pembatalan / proses ulang'}
          </p>
          <ul className="space-y-1">
            {transfer.cancelHistory.map((entry) => (
              <li key={entry.id}>
                <span className="font-medium">
                  {entry.action === 'IBT_CANCELLED' ? 'Dibatalkan' : 'Diproses ulang'}
                </span>{' '}
                oleh {entry.actorName ?? '-'},{' '}
                {formatWIB(entry.createdAt, {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                {entry.voidedTrxNumber && <> — nota {entry.voidedTrxNumber} di-void</>}
                {entry.reason && (
                  <span className="block text-xs opacity-80">Alasan: {entry.reason}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {transfer.voidedBulkSales.length > 0 && (
        <div
          role="alert"
          className="bg-amber-50 border border-amber-300 text-amber-900 px-4 py-3 rounded-md text-sm space-y-1.5"
        >
          <p className="font-medium">
            ⚠️ Transfer ini pernah diproses jadi Bulk Sale lalu dibatalkan — pastikan
            permintaan ini belum dipenuhi manual (mis. lewat POS) sebelum diproses ulang.
          </p>
          <ul className="list-disc list-inside space-y-0.5">
            {transfer.voidedBulkSales.map((voided) => (
              <li key={voided.id}>
                <Link
                  href={`/transactions?q=${encodeURIComponent(voided.trxNumber)}`}
                  className="font-medium underline hover:no-underline"
                >
                  {voided.trxNumber}
                </Link>{' '}
                — Rp {Number(voided.payableAmount).toLocaleString('id-ID')}, dibatalkan{' '}
                {formatWIB(voided.updatedAt, {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Header */}
      <div className="bg-card border border-border rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-xl font-semibold font-mono">{transfer.ibtNumber}</h1>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${statusInfo.color}`}
              >
                {statusInfo.label}
              </span>
              {unfulfilledCount > 0 && (
                <span className="text-xs text-muted-foreground">· {unfulfilledCount} item tidak dipenuhi</span>
              )}
              {isConvertedToBulkSale && (
                transfer.convertedTransactionNumber ? (
                  <Link
                    href={`/transactions?q=${encodeURIComponent(transfer.convertedTransactionNumber)}`}
                    className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 hover:bg-blue-200 transition-colors"
                  >
                    Dijual via Bulk Sale {transfer.convertedTransactionNumber}
                  </Link>
                ) : (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                    Dijual via Bulk Sale
                  </span>
                )
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              Dibuat{' '}
              {formatWIB(transfer.createdAt, {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 print:hidden">
            {showPrint && (
              <button
                onClick={printSuratJalan}
                className="px-4 py-2 border border-border text-sm font-medium rounded-md hover:bg-accent transition-colors"
              >
                Print Surat Jalan
              </button>
            )}
            {showReprintBpb && (
              <button
                onClick={reprintBpb}
                className="px-4 py-2 border border-border text-sm font-medium rounded-md hover:bg-accent transition-colors"
              >
                Cetak Ulang BPB
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-border">
          <div className="flex items-center gap-3 text-sm">
            <span className="font-medium text-foreground">
              {transfer.sourceBranchName ?? '-'}
            </span>
            <span className="text-muted-foreground">→</span>
            <span className="font-medium text-foreground">
              {transfer.destinationBranchName ?? '-'}
            </span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 md:grid-cols-3 gap-4 pt-4 border-t border-border">
          <div>
            <p className="text-xs text-muted-foreground">Pemohon</p>
            <p className="text-sm font-medium mt-0.5">{transfer.requestedByName ?? '-'}</p>
          </div>
          {transfer.approvedByName && (
            <div>
              <p className="text-xs text-muted-foreground">Disetujui Oleh</p>
              <p className="text-sm font-medium mt-0.5">{transfer.approvedByName}</p>
            </div>
          )}
          {transfer.receivedAt && (
            <div>
              <p className="text-xs text-muted-foreground">Diterima Oleh</p>
              <p className="text-sm font-medium mt-0.5">{transfer.receivedByName ?? '-'}</p>
              <p className="text-xs text-muted-foreground">
                {formatWIB(transfer.receivedAt, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
          )}
        </div>

        <div className="mt-4 pt-4 border-t border-border">
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: 'Dipesan', value: transfer.totalTransferValue, show: true },
              { label: 'Dikirim', value: shippedValue, show: hasShipped },
              { label: 'Diterima', value: receivedValue, show: hasReceived, highlight: true },
            ].map((tile) => (
              <div
                key={tile.label}
                className={`rounded-md border px-3 py-2 ${
                  tile.highlight ? 'border-primary/40 bg-primary/5' : 'border-border'
                }`}
              >
                <p className="text-xs text-muted-foreground">Nilai {tile.label}</p>
                <p className={`text-sm mt-0.5 tabular-nums ${tile.highlight ? 'font-bold' : 'font-medium'}`}>
                  {tile.show ? `Rp ${Number(tile.value).toLocaleString('id-ID')}` : <span className="text-muted-foreground">—</span>}
                </p>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            Yang ditagih ke cabang penerima (Piutang Internal) adalah <strong>Nilai Diterima</strong>.
            {hasReceived && receivedValue !== transfer.totalTransferValue && (
              <> Beda dengan Nilai Dipesan karena ada barang yang tidak dikirim atau tidak sampai.</>
            )}
          </p>
          {hasReceived && (
            <div className="mt-2">
              <ReceiveShortageNotice
                items={transfer.items}
                sourceBranchName={transfer.sourceBranchName}
                shortageReturns={transfer.shortageReturns}
                returnHref={
                  transfer.convertedTransactionNumber
                    ? `/transactions?q=${encodeURIComponent(transfer.convertedTransactionNumber)}`
                    : undefined
                }
              />
            </div>
          )}
        </div>

        {transfer.deliveryMethod && (
          <div className="mt-4 pt-4 border-t border-border flex items-center gap-3">
            <div>
              <p className="text-xs text-muted-foreground flex items-center gap-1">
                Cara kirim <NewBadge feature="fitur/cara-kirim" />
              </p>
              <p className="text-sm mt-0.5 font-medium">{transferDeliveryLabel(transfer.deliveryMethod)}</p>
            </div>
            {transfer.status !== 'CANCELLED' && (
              <button
                type="button"
                onClick={() => setChangingDelivery(true)}
                className="px-3 py-1.5 text-xs font-medium border border-border rounded-md hover:bg-accent print:hidden"
              >
                Ubah
              </button>
            )}
          </div>
        )}
        {changingDelivery && (
          <ChangeDeliveryDialog
            kind="INTERNAL_TRANSFER"
            documentKey={transfer.id}
            current={transfer.deliveryMethod}
            onClose={() => setChangingDelivery(false)}
            onSaved={() => {
              setChangingDelivery(false)
              setSuccessMsg('Cara kirim diubah')
              setTimeout(() => setSuccessMsg(null), 3000)
              router.refresh()
            }}
          />
        )}

        {transfer.notes && (
          <div className="mt-4 pt-4 border-t border-border">
            <p className="text-xs text-muted-foreground">Catatan</p>
            <p className="text-sm mt-0.5">{transfer.notes}</p>
          </div>
        )}
      </div>

      {/* Items */}
      <div className="bg-card border border-border rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-border">
          <h2 className="font-medium text-foreground">
            Item Transfer ({transfer.items.length} produk)
          </h2>
        </div>
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="text-left px-4 py-3 font-medium text-muted-foreground">Produk</th>
              <th className="text-left px-4 py-3 font-medium text-muted-foreground">SKU</th>
              <th className="text-right px-4 py-3 font-medium text-muted-foreground">Qty Request</th>
              <th className="text-right px-4 py-3 font-medium text-muted-foreground">Qty Kirim</th>
              <th className="text-right px-4 py-3 font-medium text-muted-foreground">Qty Terima</th>
              {hasReceived && (
                <th className="text-right px-4 py-3 font-medium text-muted-foreground">Selisih</th>
              )}
              <th className="text-left px-4 py-3 font-medium text-muted-foreground">Alasan Selisih</th>
              <th className="text-left px-4 py-3 font-medium text-muted-foreground">Satuan</th>
              <th className="text-right px-4 py-3 font-medium text-muted-foreground">Est. HPP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {transfer.items.map((item) => {
              const shortQty = hasReceived ? receiveShortQty(item) : 0
              return (
              <tr
                key={item.id}
                className={shortQty > 0 ? 'bg-amber-50 hover:bg-amber-100/70 dark:bg-amber-950/30' : 'hover:bg-muted/20'}
              >
                <td className="px-4 py-3 font-medium text-foreground">
                  {item.productName ?? '-'}
                  {item.qtyRequested === 0 && (
                    <span
                      className="ml-2 inline-flex rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-medium text-blue-800"
                      title="Tidak ada di permintaan awal, ditambahkan saat diproses jadi nota Bulk Sale"
                    >
                      tambahan di nota
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-muted-foreground font-mono text-xs">
                  {item.productSku ?? '-'}
                </td>
                <td className="px-4 py-3 text-right">{item.qtyRequested}</td>
                <td className="px-4 py-3 text-right">
                  {item.qtyShipped > 0 ? (
                    <span
                      className={
                        item.qtyShipped < item.qtyRequested ? 'text-orange-600' : ''
                      }
                    >
                      {item.qtyShipped}
                    </span>
                  ) : hasShipped && isUnfulfilled(item) ? (
                    <div className="flex flex-col items-end gap-0.5">
                      <span
                        className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600"
                        title="Diminta tapi tidak jadi dikirim — stok cabang pengirim tidak berpindah untuk item ini"
                      >
                        Tidak dikirim — stok tidak berpindah
                      </span>
                      <a href={stockLogsHref(item)} className="text-[11px] text-primary hover:underline">
                        Lihat Mutasi Stok
                      </a>
                    </div>
                  ) : (
                    <span className="text-muted-foreground">-</span>
                  )}
                </td>
                <td className="px-4 py-3 text-right">
                  {item.qtyReceived > 0 || (hasReceived && item.qtyShipped > 0) ? (
                    <span className={item.qtyReceived < item.qtyShipped ? 'text-orange-600 font-semibold' : 'text-green-600'}>
                      {item.qtyReceived}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">-</span>
                  )}
                </td>
                {hasReceived && (
                  <td className="px-4 py-3 text-right">
                    {shortQty > 0 ? (
                      <span className="font-semibold text-orange-600">-{shortQty}</span>
                    ) : item.qtyShipped > 0 ? (
                      <span className="text-green-600" aria-label="cocok">✓</span>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </td>
                )}
                <td className="px-4 py-3 text-sm">
                  {item.receiveNotes ? (
                    <span className="text-orange-600">{item.receiveNotes}</span>
                  ) : (
                    <span className="text-muted-foreground">-</span>
                  )}
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  {item.uomCode ?? '-'}
                </td>
                <td className="px-4 py-3 text-right">
                  Rp {Number(item.costPriceAtTransfer).toLocaleString('id-ID')}
                </td>
              </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Actions */}
      {!['FULLY_RECEIVED', 'CANCELLED'].includes(transfer.status) && (
        <div className="bg-card border border-border rounded-lg p-6 print:hidden">
          <h2 className="font-medium text-foreground mb-4">Aksi</h2>

          <div className="flex flex-wrap gap-3">
            {canEdit && !showEditForm && (
              <button
                onClick={() => setShowEditForm(true)}
                disabled={loading !== null}
                className="px-4 py-2 border border-border text-sm font-medium rounded-md hover:bg-accent disabled:opacity-50 transition-colors"
              >
                Edit Transfer
              </button>
            )}

            {canProcessViaBulkSale && (
              <Link
                href={`/transactions/bulk-sale?fromIbt=${transfer.id}`}
                className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700 transition-colors"
              >
                Proses via Bulk Sale
              </Link>
            )}

            {transfer.status === 'APPROVED' && canProcessStock && (
              <button
                onClick={() => callAction('prepare', 'Mulai persiapan pengiriman')}
                disabled={loading !== null}
                className="px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-md hover:bg-indigo-700 disabled:opacity-50 transition-colors"
              >
                {loading === 'prepare' ? 'Memproses...' : 'Mulai Persiapan'}
              </button>
            )}

            {canCancelConverted && (
              <button
                onClick={() => openCancelDialog('reprocess')}
                disabled={loading !== null}
                className="px-4 py-2 border border-amber-500 text-amber-700 text-sm font-medium rounded-md hover:bg-amber-50 disabled:opacity-50 transition-colors"
              >
                Proses Ulang
              </button>
            )}

            {(canCancelPlain || canCancelConverted) && (
              <button
                onClick={() => openCancelDialog('cancel')}
                disabled={loading !== null}
                className="px-4 py-2 border border-destructive text-destructive text-sm font-medium rounded-md hover:bg-destructive/10 disabled:opacity-50 transition-colors"
              >
                Batalkan
              </button>
            )}

            {transfer.status === 'PREPARING' && canProcessStock && !showShipForm && (
              <button
                onClick={openShipForm}
                disabled={loading !== null}
                className="px-4 py-2 bg-orange-600 text-white text-sm font-medium rounded-md hover:bg-orange-700 disabled:opacity-50 transition-colors"
              >
                Konfirmasi Pengiriman
              </button>
            )}

            {isConvertedToBulkSale && ['APPROVED', 'PREPARING'].includes(transfer.status) && !canCancelConverted && (
              <p className="w-full text-xs text-muted-foreground">
                Salah order? Transfer ini sudah jadi nota penjualan — minta Owner/GM untuk membatalkan atau memproses ulang.
              </p>
            )}

            {/* Penerimaan sekali-jalan: begitu status jadi PARTIALLY_RECEIVED, itu sudah final —
                tidak ada lagi tombol untuk menerima susulan. */}
            {transfer.status === 'IN_TRANSIT' && canReceive && !showReceiveForm && (
              <>
                <button
                  onClick={() => setShowReceiveForm(true)}
                  disabled={loading !== null}
                  className="px-4 py-2 bg-green-600 text-white text-sm font-medium rounded-md hover:bg-green-700 disabled:opacity-50 transition-colors"
                >
                  Konfirmasi Penerimaan
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {canEdit && showEditForm && (
        <InternalTransferEditForm
          transferId={transfer.id}
          sourceBranchId={transfer.sourceBranchId}
          destinationBranchId={transfer.destinationBranchId}
          branches={allBranches}
          items={transfer.items}
          onCancel={() => setShowEditForm(false)}
          onSaved={(message) => {
            setShowEditForm(false)
            setSuccessMsg(message)
            setTimeout(() => setSuccessMsg(null), 3000)
            router.refresh()
          }}
        />
      )}

      {waitsForDriver && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 text-sm text-blue-800 print:hidden">
          <strong>Menunggu driver.</strong> Pesanan ini dikirim truk Gudang. Statusnya berubah sendiri jadi Dalam Pengiriman saat
          driver menekan Ambil barang (atau saat trip Berangkat untuk barang dari Gudang). Bila driver lupa, tandai dikirim dari
          sini dan tulis alasannya. <NewBadge feature="fitur/po-internal-ikut-driver" />
        </div>
      )}

      {transfer.status === 'PREPARING' && showShipForm && (
        <div className="bg-card border border-orange-200 rounded-lg p-6 print:hidden">
          <h2 className="font-medium text-foreground mb-1">Konfirmasi Qty Pengiriman</h2>
          <p className="text-sm text-muted-foreground mb-4">
            Isi qty aktual yang akan dikirim berdasarkan stok fisik. Qty bisa dikurangi jika stok tidak mencukupi.
          </p>
          {isConvertedToBulkSale && (
            <div className="mb-4 text-sm text-blue-800 bg-blue-50 border border-blue-200 rounded-md px-3 py-2">
              Transfer ini sudah dijual via Bulk Sale{transfer.convertedTransactionNumber ? ` (${transfer.convertedTransactionNumber})` : ''}.
              Stok cabang pengirim <strong>sudah dipotong</strong> saat bulk sale — pengiriman ini hanya menandai barang
              keluar dan <strong>tidak memotong stok gudang lagi</strong>. Qty kirim mengikuti qty yang benar-benar
              terjual dan tidak bisa diubah manual; item yang direquest tapi tidak ikut terjual (stok kosong) tidak
              ditampilkan di sini.
            </div>
          )}
          {stockLoading && (
            <p className="text-sm text-muted-foreground mb-3">Memuat data stok...</p>
          )}
          <table className="w-full text-sm mb-4">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-2 pr-4 font-medium text-muted-foreground">Produk</th>
                <th className="text-right py-2 pr-4 font-medium text-muted-foreground">Diminta</th>
                {!isConvertedToBulkSale && (
                  <th className="text-right py-2 pr-4 font-medium text-muted-foreground">Stok Sistem</th>
                )}
                <th className="text-right py-2 font-medium text-muted-foreground w-36">Qty Kirim</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {/* IBT terkonversi: hanya item yang benar-benar terjual di Bulk Sale yang bisa
                  dikirim — item yang direquest tapi tak ikut terjual (stok kosong) disembunyikan
                  di sini, tetap terlihat di tabel Item Transfer di atas dengan tanda "tidak diproses". */}
              {transfer.items
                .filter((item) => !isConvertedToBulkSale || (item.bulkSaleQty ?? 0) > 0)
                .map((item) => {
                const currentStock = stockMap[item.id]
                const qtyKirim = shipQty[item.id] ?? 0
                const stockKurang = currentStock !== undefined && qtyKirim > currentStock
                const kurangDariPermintaan = qtyKirim < item.qtyRequested

                return (
                  <tr key={item.id}>
                    <td className="py-2 pr-4">
                      <div className="font-medium">{item.productName ?? '-'}</div>
                      <div className="text-xs text-muted-foreground font-mono">{item.productSku ?? '-'}</div>
                    </td>
                    <td className="py-2 pr-4 text-right text-muted-foreground">
                      {item.qtyRequested} {item.uomCode}
                    </td>
                    {!isConvertedToBulkSale && (
                      <td className="py-2 pr-4 text-right">
                        {stockLoading ? (
                          <span className="text-muted-foreground">...</span>
                        ) : currentStock !== undefined ? (
                          <span className={currentStock < item.qtyRequested ? 'text-red-600 font-medium' : 'text-foreground'}>
                            {currentStock} {item.uomCode}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </td>
                    )}
                    <td className="py-2">
                      {isConvertedToBulkSale ? (
                        <div className="text-right font-medium text-foreground">
                          {qtyKirim} {item.uomCode}
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center justify-end gap-1">
                            <input
                              type="number"
                              min={0}
                              max={item.qtyRequested}
                              value={qtyKirim}
                              onChange={(e) =>
                                setShipQty((prev) => ({
                                  ...prev,
                                  [item.id]: Math.min(item.qtyRequested, Math.max(0, parseInt(e.target.value) || 0)),
                                }))
                              }
                              className={`w-20 text-right border rounded px-2 py-1 text-sm focus:outline-none focus:ring-1 ${
                                stockKurang
                                  ? 'border-red-400 focus:ring-red-400'
                                  : 'border-border focus:ring-orange-400'
                              }`}
                            />
                            <span className="text-muted-foreground text-xs">{item.uomCode}</span>
                          </div>
                          {stockKurang && (
                            <div className="text-xs text-red-600 mt-0.5 text-right">
                              ⚠ melebihi stok sistem ({currentStock})
                            </div>
                          )}
                          {!stockKurang && kurangDariPermintaan && (
                            <div className="text-xs text-orange-500 mt-0.5 text-right">
                              kurang {item.qtyRequested - qtyKirim} dari permintaan
                            </div>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {shortageNeedsAuth && (
            <div className="mb-3 text-xs text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-2">
              ⚠ Ada item dengan qty kirim melebihi stok sistem. Pengiriman tetap bisa dilanjutkan, namun butuh
              otorisasi <strong>PIN Owner</strong> dan stok cabang pengirim akan menjadi minus.
            </div>
          )}
          {transfer.deliveryMethod != null && (
            <div className="mb-3 max-w-md">
              <ChosenTransferDelivery method={transfer.deliveryMethod} />
            </div>
          )}
          {waitsForDriver && (
            <div className="mb-3 max-w-md" id="ship-manual-box">
              <label htmlFor="ship-manual-reason" className="mb-1 block text-sm font-medium text-foreground">
                Alasan (driver lupa menekan Ambil barang) <span className="text-red-600">*</span>
              </label>
              <textarea
                id="ship-manual-reason"
                required
                minLength={5}
                maxLength={500}
                rows={2}
                value={manualReason}
                onChange={(e) => setManualReason(e.target.value)}
                placeholder="Contoh: HP driver mati, barang dibawa pukul 10.15"
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
          )}
          {shipAsksMethod && (
            <div className="mb-3 max-w-md" id="ship-delivery-box">
              <div data-required data-filled={shipMethod ? 'true' : 'false'} data-required-message="Pilih cara kirim dulu.">
                <TransferDeliveryPicker value={shipMethod} onChange={setShipMethod} />
              </div>
            </div>
          )}
          <div className="flex gap-3">
            <button
              onClick={handleShipClick}
              data-check-required={waitsForDriver ? '#ship-manual-box' : shipAsksMethod ? '#ship-delivery-box' : undefined}
              disabled={loading !== null}
              className={`px-4 py-2 text-white text-sm font-medium rounded-md disabled:opacity-50 transition-colors ${
                shortageNeedsAuth ? 'bg-red-600 hover:bg-red-700' : 'bg-orange-600 hover:bg-orange-700'
              }`}
            >
              {loading === 'ship'
                ? 'Memproses...'
                : shortageNeedsAuth
                  ? 'Kirim dengan Otorisasi Owner'
                  : 'Tandai Sudah Dikirim'}
            </button>
            <button
              onClick={() => setShowShipForm(false)}
              disabled={loading !== null}
              className="px-4 py-2 border border-border text-sm font-medium rounded-md hover:bg-accent disabled:opacity-50 transition-colors"
            >
              Batal
            </button>
          </div>
        </div>
      )}

      {transfer.status === 'IN_TRANSIT' && showReceiveForm && (
        <div className="bg-card border border-green-200 rounded-lg p-6 print:hidden">
          <h2 className="font-medium text-foreground mb-1">Konfirmasi Qty Penerimaan</h2>
          <p className="text-sm text-muted-foreground mb-4">
            Isi qty aktual yang diterima berdasarkan cek fisik barang. Jika ada selisih, wajib isi alasan.
          </p>
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 mb-4">
            ⚠ Konfirmasi ini <strong>final</strong> — setelah disimpan, tidak ada lagi kesempatan menerima sisa
            barang untuk transfer ini. Selisih yang tidak diterima dikembalikan ke stok cabang pengirim.
          </p>
          <table className="w-full text-sm mb-4">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-2 pr-4 font-medium text-muted-foreground">Produk</th>
                <th className="text-right py-2 pr-4 font-medium text-muted-foreground">Qty Dikirim</th>
                <th className="text-right py-2 pr-4 font-medium text-muted-foreground w-36">Qty Terima</th>
                <th className="text-left py-2 font-medium text-muted-foreground">Alasan Selisih</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {/* Item yang tidak pernah dikirim (qtyShipped 0 — mis. tidak ikut terjual di
                  Bulk Sale) tidak ada yang bisa diterima, jadi tidak ditampilkan di sini. */}
              {transfer.items.filter((item) => item.qtyShipped > 0).map((item) => {
                const qtyTerima = receiveQty[item.id] ?? 0
                const sisaKirim = Math.max(0, item.qtyShipped - item.qtyReceived)
                const melebihiKirim = qtyTerima > sisaKirim
                const kurang = qtyTerima < sisaKirim
                const notesVal = receiveNotes[item.id] ?? ''

                return (
                  <tr key={item.id}>
                    <td className="py-3 pr-4">
                      <div className="font-medium">{item.productName ?? '-'}</div>
                      <div className="text-xs text-muted-foreground font-mono">{item.productSku ?? '-'}</div>
                    </td>
                    <td className="py-3 pr-4 text-right text-muted-foreground">
                      {sisaKirim} {item.uomCode}
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex items-center justify-end gap-1">
                        <input
                          type="number"
                          min={0}
                          max={sisaKirim}
                          value={qtyTerima}
                          onChange={(e) =>
                            setReceiveQty((prev) => ({
                              ...prev,
                              [item.id]: Math.min(sisaKirim, Math.max(0, parseInt(e.target.value) || 0)),
                            }))
                          }
                          className={`w-20 text-right border rounded px-2 py-1 text-sm focus:outline-none focus:ring-1 ${
                            melebihiKirim
                              ? 'border-red-400 focus:ring-red-400'
                              : 'border-border focus:ring-green-400'
                          }`}
                        />
                        <span className="text-muted-foreground text-xs">{item.uomCode}</span>
                      </div>
                      {melebihiKirim && (
                        <div className="text-xs text-red-600 mt-0.5 text-right">
                          ⚠ melebihi qty yang dikirim
                        </div>
                      )}
                      {!melebihiKirim && kurang && (
                        <div className="text-xs text-orange-500 mt-0.5 text-right">
                          selisih {sisaKirim - qtyTerima}
                        </div>
                      )}
                    </td>
                    <td className="py-3">
                      {kurang ? (
                        <input
                          type="text"
                          value={notesVal}
                          onChange={(e) =>
                            setReceiveNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          placeholder="Wajib diisi..."
                          className={`w-full border rounded px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-orange-400 ${
                            !notesVal.trim() ? 'border-orange-400' : 'border-border'
                          }`}
                        />
                      ) : (
                        <span className="text-xs text-muted-foreground">-</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <div className="flex gap-3">
            <button
              onClick={handleReceiveSubmit}
              disabled={loading !== null}
              className="px-4 py-2 bg-green-600 text-white text-sm font-medium rounded-md hover:bg-green-700 disabled:opacity-50 transition-colors"
            >
              {loading === 'receive' ? 'Memproses...' : 'Konfirmasi Diterima'}
            </button>
            <button
              onClick={() => setShowReceiveForm(false)}
              disabled={loading !== null}
              className="px-4 py-2 border border-border text-sm font-medium rounded-md hover:bg-accent disabled:opacity-50 transition-colors"
            >
              Batal
            </button>
          </div>
        </div>
      )}

      {transfer.status === 'FULLY_RECEIVED' && (
        <div className="bg-card border border-border rounded-lg p-6 print:hidden">
          <p className="text-sm text-green-600 font-medium">
            Transfer selesai. Semua barang yang dikirim sudah diterima penuh.
          </p>
          {unfulfilledCount > 0 && (
            <div className="mt-2 text-xs text-foreground/80">
              Sebanyak {unfulfilledCount} item yang diminta tidak jadi dikirim karena stok cabang pengirim
              kosong — stok kedua cabang <strong>tidak berubah</strong> untuk item ini, dan tidak ada yang
              ditagih: <NewBadge feature="fitur/ibt-tidak-dipenuhi" />
              <ul className="list-disc list-inside mt-1">
                {unfulfilledItems.map((i) => (
                  <li key={i.id}>{i.productName ?? '-'} (diminta {i.qtyRequested} {i.uomCode ?? ''})</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {transfer.status === 'PARTIALLY_RECEIVED' && (
        <div className="bg-card border border-amber-200 rounded-lg p-6 print:hidden">
          <p className="text-sm text-amber-700 font-medium mb-1">
            Transfer selesai — ada selisih terima.
          </p>
          <p className="text-xs text-muted-foreground">
            Stok cabang tujuan sudah diperbarui sesuai qty yang diterima; selisihnya dikembalikan ke stok cabang pengirim. Lihat kolom Qty Terima dan Alasan di tabel item di atas.
          </p>
          {unfulfilledCount > 0 && (
            <div className="mt-2 text-xs text-foreground/80">
              Sebanyak {unfulfilledCount} item yang diminta tidak jadi dikirim karena stok cabang pengirim
              kosong — stok kedua cabang <strong>tidak berubah</strong> untuk item ini, dan tidak ada yang
              ditagih: <NewBadge feature="fitur/ibt-tidak-dipenuhi" />
              <ul className="list-disc list-inside mt-1">
                {unfulfilledItems.map((i) => (
                  <li key={i.id}>{i.productName ?? '-'} (diminta {i.qtyRequested} {i.uomCode ?? ''})</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {transfer.status === 'CANCELLED' && (
        <div className="bg-card border border-border rounded-lg p-6 print:hidden">
          <p className="text-sm text-muted-foreground">Transfer ini telah dibatalkan.</p>
        </div>
      )}

      {/* Owner PIN challenge — otorisasi pengiriman saat stok kurang */}
      {showPinChallenge && (
        <>
          <div className="fixed inset-0 z-[60] bg-black/60 print:hidden" role="presentation" />
          <div
            className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-[70] bg-card rounded-2xl shadow-xl max-w-sm mx-auto border border-border print:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Otorisasi Pengiriman Stok Kurang"
          >
            <div className="px-5 py-4 border-b border-border">
              <h2 className="text-base font-bold text-foreground">Otorisasi Owner</h2>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (ownerPin.length >= 4 && loading === null) handleShipSubmit(ownerPin)
              }}
              className="p-5 space-y-4"
            >
              <p className="text-sm text-muted-foreground text-center">
                Stok sistem tidak mencukupi. Masukkan <strong className="text-foreground">PIN Owner</strong> cabang
                pengirim untuk tetap mengirim. Stok cabang pengirim akan menjadi minus.
              </p>

              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={ownerPin}
                required
                minLength={4}
                data-required-message="Masukkan PIN Owner (minimal 4 angka)."
                onChange={(e) => {
                  setOwnerPin(e.target.value.replace(/\D/g, ''))
                  setPinError('')
                }}
                disabled={loading !== null}
                 
                autoFocus
                placeholder="••••••"
                className="w-full bg-muted border border-border rounded-xl py-3 text-center text-2xl tracking-[0.5em] font-black text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all disabled:opacity-50 min-h-[52px]"
                aria-label="PIN Owner"
              />

              {pinError && (
                <p className="text-xs text-destructive font-medium text-center" role="alert">
                  {pinError}
                </p>
              )}

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowPinChallenge(false)}
                  disabled={loading !== null}
                  className="flex-1 min-h-[44px] border border-border text-foreground font-semibold rounded-xl hover:bg-accent disabled:opacity-40 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={loading !== null}
                  className="flex-1 min-h-[44px] bg-red-600 text-white font-semibold rounded-xl hover:bg-red-700 disabled:opacity-40 transition-colors"
                >
                  {loading === 'ship' ? 'Memproses...' : 'Konfirmasi Kirim'}
                </button>
              </div>
            </form>
          </div>
        </>
      )}

      {cancelMode && (
        <>
          <div className="fixed inset-0 z-[60] bg-black/60 print:hidden" role="presentation" />
          <div
            className="fixed inset-x-4 top-1/2 -translate-y-1/2 z-[70] bg-card rounded-2xl shadow-xl max-w-md mx-auto border border-border print:hidden"
            role="dialog"
            aria-modal="true"
            aria-label={cancelMode === 'cancel' ? 'Batalkan Transfer' : 'Proses Ulang Transfer'}
          >
            <div className="px-5 py-4 border-b border-border">
              <h2 className="text-base font-bold text-foreground">
                {cancelMode === 'cancel' ? 'Batalkan Transfer' : 'Proses Ulang Transfer'} {transfer.ibtNumber}
              </h2>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (cancelReason.trim().length >= 3 && loading === null) handleCancelSubmit()
              }}
              className="p-5 space-y-4"
            >
              {isConvertedToBulkSale ? (
                <div className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 space-y-1">
                  <p>
                    Nota penjualan <strong>{transfer.convertedTransactionNumber ?? 'Bulk Sale'}</strong> akan
                    di-<strong>void</strong>: stok kembali ke gudang dan nota tidak lagi dihitung di laporan penjualan.
                  </p>
                  <p>
                    {cancelMode === 'cancel'
                      ? 'Transfer ini lalu ditutup (Dibatalkan). Kalau barang tetap dibutuhkan, cabang pemesan harus membuat PO Internal baru.'
                      : 'Transfer ini kembali ke "Menunggu Persetujuan" dengan isi permintaan yang sama, lalu bisa diproses lagi lewat Bulk Sale dengan item/harga yang benar.'}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Transfer ini akan ditutup (Dibatalkan). Stok belum keluar, jadi tidak ada stok yang berubah.
                </p>
              )}

              <div>
                <label htmlFor="cancel-reason" className="block text-sm font-medium text-foreground mb-1">
                  Alasan <span className="text-destructive">*</span>
                </label>
                <textarea
                  id="cancel-reason"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  disabled={loading !== null}
                  autoFocus
                  rows={3}
                  maxLength={500}
                  placeholder="Contoh: salah input item, barang ternyata batal dipesan"
                  required
                  minLength={3}
                  data-required-message="Tulis alasan (minimal 3 huruf)."
                  className="w-full bg-muted border border-border rounded-md px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 disabled:opacity-50"
                />
              </div>

              {errorMsg && (
                <p className="text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-md px-3 py-2" role="alert">
                  {errorMsg}
                </p>
              )}

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setCancelMode(null)}
                  disabled={loading !== null}
                  className="flex-1 min-h-[44px] border border-border text-foreground font-semibold rounded-xl hover:bg-accent disabled:opacity-40 transition-colors"
                >
                  Kembali
                </button>
                <button
                  type="submit"
                  disabled={loading !== null}
                  className="flex-1 min-h-[44px] bg-red-600 text-white font-semibold rounded-xl hover:bg-red-700 disabled:opacity-40 transition-colors"
                >
                  {loading === cancelMode
                    ? 'Memproses...'
                    : cancelMode === 'cancel' ? 'Ya, Batalkan' : 'Ya, Proses Ulang'}
                </button>
              </div>
            </form>
          </div>
        </>
      )}
    </div>
  )
}
