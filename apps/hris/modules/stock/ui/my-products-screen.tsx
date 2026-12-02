import { Card, EmptyState } from '@/components/ui/surface';
import type { MyProducts } from '../server/guards';

// Produk Saya (spec Penjaga Produk §5.5): hanya nama, SKU, kategori — tanpa angka stok (hitung buta).
export function MyProductsView({ data }: { data: MyProducts }) {
  if (!data.branches.length) {
    return <EmptyState title="Belum ada barang jagaan">Kantor belum membagi barang cabang Anda. Daftar muncul di sini setelah dibagi.</EmptyState>;
  }
  return (
    <div className="space-y-4">
      {data.branches.map((b) => {
        const groups = new Map<string, typeof b.products>();
        for (const p of b.products) groups.set(p.category ?? 'Tanpa kategori', [...(groups.get(p.category ?? 'Tanpa kategori') ?? []), p]);
        return (
          <Card key={b.branch}>
            <p className="font-medium">{b.branch} — {b.products.length} barang</p>
            <p className="mb-2 text-sm text-ink-muted">Anda penjaga barang di bawah ini. Saat SO bulanan, barang inilah yang Anda hitung.</p>
            {[...groups.entries()].map(([category, list]) => (
              <div key={category} className="mb-3">
                <p className="text-sm font-medium">{category} ({list.length})</p>
                <ul className="text-sm">
                  {list.map((p) => <li key={p.productId} className="border-t border-line py-1">{p.name} <span className="text-ink-muted">{p.sku ?? ''}</span></li>)}
                </ul>
              </div>
            ))}
          </Card>
        );
      })}
    </div>
  );
}
