'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Alert, Badge, Card, EmptyState } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { RECEIPT_NO_MAX, bonusFor, dayMonth } from '../rules/promo';
import type { MyReportsScreen, ReceiptChoice, ReportOption, ReportOptions } from '../server/reports';
import { rupiah } from './format';

const STATUS_TONE: Record<string, 'info' | 'ok' | 'danger' | 'warn'> = { PENDING: 'info', APPROVED: 'ok', REJECTED: 'danger', CANCELLED: 'warn' };

async function getJson<T>(url: string): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const res = await fetch(url, { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    return res.ok ? { ok: true, data: data as T } : { ok: false, error: data.error ?? 'Gagal memuat.' };
  } catch {
    return { ok: false, error: 'Terjadi kesalahan jaringan, silakan coba lagi.' };
  }
}

/** KIN-L16 Lapor Penjualan Promo: tanggal + produk → nota → jumlah + foto → periksa. */
function ReportWizard({ today, onDone }: { today: string; onDone: () => void }) {
  const toast = useToast();
  const [date, setDate] = useState(today);
  const [options, setOptions] = useState<ReportOptions | null>(null);
  const [product, setProduct] = useState<ReportOption | null>(null);
  const [receipts, setReceipts] = useState<{ receipts: ReceiptChoice[]; linked: boolean } | null>(null);
  const [receiptNo, setReceiptNo] = useState('');
  const [typed, setTyped] = useState(false);
  const [qty, setQty] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [busy, setBusy] = useState(false);

  async function loadOptions(value: string) {
    setDate(value);
    setOptions(null);
    setProduct(null);
    if (!value) return;
    setBusy(true);
    const res = await getJson<ReportOptions>(`/api/promo?kind=options&date=${value}`);
    setBusy(false);
    if (!res.ok) return toast(res.error, 'danger');
    setOptions(res.data);
  }

  async function pickProduct(p: ReportOption) {
    setProduct(p);
    setBusy(true);
    const res = await getJson<{ receipts: ReceiptChoice[]; linked: boolean }>(`/api/promo?kind=receipts&date=${date}&productId=${p.id}`);
    setBusy(false);
    if (!res.ok) return toast(res.error, 'danger');
    setReceipts(res.data);
    setTyped(!res.data.receipts.length);
    setStep(2);
  }

  function pickReceipt(r: ReceiptChoice) {
    setReceiptNo(r.receiptNo);
    setQty(r.pcs > 0 ? String(r.pcs) : '');
    setTyped(false);
    setStep(3);
  }

  async function send() {
    if (!product) return;
    const form = new FormData();
    form.set('receiptOn', date);
    form.set('promoProductId', String(product.id));
    form.set('receiptNo', receiptNo);
    form.set('qty', qty);
    if (photo) form.set('photo', photo);
    setBusy(true);
    const res = await postJson('/api/promo/report', form);
    setBusy(false);
    if (!res.ok) return toast(res.error ?? 'Gagal mengirim.', 'danger');
    const flags = (res.data?.flags as string[] | undefined) ?? [];
    toast(flags.length ? `Terkirim, bertanda untuk pemeriksa: ${flags.join(', ')}.` : 'Laporan promo terkirim. Menunggu diperiksa.', flags.length ? 'danger' : 'ok');
    onDone();
  }

  const pcs = Number(qty);
  const late = options?.late ?? false;
  const cut = options?.cutPercent ?? 50;
  return (
    <Card className="space-y-4">
      {step === 1 && (
        <>
          <Field id="promo-date" label="Tanggal nota" hint="Nota boleh dari hari sebelumnya.">
            <Input id="promo-date" type="date" value={date} max={today} onChange={(e) => loadOptions(e.target.value)} />
          </Field>
          {!options && <Button loading={busy} onClick={() => loadOptions(date)}>Lihat produk promo</Button>}
          {options?.error && <Alert tone="warn">{options.error}</Alert>}
          {options && !options.error && (
            <div className="space-y-2">
              {options.late && <Alert tone="warn">Lewat {options.normalUntil ? `batas ${dayMonth(options.normalUntil)}` : 'batas lapor'}: bonus dipotong {options.cutPercent}%.</Alert>}
              <p className="text-sm text-ink-muted">Produk promo di {options.branch ?? 'cabang Anda'} pada tanggal itu:</p>
              {options.products.map((p) => (
                <button key={p.id} type="button" onClick={() => pickProduct(p)} className="block w-full rounded-card border border-line bg-surface p-3 text-left hover:border-ink-muted">
                  <span className="font-medium">{p.name}</span>
                  <span className="block text-sm text-ink-muted">{rupiah(p.rateMet)}/{p.unit} bila target cabang tercapai, {rupiah(p.rateUnmet)} bila belum · target cabang {p.targetPcs} {p.unit}</span>
                  {p.onPosPromo && <Badge tone="info">Sedang dipromo di POS</Badge>}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {step === 2 && product && receipts && (
        <>
          <p className="font-medium">{product.name} · nota {dayMonth(date)}</p>
          {!receipts.linked && <Alert tone="warn">Cabang Anda belum tertaut ke kasir; ketik nomor nota.</Alert>}
          {receipts.receipts.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm text-ink-muted">Pilih nota yang memuat produk ini:</p>
              {receipts.receipts.map((r) => (
                <button key={r.transactionId} type="button" disabled={r.reported} onClick={() => pickReceipt(r)}
                  className="flex w-full items-center justify-between rounded-card border border-line bg-surface p-3 text-left disabled:opacity-50">
                  <span><span className="font-medium tabular-nums">{r.receiptNo}</span> <span className="text-sm text-ink-muted">{r.time}</span></span>
                  <span className="text-sm">{r.reported ? 'sudah dilaporkan' : r.voided ? 'nota dibatalkan' : `${r.pcs} ${product.unit}`}</span>
                </button>
              ))}
            </div>
          )}
          {typed ? (
            <Field id="promo-no" label="Nomor nota" required hint="Nota yang tidak ada di daftar akan ditandai untuk pemeriksa.">
              <Input id="promo-no" value={receiptNo} maxLength={RECEIPT_NO_MAX} onChange={(e) => setReceiptNo(e.target.value)} required />
            </Field>
          ) : (
            <Button variant="ghost" onClick={() => setTyped(true)}>Nota tidak ada di daftar? Ketik nomornya</Button>
          )}
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setStep(1)}>Kembali</Button>
            {typed && <Button data-check-required onClick={() => setStep(3)}>Lanjut</Button>}
          </div>
        </>
      )}
      {step === 3 && product && (
        <>
          <p className="font-medium">{product.name} · nota {receiptNo}</p>
          <Field id="promo-qty" label={`Jumlah ${product.unit} yang Anda jual`} required>
            <Input id="promo-qty" type="number" inputMode="numeric" min={1} value={qty} onChange={(e) => setQty(e.target.value)} required />
          </Field>
          <Field id="promo-photo" label="Foto struk (tidak wajib)">
            <Input id="promo-photo" type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
          </Field>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setStep(2)}>Kembali</Button>
            <Button disabled={qty !== '' && !(Number.isInteger(pcs) && pcs > 0)} data-check-required onClick={() => setStep(4)}>Periksa</Button>
          </div>
        </>
      )}
      {step === 4 && product && (
        <>
          <p>
            {pcs} {product.unit} {product.name}, nota {receiptNo} tanggal {dayMonth(date)}. Perkiraan bonus {rupiah(bonusFor(pcs, product.rateMet, late, cut))} bila
            target cabang tercapai, {rupiah(bonusFor(pcs, product.rateUnmet, late, cut))} bila belum.
          </p>
          {late && <Alert tone="warn">Lewat batas lapor: bonus dipotong {cut}%.</Alert>}
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setStep(3)}>Kembali</Button>
            <Button loading={busy} onClick={send}>Kirim</Button>
          </div>
        </>
      )}
    </Card>
  );
}

/** KIN-L17 Laporan Promo Saya + tombol lapor. */
export function PromoReportsView({ screen }: { screen: MyReportsScreen }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  async function cancel(id: number) {
    setBusyId(id);
    const res = await postJson('/api/promo', { kind: 'report.cancel', reportId: id });
    setBusyId(null);
    if (!res.ok) return toast(res.error ?? 'Gagal membatalkan.', 'danger');
    toast('Laporan dibatalkan. Nota itu bisa dilapor ulang.', 'ok');
    router.refresh();
  }
  return (
    <div className="space-y-4">
      {screen.canReport && (open
        ? <ReportWizard today={screen.today} onDone={() => { setOpen(false); router.refresh(); }} />
        : <Button onClick={() => setOpen(true)}>Lapor penjualan promo</Button>)}
      <p className="text-sm text-ink-muted">
        Lapor paling lambat {screen.reportDays} hari sesudah tanggal nota (sampai 23.59). Lewat itu tetap diterima dan bonusnya dipotong {screen.cutPercent}%.
      </p>
      {screen.reports.length === 0 ? (
        <Card><EmptyState title="Belum ada laporan promo.">Laporan yang Anda kirim tampil di sini beserta statusnya.</EmptyState></Card>
      ) : screen.reports.map((r) => (
        <Card key={r.id} className="space-y-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-medium">{r.product}</p>
              <p className="text-sm text-ink-muted">Nota {r.receiptNo} · {r.receiptText}</p>
            </div>
            <div className="flex flex-wrap gap-1">
              {r.late && <Badge tone="warn">Telat</Badge>}
              <Badge tone={STATUS_TONE[r.status] ?? 'info'}>{r.statusLabel}</Badge>
            </div>
          </div>
          <p className="text-sm">
            {r.qtyApproved != null && r.qtyApproved !== r.qtyClaimed ? <>Klaim {r.qtyClaimed}, disetujui <b>{r.qtyApproved}</b></> : <>Jumlah {r.qtyClaimed}</>}
            {r.official && <> · bonus promo <b>{rupiah(r.official.amount)}</b> ({r.official.label})</>}
            {!r.official && (r.status === 'PENDING' || r.status === 'APPROVED') && <> · perkiraan bonus {rupiah(r.estimateMet)} bila target cabang tercapai, {rupiah(r.estimateUnmet)} bila belum</>}
          </p>
          {r.reason && <p className="text-sm text-ink-muted">Alasan pemeriksa: {r.reason}</p>}
          {r.status === 'PENDING' && <Button size="sm" variant="ghost" loading={busyId === r.id} onClick={() => cancel(r.id)}>Batalkan</Button>}
        </Card>
      ))}
    </div>
  );
}
