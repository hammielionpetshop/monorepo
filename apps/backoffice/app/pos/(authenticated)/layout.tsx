import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { verifyAccessTokenCached } from '@/lib/auth-cache'
import { verifyAccessTokenSignatureOnly } from '@/lib/auth'
import { getPosBranchId, getPosBranchName, canSelectPosBranch } from '@/lib/pos-branch'
import { getCashierDrawerName, leaveDrawerOnLogout } from '@/lib/services/pos-drawer-shift'
import { terminateSession } from '@/lib/services/logout'
import LogoutButton from '@/components/pos/logout-button'
import BluetoothPrinterButton from '@/components/pos/bluetooth-printer-button'
import IdleLogout from '@/components/auth/idle-logout'
import { POS_IDLE_TIMEOUT_MS } from '@/lib/idle-timeout'
import PosNavTabs from '@/components/pos/pos-nav-tabs'
import ConnectionIndicator from '@/components/connection/connection-indicator'
import OfflineBanner from '@/components/connection/offline-banner'
import Link from 'next/link'
import { LayoutDashboard, Fingerprint, BookOpen } from 'lucide-react'

export default async function PosAuthenticatedLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const cookieStore = await cookies()
  const token = cookieStore.get('accessToken')?.value
  const payload = token ? await verifyAccessTokenCached(token) : null

  if (!payload) {
    // Lihat alasan yang sama di layout backoffice: tanda tangan sah + payload ditolak
    // = sesinya direbut perangkat lain.
    if (token && (await verifyAccessTokenSignatureOnly(token))) {
      redirect('/api/auth/session-ended?from=pos')
    }
    redirect('/pos/login')
  }

  const canSwitch = canSelectPosBranch(payload)

  if (canSwitch && !cookieStore.get('posBranchId')?.value) {
    redirect('/pos/select-branch')
  }

  const branchName = getPosBranchName(payload, cookieStore)

  const sessionId = payload.sessionId
  const userId = payload.userId
  const posBranchId = getPosBranchId(payload, cookieStore)
  // Multi laci Tahap 2: toko 2 laci menampilkan nama laci kasir besar-besar; toko 1 laci null.
  const drawerName = await getCashierDrawerName(posBranchId, userId).catch(() => null)

  async function logoutAction() {
    'use server'
    // Toko 2 laci: logout = keluar dari laci (login lagi → Pilih Laci). Toko 1 laci tidak berubah.
    await leaveDrawerOnLogout(posBranchId, userId)
    // Cabut sesinya, jangan cuma hapus cookie — lihat alasan yang sama di layout backoffice.
    await terminateSession(sessionId, 'LOGOUT')
    const cs = await cookies()
    cs.delete('accessToken')
    cs.delete('posBranchId')
    cs.delete('posBranchName')
    redirect('/pos/login')
  }

  async function idleLogoutAction() {
    'use server'
    await leaveDrawerOnLogout(posBranchId, userId)
    await terminateSession(sessionId, 'IDLE')
    const cs = await cookies()
    cs.delete('accessToken')
    cs.delete('posBranchId')
    cs.delete('posBranchName')
    redirect('/pos/login?reason=idle')
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background">
      <header className="bg-card border-b border-border px-4 py-3 flex items-center justify-between flex-shrink-0">
        <div>
          <p className="text-base font-bold text-foreground leading-tight">{payload.userName}</p>
          <div className="flex items-center gap-2">
            <p className="text-sm text-muted-foreground">{branchName}</p>
            {drawerName && (
              <span className="rounded-md bg-primary px-2.5 py-0.5 text-base font-bold uppercase tracking-wide text-primary-foreground">
                {drawerName}
              </span>
            )}
            {canSwitch && (
              <Link
                href="/pos/select-branch"
                className="text-xs text-primary hover:underline font-medium"
              >
                Ganti
              </Link>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <ConnectionIndicator />
          <BluetoothPrinterButton />
          {(['OWNER', 'GM'] as const).includes(payload.role as 'OWNER' | 'GM') && (
            <Link
              href="/"
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground border border-border rounded-md px-3 py-1.5 hover:bg-accent transition-colors"
            >
              <LayoutDashboard className="w-4 h-4" />
              Dashboard
            </Link>
          )}
          <Link
            href="/panduan?dari=pos"
            title="Panduan"
            className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground border border-border rounded-md px-3 py-1.5 hover:bg-accent transition-colors"
          >
            <BookOpen className="w-4 h-4" />
            <span className="hidden sm:inline">Panduan</span>
          </Link>
          {/* Kasir tidak pernah masuk backoffice, jadi ini satu-satunya pintu ganti PIN mereka. */}
          <Link
            href="/change-pin"
            title="Ganti PIN"
            className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground border border-border rounded-md px-3 py-1.5 hover:bg-accent transition-colors"
          >
            <Fingerprint className="w-4 h-4" />
            <span className="hidden sm:inline">Ganti PIN</span>
          </Link>
          <LogoutButton logoutAction={logoutAction} />
        </div>
      </header>

      {/* POS dipakai di perangkat bersama yang sering ditinggal terbuka — semua role ikut. */}
      <IdleLogout
        timeoutMs={POS_IDLE_TIMEOUT_MS}
        sessionStartedAt={(payload.iat ?? 0) * 1000 || Date.now()}
        onTimeout={idleLogoutAction}
      />

      <OfflineBanner mode="pos" />

      <PosNavTabs role={payload.role} />

      <main className="flex min-h-0 flex-1 overflow-y-auto [&>*]:min-w-0 [&>*]:w-full">
        {children}
      </main>
    </div>
  )
}
