import { describe, expect, it } from 'vitest';
import { buildSlip, type DeductionInput, type IncomeInput } from './payslip';
import { calendarDays, tenureText, upToProblem } from './settlement';

const income = (amount: number): IncomeInput => ({ sourceKey: 'att:BASE', lineKind: 'BASE', label: 'Gaji tetap', amount, originPeriod: null, details: {} });
const cut = (key: string, amount: number): DeductionInput => ({ group: 'b', sourceKey: key, lineKind: 'OTHER', label: key, date: '2026-11-30', amount, originPeriod: null, details: {} });

describe('pelunasan gaji — tanggal', () => {
  it('menerima hari yang sudah lewat di tengah periode', () => {
    expect(upToProblem('2026-12-07', '2026-12-08')).toBeNull();
    expect(calendarDays('2026-11-26', '2026-12-07')).toBe(12);
  });
  it('menolak hari ini, masa depan, akhir periode, dan tanggal rusak', () => {
    expect(upToProblem('2026-12-08', '2026-12-08')).toMatch(/sudah lewat/);
    expect(upToProblem('2026-12-25', '2026-12-30')).toMatch(/akhir periode/);
    expect(upToProblem('07-12-2026', '2026-12-08')).toMatch(/tidak sah/);
  });
  it('lama bekerja', () => {
    expect(tenureText('2026-12-05', '2026-12-07')).toBe('3 hari');
    expect(tenureText('2025-09-10', '2026-12-07')).toBe('1 tahun 2 bulan');
    expect(tenureText('2026-10-07', '2026-12-07')).toBe('2 bulan');
  });
});

describe('pelunasan gaji — slip bulanan tidak memotong dua kali', () => {
  it('pelunasan + gaji bulanan = gaji sebulan − potongan (sekali)', () => {
    // Gaji 3.000.000, periode 30 hari. Pelunasan s.d. hari ke-12 = 1.200.000, potongan 50.000 sudah ada.
    const settle = buildSlip([income(1_200_000)], [cut('other:1', 50_000)]);
    expect(settle.net).toBe(1_150_000);
    // Akhir periode: gaji penuh, potongan yang sama + potongan baru 20.000, pelunasan dikurangkan seperti uang mingguan.
    const monthly = buildSlip([income(3_000_000)], [cut('other:1', 50_000), cut('other:2', 20_000)], [
      { sourceKey: 'settle:1', label: 'Pelunasan gaji', amount: settle.net, date: '2026-12-08', details: {} },
    ]);
    expect(settle.net + monthly.net).toBe(3_000_000 - 50_000 - 20_000);
  });
  it('uang mingguan sebelum pelunasan ikut dikurangkan di pelunasan', () => {
    const weekly = { sourceKey: 'weekly:1', label: 'Uang mingguan', amount: 300_000, date: '2026-12-02', details: {} };
    const settle = buildSlip([income(1_200_000)], [], [weekly]);
    expect(settle.net).toBe(900_000);
    const monthly = buildSlip([income(3_000_000)], [], [weekly, { sourceKey: 'settle:1', label: 'Pelunasan', amount: settle.net, date: '2026-12-08', details: {} }]);
    expect(weekly.amount + settle.net + monthly.net).toBe(3_000_000);
  });
});
