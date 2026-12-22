import { describe, expect, it } from 'vitest'
import { buildTicketSheetsEscpos, hotelTicketSheets } from './escpos-hotel-ticket'

const data = {
  storeName: 'Toko Uji', ticketNumber: 'HOTEL-12', ownerName: 'Bu Rina', ownerPhone: '081234', petName: 'Mochi',
  petDescription: 'Persia, putih, 2 th', serviceName: 'HOTEL CAT', checkedInAt: '2026-12-22T18:30:00Z', plannedOutOn: '2026-12-24',
  condition: 'telinga kotor', food: 'Dibawa pemilik: whiskas', grooming: 'Tidak', isReprint: false,
}

describe('karcis hotel', () => {
  it('dua lembar: pemilik tanpa kondisi, kandang dengan makanan & kondisi; tanggal WIB', () => {
    const [pemilik, kandang] = hotelTicketSheets(data)
    const p = pemilik.lines.join('\n')
    expect(p).toContain('HOTEL-12')
    expect(p).toContain('23/12/2026') // 18:30 UTC = 23 Des WIB
    expect(p).toContain('24/12/2026 (rencana)')
    expect(p).not.toContain('telinga kotor')
    expect(kandang.lines.join('\n')).toMatch(/whiskas[\s\S]*telinga kotor/)
  })

  it('cetak ulang bertanda', () => {
    expect(buildTicketSheetsEscpos(hotelTicketSheets(data))).not.toContain('CETAK ULANG')
    expect(buildTicketSheetsEscpos(hotelTicketSheets({ ...data, isReprint: true })).split('CETAK ULANG')).toHaveLength(3)
  })
})
