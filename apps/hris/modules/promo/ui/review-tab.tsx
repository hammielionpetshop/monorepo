'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Badge, Card, EmptyState } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { REASON_MAX, REASON_MIN } from '../rules/promo';
import type { PromoReviewCard, PromoReviewScreen } from '../server/review';

function DecideDialog({ card, mode, onClose }: { card: PromoReviewCard; mode: 'CORRECT' | 'REJECT'; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [qty, setQty] = useState(String(Math.min(card.qtyClaimed, Math.max(0, card.receipt.pcs - card.receipt.returned)) || ''));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const res = await postJson('/api/promo', { kind: 'report.decide', reportId: card.id, decision: mode, qty: mode === 'CORRECT' ? Number(qty) : null, reason });
    setBusy(false);
    if (!res.ok) return toast(res.error ?? 'Gagal menyimpan.', 'danger');
    toast(mode === 'REJECT' ? 'Laporan ditolak. Pelapor diberi tahu.' : 'Jumlah dikoreksi dan disetujui.', 'ok');
    onClose();
    router.refresh();
  }
  return (
    <Dialog open onClose={onClose} title={mode === 'REJECT' ? 'Tolak laporan promo' : 'Koreksi jumlah'} footer={
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Batal</Button>
        <Button variant={mode === 'REJECT' ? 'danger' : 'primary'} loading={busy} data-check-required onClick={save}>{mode === 'REJECT' ? 'Tolak' : 'Setujui dengan koreksi'}</Button>
      </div>
    }>
      <p className="text-sm">{card.reporter} · {card.product} · nota {card.receiptNo} · klaim {card.qtyClaimed} {card.unit}</p>
      {mode === 'CORRECT' && (
        <Field id="promo-fix" label={`Jumlah disetujui (${card.unit})`} required hint="Klaim awal tetap tersimpan.">
          <Input id="promo-fix" type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} required />
        </Field>
      )}
      <Field id="promo-why" label="Alasan (dibaca pelapor, paling sedikit 10 huruf)" required>
        <Textarea id="promo-why" rows={2} maxLength={REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)} required minLength={REASON_MIN} />
      </Field>
    </Dialog>
  );
}

function ReviewCard({ card, me, onApprove, onDecide, busy }: {
  card: PromoReviewCard; me: number; onApprove?: () => void; onDecide?: (mode: 'CORRECT' | 'REJECT') => void; busy?: boolean;
}) {
  const own = card.employeeId === me;
  return (
    <Card className={`space-y-2 ${card.flagged ? 'border-danger-fg' : ''}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium">{card.product} · {card.qtyClaimed} {card.unit}</p>
          <p className="text-sm text-ink-muted">{card.reporter} · {card.branch} · nota {card.receiptNo} tanggal {card.receiptText} · periode {card.periodText}</p>
        </div>
        <div className="flex flex-wrap gap-1">
          {card.late && <Badge tone="warn">Telat</Badge>}
          {card.flags.map((f) => <Badge key={f.code} tone="danger">{f.label}</Badge>)}
          {!card.decision && <Badge tone={card.flagged ? 'danger' : 'info'}>Menunggu {card.waitingWorkdays} hari kerja</Badge>}
          {card.decision && <Badge tone={card.decision.label === 'Ditolak' ? 'danger' : 'ok'}>{card.decision.label}</Badge>}
        </div>
      </div>
      <p className="text-sm">
        {card.receipt.found
          ? <>Di nota POS: {card.receipt.pcs} {card.unit}{card.receipt.returned ? `, retur ${card.receipt.returned}` : ''}{card.receipt.status && card.receipt.status !== 'COMPLETED' ? ' · nota dibatalkan' : ''}</>
          : 'Nota tidak ditemukan di kasir.'}
      </p>
      {card.sameReceipt.length > 0 && (
        <p className="text-sm text-ink-muted">Laporan lain di nota ini: {card.sameReceipt.map((o) => `${o.product} ${o.qty} (${o.reporter}, ${o.status})`).join('; ')}</p>
      )}
      {card.photoFileId && (
        <a href={`/api/promo/photos/${card.photoFileId}`} target="_blank" rel="noreferrer">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/promo/photos/${card.photoFileId}`} alt="Foto struk" className="max-h-64 rounded border border-line" />
        </a>
      )}
      {card.decision && (
        <p className="text-sm">Disetujui {card.decision.qtyApproved} {card.unit}{card.decision.reason ? ` · ${card.decision.reason}` : ''}</p>
      )}
      {!card.decision && (own
        ? <p className="text-sm text-ink-muted">Laporan Anda sendiri; diperiksa orang lain.</p>
        : (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" loading={busy} onClick={onApprove}>Setujui</Button>
            <Button size="sm" variant="secondary" onClick={() => onDecide?.('CORRECT')}>Koreksi jumlah</Button>
            <Button size="sm" variant="ghost" onClick={() => onDecide?.('REJECT')}>Tolak</Button>
          </div>
        ))}
    </Card>
  );
}

/** Tab Promo di Persetujuan Bonus (KIN-L18): kartu per laporan. Finance tidak melihat tab ini (KIN-25). */
export function PromoReviewTab({ screen }: { screen: PromoReviewScreen }) {
  const router = useRouter();
  const toast = useToast();
  const [view, setView] = useState<'waiting' | 'decided'>('waiting');
  const [deciding, setDeciding] = useState<{ card: PromoReviewCard; mode: 'CORRECT' | 'REJECT' } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  async function approve(card: PromoReviewCard) {
    setBusyId(card.id);
    const res = await postJson('/api/promo', { kind: 'report.decide', reportId: card.id, decision: 'APPROVE', qty: null, reason: null });
    setBusyId(null);
    if (!res.ok) return toast(res.error ?? 'Gagal menyimpan.', 'danger');
    toast('Laporan disetujui.', 'ok');
    router.refresh();
  }
  const waiting = onlyFlagged ? screen.waiting.filter((c) => c.flags.length) : screen.waiting;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={view === 'waiting' ? 'primary' : 'secondary'} onClick={() => setView('waiting')}>Menunggu ({screen.waiting.length})</Button>
        <Button size="sm" variant={view === 'decided' ? 'primary' : 'secondary'} onClick={() => setView('decided')}>Sudah diperiksa · periode {screen.periodText}</Button>
        {view === 'waiting' && (
          <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={onlyFlagged} onChange={(e) => setOnlyFlagged(e.target.checked)} /> Hanya yang bertanda</label>
        )}
      </div>
      {view === 'waiting' ? (
        waiting.length === 0 ? <Card><EmptyState title="Tidak ada laporan promo yang menunggu." /></Card> : (
          <>
            <p className="text-sm text-ink-muted">Tanda tidak menolak otomatis; periksa isi nota. Ditandai merah bila menunggu lebih dari {screen.flagDays} hari kerja.</p>
            {waiting.map((card) => (
              <ReviewCard key={card.id} card={card} me={screen.me} busy={busyId === card.id} onApprove={() => approve(card)} onDecide={(mode) => setDeciding({ card, mode })} />
            ))}
          </>
        )
      ) : screen.decided.length === 0 ? <Card><EmptyState title="Belum ada laporan yang diperiksa pada periode ini." /></Card>
        : screen.decided.map((card) => <ReviewCard key={card.id} card={card} me={screen.me} />)}
      {deciding && <DecideDialog card={deciding.card} mode={deciding.mode} onClose={() => setDeciding(null)} />}
    </div>
  );
}
