'use client'

import { useCallback, useState } from 'react'
import { formatRupiah, formatWIB } from '@petshop/shared'
import { RequiredChoiceDialog } from '@/components/ui/required-choice-dialog'
import { NewBadge } from '@/components/ui/new-badge'
import { DRIVER_MONEY_QUESTION_CODE, type DriverMoneyAnswer, type DriverMoneyHit } from '@/lib/services/driver-money-rules'

// Pertanyaan "uangnya dari siapa?" di semua layar pelunasan (POS Kasir dan Back Office). Server yang menentukan kapan bertanya;
// layar cukup menyimpan lewat `send`, dan bila ditanya, jawaban penerima uang dikirim ulang bersama isian yang sama.

type Asking = { hits: DriverMoneyHit[]; resolve: (answer: DriverMoneyAnswer | null) => void }

function QuestionDialog({ hits, onAnswer }: { hits: DriverMoneyHit[]; onAnswer: (answer: DriverMoneyAnswer | null) => void }) {
  // Satu uang toko untuk beberapa nota hanya dijumlah sekali.
  const perStore = new Map<string, { open: number; limit: number }>()
  for (const h of hits) {
    const key = `${h.source}-${h.paymentId}`
    perStore.set(key, { open: (perStore.get(key)?.open ?? 0) + h.open, limit: h.paymentOpen })
  }
  const total = [...perStore.values()].reduce((a, s) => a + Math.min(s.open, s.limit), 0)
  return (
    <RequiredChoiceDialog
      title="Uang ini dari siapa?"
      tone="warning"
      actions={[
        { label: 'Dari konsumen langsung', onClick: () => onAnswer('CUSTOMER'), variant: 'primary' },
        { label: 'Dari driver', onClick: () => onAnswer('DRIVER'), variant: 'primary' },
        { label: 'Kembali, jangan simpan', onClick: () => onAnswer(null) },
      ]}
    >
      <p>
        Driver mencatat menerima <strong className="tabular-nums">{formatRupiah(total)}</strong> untuk {hits.length === 1 ? 'nota ini' : `${hits.length} nota ini`}.
        {' '}Uang yang Anda terima sekarang dari siapa? <NewBadge feature="fitur/uang-driver-tanya-tandai" />
      </p>
      <ul className="max-h-40 space-y-1 overflow-y-auto rounded-md bg-muted/50 px-3 py-2 text-xs">
        {hits.map((h) => (
          <li key={h.key}>
            <span className="font-medium">{h.trxNumber}</span> · {h.store} · {h.methodLabel} <span className="tabular-nums">{formatRupiah(h.open)}</span>
            <span className="block text-muted-foreground">{h.carrierName ?? 'Driver'} · {h.tripNumber} · {formatWIB(h.recordedAt)}</span>
          </li>
        ))}
      </ul>
      <ul className="ml-4 list-disc text-xs text-muted-foreground">
        <li><strong>Dari konsumen langsung</strong>: konsumen sendiri yang membayar kepada Anda. Finance akan memeriksa uang yang dicatat driver.</li>
        <li><strong>Dari driver</strong>: driver menyerahkan uang toko itu kepada Anda. Finance tidak menagihnya lagi ke driver.</li>
      </ul>
    </RequiredChoiceDialog>
  )
}

export type QuestionedResponse = { ok: boolean; status: number; data: any }

/**
 * `send` menyimpan pelunasan. Bila server bertanya, jendela pertanyaan muncul lalu pelunasan dikirim ulang dengan jawabannya.
 * Hasil `null` = penerima uang menekan Kembali, tidak ada yang tersimpan.
 */
export function useDriverMoneyQuestion() {
  const [asking, setAsking] = useState<Asking | null>(null)
  const send = useCallback(async (url: string, body: Record<string, unknown>): Promise<QuestionedResponse | null> => {
    let driverMoney: { answer: DriverMoneyAnswer; keys: string[] } | undefined
    for (;;) {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, driverMoney }) })
      const data = await res.json().catch(() => ({}))
      if (res.status !== 409 || data.code !== DRIVER_MONEY_QUESTION_CODE) return { ok: res.ok, status: res.status, data }
      const hits = data.hits as DriverMoneyHit[]
      const answer = await new Promise<DriverMoneyAnswer | null>((resolve) => setAsking({ hits, resolve }))
      setAsking(null)
      if (!answer) return null
      driverMoney = { answer, keys: hits.map((h) => h.key) }
    }
  }, [])
  return { send, dialog: asking ? <QuestionDialog hits={asking.hits} onAnswer={asking.resolve} /> : null }
}
