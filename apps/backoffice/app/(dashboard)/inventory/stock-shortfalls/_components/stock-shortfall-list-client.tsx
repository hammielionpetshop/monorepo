'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { ColumnDef } from '@tanstack/react-table'
import { formatWIB } from '@petshop/shared'
import { DataTable } from '@/components/ui/data-table'
import { RequiredChoiceDialog } from '@/components/ui/required-choice-dialog'
import type { StockShortfallListItem } from '@/lib/services/stock-shortfall-report'

interface Props {
  initialRows: StockShortfallListItem[]
}

const SOURCE_LABELS: Record<string, string> = {
  SALE: 'Nota penjualan',
  TRX_EDIT: 'Koreksi nota',
  TRANSFER: 'Kiriman antar-cabang',
}

function sourceHref(item: StockShortfallListItem): string | null {
  if (item.sourceType === 'TRANSFER') {
    return item.sourceTransferId ? `/purchase-orders/internal/${item.sourceTransferId}` : null
  }
  return item.trxNumber ? `/transactions?q=${encodeURIComponent(item.trxNumber)}` : null
}

function formatRupiah(value: number | null | undefined): string {
  if (value == null) return '-'
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(value)
}

export default function StockShortfallListClient({ initialRows }: Props) {
  const router = useRouter()
  const [rows, setRows] = useState<StockShortfallListItem[]>(initialRows)
  const [modalItem, setModalItem] = useState<StockShortfallListItem | null>(null)
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [modalError, setModalError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  function openModal(item: StockShortfallListItem) {
    setModalItem(item)
    setReason('')
    setModalError(null)
  }

  function closeModal() {
    setModalItem(null)
  }

  async function submitWriteOff() {
    if (!modalItem) return
    if (!reason.trim()) {
      setModalError('Tulis dulu alasannya')
      return
    }

    setSubmitting(true)
    setModalError(null)
    try {
      const res = await fetch(`/api/bo/inventory/stock-shortfalls/${modalItem.id}/write-off`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reason.trim() }),
      })
      const data = await res.json()
      if (!res.ok) {
        setModalError(data.error ?? `Gagal menyimpan (${res.status})`)
        return
      }

      setRows((prev) => prev.filter((r) => r.id !== modalItem.id))
      setSuccessMsg(`${modalItem.productName} dicatat hilang/rusak dan dikeluarkan dari daftar.`)
      closeModal()
      router.refresh()
    } catch {
      setModalError('Terjadi kesalahan jaringan, silakan coba lagi')
    } finally {
      setSubmitting(false)
    }
  }

  const columns: ColumnDef<StockShortfallListItem, unknown>[] = [
    {
      accessorKey: 'productName',
      header: 'Barang',
      cell: ({ row }) => (
        <div>
          <p className="font-medium text-foreground">{row.original.productName}</p>
          {row.original.sku && <p className="text-xs text-muted-foreground">SKU: {row.original.sku}</p>}
        </div>
      ),
    },
    { accessorKey: 'branchName', header: 'Cabang' },
    {
      id: 'qty',
      header: 'Belum tertutup',
      cell: ({ row }) => {
        const { qtyRemaining, qtyShort, uomCode } = row.original
        return (
          <div>
            <p className="font-medium text-destructive">
              {qtyRemaining} {uomCode}
            </p>
            {qtyRemaining !== qtyShort && (
              <p className="text-xs text-muted-foreground">
                dari {qtyShort} {uomCode} yang terjual lebih
              </p>
            )}
          </div>
        )
      },
    },
    {
      accessorKey: 'costPricePerUnit',
      header: 'Nilai modal',
      cell: ({ row }) => formatRupiah(row.original.qtyRemaining * row.original.costPricePerUnit),
    },
    {
      id: 'sumber',
      header: 'Dari',
      cell: ({ row }) => {
        const href = sourceHref(row.original)
        return (
          <div>
            <p className="text-xs">{SOURCE_LABELS[row.original.sourceType] ?? row.original.sourceType}</p>
            {row.original.trxNumber &&
              (href ? (
                <Link href={href} className="text-xs font-mono text-primary hover:underline">
                  {row.original.trxNumber}
                </Link>
              ) : (
                <p className="text-xs text-muted-foreground font-mono">{row.original.trxNumber}</p>
              ))}
          </div>
        )
      },
    },
    {
      accessorKey: 'createdAt',
      header: 'Tanggal jual',
      cell: ({ row }) => (
        <div>
          <p className="text-xs text-muted-foreground">{formatWIB(row.original.createdAt)}</p>
          {row.original.isAging && (
            <p className="mt-0.5 max-w-[11rem] text-[11px] leading-snug font-medium text-destructive">
              Sudah {row.original.ageDays} hari. Cek apakah barangnya ada di rak.
            </p>
          )}
        </div>
      ),
    },
    {
      id: 'aksi',
      header: '',
      cell: ({ row }) => (
        <button
          type="button"
          onClick={() => openModal(row.original)}
          title="Hanya bila barangnya terbukti hilang atau rusak"
          className="px-2.5 py-1 text-xs text-muted-foreground border border-border rounded-md hover:bg-muted hover:text-foreground transition-colors whitespace-nowrap"
        >
          Barang hilang/rusak
        </button>
      ),
    },
  ]

  return (
    <div>
      {successMsg && (
        <div className="bg-green-50 border border-green-200 text-green-800 px-4 py-3 rounded-md text-sm mb-4">
          {successMsg}
        </div>
      )}

      <DataTable
        data={rows}
        columns={columns}
        emptyMessage="Tidak ada barang yang terjual melebihi stok."
        pageSize={15}
        enableSorting
      />

      {modalItem && (
        <RequiredChoiceDialog
          title="Catat barang hilang/rusak?"
          tone="warning"
          actions={[
            { label: 'Batal', onClick: closeModal, variant: 'secondary', disabled: submitting },
            {
              label: submitting ? 'Menyimpan...' : 'Ya, catat hilang/rusak',
              onClick: submitWriteOff,
              variant: 'destructive',
              disabled: submitting,
              checkRequired: true,
            },
          ]}
        >
          <p>
            <span className="font-medium">{modalItem.productName}</span> &middot; {modalItem.branchName} &middot; belum
            tertutup{' '}
            <span className="text-destructive font-medium">
              {modalItem.qtyRemaining} {modalItem.uomCode}
            </span>
          </p>
          <p className="text-muted-foreground">
            Pakai ini <span className="font-semibold text-foreground">hanya</span> kalau barangnya benar-benar hilang
            atau rusak. Kalau barangnya cuma belum diinput (PO atau kiriman cabang belum diterima), jangan dipakai —
            utangnya akan lunas sendiri.
          </p>
          <p className="text-muted-foreground">
            Angka stok tidak berubah. Baris ini hanya dikeluarkan dari daftar, dan selisihnya baru beres setelah
            barang dihitung lewat Stock Opname.
          </p>
          {modalError && (
            <div className="bg-destructive/10 border border-destructive/20 text-destructive px-3 py-2 rounded-md">
              {modalError}
            </div>
          )}
          <div>
            <label className="block font-medium text-foreground mb-1">Alasan</label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              maxLength={255}
              placeholder="Contoh: barang pecah saat dibongkar, sudah dicek di rak tidak ada"
              required
              data-required-message="Tulis alasan barang hilang/rusak."
              className="w-full border border-input rounded-md px-3 py-2 bg-background resize-none"
            />
          </div>
        </RequiredChoiceDialog>
      )}
    </div>
  )
}
