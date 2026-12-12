import { activeHrisAccounts, saveKasirName } from '@/modules/accounts';
import { getEmployeeBasic } from '@/modules/employees';

/**
 * Nama di aplikasi kasir ikut nama karyawan HRIS (foto profil Tahap 3, owner 12 Des 2026). Dipanggil sesudah nama
 * tersimpan; aman diulang. Gagal tidak membatalkan perubahan di HRIS: hasilnya kalimat peringatan untuk ditampilkan,
 * null bila beres atau orangnya tidak punya akun kasir. Username login kasir tidak diganti (keputusan owner).
 */
export async function syncKasirName(employeeId: number): Promise<string | null> {
  try {
    const [employee, accounts] = await Promise.all([getEmployeeBasic(employeeId), activeHrisAccounts([employeeId])]);
    const accountId = accounts.get(employeeId);
    if (!employee || accountId == null) return null;
    const result = await saveKasirName(accountId, employee.name);
    return result.ok ? null : `Nama di aplikasi kasir belum ikut berganti (${result.error}) — minta Owner/GM membuka Akun karyawan ini lalu simpan ulang Akses kasir.`;
  } catch {
    return 'Nama di aplikasi kasir belum ikut berganti — minta Owner/GM membuka Akun karyawan ini lalu simpan ulang Akses kasir.';
  }
}
