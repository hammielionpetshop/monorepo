import { describe, expect, it, vi } from 'vitest';

vi.mock('@petshop/auth', () => ({ findBackofficeUserOfAccount: vi.fn(), linkBackofficeUser: vi.fn() }));
vi.mock('@/lib/app-settings', () => ({ getDefaultCredentials: vi.fn() }));
vi.mock('@/lib/central-auth', () => ({ getAuthSql: vi.fn() }));
vi.mock('@/lib/db', () => ({}));
vi.mock('@/lib/services/central-session', () => ({ findAccountIdForUser: vi.fn(), revokeLegacySessionsForUser: vi.fn() }));
vi.mock('@/lib/services/user-branch-assignments', () => ({ listBranchAssignments: vi.fn(), syncUserBranchAssignments: vi.fn() }));

const { usernameBase } = await import('./hris-backoffice-access');

describe('usernameBase (username kasir dari HRIS)', () => {
  it('memakai kata pertama nama karyawan, huruf kecil', () => {
    expect(usernameBase('Naswa Fauziah', 'naswafauziah@hammielion.com', 'HML-0013')).toBe('naswa');
    expect(usernameBase('  Dickyi Wisnu Setiawan ', null, 'HML-0012')).toBe('dickyi');
    expect(usernameBase('Saepulloh', null, 'HML-0010')).toBe('saepulloh');
  });

  it('jatuh ke bagian depan email lalu kode karyawan bila nama tidak berisi huruf/angka', () => {
    expect(usernameBase('—', 'naswafauziah@hammielion.com', 'HML-0013')).toBe('naswafauziah');
    expect(usernameBase('', null, 'HML-0013')).toBe('hml-0013');
  });
});
