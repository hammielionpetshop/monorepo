import {
  checkNewPromo, conditionUnits, promoUnitPrice, rewardUnits, CREATABLE_PROMO_KINDS, PROMO_KIND_LABEL, PROMO_QUOTA_KIND_LABEL,
  type PromoKind, type PromoQuotaKind, type PromoRule, type PromoRewardType,
} from './promo-engine'

export { PROMO_QUOTA_KIND_LABEL }
export type { PromoQuotaKind }

// Isian layar Promo Back Office → bentuk kiriman `POST /api/bo/promos`, dan kalimat ringkas untuk
// daftar promo. Murni, tanpa database; aturan promo tetap di mesin promo (promo-engine.ts) — berkas
// ini hanya menerjemahkan isian form ke bentuk aturannya.
//
// Sejak S3 (promo slot, 2026-12-02) semua bentuk promo diisi dengan cara yang sama: KARTU SLOT.
// Satu slot = satu atau banyak barang (mis. 4 rasa Pouch, dihitung bersama) + jumlah + peran /
// cara potong. Bentuk promo hanya menentukan peran apa yang boleh dan berapa slot.

export const PROMO_FORM_SHAPES = ['POTONGAN', 'MULAI_N', 'BELI_A_POTONG_B', 'BELI_GRATIS', 'PAKET', 'FLASH_SALE'] as const
export type PromoFormShape = (typeof PROMO_FORM_SHAPES)[number]

/** Bentuk yang baru di S3 — untuk tanda "Baru" di form. */
export const PROMO_FORM_SHAPES_BARU: readonly PromoFormShape[] = ['PAKET']

/** Bentuk satu slot: satu (kelompok) barang yang semua pcs-nya dipotong. */
export function isSingleSlotShape(shape: PromoFormShape): boolean {
  return shape === 'POTONGAN' || shape === 'MULAI_N' || shape === 'FLASH_SALE'
}

/** Bentuk yang hadiahnya barang GRATIS (bukan potongan harga). */
export function isGiftShape(shape: PromoFormShape): boolean {
  return shape === 'BELI_GRATIS'
}

export const PROMO_FORM_SHAPE_LABEL: Record<PromoFormShape, string> = {
  POTONGAN: 'Potongan harga',
  MULAI_N: 'Harga khusus mulai sekian pcs',
  BELI_A_POTONG_B: 'Beli barang A, barang B lebih murah',
  BELI_GRATIS: 'Beli X gratis Y',
  PAKET: 'Paket Harga Spesial (bundling)',
  FLASH_SALE: 'Flash sale (jam tertentu)',
}

export const PROMO_FORM_SHAPE_HINT: Record<PromoFormShape, string> = {
  POTONGAN: 'Semua pcs barang ini lebih murah selama masa promo. Boleh banyak rasa sekaligus dalam satu slot.',
  MULAI_N: 'Begitu pelanggan membeli sekian pcs atau lebih (rasa boleh dicampur), semua pcs lebih murah.',
  BELI_A_POTONG_B: 'Bila slot syarat terpenuhi di keranjang, barang di slot potong lebih murah sekian pcs.',
  BELI_GRATIS: 'Bila slot syarat cukup di keranjang, barang hadiah ditambahkan otomatis sebagai baris GRATIS (Rp 0).',
  PAKET: 'Semua slot harus ada di keranjang (mis. 1 Dry rasa apa saja + 1 Pouch rasa apa saja) → tiap slot dihargai sesuai cara potongnya.',
  FLASH_SALE: 'Seperti potongan harga, biasanya untuk waktu singkat atau jam tertentu tiap hari.',
}

/** Peran satu slot: syarat saja (harga normal), potongan harga, atau barang gratis. */
export const PROMO_SLOT_ROLES = ['SYARAT', 'HARGA_JADI', 'POTONG_PER_PCS', 'GRATIS'] as const
export type PromoSlotRole = (typeof PROMO_SLOT_ROLES)[number]

export const PROMO_SLOT_ROLE_LABEL: Record<PromoSlotRole, string> = {
  SYARAT: 'Syarat saja (harga normal)',
  HARGA_JADI: 'Harga jadi per pcs (Rp)',
  POTONG_PER_PCS: 'Potong per pcs (Rp)',
  GRATIS: 'Gratis',
}

/** Label lama cara potong (dipakai beberapa layar lain). */
export const PROMO_CUT_LABEL: Record<Exclude<PromoRewardType, 'GRATIS'>, string> = {
  POTONG_PER_PCS: PROMO_SLOT_ROLE_LABEL.POTONG_PER_PCS,
  HARGA_JADI: PROMO_SLOT_ROLE_LABEL.HARGA_JADI,
}

/** Peran slot yang boleh dipilih untuk satu bentuk promo. */
export function slotRolesFor(shape: PromoFormShape): readonly PromoSlotRole[] {
  if (isSingleSlotShape(shape)) return ['HARGA_JADI', 'POTONG_PER_PCS']
  if (shape === 'BELI_GRATIS') return ['SYARAT', 'GRATIS']
  return ['SYARAT', 'HARGA_JADI', 'POTONG_PER_PCS']
}

export const isCutRole = (role: PromoSlotRole): role is 'HARGA_JADI' | 'POTONG_PER_PCS' =>
  role === 'HARGA_JADI' || role === 'POTONG_PER_PCS'

export interface PromoFormItem {
  productId: number
  uomId: number
}

export interface PromoFormSlot {
  role: PromoSlotRole
  /** Barang anggota slot (satu satuan); ≥ 2 anggota = "rasa apa saja", dihitung bersama. */
  members: PromoFormItem[]
  /** Jumlah pcs slot ini untuk satu kali pakai promo (bentuk "mulai N": jumlah minimal). */
  qty: string
  /** Nilai rupiah untuk Harga jadi / Potong per pcs. */
  value: string
}

export interface PromoFormState {
  shape: PromoFormShape
  name: string
  note: string
  branchIds: number[]
  /** Tanggal & jam WIB: `YYYY-MM-DD` dan `HH:MM`. */
  startDate: string
  startTime: string
  endDate: string
  endTime: string
  useDailyHours: boolean
  dailyFrom: string
  dailyTo: string
  slots: PromoFormSlot[]
  isMultiple: boolean
  maxPerNote: string
  /** Kuota total per cabang: '' = tanpa kuota, PCS = jatah pcs hadiah, NOTA = jatah nota. */
  quotaKind: '' | PromoQuotaKind
  /** Jatah per cabang bila berkuota (pcs atau nota, sesuai quotaKind). */
  quotaPerBranch: string
  /** Promo hanya ditawarkan selama stok barang hadiah di cabang itu masih ada. */
  requireStock: boolean
}

/** Bentuk kiriman ke `POST /api/bo/promos` (sama dengan `newPromoSchema`). */
export interface PromoPayload {
  name: string
  kind: PromoKind
  note: string | null
  branchIds: number[]
  startsAt: string
  endsAt: string
  dailyStartMinute: number | null
  dailyEndMinute: number | null
  isMultiple: boolean
  maxPerNote: number | null
  quotaKind: PromoQuotaKind | null
  quotaPerBranch: number | null
  requireStock: boolean
  conditions: { productId: number; uomId: number; minQty: number; groupNo?: number | null }[]
  rewards: { productId: number; uomId: number; type: PromoRewardType; value: number; qty: number | null; groupNo?: number | null }[]
  acceptLoss?: boolean
}

export function emptySlot(role: PromoSlotRole, qty = '1'): PromoFormSlot {
  return { role, members: [], qty, value: '' }
}

/** Slot bawaan saat bentuk promo dipilih dari kosong. */
export function defaultSlotsFor(shape: PromoFormShape): PromoFormSlot[] {
  if (isSingleSlotShape(shape)) return [emptySlot('POTONG_PER_PCS', shape === 'MULAI_N' ? '' : '1')]
  if (shape === 'BELI_GRATIS') return [emptySlot('SYARAT'), emptySlot('GRATIS')]
  if (shape === 'PAKET') return [emptySlot('HARGA_JADI'), emptySlot('HARGA_JADI')]
  return [emptySlot('SYARAT'), emptySlot('POTONG_PER_PCS')]
}

/**
 * Ganti bentuk promo tanpa membuang barang yang sudah dipilih: slot yang ada dibawa, perannya
 * disesuaikan dengan bentuk baru. Bentuk satu slot hanya membawa slot pertama yang berpotongan.
 */
export function changeShape(form: PromoFormState, shape: PromoFormShape): PromoFormState {
  const filled = form.slots.filter((s) => s.members.length > 0)
  if (filled.length === 0) return { ...form, shape, slots: defaultSlotsFor(shape) }
  const roles = slotRolesFor(shape)
  const fit = (slot: PromoFormSlot): PromoFormSlot => {
    if (roles.includes(slot.role)) return slot
    if (shape === 'BELI_GRATIS') return { ...slot, role: 'GRATIS', members: slot.members.slice(0, 1) }
    return { ...slot, role: isSingleSlotShape(shape) || slot.role === 'GRATIS' ? 'POTONG_PER_PCS' : 'SYARAT' }
  }
  if (isSingleSlotShape(shape)) {
    const first = filled.find((s) => s.role !== 'SYARAT') ?? filled[0]!
    return { ...form, shape, slots: [{ ...fit(first), qty: shape === 'MULAI_N' ? first.qty : '1' }] }
  }
  return { ...form, shape, slots: filled.map(fit) }
}

export function emptyPromoForm(today: string, branchIds: number[]): PromoFormState {
  return {
    shape: 'POTONGAN',
    name: '',
    note: '',
    branchIds,
    startDate: today,
    startTime: '00:00',
    endDate: today,
    endTime: '23:59',
    useDailyHours: false,
    dailyFrom: '',
    dailyTo: '',
    slots: defaultSlotsFor('POTONGAN'),
    isMultiple: true,
    maxPerNote: '',
    quotaKind: '',
    quotaPerBranch: '',
    requireStock: false,
  }
}

/**
 * Daftar mana yang diisi slot ini di aturan promo: C = barang syarat, R = barang hadiah/dipotong.
 * Paket: slot potong juga wajib ada (C+R). Bentuk satu slot: barangnya syarat sekaligus dipotong.
 */
export function slotLists(shape: PromoFormShape, role: PromoSlotRole): { condition: boolean; reward: boolean } {
  if (isSingleSlotShape(shape)) return { condition: true, reward: true }
  if (role === 'SYARAT') return { condition: true, reward: false }
  return { condition: shape === 'PAKET', reward: true }
}

/** Barang yang sudah dipakai slot lain di daftar yang sama — tidak boleh masuk dua kali. */
export function usedProductIdsFor(form: Pick<PromoFormState, 'shape' | 'slots'>, index: number): Set<number> {
  const mine = slotLists(form.shape, form.slots[index]!.role)
  const used = new Set<number>()
  form.slots.forEach((slot, i) => {
    if (i === index) return
    const other = slotLists(form.shape, slot.role)
    if ((mine.condition && other.condition) || (mine.reward && other.reward)) for (const m of slot.members) used.add(m.productId)
  })
  return used
}

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** "HH:MM" → menit sejak 00.00; selain itu null. */
export function timeToMinute(time: string): number | null {
  const m = TIME_RE.exec(time.trim())
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

export function minuteToTime(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}.${String(minute % 60).padStart(2, '0')}`
}

/** Angka bulat dari isian (titik ribuan dan huruf diabaikan); kosong → null. */
export function parseWholeNumber(text: string): number | null {
  const digits = text.replace(/\D/g, '')
  return digits ? Number(digits) : null
}

/** Tanggal + jam WIB → waktu ISO berzona +07:00 (bentuk yang diterima server). */
export function wibDateTime(date: string, time: string): string | null {
  if (!DATE_RE.test(date) || timeToMinute(time) === null) return null
  const iso = `${date}T${time.trim()}:00+07:00`
  return Number.isNaN(new Date(iso).getTime()) ? null : iso
}

const slotTitle = (index: number) => `Slot ${index + 1}`

/**
 * Isian form → kiriman ke server, atau pesan untuk pembuat promo. Pemeriksaan akhir tetap
 * `checkNewPromo` milik mesin promo (server memeriksa ulang dengan aturan yang sama).
 */
export function buildPromoPayload(form: PromoFormState): { payload: PromoPayload } | { error: string } {
  const startsAt = wibDateTime(form.startDate, form.startTime)
  const endsAt = wibDateTime(form.endDate, form.endTime)
  if (!startsAt || !endsAt) return { error: 'Masa berlaku promo wajib diisi (tanggal dan jam)' }

  let dailyStartMinute: number | null = null
  let dailyEndMinute: number | null = null
  if (form.useDailyHours) {
    dailyStartMinute = timeToMinute(form.dailyFrom)
    dailyEndMinute = timeToMinute(form.dailyTo)
    if (dailyStartMinute === null || dailyEndMinute === null) return { error: 'Jam promo tiap hari wajib diisi (jam mulai dan jam selesai)' }
  }

  let quotaKind: PromoQuotaKind | null = null
  let quotaPerBranch: number | null = null
  if (form.quotaKind) {
    quotaKind = form.quotaKind
    quotaPerBranch = parseWholeNumber(form.quotaPerBranch)
    if (!quotaPerBranch) return { error: 'Isi jatah kuota per cabang (angka lebih dari 0), atau pilih tanpa kuota' }
  }

  const single = isSingleSlotShape(form.shape)
  const roles = slotRolesFor(form.shape)
  if (single && form.slots.length !== 1) return { error: 'Bentuk promo ini berisi tepat satu slot' }
  if (form.slots.length === 0) return { error: 'Tambahkan sekurangnya satu slot' }

  const conditions: PromoPayload['conditions'] = []
  const rewards: PromoPayload['rewards'] = []
  let groupCounter = 0
  for (const [index, slot] of form.slots.entries()) {
    const title = single ? 'Barang promo' : slotTitle(index)
    if (!roles.includes(slot.role)) return { error: `${title}: peran "${PROMO_SLOT_ROLE_LABEL[slot.role]}" tidak bisa dipakai di bentuk promo ini` }
    if (slot.members.length === 0) return { error: single ? 'Pilih barang promonya' : `${title}: pilih sekurangnya satu barang` }
    if (slot.role === 'GRATIS' && slot.members.length > 1) {
      return { error: `${title}: barang gratis dipilih satu per satu — buat satu slot Gratis untuk tiap barang` }
    }
    let qty: number
    if (single && form.shape !== 'MULAI_N') {
      qty = 1
    } else {
      const parsed = parseWholeNumber(slot.qty)
      if (!parsed) {
        return { error: form.shape === 'MULAI_N' ? 'Isi mulai berapa pcs harga khusus berlaku' : `${title}: isi jumlah pcs untuk satu kali pakai promo` }
      }
      qty = parsed
    }
    if (form.shape === 'MULAI_N' && qty < 2) return { error: 'Harga khusus mulai sekian pcs: isi 2 pcs atau lebih (1 pcs = potongan harga biasa)' }
    let value = 0
    if (isCutRole(slot.role)) {
      const parsed = parseWholeNumber(slot.value)
      if (!parsed) return { error: `${title}: isi besar potongan / harga promo dalam rupiah` }
      value = parsed
    }
    const groupNo = slot.members.length > 1 ? ++groupCounter : null
    const lists = slotLists(form.shape, slot.role)
    for (const m of slot.members) {
      if (lists.condition) conditions.push(groupNo == null ? { ...m, minQty: qty } : { ...m, minQty: qty, groupNo })
    }
    for (const m of slot.members) {
      if (!lists.reward) continue
      const type: PromoRewardType = slot.role === 'GRATIS' ? 'GRATIS' : (slot.role as 'HARGA_JADI' | 'POTONG_PER_PCS')
      const rewardQty = single ? null : qty
      rewards.push(groupNo == null ? { ...m, type, value, qty: rewardQty } : { ...m, type, value, qty: rewardQty, groupNo })
    }
  }

  if (!single) {
    if (!form.slots.some((s) => s.role === 'SYARAT') && form.shape !== 'PAKET') return { error: 'Tambahkan sekurangnya satu slot syarat' }
    if (!form.slots.some((s) => s.role !== 'SYARAT')) {
      return { error: isGiftShape(form.shape) ? 'Tambahkan sekurangnya satu slot barang gratis' : 'Sekurangnya satu slot harus dipotong (Harga jadi / Potong Rp)' }
    }
    if (form.shape === 'PAKET' && form.slots.length < 2) return { error: 'Paket berisi sekurangnya 2 slot' }
  }

  let isMultiple = form.isMultiple
  let maxPerNote: number | null = null
  if (single) {
    // Semua pcs barang itu dipotong begitu syaratnya terpenuhi; kelipatan tidak berpengaruh.
    isMultiple = false
  } else if (form.maxPerNote.trim() && isMultiple) {
    maxPerNote = parseWholeNumber(form.maxPerNote)
    if (!maxPerNote) return { error: 'Maksimal per nota harus angka lebih dari 0, atau kosongkan' }
  }

  const kind: PromoKind =
    form.shape === 'FLASH_SALE' ? 'FLASH_SALE'
      : form.shape === 'BELI_GRATIS' ? 'BELI_GRATIS'
        : form.shape === 'PAKET' ? 'BUNDLING'
          : 'POTONGAN'

  const payload: PromoPayload = {
    name: form.name.trim(),
    kind,
    note: form.note.trim() || null,
    branchIds: [...new Set(form.branchIds)],
    startsAt,
    endsAt,
    dailyStartMinute,
    dailyEndMinute,
    isMultiple,
    maxPerNote,
    quotaKind,
    quotaPerBranch,
    requireStock: form.requireStock,
    conditions,
    rewards,
  }
  const problem = checkNewPromo({ ...payload, isActive: true })
  return problem ? { error: problem } : { payload }
}

// ── Pratinjau harga sebelum simpan ─────────────────────────────────────────────────────────

export interface SlotPreviewRow {
  item: PromoFormItem
  name: string
  /** Harga Retail normal per pcs; null = belum ada harga Retail di cabang itu. */
  price: number | null
  /** Harga per pcs saat masuk promo (sama dengan `price` bila tidak dipotong). */
  promoPrice: number | null
  /** Slot berpotongan tetapi harga normal rasa ini sudah di bawah harga promo → tidak dipotong. */
  notCut: boolean
}

export interface SlotPreview {
  title: string
  role: PromoSlotRole
  qty: number | null
  rows: SlotPreviewRow[]
}

export interface PromoFormPreview {
  slots: SlotPreview[]
  /** Contoh harga satu paket (termurah–termahal) untuk bentuk Paket; null bila belum bisa dihitung. */
  packagePrice: { min: number; max: number; normalMin: number; normalMax: number } | null
}

/**
 * Tabel harga akhir per barang (rasa) tiap slot + contoh harga paket. Dipakai pratinjau wajib
 * sebelum promo disimpan, supaya kesalahan harga terlihat sebelum promo berjalan.
 */
export function previewPromoForm(
  form: Pick<PromoFormState, 'shape' | 'slots'>,
  lookup: (item: PromoFormItem) => { name: string; price: number | null },
): PromoFormPreview {
  const single = isSingleSlotShape(form.shape)
  const slots: SlotPreview[] = form.slots.map((slot, index) => {
    const value = parseWholeNumber(slot.value) ?? 0
    const rows = slot.members.map((item): SlotPreviewRow => {
      const { name, price } = lookup(item)
      if (price == null) return { item, name, price: null, promoPrice: null, notCut: false }
      if (slot.role === 'SYARAT') return { item, name, price, promoPrice: price, notCut: false }
      if (slot.role === 'GRATIS') return { item, name, price, promoPrice: 0, notCut: false }
      const promoPrice = value > 0 ? promoUnitPrice({ type: slot.role, value }, price) : price
      return { item, name, price, promoPrice, notCut: value > 0 && promoPrice >= price }
    })
    const qty = single && form.shape !== 'MULAI_N' ? null : parseWholeNumber(slot.qty)
    return { title: single ? 'Barang promo' : slotTitle(index), role: slot.role, qty, rows }
  })

  let packagePrice: PromoFormPreview['packagePrice'] = null
  if (form.shape === 'PAKET' && slots.length > 0) {
    let min = 0, max = 0, normalMin = 0, normalMax = 0
    let complete = true
    for (const slot of slots) {
      const priced = slot.rows.filter((r) => r.price != null && r.promoPrice != null)
      if (priced.length === 0 || slot.qty == null) { complete = false; break }
      const promo = priced.map((r) => r.promoPrice!)
      const normal = priced.map((r) => r.price!)
      min += Math.min(...promo) * slot.qty
      max += Math.max(...promo) * slot.qty
      normalMin += Math.min(...normal) * slot.qty
      normalMax += Math.max(...normal) * slot.qty
    }
    if (complete) packagePrice = { min, max, normalMin, normalMax }
  }
  return { slots, packagePrice }
}

// ── Kalimat ringkas untuk daftar promo ─────────────────────────────────────────────────────

type NamedItem = { productName: string; uomCode: string }
type DescribedRule = Pick<PromoRule, 'kind' | 'isMultiple' | 'maxPerNote' | 'quotaKind' | 'quotaPerBranch' | 'requireStock'> & {
  conditions: (PromoRule['conditions'][number] & NamedItem)[]
  rewards: (PromoRule['rewards'][number] & NamedItem)[]
}

/** Kalimat kuota per cabang & syarat stok (bila ada); kosong bila promo tanpa batas ini. */
function quotaStockLines(rule: Pick<DescribedRule, 'quotaKind' | 'quotaPerBranch' | 'requireStock'>): string[] {
  const lines: string[] = []
  if (rule.quotaKind && rule.quotaPerBranch != null) {
    const unit = rule.quotaKind === 'PCS' ? 'pcs hadiah' : 'nota'
    lines.push(`Kuota: ${rule.quotaPerBranch} ${unit} per cabang`)
  }
  if (rule.requireStock) lines.push('Hanya selama stok barang hadiah di cabang itu masih ada')
  return lines
}

const rupiah = (n: number) => `Rp ${n.toLocaleString('id-ID')}`
const itemName = (i: NamedItem) => `${i.productName} (${i.uomCode})`
/** Satu barang → "Nama (PCS)"; kelompok → "Nama A / Nama B (PCS)". */
const unitName = (unit: NamedItem[]) => unit.length === 1 ? itemName(unit[0]!) : `${unit.map((i) => i.productName).join(' / ')} (${unit[0]!.uomCode})`

/** "potong Rp 2.000 per pcs" / "harga jadi Rp 15.000 per pcs". */
export function cutText(reward: Pick<PromoRule['rewards'][number], 'type' | 'value'>): string {
  if (reward.type === 'HARGA_JADI') return `harga jadi ${rupiah(reward.value)} per pcs`
  if (reward.type === 'POTONG_PER_PCS') return `potong ${rupiah(reward.value)} per pcs`
  return 'gratis'
}

/** Harga satu pcs sebelum → sesudah promo, untuk pratinjau di form. */
export function promoPricePreview(reward: Pick<PromoRule['rewards'][number], 'type' | 'value'>, price: number): string {
  return `${rupiah(price)} → ${rupiah(promoUnitPrice(reward, price))}`
}

const unitKey = (unit: { productId: number; uomId: number }[]) => unit.map((i) => `${i.productId}:${i.uomId}`).sort().join(',')

/**
 * Slot paket: kelompok barang dipotong yang juga menjadi syarat dengan barang & jumlah yang sama.
 * Promo BUNDLING yang SEMUA kelompok dipotongnya begini = Paket Harga Spesial (S3); bundling lama
 * (barang dipotong bukan syarat) tetap dibaca dengan cara lama.
 */
function matchPackageSlots<C extends PromoRule['conditions'][number], R extends PromoRule['rewards'][number]>(
  rule: { kind: PromoKind; conditions: C[]; rewards: R[] },
): Map<string, R[]> | null {
  if (rule.kind !== 'BUNDLING') return null
  const condUnits = conditionUnits(rule.conditions) as C[][]
  const byKey = new Map(condUnits.map((u) => [unitKey(u), u]))
  const matched = new Map<string, R[]>()
  for (const unit of rewardUnits(rule.rewards) as R[][]) {
    const key = unitKey(unit)
    const cond = byKey.get(key)
    if (!cond || unit[0]!.type === 'GRATIS' || unit[0]!.qty == null || cond[0]!.minQty !== unit[0]!.qty) return null
    matched.set(key, unit)
  }
  return matched
}

/** Beberapa kalimat yang menjelaskan isi promo untuk Owner/GM. */
export function describePromo(rule: DescribedRule): string[] {
  const lines: string[] = []
  const condUnits = conditionUnits(rule.conditions) as DescribedRule['conditions'][]
  const rewUnits = rewardUnits(rule.rewards) as DescribedRule['rewards'][]
  const multiple = rule.isMultiple
    ? rule.maxPerNote != null ? `Berlaku kelipatan, paling banyak ${rule.maxPerNote}× per nota` : 'Berlaku kelipatan'
    : 'Satu kali per nota'

  const singleSlot = condUnits.length === 1 && rewUnits.length === 1
    && unitKey(condUnits[0]!) === unitKey(rewUnits[0]!) && rewUnits[0]![0]!.qty == null && rewUnits[0]![0]!.type !== 'GRATIS'
  if (singleSlot) {
    const c = condUnits[0]![0]!
    const r = rewUnits[0]!
    const from = c.minQty > 1 ? `mulai ${c.minQty} pcs${r.length > 1 ? ' (rasa boleh campur)' : ''}, ` : ''
    lines.push(`${unitName(r)}: ${from}${cutText(r[0]!)} (semua pcs)`)
    lines.push(...quotaStockLines(rule))
    return lines
  }

  const packageSlots = matchPackageSlots(rule)
  if (packageSlots) {
    for (const unit of condUnits) {
      const head = unit[0]!
      const cut = packageSlots.get(unitKey(unit))
      const what = unit.length === 1 ? `${head.minQty} pcs ${itemName(head)}` : `${head.minQty} ${head.uomCode} dari ${unit.map((c) => c.productName).join(' / ')}`
      lines.push(`Isi paket: ${what} — ${cut ? cutText(cut[0]!) : 'harga normal'}`)
    }
    lines.push(multiple)
    lines.push(...quotaStockLines(rule))
    return lines
  }

  lines.push(`Syarat: ${condUnits.map((unit) => unit[0]!.groupNo == null
    ? `${unit[0]!.minQty} pcs ${itemName(unit[0]!)}`
    : `${unit[0]!.minQty} ${unit[0]!.uomCode} campur dari ${unit.map((c) => c.productName).join(' / ')}`).join(' + ')}`)
  for (const unit of rewUnits) {
    const r = unit[0]!
    if (r.type === 'GRATIS') {
      lines.push(`Gratis: ${itemName(r)} — ${r.qty ?? 1} pcs tiap kali terpakai`)
      continue
    }
    const pcs = r.qty == null ? 'semua pcs' : `${r.qty} pcs tiap kali terpakai`
    const what = unit.length === 1 ? itemName(r) : `${r.qty ?? 'semua'} ${r.uomCode} dari ${unit.map((x) => x.productName).join(' / ')}`
    lines.push(`Dipotong: ${what} — ${cutText(r)}, ${pcs}`)
  }
  lines.push(multiple)
  lines.push(...quotaStockLines(rule))
  return lines
}

export function promoKindLabel(kind: string): string {
  return PROMO_KIND_LABEL[kind as PromoKind] ?? kind
}

const PERIOD_FORMAT = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
})

/** "13 Okt 2026 08.00 – 20 Okt 2026 22.00 WIB · tiap hari 10.00–12.00". */
export function formatPromoPeriod(rule: Pick<PromoRule, 'startsAt' | 'endsAt' | 'dailyStartMinute' | 'dailyEndMinute'>): string {
  const range = `${PERIOD_FORMAT.format(new Date(rule.startsAt))} – ${PERIOD_FORMAT.format(new Date(rule.endsAt))} WIB`
  if (rule.dailyStartMinute == null || rule.dailyEndMinute == null) return range
  return `${range} · tiap hari ${minuteToTime(rule.dailyStartMinute)}–${minuteToTime(rule.dailyEndMinute)}`
}

// ── Salin promo & ubah tanggal ─────────────────────────────────────────────────────────────

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

/** Waktu → tanggal & jam WIB untuk isian form (`YYYY-MM-DD`, `HH:MM`). */
export function wibParts(at: Date | string): { date: string; time: string } {
  const iso = new Date(new Date(at).getTime() + WIB_OFFSET_MS).toISOString()
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) }
}

/** `YYYY-MM-DD` + n hari. */
function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
}

const hhmm = (minute: number) => minuteToTime(minute).replace('.', ':')

type CopiedRule = Pick<PromoRule,
  'name' | 'kind' | 'branchIds' | 'startsAt' | 'endsAt' | 'dailyStartMinute' | 'dailyEndMinute'
  | 'isMultiple' | 'maxPerNote' | 'quotaKind' | 'quotaPerBranch' | 'requireStock' | 'conditions' | 'rewards'
> & { note: string | null }

const membersOf = (unit: { productId: number; uomId: number }[]) => unit.map((i) => ({ productId: i.productId, uomId: i.uomId }))
const rewardSlot = (unit: PromoRule['rewards']): PromoFormSlot => ({
  role: unit[0]!.type, members: membersOf(unit), qty: String(unit[0]!.qty ?? 1), value: unit[0]!.type === 'GRATIS' ? '' : String(unit[0]!.value),
})

/**
 * Isian form dari promo yang sudah ada, untuk "Salin jadi promo baru". Null = bentuknya belum bisa
 * dibuat lewat layar. Masa berlaku disalin apa adanya bila promo belum berakhir; bila sudah
 * berakhir, digeser mulai `today` dengan lama hari yang sama. Cabang yang tidak bisa dipilih
 * (`allowedBranchIds`) dibuang.
 *
 * Bundling lama (barang dipotong bukan syarat) disalin ke bentuk Paket: barang dipotongnya menjadi
 * slot potong yang WAJIB ada di keranjang (`copiedFromOldBundling` = true supaya layar memberi tahu).
 */
export function promoToForm(rule: CopiedRule, today: string, now: Date, allowedBranchIds: number[]): (PromoFormState & { copiedFromOldBundling?: boolean }) | null {
  if (!CREATABLE_PROMO_KINDS.includes(rule.kind) || rule.conditions.length === 0 || rule.rewards.length === 0) return null
  const condUnits = conditionUnits(rule.conditions)
  const rewUnits = rewardUnits(rule.rewards)
  const singleSlot = condUnits.length === 1 && rewUnits.length === 1
    && unitKey(condUnits[0]!) === unitKey(rewUnits[0]!) && rewUnits[0]![0]!.qty == null && rewUnits[0]![0]!.type !== 'GRATIS'
  if (rule.kind === 'FLASH_SALE' && !singleSlot) return null

  let shape: PromoFormShape
  if (rule.kind === 'BELI_GRATIS') shape = 'BELI_GRATIS'
  else if (rule.kind === 'BUNDLING') shape = 'PAKET'
  else if (!singleSlot) shape = 'BELI_A_POTONG_B'
  else if (rule.kind === 'FLASH_SALE') shape = 'FLASH_SALE'
  else shape = condUnits[0]![0]!.minQty > 1 ? 'MULAI_N' : 'POTONGAN'

  let start = wibParts(rule.startsAt)
  let end = wibParts(rule.endsAt)
  if (new Date(rule.endsAt).getTime() <= now.getTime()) {
    const days = Math.round((Date.parse(`${end.date}T00:00:00Z`) - Date.parse(`${start.date}T00:00:00Z`)) / DAY_MS)
    start = { date: today, time: start.time }
    end = { date: addDays(today, days), time: end.time }
  }

  const form: PromoFormState & { copiedFromOldBundling?: boolean } = emptyPromoForm(today, rule.branchIds.filter((id) => allowedBranchIds.includes(id)))
  form.shape = shape
  form.name = rule.name
  form.note = rule.note ?? ''
  form.startDate = start.date
  form.startTime = start.time
  form.endDate = end.date
  form.endTime = end.time
  if (rule.dailyStartMinute != null && rule.dailyEndMinute != null) {
    form.useDailyHours = true
    form.dailyFrom = hhmm(rule.dailyStartMinute)
    form.dailyTo = hhmm(rule.dailyEndMinute)
  }
  form.isMultiple = rule.isMultiple
  form.maxPerNote = rule.maxPerNote != null ? String(rule.maxPerNote) : ''
  form.quotaKind = rule.quotaKind ?? ''
  form.quotaPerBranch = rule.quotaPerBranch != null ? String(rule.quotaPerBranch) : ''
  form.requireStock = rule.requireStock ?? false

  if (singleSlot) {
    const unit = rewUnits[0]!
    form.slots = [{ ...rewardSlot(unit), qty: shape === 'MULAI_N' ? String(condUnits[0]![0]!.minQty) : '1' }]
    return form
  }

  const syaratSlot = (unit: PromoRule['conditions']): PromoFormSlot => ({ role: 'SYARAT', members: membersOf(unit), qty: String(unit[0]!.minQty), value: '' })
  if (shape === 'PAKET') {
    const rewardByKey = new Map(rewUnits.map((u) => [unitKey(u), u]))
    const used = new Set<string>()
    form.slots = condUnits.map((unit) => {
      const reward = rewardByKey.get(unitKey(unit))
      if (reward && reward[0]!.type !== 'GRATIS' && reward[0]!.qty === unit[0]!.minQty) {
        used.add(unitKey(unit))
        return rewardSlot(reward)
      }
      return syaratSlot(unit)
    })
    const leftovers = rewUnits.filter((u) => !used.has(unitKey(u)) && u[0]!.type !== 'GRATIS')
    form.slots.push(...leftovers.map(rewardSlot))
    if (leftovers.length > 0) form.copiedFromOldBundling = true
    return form
  }
  form.slots = [...condUnits.map(syaratSlot), ...rewUnits.map(rewardSlot)]
  return form
}

/**
 * Isian ubah tanggal → kiriman `PATCH /api/bo/promos/[id]/dates`, atau pesan. Pemeriksaan akhir
 * (promo sudah berjalan, sudah nonaktif) tetap di server.
 */
export function buildPromoDatesPayload(
  input: { startDate: string; startTime: string; endDate: string; endTime: string },
  now: Date,
): { payload: { startsAt: string; endsAt: string } } | { error: string } {
  const startsAt = wibDateTime(input.startDate, input.startTime)
  const endsAt = wibDateTime(input.endDate, input.endTime)
  if (!startsAt || !endsAt) return { error: 'Masa berlaku promo wajib diisi (tanggal dan jam)' }
  if (new Date(endsAt).getTime() <= new Date(startsAt).getTime()) return { error: 'Promo harus berakhir sesudah waktu mulainya' }
  if (new Date(endsAt).getTime() <= now.getTime()) return { error: 'Waktu berakhir harus di masa depan. Untuk menghentikan promo, pakai Nonaktifkan.' }
  return { payload: { startsAt, endsAt } }
}
