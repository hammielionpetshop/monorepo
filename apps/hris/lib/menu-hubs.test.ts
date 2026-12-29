import { describe, expect, it } from 'vitest';
import { LOGISTICS_HUBS, MENU_HUBS, OFFICE_HUBS, PAYROLL_HUBS, SELF_HUBS, allowedHubHrefs, hubNavAction, hubPlaces, hubSearchLabel, hubsForHrefs, pickPlace, visibleHubs } from './menu-hubs';
import { isActivePath } from './nav';

const all = () => true;
const place = (path: string, last: string | null = null) => {
  const p = pickPlace(hubPlaces(path, MENU_HUBS), last);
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
    expect(place('/employees')?.[0]).toBe('kantor-karyawan');
  });

  it('halaman bersama mengikuti menu yang terakhir dibuka', () => {
    expect(place('/payroll/periods/2026-11-26')?.[0]).toBe('gajian-staf');
    expect(place('/payroll/periods/2026-11-26', 'gajian-driver')?.[0]).toBe('gajian-driver');
    expect(place('/payroll/payslips/5', 'gajian-driver')?.slice(0, 3)).toEqual(['gajian-driver', false, 'Bayar Gaji']);
    expect(place('/settings/wage-types', 'gajian-lepas')?.[0]).toBe('gajian-lepas');
  });

  it('hak menyaring halaman, tab, dan menu', () => {
    const finance = visibleHubs((a) => a === 'weekly_pay.pay', PAYROLL_HUBS);
    expect(finance.map((h) => h.id)).toEqual(['gajian-staf']);
    expect(finance[0].tabs.map((t) => t.label)).toEqual(['Bayar Gaji']);
    expect(finance[0].settings).toEqual([]);
    expect(visibleHubs(() => false, PAYROLL_HUBS)).toEqual([]);
  });

  it('daftar alamat dari server menyusun ulang menu yang sama di browser', () => {
    const can = (a: string) => a === 'wage.rate.view' || a === 'unloading.view';
    const rebuilt = hubsForHrefs(allowedHubHrefs(can));
    expect(rebuilt.map((h) => [h.id, h.tabs.length, h.settings.length])).toEqual(visibleHubs(can).map((h) => [h.id, h.tabs.length, h.settings.length]));
    expect(hubsForHrefs(allowedHubHrefs(all)).length).toBe(MENU_HUBS.length);
  });
});

describe('menu bertab Saya', () => {
  it('halaman pribadi masuk menu Saya yang benar', () => {
    expect(place('/tasks/mine')).toEqual(['saya-tugas', false, 'Tugas Hari Ini', '/tasks/mine']);
    expect(place('/clarifications')?.slice(0, 3)).toEqual(['saya-hadir', false, 'Perlu Dijelaskan']);
    expect(place('/requests/12')?.slice(0, 3)).toEqual(['saya-pengajuan', false, 'Daftar Pengajuan']);
    expect(place('/advances/submit')?.slice(0, 3)).toEqual(['saya-gaji', false, 'Kasbon']);
    expect(place('/meeting-notes/5')?.slice(0, 3)).toEqual(['saya-info', false, 'Catatan Rapat']);
    expect(place('/guides/12')?.slice(0, 3)).toEqual(['saya-info', false, 'Panduan Karyawan']);
    expect(place('/guides/report')?.slice(0, 3)).toEqual(['saya-info', false, 'Pedoman Lapor']);
  });

  it('halaman kantor tidak ikut menu Saya', () => {
    expect(place('/meeting-notes/office')).toBeNull();
    expect(place('/guides/manage')).toBeNull();
    expect(place('/stock/guards')).toBeNull();
    expect(place('/tasks')?.[0]).toBe('kantor-tugas');
    expect(place('/attendance/overtime')?.[0]).toBe('kantor-pantau');
  });

  it('Kantor › Tugas tidak menyala di Tugas Saya', () => {
    expect(isActivePath('/tasks/mine', '/tasks')).toBe(false);
    expect(isActivePath('/tasks/new', '/tasks')).toBe(true);
  });

  it('menu dengan halaman tanpa hak tampil untuk semua; lainnya ikut hak halamannya', () => {
    const byId = (id: string) => SELF_HUBS.find((hub) => hub.id === id)!;
    expect(hubNavAction(byId('saya-pengajuan'))).toBeUndefined();
    expect(hubNavAction(byId('saya-gaji'))).toEqual(['profile.view']);
    const plain = visibleHubs((a) => a === 'profile.view', SELF_HUBS).map((hub) => hub.id);
    expect(plain).toEqual(['saya-pengajuan', 'saya-stok', 'saya-gaji', 'saya-info']);
  });

  it('nama kelompok Cari menu', () => {
    expect(hubSearchLabel(OFFICE_HUBS.find((hub) => hub.id === 'kantor-periksa')!)).toBe('Kehadiran › Periksa Absen');
    expect(hubSearchLabel(OFFICE_HUBS[0])).toBe('Kantor › Persetujuan');
    expect(hubSearchLabel(SELF_HUBS[0])).toBe('Saya › Tugas Saya');
    expect(hubSearchLabel(PAYROLL_HUBS[0])).toBe('Penggajian › Gajian Staf');
  });
});

describe('menu bertab Kantor (tahap 2)', () => {
  it('halaman kantor lama masuk tab yang benar', () => {
    expect(place('/approvals/12')?.slice(0, 3)).toEqual(['kantor-persetujuan', false, 'Menunggu Keputusan']);
    expect(place('/attendance/on-behalf')?.slice(0, 3)).toEqual(['kantor-persetujuan', false, 'Isikan atas Nama']);
    expect(place('/employees/15')?.slice(0, 3)).toEqual(['kantor-karyawan', false, 'Daftar Karyawan']);
    expect(place('/employees/onboarding')?.slice(0, 3)).toEqual(['kantor-karyawan', false, 'Formulir Data Karyawan']);
    expect(place('/recruitment/posting/print')?.slice(0, 3)).toEqual(['kantor-pelamar', true, 'Lowongan']);
    expect(place('/attendance/days-off')?.slice(0, 3)).toEqual(['kantor-jadwal', false, 'Libur Cabang']);
    expect(place('/attendance/trip-attendance')?.slice(0, 3)).toEqual(['kantor-periksa', false, 'Absen Trip']);
    expect(place('/attendance/handovers')?.slice(0, 3)).toEqual(['kantor-rekap', false, 'Serah Terima Tim']);
    expect(place('/tasks/new')?.slice(0, 3)).toEqual(['kantor-tugas', false, 'Daftar Tugas']);
    expect(place('/settings/racks')?.slice(0, 3)).toEqual(['kantor-tugas', true, 'Daftar Rak']);
    expect(place('/performance/12/correct')?.slice(0, 3)).toEqual(['kantor-rapor', false, 'Rapor']);
    expect(place('/performance/promo')?.slice(0, 3)).toEqual(['kantor-rapor', false, 'Penjualan Promo']);
    expect(place('/settings/performance/targets')?.slice(0, 3)).toEqual(['kantor-rapor', true, 'Kriteria Rapor']);
  });

  it('halaman milik menu lain tidak tertukar', () => {
    expect(place('/tasks/mine')?.[0]).toBe('saya-tugas');
    expect(place('/employees/casual-workers')?.[0]).toBe('gajian-lepas');
    expect(place('/attendance/problem-reports')).toBeNull();
    expect(place('/attendance/qr')).toBeNull();
  });

  it('hak tiap halaman sama dengan menu lamanya', () => {
    const kepalaToko = visibleHubs((a) => ['attendance.schedule.view', 'attendance.review.view', 'rack.view'].includes(a), OFFICE_HUBS);
    expect(kepalaToko.map((hub) => [hub.id, hub.tabs.map((t) => t.label), hub.settings.map((t) => t.label)])).toEqual([
      ['kantor-jadwal', ['Jadwal & Shift'], []],
      ['kantor-periksa', ['Tinjau Absen'], []],
      ['kantor-tugas', ['Kerapian Display'], ['Daftar Rak']],
    ]);
    expect(visibleHubs(() => false, OFFICE_HUBS)).toEqual([]);
    expect(OFFICE_HUBS.every((hub) => hubNavAction(hub)?.length)).toBe(true);
  });
});

describe('menu bertab Logistik (tahap 5)', () => {
  it('halaman Logistik lama masuk tab yang benar', () => {
    expect(place('/logistics/trips/12')?.slice(0, 3)).toEqual(['logistik-pengiriman', false, 'Trip']);
    expect(place('/logistics/delivery-notes')?.slice(0, 3)).toEqual(['logistik-pengiriman', false, 'Surat Jalan']);
    expect(place('/logistics/self-delivery')?.slice(0, 3)).toEqual(['logistik-antar-cabang', false, 'Antar Sendiri']);
    expect(place('/logistics/self-delivery/office')?.slice(0, 3)).toEqual(['logistik-antar-cabang', false, 'Antar Sendiri · Kantor']);
    expect(place('/logistics/cashier-entries')?.slice(0, 3)).toEqual(['logistik-uang-toko', false, 'Perlu dicatat di kasir']);
    expect(place('/logistics/off-site')?.slice(0, 3)).toEqual(['logistik-toko', false, 'Di Luar Titik']);
    expect(place('/logistics/vehicles-routes')?.slice(0, 3)).toEqual(['logistik-mobil', true, 'Mobil & Rute']);
  });

  it('Laporan Bongkaran punya dua pintu: bawaan Penggajian, atau Logistik bila dibuka dari sana', () => {
    expect(place('/payroll/unloading')?.[0]).toBe('gajian-lepas');
    expect(place('/payroll/unloading/12', 'logistik-bongkaran')?.[0]).toBe('logistik-bongkaran');
    expect(visibleHubs((a) => a === 'unloading.create', LOGISTICS_HUBS).map((hub) => hub.id)).toEqual(['logistik-bongkaran']);
  });

  it('menu tunggal tidak ikut menu bertab', () => {
    expect(place('/logistics/dashboard')).toBeNull();
    expect(place('/logistics/trip-counts')).toBeNull();
    expect(place('/logistics/reports')).toBeNull();
  });

  it('hak tiap halaman sama dengan menu lamanya', () => {
    const viewer = visibleHubs((a) => a === 'logistics.trip.view', LOGISTICS_HUBS);
    expect(viewer.map((hub) => [hub.id, hub.tabs.map((t) => t.label), hub.settings.map((t) => t.label)])).toEqual([
      ['logistik-pengiriman', ['Trip', 'Jemput Retur', 'Barang Kembali'], []],
      ['logistik-mobil', [], ['Mobil & Rute']],
    ]);
    expect(visibleHubs(() => false, LOGISTICS_HUBS)).toEqual([]);
    expect(LOGISTICS_HUBS.every((hub) => hubNavAction(hub)?.length && hub.href.startsWith('/logistics/'))).toBe(true);
    expect(hubSearchLabel(LOGISTICS_HUBS[0])).toBe('Logistik › Pengiriman');
  });
});
