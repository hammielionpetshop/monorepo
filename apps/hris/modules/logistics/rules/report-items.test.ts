import { describe, expect, it } from 'vitest';
import { cleanReportItems, noteItemRef, type NoteItemOption } from './report-items';
import { cleanReport, cutReasonOf } from './store-payments';

const option = (itemId: number, name: string, quantity: number): NoteItemOption => ({
  ref: noteItemRef('SALE', itemId), kind: 'SALE', docId: 7, itemId, productId: itemId * 10, name, quantity, unit: 'sak', noteNumber: 'TRX-1',
});
const NOTA = [option(1, 'Royal Canin 2 kg', 3), option(2, 'Whiskas 1 kg', 2)];

describe('laporan kejadian: pilih barang dari nota (Logistik Tahap 4)', () => {
  it('barang dari nota: jumlah bulat, paling banyak jumlah di nota, baris sama digabung', () => {
    expect(cleanReportItems('DAMAGED', [{ ref: 'S1', quantity: 1 }, { ref: 'S1', quantity: 1 }, { ref: 'S2', quantity: 0 }], NOTA)).toEqual({
      ok: true, items: [{ name: 'Royal Canin 2 kg', quantity: '2', unit: 'sak', noteKind: 'SALE', noteItemId: 1, productId: 10 }],
    });
    expect(cleanReportItems('DAMAGED', [{ ref: 'S1', quantity: 2 }, { ref: 'S1', quantity: 2 }], NOTA)).toMatchObject({ ok: false });
    expect(cleanReportItems('DAMAGED', [{ ref: 'S1', quantity: 1.5 }], NOTA)).toMatchObject({ ok: false });
    expect(cleanReportItems('DAMAGED', [{ ref: 'T9', quantity: 1 }], NOTA)).toMatchObject({ ok: false });
  });

  it('Salah muat / Kurang / Rusak / Retur wajib barang; Harga beda dan Lainnya boleh tanpa barang', () => {
    for (const kind of ['WRONG_ITEM', 'SHORT', 'DAMAGED', 'RETURN'] as const) {
      expect(cleanReportItems(kind, [{ ref: 'S1', quantity: 0 }], NOTA)).toEqual({ ok: false, error: 'Pilih barangnya: tekan + pada barang di nota.' });
    }
    expect(cleanReportItems('SHORT', [], [])).toEqual({ ok: false, error: 'Isi barangnya: nama, jumlah, dan satuan.' });
    expect(cleanReportItems('PRICE', [], NOTA)).toEqual({ ok: true, items: [] });
    expect(cleanReportItems('OTHER', null, NOTA)).toEqual({ ok: true, items: [] });
  });

  it('barang tidak ada di nota boleh diketik (aturan rincian retur), baris kosong diabaikan', () => {
    expect(cleanReportItems('RETURN', [{ ref: 'S2', quantity: 1 }, { name: ' Pasir  Wangi ', quantity: '1', unit: 'dus' }, { name: '', quantity: '', unit: '' }], NOTA)).toEqual({
      ok: true, items: [
        { name: 'Whiskas 1 kg', quantity: '1', unit: 'sak', noteKind: 'SALE', noteItemId: 2, productId: 20 },
        { name: 'Pasir Wangi', quantity: '1', unit: 'dus', noteKind: null, noteItemId: null, productId: null },
      ],
    });
    expect(cleanReportItems('RETURN', [{ name: 'Pasir', quantity: '0', unit: 'dus' }], NOTA)).toMatchObject({ ok: false });
  });

  it('Salah muat wajib catatan barang yang seharusnya', () => {
    expect(cleanReport('WRONG_ITEM', '')).toMatchObject({ ok: false });
    expect(cleanReport('WRONG_ITEM', 'harusnya 2 kg')).toEqual({ ok: true, kind: 'WRONG_ITEM', note: 'harusnya 2 kg' });
  });

  it('Salah nota (Perbaikan Logistik Tahap 4): wajib catatan barang yang dipesan toko dan barang dari nota; alasan potongan bawaan Barang salah', () => {
    expect(cleanReport('WRONG_NOTE', '')).toMatchObject({ ok: false });
    expect(cleanReport('WRONG_NOTE', 'pesan Whiskas')).toEqual({ ok: true, kind: 'WRONG_NOTE', note: 'pesan Whiskas' });
    expect(cleanReportItems('WRONG_NOTE', [], NOTA)).toMatchObject({ ok: false });
    expect(cleanReportItems('WRONG_NOTE', [{ ref: NOTA[0].ref, quantity: 1 }], NOTA)).toMatchObject({ ok: true });
    expect(cutReasonOf('WRONG_NOTE')).toBe('WRONG_ITEM');
    expect(cutReasonOf('RETURN')).toBe('OTHER');
  });
});
