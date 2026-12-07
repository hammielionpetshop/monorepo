'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { DataList } from '@/components/ui/data-list';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { HoldButton } from '@/components/ui/hold-button';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert, Badge, Card, EmptyState } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { REASON_MAX, REASON_MIN, periodLabel } from '../rules/promo';
import type { OfficeScreen, ProductView } from '../server/office';
import type { PosProduct } from '../server/data';
import { rupiah } from './format';

const STATE_TONE: Record<string, 'info' | 'ok' | 'warn' | 'danger'> = { ACTIVE: 'ok', WAITING_RATE: 'warn', INACTIVE: 'danger', NOT_STARTED: 'info' };

function ProductDialog({ screen, product, onClose }: { screen: OfficeScreen; product: ProductView | null; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<PosProduct[]>([]);
  const [pos, setPos] = useState<PosProduct | null>(null);
  const [targets, setTargets] = useState<Record<number, string>>(
    Object.fromEntries((product?.current?.active ? product.current.targets : []).map((t) => [t.branchId, String(t.targetPcs)])),
  );
  const [positions, setPositions] = useState<number[]>(product?.positionIds ?? []);
  const periods = product ? [screen.next] : [screen.current, screen.next];
  const [fromPeriod, setFromPeriod] = useState(periods[0]);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  async function search(q: string) {
    setQuery(q);
    if (q.trim().length < 2) return setFound([]);
    const res = await fetch(`/api/promo?kind=products&q=${encodeURIComponent(q)}`, { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    setFound(res.ok ? data.products ?? [] : []);
  }

  async function save() {
    setBusy(true);
    const res = await postJson('/api/promo', {
      kind: 'product.save', promoProductId: product?.id ?? null, posProductId: pos?.id ?? null, fromPeriod, active: true, positionIds: positions,
      targets: Object.entries(targets).filter(([, v]) => v.trim() !== '').map(([branchId, v]) => ({ branchId: Number(branchId), targetPcs: Number(v) })),
      reason,
    });
    setBusy(false);
    if (!res.ok) return toast(res.error ?? 'Gagal menyimpan.', 'danger');
    toast(product ? 'Perubahan tersimpan untuk periode berikutnya.' : 'Produk promo dibuat. Menunggu tarif dari Pemilik/GM.', 'ok');
    onClose();
    router.refresh();
  }

  const unit = pos?.unit ?? product?.unit ?? 'pcs';
  return (
    <Dialog open onClose={onClose} title={product ? `Ubah ${product.name}` : 'Produk promo baru'} footer={
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Batal</Button>
        <Button loading={busy} data-check-required onClick={save}>Simpan</Button>
      </div>
    }>
      <div className="space-y-4">
        {!product && (
          <div data-required data-filled={pos ? 'true' : 'false'} data-required-message="Cari lalu pilih produknya dulu.">
          {pos ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-line p-2">
              <span><b>{pos.name}</b> <span className="text-sm text-ink-muted">{pos.sku ?? ''} · satuan dasar {pos.unit ?? 'pcs'}</span></span>
              <Button size="sm" variant="ghost" onClick={() => setPos(null)}>Ganti</Button>
            </div>
          ) : (
            <Field id="promo-search" label="1. Produk dari daftar produk kasir" hint="Ketik paling sedikit 2 huruf nama atau kode.">
              <Input id="promo-search" value={query} onChange={(e) => search(e.target.value)} />
              <div className="max-h-48 space-y-1 overflow-auto">
                {found.map((p) => (
                  <button key={p.id} type="button" onClick={() => setPos(p)} className="block w-full rounded border border-line p-2 text-left text-sm hover:border-ink-muted">
                    {p.name} <span className="text-ink-muted">{p.sku ?? ''}</span>
                  </button>
                ))}
              </div>
            </Field>
          )}
          </div>
        )}
        <div className="space-y-2">
          <p className="text-sm font-medium">2. Cabang dan target ({unit}, satuan dasar)</p>
          {screen.branches.map((b) => (
            <div key={b.id} className="flex items-center gap-2">
              <span className="w-40 text-sm">{b.name}</span>
              <Input aria-label={`Target ${b.name}`} type="number" min={1} inputMode="numeric" placeholder="kosong = tidak ikut" value={targets[b.id] ?? ''}
                onChange={(e) => setTargets({ ...targets, [b.id]: e.target.value })} />
            </div>
          ))}
        </div>
        <div className="space-y-1">
          <p className="text-sm font-medium">Jabatan yang boleh melapor (tidak dipilih = semua jabatan)</p>
          <div className="flex flex-wrap gap-3">
            {screen.positions.map((p) => (
              <label key={p.id} className="flex items-center gap-1 text-sm">
                <input type="checkbox" checked={positions.includes(p.id)} onChange={(e) => setPositions(e.target.checked ? [...positions, p.id] : positions.filter((x) => x !== p.id))} />
                {p.name}
              </label>
            ))}
          </div>
        </div>
        <Field id="promo-from" label="3. Berlaku mulai periode" required hint={product ? 'Perubahan berlaku periode berikutnya; periode berjalan tidak diubah.' : undefined}>
          <Select id="promo-from" required value={fromPeriod} onChange={(e) => setFromPeriod(e.target.value)}>
            {periods.map((p) => <option key={p} value={p}>{periodLabel(p)}</option>)}
          </Select>
        </Field>
        <Field id="promo-reason" label="Alasan (paling sedikit 10 huruf)" required>
          <Textarea id="promo-reason" rows={2} maxLength={REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)} required minLength={REASON_MIN} />
        </Field>
      </div>
    </Dialog>
  );
}

function StopDialog({ screen, product, onClose }: { screen: OfficeScreen; product: ProductView; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const res = await postJson('/api/promo', { kind: 'product.save', promoProductId: product.id, posProductId: null, fromPeriod: screen.next, active: false, positionIds: [], targets: [], reason });
    setBusy(false);
    if (!res.ok) return toast(res.error ?? 'Gagal menyimpan.', 'danger');
    toast(`Nonaktif mulai ${periodLabel(screen.next)}.`, 'ok');
    onClose();
    router.refresh();
  }
  return (
    <Dialog open onClose={onClose} title={`Nonaktifkan ${product.name}`} footer={
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Batal</Button>
        <Button variant="danger" loading={busy} data-check-required onClick={save}>Nonaktifkan</Button>
      </div>
    }>
      <p className="text-sm text-ink-muted">Produk tetap tersimpan; mulai {periodLabel(screen.next)} tidak bisa dilapori. Periode berjalan tidak berubah.</p>
      <Field id="stop-reason" label="Alasan (paling sedikit 10 huruf)" required>
        <Textarea id="stop-reason" rows={2} maxLength={REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)} required minLength={REASON_MIN} />
      </Field>
    </Dialog>
  );
}

function RateDialog({ screen, product, onClose }: { screen: OfficeScreen; product: ProductView; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const periods = product.hasRate ? [screen.next] : [screen.current, screen.next];
  const [fromPeriod, setFromPeriod] = useState(periods[0]);
  const [met, setMet] = useState('');
  const [unmet, setUnmet] = useState('');
  const [reason, setReason] = useState('');
  const [step, setStep] = useState<1 | 2>(1);
  const [busy, setBusy] = useState(false);
  const totalTarget = product.progress.reduce((s, p) => s + p.targetPcs, 0);
  async function save() {
    setBusy(true);
    const res = await postJson('/api/promo', { kind: 'rate.save', promoProductId: product.id, fromPeriod, rateMet: Number(met), rateUnmet: Number(unmet), reason });
    setBusy(false);
    if (!res.ok) return toast(res.error ?? 'Gagal menyimpan.', 'danger');
    toast(res.data?.draftId ? 'Tarif tersimpan. Draf Papan Perubahan Aturan siap diterbitkan.' : 'Tarif tersimpan.', 'ok');
    onClose();
    router.refresh();
  }
  return (
    <Dialog open onClose={onClose} title={`Isi tarif: ${product.name}`} footer={
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={step === 1 ? onClose : () => setStep(1)}>{step === 1 ? 'Batal' : 'Kembali'}</Button>
        {step === 1
          ? <Button data-check-required onClick={() => setStep(2)}>Lanjut</Button>
          : <HoldButton loading={busy} onClick={save}>Simpan tarif</HoldButton>}
      </div>
    }>
      {step === 1 ? (
        <div className="space-y-3">
          <Field id="rate-met" label={`Tarif per ${product.unit} bila target cabang tercapai (Rp)`} required>
            <Input id="rate-met" type="number" min={1} inputMode="numeric" value={met} onChange={(e) => setMet(e.target.value)} required />
          </Field>
          <Field id="rate-unmet" label={`Tarif per ${product.unit} bila belum tercapai (Rp, boleh 0)`} required>
            <Input id="rate-unmet" type="number" min={0} inputMode="numeric" value={unmet} onChange={(e) => setUnmet(e.target.value)} required />
          </Field>
          <Field id="rate-from" label="Berlaku mulai periode">
            <Select id="rate-from" value={fromPeriod} onChange={(e) => setFromPeriod(e.target.value)}>
              {periods.map((p) => <option key={p} value={p}>{periodLabel(p)}</option>)}
            </Select>
          </Field>
          <Field id="rate-reason" label="Alasan (paling sedikit 10 huruf)" required>
            <Textarea id="rate-reason" rows={2} maxLength={REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)} required minLength={REASON_MIN} />
          </Field>
          {met && totalTarget > 0 && <p className="text-sm text-ink-muted">Perkiraan biaya bila semua target tercapai: {rupiah(Number(met) * totalTarget)} ({totalTarget} {product.unit}).</p>}
        </div>
      ) : (
        <div className="space-y-2">
          <p>{rupiah(Number(met))} per {product.unit} bila target cabang tercapai, {rupiah(Number(unmet))} bila belum, mulai {periodLabel(fromPeriod)}.</p>
          <Alert tone="info">Sesudah simpan, draf pengumuman di Papan Perubahan Aturan disiapkan untuk pelapor di cabang-cabangnya.</Alert>
        </div>
      )}
    </Dialog>
  );
}

/** KIN-L13 Produk Promo + KIN-L19 Capaian per Cabang. */
export function PromoOfficeView({ screen }: { screen: OfficeScreen }) {
  const router = useRouter();
  const [tab, setTab] = useState<'products' | 'progress'>('products');
  const [editing, setEditing] = useState<{ product: ProductView | null } | null>(null);
  const [stopping, setStopping] = useState<ProductView | null>(null);
  const [rating, setRating] = useState<ProductView | null>(null);
  const progressRows = screen.products.flatMap((p) => p.progress.map((g) => ({ key: `${p.id}-${g.branchId}`, product: p, g })));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Select aria-label="Periode" value={screen.period} onChange={(e) => router.push(`/performance/promo?periode=${e.target.value}`)} className="w-auto">
          {screen.periods.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
        </Select>
        <Button variant={tab === 'products' ? 'primary' : 'secondary'} onClick={() => setTab('products')}>Produk Promo</Button>
        <Button variant={tab === 'progress' ? 'primary' : 'secondary'} onClick={() => setTab('progress')}>Capaian per Cabang</Button>
        {screen.can.manage && <Button variant="secondary" onClick={() => setEditing({ product: null })}>Produk baru</Button>}
        <NewBadge feature="/performance/promo" />
      </div>
      {tab === 'products' ? (
        screen.products.length === 0 ? (
          <Card><EmptyState title="Belum ada produk promo pada periode ini.">Produk promo adalah target jual untuk bonus karyawan per pcs, terpisah dari promo diskon kasir.</EmptyState></Card>
        ) : screen.products.map((p) => (
          <Card key={p.id} className="space-y-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-medium">{p.name} <span className="text-sm text-ink-muted">{p.sku ?? ''}</span></p>
                <p className="text-sm text-ink-muted">
                  Pelapor: {p.positions} · tarif {p.rateMet != null ? `${rupiah(p.rateMet)} / ${rupiah(p.rateUnmet ?? 0)} per ${p.unit}` : 'belum diisi'}
                </p>
              </div>
              <div className="flex flex-wrap gap-1">
                {p.onPosPromo && <Badge tone="info">Sedang dipromo di POS</Badge>}
                {!p.posActive && <Badge tone="warn">Produk kasir nonaktif</Badge>}
                <Badge tone={STATE_TONE[p.state]}>{p.stateLabel}</Badge>
              </div>
            </div>
            {p.progress.length > 0 && (
              <ul className="text-sm">
                {p.progress.map((g) => (
                  <li key={g.branchId}>{g.branch}: disetujui <b className="tabular-nums">{g.approvedPcs}</b> dari {g.targetPcs} {p.unit} ({g.percent}%){g.pendingPcs ? ` · menunggu ${g.pendingPcs}` : ''}</li>
                ))}
              </ul>
            )}
            {p.scheduled.length > 0 && <p className="text-sm text-ink-muted">Terjadwal: {p.scheduled.join('; ')}</p>}
            <div className="flex flex-wrap gap-2">
              {screen.can.rate && p.state !== 'INACTIVE' && <Button size="sm" variant={p.state === 'WAITING_RATE' ? 'primary' : 'secondary'} onClick={() => setRating(p)}>Isi tarif</Button>}
              {screen.can.manage && p.state !== 'INACTIVE' && <Button size="sm" variant="secondary" onClick={() => setEditing({ product: p })}>Ubah</Button>}
              {screen.can.manage && p.state !== 'INACTIVE' && <Button size="sm" variant="ghost" onClick={() => setStopping(p)}>Nonaktifkan mulai periode berikutnya</Button>}
            </div>
            {p.history.length > 0 && (
              <details className="text-sm">
                <summary className="cursor-pointer text-ink-muted">Riwayat ({p.history.length})</summary>
                <ul className="mt-1 space-y-1">{p.history.map((h, n) => <li key={n}>{h.text} — <span className="text-ink-muted">{h.reason}</span></li>)}</ul>
              </details>
            )}
          </Card>
        ))
      ) : (
        <DataList rows={progressRows} rowKey={(r) => r.key} empty="Belum ada capaian pada periode ini." columns={[
          { key: 'product', header: 'Produk', primary: true, render: (r) => r.product.name },
          { key: 'branch', header: 'Cabang', render: (r) => r.g.branch },
          { key: 'target', header: 'Target', render: (r) => <span className="tabular-nums">{r.g.targetPcs}</span> },
          { key: 'approved', header: 'Disetujui', render: (r) => <span className="tabular-nums">{r.g.approvedPcs}</span> },
          { key: 'pending', header: 'Menunggu', render: (r) => <span className="tabular-nums">{r.g.pendingPcs}</span> },
          { key: 'percent', header: 'Capaian', render: (r) => <span className="tabular-nums">{r.g.percent}%</span> },
          { key: 'rate', header: 'Tarif yang akan berlaku', render: (r) => (r.g.rateNow != null ? `${rupiah(r.g.rateNow)} (${r.g.met ? 'tercapai' : 'belum'}${r.g.confirmed ? ', dipastikan' : ''})` : 'menunggu tarif') },
        ]} />
      )}
      <p className="text-xs text-ink-muted">Periode {screen.periodText}. Tercapai atau belum dipastikan per cabang di Kantor › Rapor › Tetapkan Rapor; sebelum dipastikan angka di atas sementara.</p>
      {editing && <ProductDialog screen={screen} product={editing.product} onClose={() => setEditing(null)} />}
      {stopping && <StopDialog screen={screen} product={stopping} onClose={() => setStopping(null)} />}
      {rating && <RateDialog screen={screen} product={rating} onClose={() => setRating(null)} />}
    </div>
  );
}
