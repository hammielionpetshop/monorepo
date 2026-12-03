import Link from 'next/link'
import { Barcode, ClipboardList, PackageX, Undo2 } from 'lucide-react'
import { NewBadge } from '@/components/ui/new-badge'
import { posStockOpnameClosedForViewer } from '@/lib/pos-stock-opname-switch'

export const dynamic = 'force-dynamic'

export default async function ProdukHubPage() {
  const soClosed = await posStockOpnameClosedForViewer()
  return (
    <div className="max-w-md mx-auto p-4 space-y-3">
      <h1 className="text-lg font-bold text-foreground px-1">Kelola Produk</h1>

      <Link
        href="/pos/produk/barcode"
        className="flex items-center gap-4 p-4 bg-card border border-border rounded-xl hover:bg-accent transition-colors min-h-[72px]"
      >
        <span className="flex items-center justify-center w-12 h-12 rounded-lg bg-primary/10 text-primary flex-shrink-0">
          <Barcode className="w-6 h-6" />
        </span>
        <span className="flex flex-col">
          <span className="font-semibold text-foreground">Tambah / Scan Barcode</span>
          <span className="text-sm text-muted-foreground">Pindai barcode produk lewat kamera HP</span>
        </span>
      </Link>

      {!soClosed && (
      <Link
        href="/pos/produk/stock-opname"
        className="flex items-center gap-4 p-4 bg-card border border-border rounded-xl hover:bg-accent transition-colors min-h-[72px]"
      >
        <span className="flex items-center justify-center w-12 h-12 rounded-lg bg-primary/10 text-primary flex-shrink-0">
          <ClipboardList className="w-6 h-6" />
        </span>
        <span className="flex flex-col">
          <span className="font-semibold text-foreground">Stock Opname</span>
          <span className="text-sm text-muted-foreground">Hitung stok fisik & ajukan penyesuaian</span>
        </span>
      </Link>
      )}

      <Link
        href="/pos/produk/barang-rusak"
        className="flex items-center gap-4 p-4 bg-card border border-border rounded-xl hover:bg-accent transition-colors min-h-[72px]"
      >
        <span className="flex items-center justify-center w-12 h-12 rounded-lg bg-destructive/10 text-destructive flex-shrink-0">
          <PackageX className="w-6 h-6" />
        </span>
        <span className="flex flex-col">
          <span className="font-semibold text-foreground">Barang Rusak</span>
          <span className="text-sm text-muted-foreground">Catat barang rusak/kadaluarsa, stok dipotong setelah disetujui</span>
        </span>
      </Link>

      <Link
        href="/pos/produk/retur"
        className="flex items-center gap-4 p-4 bg-card border border-border rounded-xl hover:bg-accent transition-colors min-h-[72px]"
      >
        <span className="flex items-center justify-center w-12 h-12 rounded-lg bg-amber-500/10 text-amber-600 flex-shrink-0">
          <Undo2 className="w-6 h-6" />
        </span>
        <span className="flex flex-col">
          <span className="flex items-center gap-2 font-semibold text-foreground">Retur Barang <NewBadge feature="/pos/produk/retur" /></span>
          <span className="text-sm text-muted-foreground">Kembalikan barang ke supplier luar atau ke cabang pengirim</span>
        </span>
      </Link>
    </div>
  )
}
