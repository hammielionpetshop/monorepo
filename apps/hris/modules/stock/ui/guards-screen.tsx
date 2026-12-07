'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { NewBadge } from '@/components/ui/new-badge';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Alert, Badge, Card, EmptyState } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import type { GuardScreen, SplitPreview } from '../server/guards';

const API = '/api/stock/guards';
const dateText = (iso: string) => new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' });
const dueText = (iso: string) => new Date(`${iso}T00:00:00+07:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', timeZone: 'Asia/Jakarta' });

function SplitDialog({ screen, onClose }: { screen: GuardScreen; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [preview, setPreview] = useState<SplitPreview | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const resplit = screen.initialized;

  async function run(confirm: boolean) {
    setBusy(true);
    const res = await postJson(API, { kind: 'split', branchId: screen.branchId, reason, confirm });
    setBusy(false);
    if (!res.ok) return toast(res.error ?? 'Gagal.', 'danger');
    if (!confirm) return setPreview(res.data?.preview as SplitPreview);
    toast('Pembagian tersimpan.', 'ok');
    onClose();
    router.refresh();
  }

  return (
    <Dialog open dismissible={false} onClose={onClose} title={resplit ? 'Bagi ulang seluruh cabang' : 'Bagi otomatis'} footer={
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Batal</Button>
        {preview
          ? <Button loading={busy} data-check-required onClick={() => run(true)}>Ya, simpan pembagian</Button>
          : <Button loading={busy} onClick={() => run(false)}>Lihat pratinjau</Button>}
      </div>
    }>
      <div className="space-y-3 text-sm">
        <p>
          Dibagi dua putaran dengan <b>pola ular</b> (A, B, C, C, B, A, …) ke semua karyawan cabang: <b>putaran 1</b> barang yang
          laku 30 hari terakhir, <b>putaran 2</b> barang yang jarang laku. Tiap putaran diurutkan dari yang paling laku + paling
          bernilai. Hasilnya tiap orang mendapat bagian yang sama dari barang laku <b>dan</b> dari barang jarang laku.
        </p>
        {resplit && <Alert tone="warn">Semua penjaga lama di cabang ini diganti. Karyawan akan mendapat daftar barang baru.</Alert>}
        {preview && (
          <div className="space-y-1">
            <p className="font-medium">
              {preview.products} barang ({preview.moving} laku, {preview.products - preview.moving} jarang laku) dibagi ke {preview.keepers.length} orang:
            </p>
            {preview.keepers.map((k) => (
              <div key={k.employeeId} className="flex justify-between rounded border border-line px-2 py-1">
                <span>{k.name}</span><span>{k.count} barang ({k.moving} laku · {k.count - k.moving} jarang laku) · {k.percent}% beban</span>
              </div>
            ))}
          </div>
        )}
        {preview && resplit && (
          <Field id="split-reason" label="Alasan bagi ulang (wajib)" required>
            <Textarea id="split-reason" rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} required minLength={5} />
          </Field>
        )}
      </div>
    </Dialog>
  );
}

function MoveDialog({ screen, productIds, onClose }: { screen: GuardScreen; productIds: number[]; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const res = await postJson(API, { kind: 'move', branchId: screen.branchId, productIds, toEmployeeId: Number(to), reason });
    setBusy(false);
    if (!res.ok) return toast(res.error ?? 'Gagal.', 'danger');
    toast(`${res.data?.moved ?? 0} barang dipindah.`, 'ok');
    onClose();
    router.refresh();
  }
  return (
    <Dialog open dismissible={false} onClose={onClose} title={`Pindahkan ${productIds.length} barang`} footer={
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Batal</Button>
        <Button loading={busy} data-check-required onClick={save}>Pindahkan</Button>
      </div>
    }>
      <div className="space-y-3">
        <Field id="move-to" label="Penjaga baru" required>
          <Select id="move-to" required value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="">— pilih —</option>
            {screen.keepers.map((k) => <option key={k.employeeId} value={k.employeeId}>{k.name} ({k.count} barang)</option>)}
          </Select>
        </Field>
        <Field id="move-reason" label="Alasan (wajib)" required>
          <Textarea id="move-reason" rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} required minLength={5} />
        </Field>
      </div>
    </Dialog>
  );
}

function ModeDialog({ screen, onClose }: { screen: GuardScreen; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [mode, setMode] = useState(screen.mode.mode);
  const [employeeId, setEmployeeId] = useState(screen.mode.employeeId ? String(screen.mode.employeeId) : '');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const res = await postJson(API, { kind: 'mode', branchId: screen.branchId, mode, employeeId: mode === 'SINGLE' ? Number(employeeId) : null, reason });
    setBusy(false);
    if (!res.ok) return toast(res.error ?? 'Gagal.', 'danger');
    toast(String(res.data?.message ?? 'Tersimpan.'), 'ok');
    onClose();
    router.refresh();
  }
  return (
    <Dialog open dismissible={false} onClose={onClose} title="Mode cabang" footer={
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Batal</Button>
        <Button loading={busy} data-check-required onClick={save}>Simpan</Button>
      </div>
    }>
      <div className="space-y-3 text-sm">
        <Field id="mode" label="Siapa yang menjaga barang cabang ini">
          <Select id="mode" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
            <option value="ALL_STAFF">Semua karyawan cabang (dibagi pola ular)</option>
            <option value="SINGLE">Satu penanggung (gudang: kepala gudang)</option>
          </Select>
        </Field>
        {mode === 'SINGLE' && (
          <Field id="mode-person" label="Penanggung" required hint="Semua barang cabang langsung dipindah ke orang ini.">
            <Select id="mode-person" required value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
              <option value="">— pilih —</option>
              {screen.candidates.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.branch}</option>)}
            </Select>
          </Field>
        )}
        <Field id="mode-reason" label="Alasan (wajib)" required>
          <Textarea id="mode-reason" rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} required minLength={5} />
        </Field>
      </div>
    </Dialog>
  );
}

export function GuardsView({ screen }: { screen: GuardScreen }) {
  const router = useRouter();
  const toast = useToast();
  const [dialog, setDialog] = useState<'split' | 'move' | 'mode' | null>(null);
  const [query, setQuery] = useState('');
  const [owner, setOwner] = useState<string>('');
  const [picked, setPicked] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const nameOf = useMemo(() => new Map([...screen.keepers.map((k) => [k.employeeId, k.name] as const), ...screen.leavers.map((l) => [l.employeeId, l.name] as const)]), [screen]);
  const unguarded = screen.products.filter((p) => p.employeeId == null).length;
  const shown = screen.products.filter((p) => {
    if (owner === 'none' && p.employeeId != null) return false;
    if (owner && owner !== 'none' && String(p.employeeId) !== owner) return false;
    const q = query.trim().toLowerCase();
    return !q || p.name.toLowerCase().includes(q) || (p.sku ?? '').toLowerCase().includes(q);
  });
  const limited = shown.slice(0, 300);

  async function openCount() {
    setBusy(true);
    const res = await postJson('/api/stock/counts', { kind: 'open', branchId: screen.branchId });
    setBusy(false);
    if (!res.ok) return toast(res.error ?? 'Gagal membuka SO Bulanan.', 'danger');
    toast(`SO Bulanan dibuka (${String(res.data?.soNumber ?? '')}). Penjaga bisa mulai menghitung di menu Hitung SO.`, 'ok');
    router.refresh();
  }

  async function settle(joinersNow: boolean) {
    setBusy(true);
    const res = await postJson(API, { kind: 'settle', branchId: screen.branchId, joinersNow });
    setBusy(false);
    if (!res.ok) return toast(res.error ?? 'Gagal.', 'danger');
    const d = res.data ?? {};
    toast(`Selesai: ${d.newProduct ?? 0} barang baru, ${d.joiner ?? 0} untuk karyawan baru, ${d.leaver ?? 0} dari karyawan keluar.`, 'ok');
    router.refresh();
  }

  if (!screen.branches.length) return <EmptyState title="Belum ada cabang">Tidak ada cabang berkasir yang bisa Anda lihat.</EmptyState>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {screen.branches.map((b) => (
          <Button key={b.id} size="sm" variant={b.id === screen.branchId ? 'primary' : 'secondary'} onClick={() => router.push(`/stock/guards?branch=${b.id}`)}>{b.name}</Button>
        ))}
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm">
            Mode: <b>{screen.mode.mode === 'SINGLE' ? `Satu penanggung — ${screen.mode.employeeName ?? '?'}` : 'Semua karyawan cabang'}</b>
            {' · '}{screen.products.length} barang{unguarded > 0 && <> · <span className="text-danger">{unguarded} belum berpenjaga</span></>}
          </div>
          <div className="flex flex-wrap gap-2">
            {(screen.initialized ? screen.can.split : screen.can.manage || screen.can.split) && (
              <Button size="sm" onClick={() => setDialog('split')}>{screen.initialized ? 'Bagi ulang' : 'Bagi otomatis'}</Button>
            )}
            {screen.initialized && screen.can.manage && <Button size="sm" variant="secondary" loading={busy} onClick={() => settle(false)}>Bagikan barang baru sekarang</Button>}
            {screen.can.split && <Button size="sm" variant="secondary" onClick={() => setDialog('mode')}>Mode cabang</Button>}
          </div>
        </div>
        {!screen.initialized && (
          <Alert tone="info">Cabang ini belum pernah dibagi. Tekan <b>Bagi otomatis</b> untuk membagi semua barang ke karyawan cabang.</Alert>
        )}
      </Card>

      {screen.initialized && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="flex items-center gap-2">
              SO Bulanan periode mulai {screen.count.periodStart}:{' '}
              {screen.count.open ? <b>dibuka ({screen.count.soNumber})</b> : <b>belum dibuka</b>}
              <NewBadge feature="fitur/buka-so-bulanan" />
            </span>
            {!screen.count.open && screen.can.manage && <Button size="sm" loading={busy} onClick={openCount}>Buka SO Bulanan</Button>}
          </div>
          {screen.count.open && (
            <p className="mt-1 text-xs text-ink-muted">Kemajuan per penjaga tampil di kartu di bawah. Selisih diperiksa dan disetujui per barang di Back Office › Stock Opname ({screen.count.soNumber}).</p>
          )}
        </Card>
      )}

      <Card>
        <p className="mb-2 font-medium">Penjaga ({screen.keepers.length} orang)</p>
        {screen.keepers.length === 0 ? <p className="text-sm text-ink-muted">Tidak ada karyawan aktif di cabang ini.</p> : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {screen.keepers.map((k) => (
              <button key={k.employeeId} type="button" onClick={() => setOwner(owner === String(k.employeeId) ? '' : String(k.employeeId))}
                className={`rounded-lg border p-2 text-left text-sm ${owner === String(k.employeeId) ? 'border-ink' : 'border-line'}`}>
                <div className="flex items-center justify-between gap-1"><b>{k.name}</b>{k.training && <Badge tone="warn">Training</Badge>}</div>
                <div className="text-ink-muted">{k.position}</div>
                <div>{k.count} barang · {k.percent}% beban</div>
                <div className="text-ink-muted">{k.moving} laku · {k.count - k.moving} jarang laku</div>
                {screen.count.open && (
                  <div className={screen.count.byKeeper[k.employeeId]?.failed ? 'text-danger' : 'text-ink-muted'}>
                    SO: {screen.count.byKeeper[k.employeeId]?.sent ?? 0} terkirim{screen.count.byKeeper[k.employeeId]?.failed ? ` · ${screen.count.byKeeper[k.employeeId].failed} gagal kirim` : ''}
                  </div>
                )}
                {k.joinerDueOn && <div className="text-warn">Karyawan baru — dapat bagian {dueText(k.joinerDueOn)}</div>}
              </button>
            ))}
          </div>
        )}
        {screen.keepers.some((k) => k.joinerDueOn) && screen.can.manage && (
          <div className="mt-2"><Button size="sm" variant="secondary" loading={busy} onClick={() => settle(true)}>Bagikan ke karyawan baru sekarang</Button></div>
        )}
        {screen.leavers.length > 0 && (
          <Alert tone="warn" title="Penjaga yang sudah keluar / pindah cabang">
            {screen.leavers.map((l) => `${l.name} (${l.count} barang)`).join(', ')} — barangnya dibagi ke yang teringan oleh pekerjaan harian
            (atau tombol Bagikan sekarang). Lakukan SO serah terima untuk barang mereka.
          </Alert>
        )}
      </Card>

      <Card>
        <div className="mb-2 flex flex-wrap items-end gap-2">
          <Field id="guard-q" label="Cari barang"><Input id="guard-q" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="nama atau SKU" /></Field>
          <Field id="guard-owner" label="Penjaga">
            <Select id="guard-owner" value={owner} onChange={(e) => setOwner(e.target.value)}>
              <option value="">Semua</option>
              <option value="none">Belum berpenjaga</option>
              {screen.keepers.map((k) => <option key={k.employeeId} value={k.employeeId}>{k.name}</option>)}
            </Select>
          </Field>
          {screen.can.manage && screen.initialized && (
            <Button size="sm" disabled={!picked.length} onClick={() => setDialog('move')}>Pindahkan {picked.length || ''} barang</Button>
          )}
        </div>
        {shown.length > limited.length && <p className="mb-1 text-xs text-ink-muted">Menampilkan 300 dari {shown.length} barang. Persempit dengan pencarian.</p>}
        <div className="max-h-[60vh] overflow-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-ink-muted">
              {screen.can.manage && <th className="w-8" />}<th>Barang</th><th>Kategori</th><th>Penjaga</th><th>Sejak</th>
            </tr></thead>
            <tbody>
              {limited.map((p) => (
                <tr key={p.productId} className="border-t border-line">
                  {screen.can.manage && (
                    <td><input type="checkbox" aria-label={`Pilih ${p.name}`} checked={picked.includes(p.productId)}
                      onChange={(e) => setPicked(e.target.checked ? [...picked, p.productId] : picked.filter((x) => x !== p.productId))} /></td>
                  )}
                  <td>{p.name} <span className="text-ink-muted">{p.sku ?? ''}</span></td>
                  <td>{p.category ?? '—'}</td>
                  <td>{p.employeeId == null ? <Badge tone="danger">Belum ada</Badge> : nameOf.get(p.employeeId) ?? `#${p.employeeId}`}</td>
                  <td>{p.since ? dateText(p.since) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <p className="mb-2 font-medium">Riwayat pembagian</p>
        {screen.history.length === 0 ? <p className="text-sm text-ink-muted">Belum ada.</p> : (
          <ul className="space-y-1 text-sm">
            {screen.history.map((h) => (
              <li key={h.id}>{dateText(h.at)} · <b>{h.kindLabel}</b> · {h.count} barang — {h.reason}</li>
            ))}
          </ul>
        )}
      </Card>

      {dialog === 'split' && <SplitDialog screen={screen} onClose={() => setDialog(null)} />}
      {dialog === 'move' && <MoveDialog screen={screen} productIds={picked} onClose={() => { setDialog(null); setPicked([]); }} />}
      {dialog === 'mode' && <ModeDialog screen={screen} onClose={() => setDialog(null)} />}
    </div>
  );
}
