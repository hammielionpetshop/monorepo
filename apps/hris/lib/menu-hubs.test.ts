import { describe, expect, it } from 'vitest';
import { PAYROLL_HUBS, allowedHubHrefs, hubPlaces, hubsForHrefs, pickPlace, visibleHubs } from './menu-hubs';

const all = () => true;
const place = (path: string, last: string | null = null) => {
  const p = pickPlace(hubPlaces(path, PAYROLL_HUBS), last);
  return p ? [p.hub.id, p.settings, p.tab.label, p.link.href] : null;
};

describe('menu bertab Penggajian', () => {
  it('halaman lama masuk tab yang benar', () => {
    expect(place('/payroll/weekly-pay')).toEqual(['gajian-staf', false, 'Bayar Gaji', '/payroll/weekly-pay']);
    expect(place('/payroll/weekly-pay/slip')).toEqual(['gajian-staf', false, 'Bayar Gaji', '/payroll/weekly-pay']);
    expect(place('/payroll/advances/12/settle')).toEqual(['gajian-staf', false, 'Potongan', '/payroll/advances']);
    expect(place('/payroll/12/edit')).toEqual(['gajian-staf', false, 'Data Gaji', '/payroll']);
    expect(place('/payroll')).toEqual(['gajian-staf', false, 'Data Gaji', '/payroll']);
    expect(place('/settings/trip-rates')).toEqual(['gajian-driver', true, 'Tarif Ritase', '/settings/trip-rates']);
    expect(place('/payroll/unloading/new')).toEqual(['gajian-lepas', false, 'Bongkaran', '/payroll/unloading']);
  });

  it('halaman di luar Penggajian tidak ikut walau berawalan /payroll', () => {
    expect(place('/payroll/comparison')).toBeNull();
    expect(place('/settings/money-sources')).toBeNull();
    expect(place('/employees')).toBeNull();
  });

  it('halaman bersama mengikuti menu yang terakhir dibuka', () => {
    expect(place('/payroll/periods/2026-11-26')?.[0]).toBe('gajian-staf');
    expect(place('/payroll/periods/2026-11-26', 'gajian-driver')?.[0]).toBe('gajian-driver');
    expect(place('/payroll/payslips/5', 'gajian-driver')?.slice(0, 3)).toEqual(['gajian-driver', false, 'Bayar Gaji']);
    expect(place('/settings/wage-types', 'gajian-lepas')?.[0]).toBe('gajian-lepas');
  });

  it('hak menyaring halaman, tab, dan menu', () => {
    const finance = visibleHubs((a) => a === 'weekly_pay.pay');
    expect(finance.map((h) => h.id)).toEqual(['gajian-staf']);
    expect(finance[0].tabs.map((t) => t.label)).toEqual(['Bayar Gaji']);
    expect(finance[0].settings).toEqual([]);
    expect(visibleHubs(() => false)).toEqual([]);
  });

  it('daftar alamat dari server menyusun ulang menu yang sama di browser', () => {
    const can = (a: string) => a === 'wage.rate.view' || a === 'unloading.view';
    const rebuilt = hubsForHrefs(allowedHubHrefs(can));
    expect(rebuilt.map((h) => [h.id, h.tabs.length, h.settings.length])).toEqual(visibleHubs(can).map((h) => [h.id, h.tabs.length, h.settings.length]));
    expect(hubsForHrefs(allowedHubHrefs(all)).length).toBe(3);
  });
});
