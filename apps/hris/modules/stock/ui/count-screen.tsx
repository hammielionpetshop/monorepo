'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert, Badge, Card, EmptyState } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';
import { postJson } from '@/lib/post-json';
import type { CountBranch, CountProduct, CountScreen } from '../server/counts';

const API = '/api/stock/counts';
const longDate = (iso: string) => new Date(`${iso}T00:00:00+07:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' });
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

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

/** Tindakan yang masih ditunggu dari orang ini untuk barang itu: hitung pertama, hitung ulang, atau tidak ada. */
const needsCount = (p: CountProduct) => p.status === 'NONE' || p.status === 'FAILED';
const needsRecount = (p: CountProduct) => !!p.recount && (p.recount.status === 'WANTED' || p.recount.status === 'FAILED');
const todo = (p: CountProduct) => needsCount(p) || needsRecount(p);

type Filter = 'TODO' | 'RECOUNT' | 'SENT' | 'ALL';
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'TODO', label: 'Belum dihitung' },
  { key: 'RECOUNT', label: 'Hitung ulang' },
  { key: 'SENT', label: 'Sudah terkirim' },
  { key: 'ALL', label: 'Semua' },
];
const filterOf: Record<Filter, (p: CountProduct) => boolean> = {
  TODO: todo,
  RECOUNT: needsRecount,
  SENT: (p) => !todo(p) && p.status !== 'NONE',
  ALL: () => true,
};

const matches = (p: CountProduct, q: string) =>
  !q || p.name.toLowerCase().includes(q) || (p.sku ?? '').toLowerCase().includes(q) || p.barcodes.some((b) => b.toLowerCase().includes(q));
const exactCode = (p: CountProduct, code: string) => {
  const c = code.trim().toLowerCase();
  return !!c && ((p.sku ?? '').toLowerCase() === c || p.barcodes.some((b) => b.toLowerCase() === c));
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
  const step = (uomId: number, delta: number) => {
    const now = /^\d+$/.test((values[uomId] ?? '').trim()) ? Number(values[uomId]) : 0;
    setValues({ ...values, [uomId]: String(Math.max(0, now + delta)) });
  };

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
              <div className="flex items-center gap-2">
                <Button variant="secondary" className="min-h-14 w-14 text-2xl" aria-label={`Kurangi ${u.name}`} onClick={() => step(u.uomId, -1)}>−</Button>
                <Input id={`count-${u.uomId}`} type="number" min={0} inputMode="numeric" pattern="[0-9]*" enterKeyHint="done"
                  className="min-h-14 flex-1 text-center text-2xl font-semibold" value={values[u.uomId] ?? ''}
                  onChange={(e) => setValues({ ...values, [u.uomId]: e.target.value })} />
                <Button variant="secondary" className="min-h-14 w-14 text-2xl" aria-label={`Tambah ${u.name}`} onClick={() => step(u.uomId, 1)}>+</Button>
              </div>
            </Field>
          ))}
          {total != null && <p className="text-base">Jumlah: <b>{total} {base}</b></p>}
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

// Kamera HP: memakai BarcodeDetector bawaan browser (Chrome Android). Browser tanpa fitur ini → tombolnya tidak tampil.
type Detector = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type DetectorCtor = new (opts?: { formats?: string[] }) => Detector;
const detectorCtor = (): DetectorCtor | null =>
  typeof window !== 'undefined' && 'BarcodeDetector' in window ? (window as unknown as { BarcodeDetector: DetectorCtor }).BarcodeDetector : null;

function ScanDialog({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  // Simpan onCode di ref supaya kamera tidak dibuka ulang setiap layar induk digambar ulang.
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;
  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;
    const Ctor = detectorCtor();
    (async () => {
      if (!Ctor) return setError('HP ini belum mendukung scan kamera. Ketik barcode atau nama barang di kotak cari.');
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      } catch {
        return setError('Kamera tidak bisa dibuka. Izinkan kamera untuk HRIS di pengaturan browser, atau ketik barcode di kotak cari.');
      }
      if (stopped || !video.current) return;
      video.current.srcObject = stream;
      await video.current.play().catch(() => undefined);
      const detector = new Ctor({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'] });
      const tick = async () => {
        if (stopped || !video.current) return;
        const found = await detector.detect(video.current).catch(() => []);
        const code = found.find((f) => f.rawValue.trim())?.rawValue.trim();
        if (code) {
          stopped = true;
          onCodeRef.current(code);
          return;
        }
        timer = setTimeout(tick, 250);
      };
      tick();
    })();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  return (
    <Dialog open dismissible={false} onClose={onClose} title="Scan barcode barang" footer={
      <div className="flex justify-end"><Button variant="secondary" onClick={onClose}>Tutup</Button></div>
    }>
      {error ? <Alert tone="warn">{error}</Alert> : (
        <div className="space-y-2">
          <video ref={video} className="aspect-[4/3] w-full rounded-lg bg-black object-cover" muted playsInline />
          <p className="text-sm text-ink-muted">Arahkan kamera ke barcode di kemasan barang. Barang terbuka otomatis bila ketemu.</p>
        </div>
      )}
    </Dialog>
  );
}

function ProgressBar({ done, total }: { done: number; total: number }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="h-3 w-full overflow-hidden rounded-full bg-canvas" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${pct}%` }} />
    </div>
  );
}

function ProductRow({ p, onPick }: { p: CountProduct; onPick: (recount: boolean) => void }) {
  const action = needsRecount(p) ? 'recount' : needsCount(p) ? 'count' : null;
  return (
    <li className="border-t border-line py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0">
          <span className="block font-medium">{p.name}</span>
          <span className="block text-xs text-ink-muted">{[p.sku, ...p.barcodes.filter((b) => b !== p.sku)].filter(Boolean).join(' · ')}</span>
          {p.help && <span className="block text-xs text-ink-muted">Tugas Hitung Bantuan (barang jagaan kepala gudang)</span>}
          {p.damagedPending && <span className="block text-xs text-warn-fg">Ada laporan barang rusak menunggu — barang rusaknya ikut dihitung</span>}
          {p.error && <span className="block text-xs text-danger">{p.error}</span>}
          {p.recount?.error && <span className="block text-xs text-danger">{p.recount.error}</span>}
          {p.recount?.status === 'WANTED' && p.recount.dueOn && <span className="block text-xs text-warn-fg">Batas hitung ulang {longDate(p.recount.dueOn)}</span>}
          <span className="mt-1 flex flex-wrap gap-1">
            <Badge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Badge>
            {p.recount && <Badge tone={RECOUNT[p.recount.status].tone}>{RECOUNT[p.recount.status].label}</Badge>}
          </span>
        </span>
        {action && (
          <Button className="shrink-0" onClick={() => onPick(action === 'recount')}>{action === 'recount' ? 'Hitung ulang' : 'Hitung'}</Button>
        )}
      </div>
    </li>
  );
}

function BranchCard({ b, screen, query, onPick }: {
  b: CountBranch; screen: CountScreen; query: string; onPick: (product: CountProduct, recount: boolean) => void;
}) {
  const sent = b.products.filter((p) => p.status === 'SENT').length;
  const recountTodo = b.products.filter(needsRecount).length;
  const left = b.products.filter(todo).length;
  const [filter, setFilter] = useState<Filter>(left > 0 ? (recountTodo > 0 ? 'RECOUNT' : 'TODO') : 'ALL');
  const q = query.trim().toLowerCase();
  // Saat mencari, semua barang ikut dicari (filter tidak menyembunyikan hasil cari).
  const shown = b.products.filter((p) => (q ? matches(p, q) : filterOf[filter](p)));
  const groups = new Map<string, CountProduct[]>();
  for (const p of shown) groups.set(p.category ?? 'Tanpa kategori', [...(groups.get(p.category ?? 'Tanpa kategori') ?? []), p]);
  const daysLeft = daysBetween(screen.today, screen.deadline);
  const countOf = (f: Filter) => b.products.filter(filterOf[f]).length;

  return (
    <Card>
      <p className="font-medium">{b.branch}{b.soNumber ? <span className="text-ink-muted"> · {b.soNumber}</span> : null}</p>
      {b.open && (
        <div className="mt-2 space-y-1">
          <ProgressBar done={sent} total={b.products.length} />
          <p className="text-sm">
            <b>{sent}</b> dari {b.products.length} barang terkirim · sisa <b>{left}</b> barang ·{' '}
            {daysLeft > 0 ? <>sisa <b>{daysLeft} hari</b></> : daysLeft === 0 ? <b>hari ini batas terakhir</b> : <b className="text-danger">lewat batas</b>}
          </p>
        </div>
      )}
      {recountTodo > 0 && <div className="mt-2"><Alert tone="warn">Kantor meminta <b>{recountTodo} barang</b> dihitung ulang. Pilih &quot;Hitung ulang&quot; di bawah.</Alert></div>}
      {b.recountUnknown && <p className="mt-1 text-xs text-danger">Permintaan hitung ulang dari kantor belum bisa dibaca (kasir tidak terhubung). Buka lagi nanti.</p>}
      {!b.open ? (
        <p className="mt-2 text-sm text-ink-muted">SO Bulanan periode ini belum dibuka kantor. Daftar barang Anda tetap bisa dilihat di Produk Saya.</p>
      ) : (
        <>
          {!q && (
            <div className="mt-3 flex flex-wrap gap-2" role="tablist">
              {FILTERS.map((f) => (
                <button key={f.key} type="button" role="tab" aria-selected={filter === f.key} onClick={() => setFilter(f.key)}
                  className={cn('min-h-9 rounded-full border px-3 text-sm', filter === f.key ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-surface')}>
                  {f.label} ({countOf(f.key)})
                </button>
              ))}
            </div>
          )}
          {!shown.length ? (
            <p className="mt-3 text-sm text-ink-muted">
              {q ? 'Tidak ada barang jagaan Anda yang cocok.' : filter === 'TODO' ? 'Semua barang sudah dihitung. Terima kasih!' : 'Tidak ada barang di sini.'}
            </p>
          ) : (
            [...groups].map(([category, products]) => (
              <div key={category} className="mt-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{category} ({products.length})</p>
                <ul className="text-sm">
                  {products.map((p) => <ProductRow key={p.productId} p={p} onPick={(recount) => onPick(p, recount)} />)}
                </ul>
              </div>
            ))
          )}
        </>
      )}
    </Card>
  );
}

export function CountView({ screen }: { screen: CountScreen }) {
  const toast = useToast();
  const [picked, setPicked] = useState<{ branch: CountBranch; product: CountProduct; recount: boolean } | null>(null);
  const [query, setQuery] = useState('');
  const [scanning, setScanning] = useState(false);
  const [canScan, setCanScan] = useState(false);
  useEffect(() => setCanScan(!!detectorCtor() && !!navigator.mediaDevices?.getUserMedia), []);

  if (!screen.branches.length) {
    return <EmptyState title="Belum ada barang untuk dihitung">Kantor belum membagi barang cabang Anda dan belum ada Tugas Hitung Bantuan. Lihat menu Produk Saya.</EmptyState>;
  }

  /** Barcode/SKU persis (dari kamera atau alat scan + Enter) → langsung buka barang itu bila masih perlu dihitung. */
  function openByCode(code: string): boolean {
    for (const b of screen.branches) {
      if (!b.open) continue;
      const p = b.products.find((x) => exactCode(x, code));
      if (!p) continue;
      if (needsRecount(p)) setPicked({ branch: b, product: p, recount: true });
      else if (needsCount(p)) setPicked({ branch: b, product: p, recount: false });
      else toast(`${p.name} sudah terkirim.`, 'info');
      return true;
    }
    return false;
  }

  return (
    <div className="space-y-4">
      {screen.baseline && (
        <Alert tone="info" title="SO Dasar">
          SO bulan ini adalah SO pertama sesudah barang dibagi ke penjaga. Angka yang disetujui kantor menjadi stok awal yang
          disepakati — <b>tidak ada potongan</b>. Tetap hitung dengan teliti: mulai bulan depan selisih ditanggung penjaga.
        </Alert>
      )}
      <Alert tone="info">
        Periode mulai {longDate(screen.periodStart)} · batas hitung <b>{longDate(screen.deadline)}</b>. Urutan bebas, kirim satu per satu
        segera sesudah barang dihitung. Angka stok sistem sengaja tidak ditampilkan.
      </Alert>
      <form className="flex items-end gap-2" onSubmit={(e) => {
        e.preventDefault();
        if (openByCode(query)) setQuery('');
      }}>
        <div className="flex-1">
          <Field id="count-q" label="Cari barang">
            <Input id="count-q" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="nama, SKU, atau barcode" enterKeyHint="search" />
          </Field>
        </div>
        {query && <Button variant="ghost" onClick={() => setQuery('')}>Hapus</Button>}
        {canScan && <Button variant="secondary" onClick={() => setScanning(true)}>Scan</Button>}
        <NewBadge feature="fitur/hitung-so-nyaman" className="mb-3" />
      </form>
      {screen.branches.map((b) => (
        <BranchCard key={b.branchId} b={b} screen={screen} query={query} onPick={(product, recount) => setPicked({ branch: b, product, recount })} />
      ))}
      {scanning && (
        <ScanDialog onClose={() => setScanning(false)} onCode={(code) => {
          setScanning(false);
          if (!openByCode(code)) {
            setQuery(code);
            toast(`Barcode ${code} bukan barang jagaan Anda.`, 'danger');
          }
        }} />
      )}
      {picked && <CountDialog branch={picked.branch} product={picked.product} recount={picked.recount} onClose={() => setPicked(null)} />}
    </div>
  );
}
