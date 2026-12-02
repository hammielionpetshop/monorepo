'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { Alert, Badge, Card, EmptyState } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import type { CountBranch, CountProduct, CountScreen } from '../server/counts';

const API = '/api/stock/counts';
const longDate = (iso: string) => new Date(`${iso}T00:00:00+07:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' });

const STATUS: Record<CountProduct['status'], { label: string; tone: 'info' | 'ok' | 'warn' | 'danger' }> = {
  NONE: { label: 'Belum dihitung', tone: 'info' },
  SENDING: { label: 'Sedang dikirim', tone: 'warn' },
  SENT: { label: 'Terkirim', tone: 'ok' },
  FAILED: { label: 'Gagal kirim', tone: 'danger' },
};

function CountDialog({ branch, product, onClose }: { branch: CountBranch; product: CountProduct; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [values, setValues] = useState<Record<number, string>>(
    Object.fromEntries((product.lines ?? []).map((l) => [l.uomId, String(l.qty)])),
  );
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const filled = product.units.filter((u) => (values[u.uomId] ?? '').trim() !== '');
  const valid = filled.length > 0 && filled.every((u) => /^\d+$/.test(values[u.uomId].trim()));
  const total = valid ? filled.reduce((s, u) => s + Number(values[u.uomId]) * u.ratio, 0) : null;
  const base = product.units.find((u) => u.ratio === 1)?.name ?? 'satuan dasar';

  async function send() {
    setBusy(true);
    const res = await postJson(API, {
      kind: 'submit', branchId: branch.branchId, productId: product.productId,
      lines: filled.map((u) => ({ uomId: u.uomId, qty: Number(values[u.uomId]) })),
    });
    setBusy(false);
    setConfirm(false);
    if (!res.ok) {
      toast(res.error ?? 'Gagal mengirim.', 'danger');
      router.refresh();
      return;
    }
    toast('Hitungan terkirim.', 'ok');
    onClose();
    router.refresh();
  }

  return (
    <>
      <Dialog open dismissible={false} onClose={onClose} title={product.name} footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Tutup</Button>
          <Button disabled={!valid} onClick={() => setConfirm(true)}>Kirim hitungan</Button>
        </div>
      }>
        <div className="space-y-3">
          <p className="text-sm text-ink-muted">Hitung barang yang ada di toko/gudang lalu isi jumlahnya. Satuan yang tidak ada boleh dikosongkan; barang habis isi 0.</p>
          {product.units.map((u) => (
            <Field key={u.uomId} id={`count-${u.uomId}`} label={u.ratio > 1 ? `${u.name} (isi ${u.ratio} ${base})` : u.name}>
              <Input id={`count-${u.uomId}`} type="number" min={0} inputMode="numeric" value={values[u.uomId] ?? ''}
                onChange={(e) => setValues({ ...values, [u.uomId]: e.target.value })} />
            </Field>
          ))}
          {total != null && <p className="text-sm">Jumlah: <b>{total} {base}</b></p>}
        </div>
      </Dialog>
      {confirm && (
        <Dialog open dismissible={false} onClose={() => setConfirm(false)} title="Kirim hitungan?" footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirm(false)}>Periksa lagi</Button>
            <Button loading={busy} onClick={send}>Ya, kirim</Button>
          </div>
        }>
          <p className="text-sm">{product.name}: <b>{total} {base}</b>. Sesudah terkirim hitungan tidak bisa diubah; kantor yang memutuskan bila perlu dihitung ulang.</p>
        </Dialog>
      )}
    </>
  );
}

export function CountView({ screen }: { screen: CountScreen }) {
  const [picked, setPicked] = useState<{ branch: CountBranch; product: CountProduct } | null>(null);
  const [query, setQuery] = useState('');
  if (!screen.branches.length) {
    return <EmptyState title="Belum ada barang jagaan">Kantor belum membagi barang cabang Anda. Lihat menu Produk Saya.</EmptyState>;
  }
  return (
    <div className="space-y-4">
      <Alert tone="info">
        Periode mulai {longDate(screen.periodStart)} · batas hitung <b>{longDate(screen.deadline)}</b>. Urutan bebas, kirim satu per satu
        segera sesudah barang dihitung. Angka stok sistem sengaja tidak ditampilkan.
      </Alert>
      <Field id="count-q" label="Cari barang"><Input id="count-q" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="nama atau SKU" /></Field>
      {screen.branches.map((b) => {
        const sent = b.products.filter((p) => p.status === 'SENT').length;
        const q = query.trim().toLowerCase();
        const shown = b.products.filter((p) => !q || p.name.toLowerCase().includes(q) || (p.sku ?? '').toLowerCase().includes(q));
        return (
          <Card key={b.branchId}>
            <p className="font-medium">{b.branch} — {sent} dari {b.products.length} barang terkirim</p>
            {!b.open ? (
              <p className="mt-2 text-sm text-ink-muted">SO Bulanan periode ini belum dibuka kantor. Daftar barang Anda tetap bisa dilihat di Produk Saya.</p>
            ) : (
              <ul className="mt-2 text-sm">
                {shown.map((p) => (
                  <li key={p.productId} className="flex items-center justify-between gap-2 border-t border-line py-2">
                    <span>{p.name} <span className="text-ink-muted">{p.sku ?? ''}</span>{p.error && <span className="block text-xs text-danger">{p.error}</span>}</span>
                    <span className="flex items-center gap-2">
                      <Badge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Badge>
                      {(p.status === 'NONE' || p.status === 'FAILED') && <Button size="sm" onClick={() => setPicked({ branch: b, product: p })}>Hitung</Button>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );
      })}
      {picked && <CountDialog branch={picked.branch} product={picked.product} onClose={() => setPicked(null)} />}
    </div>
  );
}
