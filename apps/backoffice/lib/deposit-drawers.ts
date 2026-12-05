// Multi laci Tahap 3: satu setoran = satu laci. Layar setoran (POS Setor Tunai & Backoffice Terima Setoran)
// memakai kelompok ini untuk menampilkan pilihan laci bila tunai belum disetor berasal dari lebih dari satu laci.

export interface DrawerShiftLike {
  moneyPlaceId: number
  drawerName: string | null
  cash: number
}

export interface DepositDrawerGroup {
  moneyPlaceId: number
  name: string
  shiftCount: number
  total: number
}

/** Kelompok laci urut kemunculan pertama (data datang urut shift tertua dulu). */
export function depositDrawerGroups(shifts: DrawerShiftLike[]): DepositDrawerGroup[] {
  const groups = new Map<number, DepositDrawerGroup>()
  for (const s of shifts) {
    const g = groups.get(s.moneyPlaceId)
    if (g) {
      g.shiftCount += 1
      g.total += s.cash
    } else {
      groups.set(s.moneyPlaceId, { moneyPlaceId: s.moneyPlaceId, name: s.drawerName ?? 'Laci kasir', shiftCount: 1, total: s.cash })
    }
  }
  return [...groups.values()]
}
