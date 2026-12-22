import Big from 'big.js'
import type { CartItem } from '@/components/pos/cart-store'
import { groomingTicketLines } from '@/lib/escpos-grooming-ticket'
import { hotelTicketSheets, type TicketSheet } from '@/lib/escpos-hotel-ticket'
import type { HotelStayView } from '@/lib/services/hotel-stay-service'
import { resolveManualDiscount, type ManualDiscountEntry } from '@/lib/manual-discount'
import { formatPetAge } from '@/lib/pet-age'
import { priceForTier, type ServiceOption } from './types'

type HotelStayGrooming = Omit<HotelStayView['groomings'][number], 'recordedAt'> & { recordedAt: string }

/** Bentuk JSON dari /api/pos/hotel/stays (tanggal menjadi string). */
export type HotelStay = Omit<HotelStayView, 'checkedInAt' | 'checkedOutAt' | 'cancelledAt' | 'groomings'> & {
  checkedInAt: string
  checkedOutAt: string | null
  cancelledAt: string | null
  groomings: HotelStayGrooming[]
}

/** Satu baris nota keluar beserta kuncinya (untuk memasang diskon per baris). */
export interface HotelBillLine {
  key: string
  item: CartItem
}

function billLine(
  key: string, service: ServiceOption | undefined, label: string, petName: string, tier: string, qty: number,
  discounts: Record<string, ManualDiscountEntry>, extra: Partial<CartItem>,
): HotelBillLine {
  const priced = service ? priceForTier(service.tierPrices, tier) : null
  if (!service || !priced) throw new Error(`${label} belum punya harga di cabang ini. Hubungi Owner/GM.`)
  const entry = discounts[key]
  const resolved = entry ? resolveManualDiscount(entry, qty, priced.price) : null
  if (resolved?.error) throw new Error(`Diskon ${petName}: ${resolved.error}`)
  const discount = resolved?.amount ?? 0
  return {
    key,
    item: {
      productId: service.productId,
      productName: `${service.name} - ${petName}`,
      uomId: service.uomId,
      uomCode: service.uomCode,
      qty,
      unitPrice: priced.price,
      priceTier: priced.tier,
      discountAmount: String(discount),
      subtotal: new Big(priced.price).times(qty).minus(discount).round(0).toString(),
      ...(entry ? { manualDiscount: entry } : {}),
      tierPrices: service.tierPrices,
      ...extra,
    },
  }
}

/** Baris nota Keluar & Bayar: hotel (hari × harga hari ini) lalu grooming tiap kucing. */
export function buildHotelBill(
  stays: HotelStay[], hotelServices: ServiceOption[], groomingServices: ServiceOption[], discounts: Record<string, ManualDiscountEntry>,
): HotelBillLine[] {
  return stays.flatMap((stay) => [
    billLine(
      `S${stay.id}`, hotelServices.find((s) => s.productId === stay.productId), stay.serviceName, stay.pet.name, stay.owner.tierType,
      stay.days, discounts, { hotel: { stayId: stay.id } },
    ),
    ...stay.groomings.map((g) => billLine(
      `G${g.id}`, groomingServices.find((s) => s.productId === g.productId), g.serviceName, stay.pet.name, stay.owner.tierType,
      1, discounts, { grooming: { petId: stay.pet.id, groomerId: g.groomer.id, condition: g.condition, stayGroomingId: g.id } },
    )),
  ])
}

/** Perkiraan biaya hotel sampai hari ini; null bila jasanya belum berharga di cabang ini. */
export function hotelEstimate(stay: HotelStay, hotelServices: ServiceOption[]): number | null {
  const service = hotelServices.find((s) => s.productId === stay.productId)
  const priced = service ? priceForTier(service.tierPrices, stay.owner.tierType) : null
  return priced ? new Big(priced.price).times(stay.days).toNumber() : null
}

export function foodLabel(stay: Pick<HotelStay, 'foodSource' | 'foodNote'>): string {
  return `${stay.foodSource === 'PEMILIK' ? 'Dibawa pemilik' : 'Dari toko'}${stay.foodNote ? `: ${stay.foodNote}` : ''}`
}

export const petDescription = (pet: HotelStay['pet']) => `${pet.species}, ${pet.color}, ${formatPetAge(pet.birthDate)}`

/** Tanggal YYYY-MM-DD atau waktu ISO → "24 Des 2026" (WIB). */
export function formatDay(value: string): string {
  return new Date(value.length === 10 ? `${value}T12:00:00+07:00` : value).toLocaleDateString('id-ID', {
    timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', year: 'numeric',
  })
}

export function stayTicketSheets(stay: HotelStay, storeName: string, isReprint: boolean): TicketSheet[] {
  return hotelTicketSheets({
    storeName, isReprint, ticketNumber: stay.ticketNumber, ownerName: stay.owner.name, ownerPhone: stay.owner.phone,
    petName: stay.pet.name, petDescription: petDescription(stay.pet), serviceName: stay.serviceName,
    checkedInAt: stay.checkedInAt, plannedOutOn: stay.plannedOutOn, condition: stay.condition, food: foodLabel(stay),
    grooming: stay.groomingRequested ? stay.groomingServiceName ?? 'Ya' : 'Tidak',
  })
}

export function groomerTicketSheet(stay: HotelStay, grooming: HotelStayGrooming, storeName: string, isReprint: boolean): TicketSheet {
  return {
    key: grooming.ticketNumber, storeName, title: 'KARCIS GROOMER', footer: 'Bukti pengerjaan untuk groomer', isReprint,
    lines: groomingTicketLines({
      storeName, isReprint, ticketNumber: grooming.ticketNumber, ownerName: stay.owner.name, ownerPhone: stay.owner.phone,
      petName: stay.pet.name, petSpecies: stay.pet.species, petColor: stay.pet.color, petAge: formatPetAge(stay.pet.birthDate),
      serviceName: grooming.serviceName, groomerName: grooming.groomer.name, condition: grooming.condition,
      receivedAt: grooming.recordedAt, isPaid: false, delivery: null,
    }, 'GROOMER'),
  }
}

/** Panggilan API hotel: kembalikan isi JSON, atau lempar pesan galat dari server. */
export async function hotelRequest<T>(url: string, body: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  } catch {
    throw new Error('Terjadi kesalahan jaringan, silakan coba lagi')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Gagal menyimpan (${res.status})`)
  return data as T
}

export const stayAction = <T = HotelStay>(stayId: number, body: Record<string, unknown>) =>
  hotelRequest<T>(`/api/pos/hotel/stays/${stayId}/actions`, body)
