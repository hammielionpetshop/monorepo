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

export type { StockBranchBatch, StockBranchOverview, StockBranchRow } from '@/lib/services/stock-branch-overview'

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
