/**
 * Karcis Hotel Kucing (80mm): lembar pemilik, lembar kandang, dan karcis groomer untuk grooming saat
 * menginap. Bentuknya lembar siap cetak, jadi jalur printer dan `window.print()` memakai isi yang sama.
 */
import { formatWIB } from '@petshop/shared'
import {
  ALIGN_CENTER, ALIGN_LEFT, BOLD_OFF, BOLD_ON, CODEPAGE_CP437, FEED_AND_CUT, INIT, LF, SELECT_FONT_B, SIZE_NORMAL, SIZE_TALL,
  divider, toPrintableAscii,
} from '@/lib/escpos-common'
import { ticketField as field } from '@/lib/escpos-grooming-ticket'

export interface TicketSheet {
  key: string
  storeName: string
  title: string
  footer: string
  lines: string[]
  isReprint: boolean
}

export interface HotelTicketData {
  storeName: string
  ticketNumber: string
  ownerName: string
  ownerPhone: string | null
  petName: string
  petDescription: string
  serviceName: string
  checkedInAt: Date | string
  /** YYYY-MM-DD */
  plannedOutOn: string
  condition: string
  food: string
  grooming: string
  isReprint: boolean
}

const fmtDate = (value: Date | string) => formatWIB(value, { day: '2-digit', month: '2-digit', year: 'numeric' })

export function hotelTicketSheets(data: HotelTicketData): TicketSheet[] {
  const common = [
    ...field('No', data.ticketNumber),
    ...field('Kucing', `${data.petName} (${data.petDescription})`),
    ...field('Pemilik', data.ownerPhone ? `${data.ownerName} ${data.ownerPhone}` : data.ownerName),
    ...field('Jasa', data.serviceName),
    ...field('Masuk', fmtDate(data.checkedInAt)),
    ...field('Keluar', `${fmtDate(`${data.plannedOutOn}T12:00:00+07:00`)} (rencana)`),
  ]
  const sheet = (key: string, title: string, footer: string, lines: string[]): TicketSheet => ({
    key: `${data.ticketNumber}-${key}`, storeName: data.storeName, title, footer, isReprint: data.isReprint, lines: lines.map(toPrintableAscii),
  })
  return [
    sheet('PEMILIK', 'BUKTI TITIP KUCING', 'Tunjukkan karcis ini saat menjemput kucing', [
      ...common, ...field('Status', 'BELUM BAYAR - dibayar saat keluar, dihitung per malam'),
    ]),
    sheet('KANDANG', 'KARTU KANDANG', 'Tempel di kandang', [
      ...common, ...field('Makanan', data.food), ...field('Kondisi', data.condition), ...field('Grooming', data.grooming),
    ]),
  ]
}

export function buildTicketSheetsEscpos(sheets: TicketSheet[]): string {
  let out = INIT + SELECT_FONT_B + CODEPAGE_CP437
  for (const s of sheets) {
    out += ALIGN_CENTER + BOLD_ON + SIZE_TALL + toPrintableAscii(s.storeName) + LF + SIZE_NORMAL + toPrintableAscii(s.title) + LF + BOLD_OFF
    if (s.isReprint) out += BOLD_ON + '*** CETAK ULANG ***' + LF + BOLD_OFF
    out += ALIGN_LEFT + divider() + LF + s.lines.map((l) => l + LF).join('')
    out += divider() + LF + ALIGN_CENTER + toPrintableAscii(s.footer) + LF + ALIGN_LEFT + FEED_AND_CUT
  }
  return out
}
