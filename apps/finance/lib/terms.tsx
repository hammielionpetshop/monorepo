/**
 * Nama menu web Finance sesuai Kamus Istilah (docs/glosarium-bisnis.md, bagian Finance; disetujui owner 2026-12-04):
 * bahasa sehari-hari di depan, istilah resmi kecil di belakang. Nama menu Back Office/HRIS yang dirujuk tidak diubah.
 */
export type MenuItem = { href: string; label: string; formal: string };

export const MENU = {
  summary: { href: '/', label: 'Ringkasan', formal: 'Ikhtisar' },
  balances: { href: '/balances', label: 'Dana Perusahaan', formal: 'Kas & Bank' },
  cashFlow: { href: '/cash-flow', label: 'Uang Masuk & Keluar', formal: 'Arus Kas' },
  profitLoss: { href: '/profit-loss', label: 'Untung / Rugi', formal: 'Laba Rugi' },
  depositsVsProfit: { href: '/deposits-vs-profit', label: 'Kenapa Setoran Beda dengan Untung', formal: 'Rekonsiliasi Setoran–Laba' },
  interBranchDebts: { href: '/inter-branch-debts', label: 'Utang Antar Toko', formal: 'Utang Piutang Internal' },
  pendingFunds: { href: '/pending-funds', label: 'QRIS & Transfer Belum Masuk', formal: 'Dana Non-Tunai Tertunda' },
  cashCounts: { href: '/cash-counts', label: 'Cek Uang Fisik', formal: 'Hitung Kas' },
  monthClose: { href: '/month-close', label: 'Kunci Bulan', formal: 'Tutup Buku' },
} as const satisfies Record<string, MenuItem>;

/** Urutan menu di kepala halaman. */
export const MENU_ORDER: MenuItem[] = [
  MENU.summary, MENU.balances, MENU.cashFlow, MENU.profitLoss, MENU.depositsVsProfit,
  MENU.interBranchDebts, MENU.pendingFunds, MENU.cashCounts, MENU.monthClose,
];

/** Judul halaman: nama sehari-hari + istilah resmi kecil. */
export function PageTitle({ item, suffix }: { item: MenuItem; suffix?: React.ReactNode }) {
  return (
    <h1 className="text-xl font-semibold">
      {item.label}
      {suffix}
      <span className="ml-2 text-sm font-normal text-muted-foreground">({item.formal})</span>
    </h1>
  );
}
