'use client'

import { useState, useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { loadNavBadges } from '@/lib/nav-badges-client'
import { NewBadge } from '@/components/ui/new-badge'
import { isNewFeature } from '@/lib/new-features'
import ThemeToggle from '@/components/theme-toggle'
import {
  Menu,
  Search,
  X,
  Monitor,
  Receipt,
  RotateCcw,
  ClipboardList,
  SlidersHorizontal,
  ArrowLeftRight,
  CalendarClock,
  ClipboardCheck,
  ShoppingCart,
  LayoutDashboard,
  TrendingUp,
  TrendingDown,
  PackageSearch,
  Inbox,
  Clock,
  Box,
  Tag,
  FolderOpen,
  Ruler,
  Users,
  UserCog,
  Store,
  FileText,
  BookOpen,
  Package,
  Database,
  Settings,
  BarChart2,
  ChevronDown,
  DollarSign,
  Banknote,
  HandCoins,
  BedDouble,
  CreditCard,
  Wallet,
  Landmark,
  Barcode,
  PackageX,
  PackageMinus,
  ShieldCheck,
  KeyRound,
  Fingerprint,
  Lock,
  MessageCircle,
  Repeat,
  Undo2,
  Cat,
  Scissors,
  BadgePercent,
  Scale,
  Bike,
  type LucideIcon,
  Armchair,
  Calculator,
  CalendarCheck,
} from 'lucide-react'

interface NavItem {
  href: string
  label: string
  icon: LucideIcon
  roles?: string[]
}

interface NavGroup {
  id: string
  label: string
  icon?: LucideIcon
  collapsible: boolean
  items: NavItem[]
}

interface SidebarProps {
  role: string
  userName: string
  branchName: string
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'operasional',
    label: 'Operasional',
    collapsible: false,
    items: [
      { href: '/pos', label: 'Web POS', icon: Monitor },
    ],
  },
  {
    id: 'transaksi',
    label: 'Transaksi',
    icon: Receipt,
    collapsible: true,
    items: [
      { href: '/transactions', label: 'Transaksi', icon: Receipt },
      { href: '/orders', label: 'Order Masuk', icon: Inbox, roles: ['OWNER', 'GM', 'MANAGER'] },
      { href: '/transactions/bulk-sale', label: 'Bulk Sale', icon: ShoppingCart, roles: ['OWNER', 'GM', 'MANAGER'] },
      { href: '/void-requests', label: 'Permintaan Persetujuan', icon: ShieldCheck, roles: ['OWNER', 'GM'] },
      { href: '/retur', label: 'Manajemen Retur', icon: RotateCcw },
      { href: '/retur/riwayat', label: 'Riwayat Retur', icon: ClipboardList },
    ],
  },
  {
    id: 'inventori',
    label: 'Inventori',
    icon: Package,
    collapsible: true,
    items: [
      { href: '/inventory/stock-adjustment', label: 'Penyesuaian Stok', icon: SlidersHorizontal },
      { href: '/inventory/stock-logs', label: 'Mutasi Stok', icon: ArrowLeftRight },
      { href: '/inventory/stock-opname', label: 'Stock Opname', icon: ClipboardCheck, roles: ['OWNER', 'GM', 'MANAGER'] },
      { href: '/inventory/stock-shortfalls', label: 'Utang Stok', icon: PackageMinus, roles: ['OWNER', 'GM'] },
      { href: '/inventory/damaged-goods-approval', label: 'Approval Barang Rusak', icon: ClipboardCheck, roles: ['OWNER', 'GM'] },
      { href: '/inventory/stock-uom', label: 'Migrasi Satuan Stok', icon: Repeat, roles: ['OWNER', 'GM'] },
      { href: '/reports/stock-valuation', label: 'Nilai & Stok Produk', icon: PackageSearch },
    ],
  },
  {
    id: 'pembelian',
    label: 'Pembelian',
    icon: ShoppingCart,
    collapsible: true,
    items: [
      { href: '/purchase-orders', label: 'Purchase Orders', icon: ShoppingCart },
      { href: '/purchase-orders/supplier-payables', label: 'Hutang Supplier', icon: HandCoins, roles: ['OWNER', 'GM', 'MANAGER', 'FINANCE'] },
      { href: '/purchase-orders/retur', label: 'Retur Barang', icon: Undo2 },
      { href: '/purchase-orders/internal', label: 'Transfer Internal', icon: ArrowLeftRight },
      { href: '/purchase-orders/internal/payables', label: 'Hutang Piutang Internal', icon: Receipt },
    ],
  },
  {
    id: 'laporan',
    label: 'Laporan',
    icon: BarChart2,
    collapsible: true,
    items: [
      { href: '/reports/profit-loss', label: 'Laporan Laba Rugi', icon: TrendingUp },
      { href: '/reports/sales-by-product', label: 'Penjualan per Produk', icon: Package },
      { href: '/reports/damaged-goods', label: 'Barang Rusak', icon: PackageX },
      { href: '/reports/stock-opname', label: 'Hasil Stock Opname', icon: ClipboardCheck, roles: ['OWNER', 'GM', 'MANAGER'] },
      { href: '/reports/receivables', label: 'Piutang', icon: HandCoins },
      { href: '/reports/debt-payments', label: 'Riwayat Pelunasan', icon: Receipt },
      { href: '/reports/grooming', label: 'Riwayat Grooming & Bonus', icon: Cat, roles: ['OWNER', 'GM', 'MANAGER'] },
      { href: '/reports/hotel', label: 'Riwayat Hotel Kucing', icon: BedDouble, roles: ['OWNER', 'GM', 'MANAGER'] },
      { href: '/reports/ongkir', label: 'Riwayat Ongkir', icon: Bike, roles: ['OWNER', 'GM', 'MANAGER'] },
      { href: '/reports/discount-history', label: 'Riwayat Diskon', icon: Tag, roles: ['OWNER', 'GM'] },
      { href: '/reports/promo', label: 'Laporan Promo', icon: BadgePercent, roles: ['OWNER', 'GM'] },
      { href: '/reports/month-end-position', label: 'Posisi Akhir Bulan', icon: CalendarCheck, roles: ['OWNER', 'GM'] },
    ],
  },
  {
    id: 'keuangan',
    label: 'Keuangan',
    icon: Wallet,
    collapsible: true,
    items: [
      { href: '/cash-flow', label: 'Pendapatan & Pengeluaran', icon: HandCoins },
      { href: '/cash-flow/transfers', label: 'Pindah Dana', icon: ArrowLeftRight, roles: ['OWNER', 'GM', 'FINANCE'] },
      { href: '/recurring-costs', label: 'Biaya Rutin', icon: CalendarClock, roles: ['OWNER', 'GM', 'FINANCE'] },
      { href: '/assets', label: 'Aset', icon: Armchair, roles: ['OWNER', 'GM', 'FINANCE'] },
      { href: '/cash-counts', label: 'Hitung Kas', icon: Calculator, roles: ['OWNER', 'GM', 'FINANCE'] },
      { href: '/expenses', label: 'Pengeluaran Shift', icon: Banknote, roles: ['OWNER', 'GM', 'MANAGER', 'FINANCE'] },
      { href: '/cash-flow/categories', label: 'Kategori Kas', icon: FolderOpen, roles: ['OWNER', 'GM', 'MANAGER'] },
    ],
  },
  {
    id: 'shift',
    label: 'Shift',
    icon: Clock,
    collapsible: true,
    items: [
      { href: '/shift-history', label: 'Riwayat Shift', icon: Clock, roles: ['OWNER', 'GM', 'FINANCE', 'MANAGER'] },
      { href: '/deposits', label: 'Setoran', icon: Landmark, roles: ['OWNER', 'GM', 'FINANCE'] },
      { href: '/cashier-variance', label: 'Minus Kasir', icon: Scale, roles: ['OWNER', 'GM', 'FINANCE'] },
    ],
  },
  {
    id: 'master-data',
    label: 'Master Data',
    icon: Database,
    collapsible: true,
    items: [
      { href: '/master-data/products', label: 'Produk', icon: Box },
      { href: '/master-data/products/barcode-print', label: 'Cetak Barcode', icon: Barcode },
      { href: '/master-data/prices', label: 'Manajemen Harga', icon: DollarSign },
      { href: '/promos', label: 'Promo', icon: BadgePercent, roles: ['OWNER', 'GM'] },
      { href: '/master-data/cost-review', label: 'Tinjauan Modal & Margin', icon: TrendingDown, roles: ['OWNER', 'GM'] },
      { href: '/master-data/brands', label: 'Brand', icon: Tag },
      { href: '/master-data/categories', label: 'Kategori', icon: FolderOpen },
      { href: '/master-data/uom', label: 'Satuan Ukur', icon: Ruler },
      { href: '/master-data/uom-check', label: 'Pemeriksaan Satuan', icon: Ruler, roles: ['OWNER', 'GM', 'MANAGER'] },
      { href: '/master-data/customers', label: 'Customer', icon: Users },
      { href: '/master-data/pets', label: 'Data Kucing', icon: Cat, roles: ['OWNER', 'GM', 'MANAGER'] },
      { href: '/master-data/suppliers', label: 'Supplier', icon: Store },
      { href: '/master-data/payment-methods', label: 'Metode Pembayaran', icon: CreditCard },
    ],
  },
  {
    id: 'pengaturan',
    label: 'Pengaturan',
    icon: Settings,
    collapsible: true,
    items: [
      { href: '/settings/users', label: 'Pengguna', icon: UserCog },
      { href: '/settings/roles', label: 'Role & Permission', icon: KeyRound, roles: ['OWNER'] },
      { href: '/settings/branches', label: 'Cabang', icon: Store },
      { href: '/settings/money-places', label: 'Tempat Uang', icon: Wallet, roles: ['OWNER', 'GM', 'FINANCE'] },
      { href: '/settings/groomers', label: 'Groomer', icon: Scissors, roles: ['OWNER', 'GM'] },
      { href: '/settings/owner-assignments', label: 'Penugasan Owner', icon: UserCog, roles: ['OWNER'] },
      { href: '/settings/security', label: 'Keamanan', icon: ShieldCheck, roles: ['OWNER'] },
      { href: '/settings/pin', label: 'PIN Staf', icon: Lock, roles: ['OWNER'] },
      { href: '/settings/whatsapp', label: 'WhatsApp', icon: MessageCircle, roles: ['OWNER'] },
      { href: '/change-pin', label: 'Ganti PIN Saya', icon: Fingerprint },
    ],
  },
  {
    id: 'lainnya',
    label: 'Lainnya',
    collapsible: false,
    items: [
      { href: '/audit-log', label: 'Audit Log', icon: ClipboardList },
      { href: '/changelog', label: 'Changelog', icon: FileText },
      { href: '/panduan?dari=bo', label: 'Panduan', icon: BookOpen },
    ],
  },
]

const STORAGE_KEY = 'sidebar-collapsed-groups'

function getInitialCollapsedState(pathname: string): Record<string, boolean> {
  let stored: Record<string, boolean> = {}
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) stored = JSON.parse(raw) as Record<string, boolean>
    } catch {
      // abaikan error parsing
    }
  }

  const result: Record<string, boolean> = {}
  for (const group of NAV_GROUPS) {
    if (!group.collapsible) continue

    const hasActiveItem = group.items.some(
      (item) => pathname === item.href || pathname.startsWith(item.href + '/')
    )

    if (hasActiveItem) {
      result[group.id] = false
    } else if (group.id in stored) {
      result[group.id] = stored[group.id]
    } else {
      result[group.id] = true
    }
  }
  return result
}

export default function Sidebar({ role, userName, branchName }: SidebarProps) {
  const pathname = usePathname()
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [mobileOpen, setMobileOpen] = useState(false)
  const [badges, setBadges] = useState<Record<string, number>>({})
  const [search, setSearch] = useState('')
  const searchInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setCollapsed(getInitialCollapsedState(pathname))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Badge jumlah item pending per menu — refresh saat mount, pindah halaman, & berkala
  useEffect(() => {
    let active = true
    const load = async () => {
      const data = await loadNavBadges('/api/bo/nav-badges')
      if (active && data) setBadges(data)
    }
    load()
    const interval = setInterval(load, 60000)
    return () => {
      active = false
      clearInterval(interval)
    }
  }, [pathname])

  // Tutup drawer otomatis saat pindah halaman
  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  // Kunci scroll body saat drawer terbuka
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [mobileOpen])

  // "/" fokus ke pencarian menu — kecuali sedang mengetik di field lain
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== '/') return
      const target = e.target as HTMLElement
      const tag = target.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable) return
      e.preventDefault()
      searchInputRef.current?.focus()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  function toggleGroup(groupId: string) {
    setCollapsed((prev) => {
      const next = { ...prev, [groupId]: !prev[groupId] }
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      } catch {
        // abaikan error storage
      }
      return next
    })
  }

  function isActive(href: string): boolean {
    return pathname === href || pathname.startsWith(href + '/')
  }

  const query = search.trim().toLowerCase()
  const hasSearchResults =
    !query ||
    'dashboard'.includes(query) ||
    NAV_GROUPS.some((group) =>
      group.items.some(
        (item) => (!item.roles || item.roles.includes(role)) && item.label.toLowerCase().includes(query)
      )
    )

  function renderBadge(count: number, className = '') {
    if (!count || count <= 0) return null
    return (
      <span
        className={[
          'min-w-[18px] h-[18px] px-1 inline-flex items-center justify-center rounded-full bg-primary text-primary-foreground text-[10px] font-bold tabular-nums',
          className,
        ].join(' ')}
      >
        {count > 99 ? '99+' : count}
      </span>
    )
  }

  const navContent = (
    <div className="flex h-full flex-col">
      <div className="px-6 py-5 border-b border-border/50">
        <h2 className="text-base font-bold text-foreground">Hammielion</h2>
        <p className="text-xs text-muted-foreground mt-0.5">Backoffice</p>
      </div>

      <div className="px-3 pt-3">
        <div className="relative">
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            ref={searchInputRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari menu..."
            aria-label="Cari menu"
            className="w-full rounded-md border border-border bg-background pl-8 pr-7 py-1.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Bersihkan pencarian"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <X size={13} />
            </button>
          ) : (
            <kbd className="absolute right-2 top-1/2 -translate-y-1/2 hidden sm:inline text-[10px] font-mono text-muted-foreground/60 pointer-events-none">
              /
            </kbd>
          )}
        </div>
      </div>

      <nav className="p-3 flex-1 overflow-y-auto space-y-0.5">
        {(!query || 'dashboard'.includes(query)) && (
          <Link
            href={['OWNER', 'GM'].includes(role) ? '/dashboard' : '/staff'}
            className={[
              'flex items-center gap-2 px-3 py-2 rounded-md text-sm transition-colors mb-1',
              isActive(['OWNER', 'GM'].includes(role) ? '/dashboard' : '/staff')
                ? 'bg-primary/10 text-primary font-semibold'
                : 'font-medium text-muted-foreground hover:bg-accent hover:text-foreground',
            ].join(' ')}
          >
            <LayoutDashboard size={15} />
            Dashboard
          </Link>
        )}

        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter(
            (item) =>
              (!item.roles || item.roles.includes(role)) &&
              (!query || item.label.toLowerCase().includes(query))
          )
          if (visibleItems.length === 0) return null

          const isCollapsed = query ? false : group.collapsible ? (collapsed[group.id] ?? true) : false
          const groupTotal = visibleItems.reduce(
            (sum, item) => sum + (badges[item.href] ?? 0),
            0
          )
          // Grup tertutup tetap memberi tahu ada menu baru di dalamnya.
          const groupNewItem = visibleItems.find((item) => isNewFeature(item.href))

          return (
            <div key={group.id} className="mb-1">
              {group.collapsible && !query ? (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className="w-full flex items-center justify-between px-3 py-1.5 rounded-md text-xs font-semibold uppercase tracking-wider text-muted-foreground/70 hover:bg-accent hover:text-foreground transition-colors"
                >
                  <div className="flex items-center gap-1.5">
                    {group.icon && <group.icon size={13} />}
                    <span>{group.label}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {isCollapsed && groupNewItem && <NewBadge feature={groupNewItem.href} />}
                    {isCollapsed && renderBadge(groupTotal)}
                    <span
                      className="transition-transform duration-200"
                      style={{ transform: isCollapsed ? 'rotate(0deg)' : 'rotate(180deg)' }}
                    >
                      <ChevronDown size={13} />
                    </span>
                  </div>
                </button>
              ) : (
                <p className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground/60">
                  {group.label}
                </p>
              )}

              <div
                className="overflow-hidden transition-all duration-200"
                style={{ maxHeight: isCollapsed ? '0px' : '500px', opacity: isCollapsed ? 0 : 1 }}
              >
                <div className="space-y-0.5 pt-0.5 pl-2">
                  {visibleItems.map((item) => {
                    const active = isActive(item.href)
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={[
                          'flex items-center gap-2 px-3 py-2 rounded-md text-sm transition-colors',
                          active
                            ? 'bg-primary/10 text-primary font-semibold'
                            : 'font-medium text-muted-foreground hover:bg-accent hover:text-foreground',
                        ].join(' ')}
                      >
                        <item.icon size={15} />
                        <span className="flex-1">{item.label}</span>
                        <NewBadge feature={item.href} />
                        {renderBadge(badges[item.href] ?? 0)}
                      </Link>
                    )
                  })}
                </div>
              </div>
            </div>
          )
        })}

        {!hasSearchResults && (
          <p className="px-3 py-4 text-sm text-muted-foreground text-center">
            Tidak ada menu yang cocok dengan &ldquo;{search.trim()}&rdquo;
          </p>
        )}
      </nav>

      <div className="px-4 py-3 border-t border-border/50 space-y-2.5">
        <ThemeToggle />
        <div>
          <p className="text-xs font-medium text-foreground truncate">{userName}</p>
          <p className="text-xs text-muted-foreground truncate">{branchName}</p>
        </div>
      </div>
    </div>
  )

  return (
    <>
      {/* Tombol hamburger — hanya mobile */}
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        aria-label="Buka menu"
        aria-expanded={mobileOpen}
        className="fixed left-3 top-2.5 z-30 inline-flex h-9 w-9 items-center justify-center rounded-md text-foreground hover:bg-accent md:hidden"
      >
        <Menu size={20} />
      </button>

      {/* Sidebar statis — desktop */}
      <aside className="hidden md:flex w-60 bg-card shadow-sm flex-shrink-0 flex-col border-r border-border">
        {navContent}
      </aside>

      {/* Backdrop drawer — mobile */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
          aria-hidden="true"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Drawer geser — mobile */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 max-w-[80vw] bg-card border-r border-border shadow-xl flex flex-col transition-transform duration-200 md:hidden ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-hidden={!mobileOpen}
      >
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Tutup menu"
          className="absolute right-2 top-2 z-10 inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <X size={18} />
        </button>
        {navContent}
      </aside>
    </>
  )
}
