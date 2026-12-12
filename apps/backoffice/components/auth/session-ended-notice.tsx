'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { Clock, Lock, MonitorSmartphone } from 'lucide-react'
import { cashierLockText } from '@/lib/attendance-lock-text'

function Notice() {
  const params = useSearchParams()
  const reason = params.get('reason')

  if (reason === 'attendance_locked') {
    const since = params.get('since')
    return (
      <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
        <Lock className="mt-0.5 h-4 w-4 flex-shrink-0" />
        <div>
          <p className="font-semibold">Akun kasir dikunci sementara</p>
          <p className="mt-0.5 text-xs opacity-90">
            {cashierLockText(since && /^\d{4}-\d{2}-\d{2}$/.test(since) ? since : null)}
          </p>
        </div>
      </div>
    )
  }

  if (reason === 'idle') {
    return (
      <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-border bg-muted p-3 text-sm text-foreground">
        <Clock className="mt-0.5 h-4 w-4 flex-shrink-0" />
        <div>
          <p className="font-semibold">Anda keluar otomatis</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Tidak ada aktivitas terlalu lama. Silakan masuk kembali.
          </p>
        </div>
      </div>
    )
  }

  if (reason !== 'taken_over') return null

  return (
    <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200">
      <MonitorSmartphone className="mt-0.5 h-4 w-4 flex-shrink-0" />
      <div>
        <p className="font-semibold">Akun Anda dipakai di perangkat lain</p>
        <p className="mt-0.5 text-xs opacity-90">
          Satu akun hanya bisa aktif di satu perangkat. Kalau bukan Anda yang melakukannya,
          segera ganti password Anda setelah masuk.
        </p>
      </div>
    </div>
  )
}

/**
 * Alasan kenapa seseorang mendarat di halaman login.
 *
 * Tanpa ini, sesi yang direbut perangkat lain terlihat sama persis dengan sesi yang habis
 * sendiri: orangnya tiba-tiba ada di halaman login tanpa tahu apa-apa — termasuk saat akunnya
 * benar-benar dipakai orang lain.
 *
 * `useSearchParams` wajib di dalam Suspense agar halaman login tetap bisa dirender statis.
 */
export default function SessionEndedNotice() {
  return (
    <Suspense fallback={null}>
      <Notice />
    </Suspense>
  )
}
