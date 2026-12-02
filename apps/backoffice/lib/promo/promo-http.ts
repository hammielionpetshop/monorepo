import { NextResponse } from 'next/server'
import { z } from 'zod'
import type { JWTPayload } from '@petshop/shared'
import { getAuth } from '@/lib/authz'
import { PROMO_KINDS, PROMO_QUOTA_KINDS, PROMO_REWARD_TYPES } from './promo-engine'
import { PROMO_MANAGER_ROLES, PromoLossError, PromoServiceError, listPromos } from '@/lib/services/promo-service'

// Bagian HTTP layar Promo (P2b): gerbang peran Owner/GM, bentuk kiriman, dan jawaban galat.

/** Owner & GM saja (keputusan owner 13 Okt: tanpa izin baru). */
export async function requirePromoManager(): Promise<JWTPayload | NextResponse> {
  const payload = await getAuth()
  if (!payload) return NextResponse.json({ error: 'Sesi tidak valid, silakan login kembali' }, { status: 401 })
  if (!PROMO_MANAGER_ROLES.includes(payload.role)) {
    return NextResponse.json({ error: 'Promo hanya bisa diatur Owner dan GM' }, { status: 403 })
  }
  return payload
}

/**
 * GM bercakupan satu cabang hanya boleh mengubah promo yang seluruhnya milik cabangnya.
 * Null = boleh; selain itu jawaban 403.
 */
export async function guardPromoScope(gate: JWTPayload, promoId: number): Promise<NextResponse | null> {
  if (gate.branchScope === 'ALL') return null
  const own = await listPromos({ branchId: gate.branchId })
  const promo = own.find((p) => p.id === promoId)
  if (!promo || promo.branchIds.some((b) => b !== gate.branchId)) {
    return NextResponse.json({ error: 'Promo ini bukan milik cabang Anda saja' }, { status: 403 })
  }
  return null
}

const id = z.number().int().positive()
const item = { productId: id, uomId: id }

export const newPromoSchema = z.object({
  name: z.string(),
  kind: z.enum(PROMO_KINDS),
  note: z.string().max(500, 'Catatan maksimal 500 karakter').nullish(),
  branchIds: z.array(id),
  startsAt: z.string().datetime({ offset: true, message: 'Waktu mulai tidak sah' }),
  endsAt: z.string().datetime({ offset: true, message: 'Waktu selesai tidak sah' }),
  dailyStartMinute: z.number().int().nullable(),
  dailyEndMinute: z.number().int().nullable(),
  isMultiple: z.boolean(),
  maxPerNote: z.number().int().nullable(),
  quotaKind: z.enum(PROMO_QUOTA_KINDS).nullish(),
  quotaPerBranch: z.number().int().nullish(),
  requireStock: z.boolean().optional().default(false),
  // Kelompok campur bisa berisi puluhan rasa/aroma, jadi batas barang syarat lebih longgar.
  conditions: z.array(z.object({ ...item, minQty: z.number().int(), groupNo: z.number().int().positive().nullish() })).max(100, 'Barang syarat paling banyak 100'),
  // Slot (kelompok barang yang dipotong, mis. "1 Pouch rasa apa saja") juga bisa berisi puluhan
  // rasa, jadi batasnya sama dengan barang syarat. `groupNo` WAJIB ikut di sini: zod membuang
  // kolom yang tidak dikenal, dan kelompok yang terbuang diam-diam membuat tiap rasa terpotong sendiri.
  rewards: z.array(z.object({
    ...item, type: z.enum(PROMO_REWARD_TYPES), value: z.number().int(), qty: z.number().int().nullable(),
    groupNo: z.number().int().positive().nullish(),
  })).max(100, 'Barang yang dipotong paling banyak 100'),
  acceptLoss: z.boolean().optional(),
  /** Salin jadi promo baru: promo lama ini ikut dinonaktifkan. */
  replacePromoId: id.optional(),
})

export const promoDatesSchema = z.object({
  startsAt: z.string().datetime({ offset: true, message: 'Waktu mulai tidak sah' }),
  endsAt: z.string().datetime({ offset: true, message: 'Waktu selesai tidak sah' }),
})

export function promoErrorResponse(error: unknown, context: string): NextResponse {
  if (error instanceof PromoLossError) {
    return NextResponse.json({ error: error.message, code: 'PROMO_LOSS', losses: error.losses }, { status: error.status })
  }
  if (error instanceof PromoServiceError) return NextResponse.json({ error: error.message }, { status: error.status })
  console.error(`${context} error:`, error)
  return NextResponse.json({ error: 'Terjadi kesalahan pada server' }, { status: 500 })
}
