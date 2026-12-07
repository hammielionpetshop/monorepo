'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Alert, Badge, Card, EmptyState } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import type { DamagedProduct, DamagedScreen } from '../server/damaged';

// Saya › Lapor Barang Rusak (Penjaga Produk SO-6). Foto wajib per barang; alasan Rusak / Kedaluwarsa (Hilang dihapus).

const API = '/api/stock/damaged';
const REASON_LABELS: Record<string, string> = { RUSAK: 'Rusak', EXPIRED: 'Kedaluwarsa', HILANG: 'Hilang (data lama)' };
const STATUS: Record<string, { label: string; tone: 'info' | 'ok' | 'warn' | 'danger' }> = {
  PENDING: { label: 'Menunggu keputusan kantor', tone: 'warn' },
  APPROVED: { label: 'Disetujui', tone: 'ok' },
  REJECTED: { label: 'Ditolak', tone: 'danger' },
};
const dateText = (iso: string) => new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' });

type Line = { key: string; product: DamagedProduct; uomId: number; qty: string; photo: File | null };

const newRef = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export function DamagedView({ screen }: { screen: DamagedScreen }) {
  const router = useRouter();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [reason, setReason] = useState<'RUSAK' | 'EXPIRED' | ''>('');
  const [notes, setNotes] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  // Satu kunci per laporan: kirim ulang setelah gagal tidak membuat laporan dobel di kasir.
  const [clientRef, setClientRef] = useState(newRef);

  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const chosen = new Set(lines.map((l) => l.product.productId));
    return screen.products.filter((p) => !chosen.has(p.productId) && (p.name.toLowerCase().includes(q) || (p.sku ?? '').toLowerCase().includes(q))).slice(0, 20);
  }, [query, screen.products, lines]);

  if (!screen.branch) {
    return <EmptyState title="Belum bisa melapor">Lapor barang rusak hanya untuk karyawan aktif yang ditempatkan di cabang berkasir.</EmptyState>;
  }

  const ready = lines.length > 0 && !!reason && lines.every((l) => /^\d+$/.test(l.qty.trim()) && Number(l.qty) > 0 && l.photo);
  // Kotak kosong ditunjuk penjaga kotak wajib; tombol hanya mati bila jumlah diisi tapi bukan angka bulat > 0.
  const empty = !reason || lines.some((l) => !l.qty.trim() || !l.photo);
  const update = (key: string, patch: Partial<Line>) => setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  async function send() {
    setBusy(true);
    const items: { productId: number; uomId: number; qty: number; fileId: string }[] = [];
    for (const line of lines) {
      const body = new FormData();
      body.append('file', line.photo!);
      const uploaded = await postJson('/api/files', body);
      if (!uploaded.ok) {
        setBusy(false);
        setConfirm(false);
        return toast(uploaded.error ?? `Foto ${line.product.name} gagal diunggah.`, 'danger');
      }
      items.push({ productId: line.product.productId, uomId: line.uomId, qty: Number(line.qty), fileId: String(uploaded.data?.id) });
    }
    const res = await postJson(API, { reason, notes: notes.trim() || undefined, clientRef, items });
    setBusy(false);
    setConfirm(false);
    if (!res.ok) return toast(res.error ?? 'Laporan gagal dikirim. Coba kirim lagi.', 'danger');
    toast(String(res.data?.message ?? 'Laporan terkirim.'), 'ok');
    setLines([]);
    setReason('');
    setNotes('');
    setClientRef(newRef());
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <Card>
        <p className="font-medium">Lapor barang rusak — {screen.branch.name}</p>
        <p className="mb-3 text-sm text-ink-muted">
          Laporan masuk ke kantor. Bila <b>disetujui</b>, kerugian ditanggung kantor. Bila tidak dilapor atau <b>ditolak</b>, barang
          yang tidak ada akan menjadi minus SO penjaganya. Barang <b>hilang</b> tidak dilapor di sini. Selama laporan belum
          diputuskan, barang rusaknya <b>tetap dihitung</b> saat SO.
        </p>
        <Field id="dmg-search" label="Cari barang (nama atau SKU)">
          <Input id="dmg-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ketik minimal 2 huruf" />
        </Field>
        {found.length > 0 && (
          <div className="mt-1 max-h-60 overflow-auto rounded border border-line">
            {found.map((p) => (
              <button key={p.productId} type="button" className="block w-full border-b border-line px-2 py-2 text-left text-sm last:border-0 hover:bg-surface-muted"
                onClick={() => {
                  setLines((prev) => [...prev, { key: newRef(), product: p, uomId: p.units[0]?.uomId ?? 0, qty: '', photo: null }]);
                  setQuery('');
                }}>
                {p.name}{p.sku ? <span className="text-ink-muted"> · {p.sku}</span> : null}
              </button>
            ))}
          </div>
        )}

        {lines.length > 0 && (
          <div className="mt-3 space-y-3">
            {lines.map((l) => (
              <div key={l.key} className="rounded-lg border border-line p-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <b>{l.product.name}</b>
                  <Button size="sm" variant="secondary" onClick={() => setLines((prev) => prev.filter((x) => x.key !== l.key))}>Hapus</Button>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Field id={`qty-${l.key}`} label="Jumlah" required>
                    <Input id={`qty-${l.key}`} inputMode="numeric" value={l.qty} onChange={(e) => update(l.key, { qty: e.target.value })} required />
                  </Field>
                  <Field id={`uom-${l.key}`} label="Satuan">
                    <Select id={`uom-${l.key}`} value={l.uomId} onChange={(e) => update(l.key, { uomId: Number(e.target.value) })}>
                      {l.product.units.map((u) => <option key={u.uomId} value={u.uomId}>{u.name}</option>)}
                    </Select>
                  </Field>
                </div>
                <Field id={`photo-${l.key}`} label="Foto barang (wajib)" required>
                  <Input id={`photo-${l.key}`} type="file" accept="image/*" capture="environment" onChange={(e) => update(l.key, { photo: e.target.files?.[0] ?? null })} required />
                </Field>
              </div>
            ))}
            <Field id="dmg-reason" label="Alasan" required>
              <Select id="dmg-reason" required value={reason} onChange={(e) => setReason(e.target.value as 'RUSAK' | 'EXPIRED' | '')}>
                <option value="">— pilih —</option>
                <option value="RUSAK">Rusak</option>
                <option value="EXPIRED">Kedaluwarsa</option>
              </Select>
            </Field>
            <Field id="dmg-notes" label="Catatan (boleh kosong)">
              <Textarea id="dmg-notes" rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
            <Button disabled={!ready && !empty} data-check-required onClick={() => setConfirm(true)}>Kirim laporan</Button>
            {!ready && !empty && <p className="text-xs text-ink-muted">Jumlah harus angka bulat lebih dari 0.</p>}
          </div>
        )}
      </Card>

      <Card>
        <p className="mb-2 font-medium">Laporan Saya</p>
        {screen.reportsUnknown && <Alert tone="warn">Status laporan belum bisa dibaca dari kasir. Coba buka lagi sebentar lagi.</Alert>}
        {screen.reports.length === 0 && !screen.reportsUnknown ? <p className="text-sm text-ink-muted">Belum ada laporan.</p> : (
          <div className="space-y-2">
            {screen.reports.map((r) => (
              <div key={r.id} className="rounded-lg border border-line p-2 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span>{dateText(r.reportedAt)} · {REASON_LABELS[r.reason] ?? r.reason}</span>
                  <Badge tone={STATUS[r.status]?.tone ?? 'info'}>{STATUS[r.status]?.label ?? r.status}</Badge>
                </div>
                <ul className="mt-1 list-disc pl-5 text-ink-muted">
                  {r.items.map((i, idx) => <li key={idx}>{i.productName} — {i.qty} {i.uomCode}</li>)}
                </ul>
                {r.status === 'REJECTED' && r.rejectionReason && <p className="mt-1 text-danger">Alasan ditolak: {r.rejectionReason}</p>}
              </div>
            ))}
          </div>
        )}
      </Card>

      {confirm && (
        <Dialog open title="Kirim laporan barang rusak?" onClose={() => (busy ? undefined : setConfirm(false))} dismissible={false} footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" disabled={busy} onClick={() => setConfirm(false)}>Batal</Button>
            <Button loading={busy} onClick={send}>Ya, kirim</Button>
          </div>
        }>
          <p className="text-sm">
            {lines.length} barang, alasan <b>{REASON_LABELS[reason] ?? reason}</b>. Laporan yang sudah dikirim tidak bisa diubah; kantor akan
            menyetujui atau menolaknya.
          </p>
        </Dialog>
      )}
    </div>
  );
}
