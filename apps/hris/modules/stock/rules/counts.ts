// Aturan murni hitung SO Bulanan (spec Penjaga Produk SO-2). Tanpa DB dan tanpa React.

export type CountLine = { uomId: number; uomName: string; ratio: number; qty: number };
type Unit = { uomId: number; name: string; ratio: number };

const MAX_BASE = 10_000_000;

/** Ubah isian per satuan (mis. 2 Dus + 3 Pcs) jadi satuan dasar. Satuan harus milik barang itu; jumlah bulat ≥ 0. */
export function baseQtyOf(input: readonly { uomId: number; qty: number }[], units: readonly Unit[]):
  { ok: true; qtyBase: number; lines: CountLine[] } | { ok: false; error: string } {
  if (!units.length) return { ok: false, error: 'Satuan barang ini tidak ditemukan di kasir.' };
  if (!input.length) return { ok: false, error: 'Isi jumlah hitungan (boleh 0).' };
  const seen = new Set<number>();
  const lines: CountLine[] = [];
  let qtyBase = 0;
  for (const line of input) {
    const unit = units.find((u) => u.uomId === line.uomId);
    if (!unit) return { ok: false, error: 'Satuan tidak cocok dengan barang ini.' };
    if (seen.has(unit.uomId)) return { ok: false, error: 'Satuan yang sama diisi dua kali.' };
    seen.add(unit.uomId);
    if (!Number.isInteger(line.qty) || line.qty < 0) return { ok: false, error: 'Jumlah harus bilangan bulat 0 atau lebih.' };
    qtyBase += line.qty * unit.ratio;
    lines.push({ uomId: unit.uomId, uomName: unit.name, ratio: unit.ratio, qty: line.qty });
  }
  if (qtyBase > MAX_BASE) return { ok: false, error: 'Jumlah terlalu besar. Periksa lagi isian Anda.' };
  return { ok: true, qtyBase, lines };
}

/** Batas hitung (K8): tanggal 25 akhir periode. */
export function countDeadline(periodStart: string): string {
  const [y, m] = periodStart.split('-').map(Number);
  return new Date(Date.UTC(y, m, 25)).toISOString().slice(0, 10);
}
