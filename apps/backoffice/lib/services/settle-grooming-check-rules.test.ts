import { describe, expect, it } from 'vitest'
import {
  checkExplanations, closingFromShifts, estafetAllowed, estafetDeadline, explanationNotes, problemMessage,
  type UnfinishedGroomingItem,
} from './settle-grooming-check-rules'

const item = (key: string, kind: UnfinishedGroomingItem['kind'] = 'ORDER'): UnfinishedGroomingItem => ({
  key, kind, reference: `TRX-${key}`, customerName: 'Bu Sari', pets: 'Mimi', since: '12 Des 10.00',
})

describe('jam tutup toko dari shift HRIS', () => {
  it('memakai jam pulang shift dengan urutan terbesar', () => {
    expect(closingFromShifts([
      { hrisBranchId: 1, position: 0, endTime: '17:00:00' },
      { hrisBranchId: 1, position: 1, endTime: '21:00:00' },
    ])).toBe('21:00')
  })
  it('beberapa cabang HRIS untuk satu toko → yang paling malam', () => {
    expect(closingFromShifts([
      { hrisBranchId: 1, position: 0, endTime: '20:00:00' },
      { hrisBranchId: 2, position: 0, endTime: '21:30:00' },
    ])).toBe('21:30')
  })
  it('tanpa jadwal → null', () => {
    expect(closingFromShifts([])).toBeNull()
  })
})

describe('estafet berhenti 1 jam sebelum tutup', () => {
  it('sebelum batas boleh, tepat di batas dan sesudahnya tidak', () => {
    expect(estafetAllowed('21:00', '19:59')).toBe(true)
    expect(estafetAllowed('21:00', '20:00')).toBe(false)
    expect(estafetAllowed('21:00', '20:45')).toBe(false)
  })
  it('cabang tanpa jam tutup dianggap tanpa estafet', () => {
    expect(estafetAllowed(null, '09:00')).toBe(false)
  })
  it('jam batas ditampilkan', () => {
    expect(estafetDeadline('21:00')).toBe('20:00')
    expect(estafetDeadline('20:30')).toBe('19:30')
    expect(estafetDeadline(null)).toBeNull()
  })
})

describe('penjelasan kasir', () => {
  const items = [item('1'), item('2', 'HOLD')]

  it('tanpa grooming belum selesai → boleh tutup', () => {
    expect(checkExplanations([], [], false)).toBeNull()
  })
  it('grooming tanpa penjelasan ditolak dan disebut', () => {
    const p = checkExplanations(items, [{ key: '1', choice: 'LAINNYA', note: 'menginap semalam' }], true)
    expect(p?.code).toBe('MISSING')
    expect(p?.items.map((i) => i.key)).toEqual(['2'])
    expect(problemMessage(p!, '21:00')).toContain('TRX-2')
  })
  it('diteruskan ditolak sesudah batas estafet', () => {
    const p = checkExplanations(items, [
      { key: '1', choice: 'DITERUSKAN' }, { key: '2', choice: 'LAINNYA', note: 'pemilik jemput besok' },
    ], false)
    expect(p?.code).toBe('ESTAFET_CLOSED')
    expect(problemMessage(p!, '21:00')).toContain('20:00')
  })
  it('alasan lain wajib ditulis minimal 5 huruf', () => {
    const p = checkExplanations([item('1')], [{ key: '1', choice: 'LAINNYA', note: '  ok ' }], true)
    expect(p?.code).toBe('NOTE_REQUIRED')
  })
  it('semua dijelaskan → lolos, dan catatannya tertulis', () => {
    const ex = [{ key: '1', choice: 'DITERUSKAN' as const }, { key: '2', choice: 'LAINNYA' as const, note: 'pemilik jemput besok' }]
    expect(checkExplanations(items, ex, true)).toBeNull()
    const notes = explanationNotes(items, ex)!
    expect(notes).toContain('Diteruskan ke shift berikutnya')
    expect(notes).toContain('Alasan: pemilik jemput besok')
  })
  it('penjelasan untuk grooming yang sudah selesai diabaikan', () => {
    expect(checkExplanations([], [{ key: '9', choice: 'DITERUSKAN' }], false)).toBeNull()
  })
})
