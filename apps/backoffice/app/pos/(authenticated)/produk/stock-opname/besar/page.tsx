import StockOpnameClient from '../_components/stock-opname-client'
import { POS_SO_CLOSED_MESSAGE, posStockOpnameClosedForViewer } from '@/lib/pos-stock-opname-switch'

export const dynamic = 'force-dynamic'

function ClosedNotice() {
  return (
    <div className="max-w-md mx-auto p-4">
      <div className="rounded-xl border border-border bg-card p-4 text-sm text-foreground">{POS_SO_CLOSED_MESSAGE}</div>
    </div>
  )
}

export default async function StockOpnameBesarPage() {
  if (await posStockOpnameClosedForViewer()) return <ClosedNotice />
  return <StockOpnameClient mode="FULL" />
}
