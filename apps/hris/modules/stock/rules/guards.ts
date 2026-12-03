// Aturan murni Penjaga Produk (spec docs/work/specs/2026-12-03-penjaga-produk-so-bulanan-design.md §5, K2–K5).
// Tanpa DB dan tanpa React; semua urutan pasti supaya hasil pembagian bisa diulang.

export type IsoDate = string;

/**
 * Barang yang dibagi; bobot = nilai laku 30 hari + nilai stok (rupiah). `moving` = ada penjualan 30 hari terakhir
 * (owner 2026-12-03: barang laku dan barang jarang laku dibagi rata masing-masing). Tanpa `moving` = jarang laku.
 */
export type WeightedProduct = { productId: number; weight: number; moving?: boolean };

/** Calon penjaga; `code` = kode karyawan (urutan tetap). */
export type Keeper = { employeeId: number; code: string };

export type Load = Keeper & { weight: number; count: number };

export type Move = { productId: number; toEmployeeId: number; fromEmployeeId: number | null };

/** Bobot terbesar dulu; seri → id barang terkecil. */
export function byWeight(a: WeightedProduct, b: WeightedProduct): number {
  return b.weight - a.weight || a.productId - b.productId;
}

export function byCode(a: Keeper, b: Keeper): number {
  return a.code.localeCompare(b.code) || a.employeeId - b.employeeId;
}

function snakeInto(out: Map<number, number>, products: readonly WeightedProduct[], people: readonly Keeper[]): void {
  const n = people.length;
  [...products].sort(byWeight).forEach((product, index) => {
    const round = Math.floor(index / n);
    const pos = index % n;
    out.set(product.productId, people[round % 2 === 0 ? pos : n - 1 - pos].employeeId);
  });
}

/**
 * Pola ular (K2) dalam dua putaran (owner 2026-12-03): putaran 1 barang laku 30 hari terakhir, putaran 2 barang jarang
 * laku. Tiap putaran: barang urut bobot terbesar, dibagi A B C D D C B A A B … Di putaran 2, sisa barang yang tidak
 * habis dibagi jatuh ke orang yang barang lakunya paling sedikit, supaya total barang tetap selisih paling banyak 1. Hasil: tiap orang mendapat bagian
 * yang sama dari barang laku DAN dari barang jarang laku.
 */
export function snakeSplit(products: readonly WeightedProduct[], keepers: readonly Keeper[]): Map<number, number> {
  const people = [...keepers].sort(byCode);
  const out = new Map<number, number>();
  if (!people.length) return out;
  snakeInto(out, products.filter((p) => p.moving), people);
  const got = new Map<number, number>();
  for (const e of out.values()) got.set(e, (got.get(e) ?? 0) + 1);
  const slow = products.filter((p) => !p.moving);
  // Sisa barang putaran terakhir jatuh ke orang paling depan (putaran maju) atau paling belakang (putaran mundur);
  // taruh orang dengan barang laku paling sedikit di posisi yang menerima sisa itu.
  const fewestFirst = [...people].sort((a, b) => (got.get(a.employeeId) ?? 0) - (got.get(b.employeeId) ?? 0) || byCode(a, b));
  const lastRoundBackward = Math.floor(slow.length / people.length) % 2 === 1;
  snakeInto(out, slow, lastRoundBackward ? fewestFirst.reverse() : fewestFirst);
  return out;
}

/** Urutan serah terima karyawan baru: barang laku dulu, lalu jarang laku; masing-masing bobot terbesar. */
export function byGroupThenWeight(a: WeightedProduct, b: WeightedProduct): number {
  return Number(!!b.moving) - Number(!!a.moving) || byWeight(a, b);
}

/** Teringan (K3): beban terkecil → jumlah barang lebih sedikit → kode karyawan. */
export function lightest(loads: readonly Load[]): Load | null {
  return [...loads].sort((a, b) => a.weight - b.weight || a.count - b.count || byCode(a, b))[0] ?? null;
}

/**
 * Barang tanpa penjaga (barang baru, atau milik orang yang keluar) diberikan satu per satu ke yang teringan,
 * barang terberat dulu; beban diperbarui tiap kali. `loads` tidak diubah.
 */
export function giveToLightest(products: readonly WeightedProduct[], loads: readonly Load[], from: Map<number, number | null> = new Map()): Move[] {
  const state = loads.map((l) => ({ ...l }));
  const moves: Move[] = [];
  if (!state.length) return moves;
  for (const product of [...products].sort(byWeight)) {
    const target = lightest(state)!;
    target.weight += product.weight;
    target.count += 1;
    moves.push({ productId: product.productId, toEmployeeId: target.employeeId, fromEmployeeId: from.get(product.productId) ?? null });
  }
  return moves;
}

/**
 * Karyawan baru (K4): tiap orang lama menyerahkan sebagian barangnya. Dari daftar barang tiap orang lama (laku dulu,
 * lalu jarang laku; masing-masing urut bobot terbesar), barang ke-i diserahkan bila `i mod N >= N − J` (N = orang lama + baru, J = orang baru) — kira-kira J/N
 * barangnya, tersebar dari yang berat sampai yang ringan. Barang terkumpul lalu dibagi pola ular ke orang baru.
 */
export function joinerHandover(held: ReadonlyMap<number, readonly WeightedProduct[]>, oldKeepers: readonly Keeper[], joiners: readonly Keeper[]): Move[] {
  if (!joiners.length) return [];
  const n = oldKeepers.length + joiners.length;
  const j = joiners.length;
  const pool: WeightedProduct[] = [];
  const from = new Map<number, number>();
  for (const keeper of [...oldKeepers].sort(byCode)) {
    [...(held.get(keeper.employeeId) ?? [])].sort(byGroupThenWeight).forEach((product, index) => {
      if (index % n >= n - j) {
        pool.push(product);
        from.set(product.productId, keeper.employeeId);
      }
    });
  }
  const split = snakeSplit(pool, joiners);
  return [...pool].sort(byGroupThenWeight).map((p) => ({ productId: p.productId, toEmployeeId: split.get(p.productId)!, fromEmployeeId: from.get(p.productId)! }));
}

/** Beban tiap penjaga dari penjagaan aktif. Orang tanpa barang tetap ikut dengan beban 0. */
export function loadsOf(keepers: readonly Keeper[], held: ReadonlyMap<number, readonly WeightedProduct[]>): Load[] {
  return keepers.map((k) => {
    const list = held.get(k.employeeId) ?? [];
    return { ...k, weight: list.reduce((sum, p) => sum + p.weight, 0), count: list.length };
  });
}

/**
 * Tanggal pembagian untuk karyawan baru (K4): berlaku periode berikutnya (tanggal 26). Masuk tepat tanggal 26 =
 * awal periode, jadi langsung hari itu.
 */
export function joinerDueOn(since: IsoDate): IsoDate {
  const [y, m, d] = since.split('-').map(Number);
  if (d === 26) return since;
  const base = d > 26 ? new Date(Date.UTC(y, m, 26)) : new Date(Date.UTC(y, m - 1, 26));
  return base.toISOString().slice(0, 10);
}

/** Persen beban seseorang dari total cabang, dibulatkan (untuk layar). */
export function loadPercent(weight: number, total: number): number {
  return total > 0 ? Math.round((weight * 100) / total) : 0;
}
