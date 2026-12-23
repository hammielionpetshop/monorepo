export interface StockOverviewItem {
  productId: number
  productName: string
  sku: string | null
  categoryName: string | null
  brandName: string | null
  totalQty: string
  totalValue: string
  stockDisplay: string
  branchCount: number
  batchCount: number
  shortfallQty: string
  shortfallValue: string
  activeShortfallQty: string
  writtenOffQty: string
}

export interface StockOverviewBatchDetail {
  id: number
  displayCode: string
  poNumber: string | null
  qtyReceived: string
  qtyRemaining: string
  costPrice: string
  receivedAt: string
  expiryDate: string | null
}

export interface StockOverviewBranchDetail {
  branchId: number
  branchName: string
  totalQty: string
  totalValue: string
  batchCount: number
  shortfallQty: string
  shortfallValue: string
  activeShortfallQty: string
  writtenOffQty: string
  batches: StockOverviewBatchDetail[]
}

export interface StockOverviewDetail {
  productId: number
  productName: string
  sku: string | null
  branches: StockOverviewBranchDetail[]
}

export type {
  StockMutationMovements,
  StockMutationBranchSummary,
  StockMutationSummary,
  StockUnit,
} from '@/lib/services/stock-mutation-summary'

export type {
  StockMutationTimeline,
  StockMutationTimelineEntry,
  StockMutationDailyEntry,
} from '@/lib/services/stock-mutation-summary'
