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

const RECOUNT: Record<NonNullable<CountProduct['recount']>['status'], { label: string; tone: 'info' | 'ok' | 'warn' | 'danger' }> = {
  WANTED: { label: 'Hitung ulang diminta', tone: 'warn' },
  SENDING: { label: 'Hitung ulang dikirim', tone: 'warn' },
  SENT: { label: 'Hitung ulang terkirim', tone: 'ok' },
  FAILED: { label: 'Hitung ulang gagal kirim', tone: 'danger' },
};

function CountDialog({ branch, product, recount, onClose }: { branch: CountBranch; product: CountProduct; recount: boolean; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  // Hitung ulang tetap buta: isian pertama tidak ditampilkan lagi.
  const [values, setValues] = useState<Record<number, string>>(
    recount ? {} : Object.fromEntries((product.lines ?? []).map((l) => [l.uomId, String(l.qty)])),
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
      kind: recount ? 'recount' : 'submit', branchId: branch.branchId, productId: product.productId,
      lines: filled.map((u) => ({ uomId: u.uomId, qty: Number(values[u.uomId]) })),
    });
    setBusy(false);
    setConfirm(false);
    if (!res.ok) {
      toast(res.error ?? 'Gagal mengirim.', 'danger');
      router.refresh();
      return;
    }
    toast(recount ? 'Hitungan ulang terkirim.' : 'Hitungan terkirim.', 'ok');
    onClose();
    router.refresh();
  }

  return (
    <>
      <Dialog open dismissible={false} onClose={onClose} title={recount ? `Hitung ulang: ${product.name}` : product.name} footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Tutup</Button>
          <Button disabled={!valid} onClick={() => setConfirm(true)}>Kirim hitungan</Button>
        </div>
      }>
        <div className="space-y-3">
          {recount && product.recount?.note && <Alert tone="warn">Kantor meminta hitung ulang: {product.recount.note}</Alert>}
          {product.damagedPending && (
            <Alert tone="warn">Barang ini punya laporan barang rusak yang belum diputuskan kantor. <b>Ikut hitung barang rusaknya</b> (stok belum dipotong).</Alert>
          )}
          <p className="text-sm text-ink-muted">
            {recount ? 'Hitung sekali lagi dengan teliti (cek rak, gudang, dan barang di kasir). ' : ''}
            Hitung barang yang ada di toko/gudang lalu isi jumlahnya. Satuan yang tidak ada boleh dikosongkan; barang habis isi 0.
          </p>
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
          <p className="text-sm">
            {product.name}: <b>{total} {base}</b>.{' '}
            {recount ? 'Ini hitungan ke-2 dan yang terakhir — tidak bisa diubah lagi.' : 'Sesudah terkirim hitungan tidak bisa diubah; kantor yang memutuskan bila perlu dihitung ulang.'}
          </p>
        </Dialog>
      )}
    </>
  );
}

export function CountView({ screen }: { screen: CountScreen }) {
  const [picked, setPicked] = useState<{ branch: CountBranch; product: CountProduct; recount: boolean } | null>(null);
  const [query, setQuery] = useState('');
  if (!screen.branches.length) {
    return <EmptyState title="Belum ada barang untuk dihitung">Kantor belum membagi barang cabang Anda dan belum ada Tugas Hitung Bantuan. Lihat menu Produk Saya.</EmptyState>;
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
        const recountTodo = b.products.filter((p) => p.recount && (p.recount.status === 'WANTED' || p.recount.status === 'FAILED')).length;
        const q = query.trim().toLowerCase();
        const shown = b.products.filter((p) => !q || p.name.toLowerCase().includes(q) || (p.sku ?? '').toLowerCase().includes(q));
        return (
          <Card key={b.branchId}>
            <p className="font-medium">{b.branch} — {sent} dari {b.products.length} barang terkirim</p>
            {recountTodo > 0 && <Alert tone="warn">Kantor meminta <b>{recountTodo} barang</b> dihitung ulang. Cari tanda &quot;Hitung ulang diminta&quot; di bawah.</Alert>}
            {b.recountUnknown && <p className="mt-1 text-xs text-danger">Permintaan hitung ulang dari kantor belum bisa dibaca (kasir tidak terhubung). Buka lagi nanti.</p>}
            {!b.open ? (
              <p className="mt-2 text-sm text-ink-muted">SO Bulanan periode ini belum dibuka kantor. Daftar barang Anda tetap bisa dilihat di Produk Saya.</p>
            ) : (
              <ul className="mt-2 text-sm">
                {shown.map((p) => (
                  <li key={p.productId} className="flex items-center justify-between gap-2 border-t border-line py-2">
                    <span>
                      {p.name} <span className="text-ink-muted">{p.sku ?? ''}</span>
                      {p.help && <span className="block text-xs text-ink-muted">Tugas Hitung Bantuan (barang jagaan kepala gudang)</span>}
                      {p.damagedPending && <span className="block text-xs text-warn-fg">Ada laporan barang rusak menunggu — barang rusaknya ikut dihitung</span>}
                      {p.error && <span className="block text-xs text-danger">{p.error}</span>}
                      {p.recount?.error && <span className="block text-xs text-danger">{p.recount.error}</span>}
                      {p.recount?.status === 'WANTED' && p.recount.dueOn && <span className="block text-xs text-warn-fg">Batas hitung ulang {longDate(p.recount.dueOn)}</span>}
                    </span>
                    <span className="flex items-center gap-2">
                      <Badge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Badge>
                      {(p.status === 'NONE' || p.status === 'FAILED') && <Button size="sm" onClick={() => setPicked({ branch: b, product: p, recount: false })}>Hitung</Button>}
                      {p.recount && <Badge tone={RECOUNT[p.recount.status].tone}>{RECOUNT[p.recount.status].label}</Badge>}
                      {p.recount && (p.recount.status === 'WANTED' || p.recount.status === 'FAILED') && (
                        <Button size="sm" onClick={() => setPicked({ branch: b, product: p, recount: true })}>Hitung ulang</Button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );
      })}
      {picked && <CountDialog branch={picked.branch} product={picked.product} recount={picked.recount} onClose={() => setPicked(null)} />}
    </div>
  );
}
