import { getAuth, hasPermission } from '@/lib/authz'
import { listHrisGroomers, type HrisGroomer } from '@/lib/services/grooming-master-service'
import { NewBadge } from '@/components/ui/new-badge'
import FreeShippingSetting from './_components/free-shipping-setting'
import { getFreeShippingValue } from '@/lib/ongkir-server'

export const dynamic = 'force-dynamic'

export default async function GroomersPage() {
  const payload = await getAuth()
  if (!payload || !hasPermission(payload, 'grooming.groomer.manage')) {
    return (
      <div className="p-6">
        <div className="bg-destructive/10 border border-destructive/20 text-destructive px-4 py-3 rounded-md text-sm">
          Halaman ini hanya untuk Owner/GM. Bila Anda Owner/GM dan baru saja mendapat izin ini, keluar lalu masuk lagi.
        </div>
      </div>
    )
  }

  let data: HrisGroomer[] = []
  let freeShippingValue = 0
  let error: string | null = null
  try {
    ;[data, freeShippingValue] = await Promise.all([listHrisGroomers(), getFreeShippingValue()])
  } catch (e) {
    console.error('GroomersPage error:', e)
    error = 'Terjadi kesalahan saat mengambil daftar groomer dari HRIS'
  }

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-foreground">
          Groomer <NewBadge feature="fitur/groomer-dari-hris" />
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Groomer yang bisa dipilih kasir = karyawan yang punya <b>Izin Groomer</b> di HRIS, dari cabang mana pun. Menambah atau
          mencabut groomer: HRIS › Data Karyawan › buka karyawannya › Izin tugas lapangan › Groomer. Bonus grooming langsung
          tertuju ke karyawan itu. Pengantar tidak didaftarkan: siapa pun karyawan cabang boleh mengantar, dan yang
          benar-benar mengantar dicatat di HRIS (Logistik › Antar Sendiri).
        </p>
      </div>
      {error ? (
        <div className="bg-destructive/10 border border-destructive/20 text-destructive px-4 py-3 rounded-md text-sm">{error}</div>
      ) : (
        <>
          <FreeShippingSetting initialValue={freeShippingValue} />
          <div className="overflow-hidden rounded-lg border border-border bg-card">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium">Nama (HRIS)</th>
                  <th className="px-4 py-2 font-medium">Cabang</th>
                </tr>
              </thead>
              <tbody>
                {data.length === 0 && (
                  <tr>
                    <td colSpan={2} className="px-4 py-6 text-center text-muted-foreground">
                      Belum ada karyawan ber-Izin Groomer. Beri izinnya di HRIS › Data Karyawan.
                    </td>
                  </tr>
                )}
                {data.map((g) => (
                  <tr key={g.employeeId} className="border-t border-border">
                    <td className="px-4 py-2 font-medium text-foreground">{g.name}</td>
                    <td className="px-4 py-2 text-muted-foreground">{g.branchName ?? '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
