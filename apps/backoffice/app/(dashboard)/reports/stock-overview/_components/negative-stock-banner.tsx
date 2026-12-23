import type { StockUnit } from './types'
import { formatPack } from './mutation-format'

export default function NegativeStockBanner({ branchName, qty, units, onOpen }: {
  branchName: string
  qty: number
  units: StockUnit[]
  onOpen: () => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/60 dark:text-red-100">
      <span>
        <strong>Stok {branchName} {formatPack(qty, units)}.</strong> Barang yang keluar lebih banyak dari stok yang
        tercatat.
      </span>
      <button type="button" onClick={onOpen} className="rounded-md bg-red-700 px-3 py-1.5 font-medium text-white hover:bg-red-800">
        Lihat penyebabnya
      </button>
    </div>
  )
}
