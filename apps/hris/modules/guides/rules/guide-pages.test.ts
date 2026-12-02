import { describe, expect, it } from 'vitest';
import { arrangeGuideList, checkGuideBlocks, guidePageProblem, guideSearchText, matchesGuidePageSearch } from './guide-pages';

const IMG = '0b6b3f7e-1c2d-4e5f-8a9b-0c1d2e3f4a5b';
const OTHER = '11111111-2222-4333-8444-555555555555';
const mine = (id: string) => id === IMG;

describe('Panduan Karyawan (spec F3-5 §3)', () => {
  it('pemeriksa blok: jenis tak dikenal ditolak, teks kosong dibuang, butir dirapikan', () => {
    expect(checkGuideBlocks([{ type: 'html', text: '<script>' }], mine).problem).toBe('Blok 1: jenis blok tidak dikenal.');
    expect(checkGuideBlocks('bukan daftar', mine).problem).toBe('Isi halaman tidak dikenali.');
    expect(checkGuideBlocks([{ type: 'paragraph', text: '   ' }], mine).problem).toBe('Isi halaman masih kosong.');
    const ok = checkGuideBlocks([
      { type: 'heading', text: ' Absen ' }, { type: 'paragraph', text: '' }, { type: 'bullets', items: ['Buka Absen', ' ', 'Pindai QR'] },
    ], mine);
    expect(ok.blocks).toEqual([{ type: 'heading', text: 'Absen' }, { type: 'bullets', items: ['Buka Absen', 'Pindai QR'] }]);
  });

  it('gambar harus berkas panduan (bukan berkas modul lain atau id ngawur)', () => {
    expect(checkGuideBlocks([{ type: 'image', fileId: OTHER, caption: '' }], mine).problem).toContain('gambar tidak dikenali');
    expect(checkGuideBlocks([{ type: 'image', fileId: '../etc/passwd', caption: '' }], mine).problem).toContain('gambar tidak dikenali');
    expect(checkGuideBlocks([{ type: 'image', fileId: IMG.toUpperCase(), caption: ' Layar Absen ' }], mine).blocks)
      .toEqual([{ type: 'image', fileId: IMG, caption: 'Layar Absen' }]);
  });

  it('judul wajib', () => {
    expect(guidePageProblem({ title: '', note: null })).toBe('Tulis judul halaman.');
    expect(guidePageProblem({ title: 'Cara absen', note: null })).toBeNull();
  });

  it('susunan daftar: untuk semua/jabatan saya di atas, lainnya di bawah; tersembunyi hanya untuk pengubah', () => {
    const pages = [
      { id: 1, hidden: false, audiencePositionIds: [9] },
      { id: 2, hidden: false, audiencePositionIds: [] },
      { id: 3, hidden: true, audiencePositionIds: [5] },
      { id: 4, hidden: false, audiencePositionIds: [5, 9] },
    ];
    const kasir = arrangeGuideList(pages, 5, false);
    expect(kasir.mine.map((p) => p.id)).toEqual([2, 4]);
    expect(kasir.others.map((p) => p.id)).toEqual([1]);
    expect(arrangeGuideList(pages, 5, true).mine.map((p) => p.id)).toEqual([2, 3, 4]);
  });

  it('cari judul dan isi', () => {
    const text = guideSearchText('Cara absen', [{ type: 'bullets', items: ['Pindai QR cabang'] }]);
    expect(matchesGuidePageSearch(text, 'qr')).toBe(true);
    expect(matchesGuidePageSearch(text, 'kasbon')).toBe(false);
  });
});
