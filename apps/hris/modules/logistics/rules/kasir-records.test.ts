import { describe, expect, it } from 'vitest';
import { matchKasirRecords, type KasirEntry, type RecordWant } from './kasir-records';

const rp = (n: number) => `Rp${n}`;
const at = (hour: number) => new Date(`2026-12-10T${String(hour).padStart(2, '0')}:00:00+07:00`);
const want = (over: Partial<RecordWant>): RecordWant => ({ id: 1, kind: 'USE', transactionId: 10, amount: 50_000, since: at(8), ...over });
const entry = (over: Partial<KasirEntry>): KasirEntry => ({ key: 'PAY:1', kind: 'PAYMENT', transactionId: 10, amount: 50_000, at: at(9), number: 'TRX-10', ...over });

describe('Tahap 3a: cocokkan Perlu dicatat di kasir dengan catatan kasir', () => {
  it('pakai titipan dicentang bila ada satu pelunasan nominal sama sesudahnya', () => {
    const { matches, hints } = matchKasirRecords([want({})], [entry({})], new Set(), rp);
    expect(matches).toEqual([{ id: 1, kind: 'USE', key: 'PAY:1', ref: 'Otomatis: Pelunasan piutang TRX-10 Rp50000' }]);
    expect(hints).toEqual([]);
  });

  it('pelunasan sebelum pemakaian, nota lain, atau sudah dipakai tidak dihitung', () => {
    const entries = [entry({ key: 'PAY:1', at: at(7) }), entry({ key: 'PAY:2', transactionId: 11 }), entry({ key: 'PAY:3' })];
    const { matches, hints } = matchKasirRecords([want({})], entries, new Set(['PAY:3']), rp);
    expect(matches).toEqual([]);
    expect(hints).toEqual([]);
  });

  it('nominal beda atau dua calon sama = tanda Cocokkan, tidak dicentang', () => {
    const beda = matchKasirRecords([want({})], [entry({ amount: 40_000 })], new Set(), rp);
    expect(beda.matches).toEqual([]);
    expect(beda.hints[0].text).toContain('nominal tidak sama');
    const dua = matchKasirRecords([want({})], [entry({ key: 'PAY:1' }), entry({ key: 'PAY:2' })], new Set(), rp);
    expect(dua.matches).toEqual([]);
    expect(dua.hints[0].text).toContain('2 pelunasan piutang yang sama');
  });

  it('satu pelunasan tidak dipakai dua kali: yang lebih lama dulu', () => {
    const wants = [want({ id: 2, since: at(8) }), want({ id: 1, since: at(7) })];
    const { matches } = matchKasirRecords(wants, [entry({})], new Set(), rp);
    expect(matches.map((m) => m.id)).toEqual([1]);
  });

  it('retur BO dicentang dengan nomor retur apa adanya, nilai tidak dibandingkan', () => {
    const { matches } = matchKasirRecords(
      [want({ kind: 'RETURN_BO', amount: null })], [entry({ key: 'RET:R-7', kind: 'RETURN', amount: 12_345, number: 'R-7' })], new Set(), rp,
    );
    expect(matches).toEqual([{ id: 1, kind: 'RETURN_BO', key: 'RET:R-7', ref: 'R-7' }]);
  });

  it('potong nota lewat Putihkan Piutang nominal sama', () => {
    const { matches } = matchKasirRecords([want({ kind: 'CUT' })], [entry({ key: 'WO:4', kind: 'WRITE_OFF' })], new Set(), rp);
    expect(matches).toEqual([{ id: 1, kind: 'CUT', key: 'WO:4', ref: 'Otomatis: Putihkan piutang TRX-10 Rp50000' }]);
  });

  it('potong nota lewat pengurangan nota: penurunan harus tepat', () => {
    const tepat = matchKasirRecords([want({ kind: 'CUT', drop: 50_000, number: 'SJ-1' })], [], new Set(), rp);
    expect(tepat.matches).toEqual([{ id: 1, kind: 'CUT', key: 'EDIT:1', ref: 'Otomatis: nota SJ-1 dikurangi Rp50000 di kasir' }]);
    const beda = matchKasirRecords([want({ kind: 'CUT', drop: 30_000 })], [], new Set(), rp);
    expect(beda.matches).toEqual([]);
    expect(beda.hints[0].text).toContain('nota kasir turun Rp30000');
    const belum = matchKasirRecords([want({ kind: 'CUT', drop: 0 })], [], new Set(), rp);
    expect(belum).toEqual({ matches: [], hints: [] });
  });

  it('dua potongan di nota yang sama dicentang bergantian sesuai sisa penurunan', () => {
    const wants = [want({ id: 1, kind: 'CUT', amount: 20_000, drop: 20_000, since: at(7) }), want({ id: 2, kind: 'CUT', amount: 30_000, drop: 20_000 })];
    const { matches, hints } = matchKasirRecords(wants, [], new Set(), rp);
    expect(matches.map((m) => m.id)).toEqual([1]);
    expect(hints).toEqual([]);
  });
});
