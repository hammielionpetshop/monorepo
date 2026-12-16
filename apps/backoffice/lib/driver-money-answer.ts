import { NextResponse } from 'next/server'
import { z } from 'zod'
import { DRIVER_MONEY_QUESTION_CODE } from '@/lib/services/driver-money-rules'
import { DriverMoneyQuestion } from '@/lib/services/driver-money-marks'

// Dipakai semua pintu pelunasan yang bertanya "uangnya dari konsumen atau dari driver?" (spec kunci-piutang-lewat-driver §A).

export const driverMoneyAnswerSchema = z.object({
  answer: z.enum(['CUSTOMER', 'DRIVER'], { message: 'Pilih uangnya dari siapa' }),
  keys: z.array(z.string().max(80)).max(500),
}).optional()

/** 409 khusus: bukan penolakan, layar menampilkan pertanyaan lalu menyimpan ulang dengan jawabannya. */
export function driverMoneyQuestionResponse(error: unknown): NextResponse | null {
  if (!(error instanceof DriverMoneyQuestion)) return null
  return NextResponse.json({ error: error.message, code: DRIVER_MONEY_QUESTION_CODE, hits: error.hits }, { status: 409 })
}
