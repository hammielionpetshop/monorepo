'use client'

import { RequiredChoiceDialog } from '@/components/ui/required-choice-dialog'

/** Pesan gagal PO Internal: tetap tampil sampai kasir menekan tombolnya, tidak hilang sendiri. */
export function InternalOrderErrorDialog({
  title,
  message,
  onClose,
}: {
  title: string
  message: string
  onClose: () => void
}) {
  return (
    <RequiredChoiceDialog
      title={title}
      tone="danger"
      actions={[{ label: 'Saya mengerti', onClick: onClose }]}
    >
      <p className="text-base leading-relaxed text-foreground">{message}</p>
      <p className="mt-3 text-sm text-muted-foreground">Isi PO di layar ini tidak hilang.</p>
    </RequiredChoiceDialog>
  )
}
