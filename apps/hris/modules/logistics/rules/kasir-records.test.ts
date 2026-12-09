import { describe, expect, it } from 'vitest';
import {
  groupMoneyIns, matchDepositIns, matchKasirRecords, type DepositInWant, type KasirEntry, type KasirMoneyRow, type RecordWant,
} from './kasir-records';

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

describe('Tahap 3b: titipan masuk dicocokkan dengan Isi Deposit kasir', () => {
  const row = (over: Partial<KasirMoneyRow>): KasirMoneyRow => ({ key: 'TOP:1', kind: 'TOPUP', customerId: 5, createdBy: 9, at: at(9), amount: 30_000, note: null, ...over });
  const dep = (over: Partial<DepositInWant>): DepositInWant => ({ id: 1, customerId: 5, amount: 30_000, since: at(8), ...over });

  it('satu Isi Deposit = pelunasan nota terbuka + sisa TOPUP pada jam dan orang yang sama', () => {
    const groups = groupMoneyIns([
      row({ key: 'PAY:1', kind: 'PAY', amount: 20_000, note: 'Dari isi deposit' }), row({ key: 'TOP:1', amount: 10_000 }),
      row({ key: 'PAY:2', kind: 'PAY', amount: 5_000, at: at(10) }),
    ]);
    expect(groups.map((g) => [g.amount, g.deposit, g.members.length])).toEqual([[30_000, true, 2], [5_000, false, 1]]);
    const { matches } = matchDepositIns([dep({})], groups, new Set(), rp);
    expect(matches).toEqual([{ id: 1, key: groups[0].key, ref: 'Otomatis: Isi Deposit Rp30000 di kasir' }]);
  });

  it('pelunasan biasa bernominal sama tidak dicentang, hanya Cocokkan', () => {
    const { matches, hints } = matchDepositIns([dep({})], groupMoneyIns([row({ key: 'PAY:1', kind: 'PAY' })]), new Set(), rp);
    expect(matches).toEqual([]);
    expect(hints[0].text).toContain('bukan Isi Deposit');
  });

  it('sebelum diperiksa, toko lain, atau sudah dipakai tidak dihitung; nominal beda = Cocokkan', () => {
    const groups = groupMoneyIns([row({ at: at(7) }), row({ key: 'TOP:2', customerId: 6, at: at(11) }), row({ key: 'TOP:3', at: at(12) })]);
    expect(matchDepositIns([dep({})], groups, new Set(['TOP:3']), rp)).toEqual({ matches: [], hints: [] });
    const beda = matchDepositIns([dep({ amount: 25_000 })], groupMoneyIns([row({})]), new Set(), rp);
    expect(beda.matches).toEqual([]);
    expect(beda.hints[0].text).toContain('nominal tidak sama');
  });

  it('satu Isi Deposit tidak dipakai dua titipan: yang lebih lama dulu', () => {
    const { matches, hints } = matchDepositIns([dep({ id: 2, since: at(8) }), dep({ id: 1, since: at(7) })], groupMoneyIns([row({})]), new Set(), rp);
    expect(matches.map((m) => m.id)).toEqual([1]);
    expect(hints).toEqual([]);
  });
});
