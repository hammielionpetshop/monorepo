'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert, Badge, Card } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import type { HelpScreen, HelpTaskView } from '../server/help';

// Tugas Hitung Bantuan gudang (spec Penjaga Produk §11, SO-5). Kepala gudang: Hitung SO › Tugas Bantuan.
// Kantor: Penjaga Produk › Tugas Hitung Bantuan (ganti helper dengan alasan).

const API = '/api/stock/counts';
const rupiah = (n: number) => `Rp${n.toLocaleString('id-ID')}`;
const STATUS_TONE: Record<HelpTaskView['status'], 'info' | 'ok' | 'warn' | 'danger'> = { OPEN: 'warn', DONE: 'ok', CANCELLED: 'info' };
type Helper = HelpScreen['helpers'][number];

function useSend() {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function send(body: Record<string, unknown>, okText: string): Promise<boolean> {
    setBusy(true);
    const res = await postJson(API, body);
    setBusy(false);
    if (!res.ok) {
      toast(res.error ?? 'Gagal.', 'danger');
      return false;
    }
    toast(okText, 'ok');
    router.refresh();
    return true;
  }
  return { busy, send };
}

/** Pilih barang (centang) dari daftar barang yang masih bisa ditugaskan. */
function ProductPicker({ screen, picked, setPicked }: { screen: HelpScreen; picked: Set<number>; setPicked: (s: Set<number>) => void }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = screen.available.filter((p) => !q || p.name.toLowerCase().includes(q) || (p.sku ?? '').toLowerCase().includes(q) || (p.category ?? '').toLowerCase().includes(q));
  const toggle = (id: number) => {
    const next = new Set(picked);
    if (next.has(id)) next.delete(id); else next.add(id);
    setPicked(next);
  };
  return (
    <div className="space-y-2">
      <Field id="help-q" label="Cari barang (nama, SKU, atau kategori)"><Input id="help-q" value={query} onChange={(e) => setQuery(e.target.value)} /></Field>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" onClick={() => setPicked(new Set([...picked, ...shown.map((p) => p.productId)]))}>Centang semua yang tampil ({shown.length})</Button>
        <Button size="sm" variant="secondary" onClick={() => setPicked(new Set())}>Kosongkan</Button>
      </div>
      <ul className="max-h-72 overflow-y-auto rounded border border-line text-sm">
        {shown.map((p) => (
          <li key={p.productId} className="border-t border-line first:border-t-0">
            <label className="flex items-center gap-2 px-2 py-1">
              <input type="checkbox" checked={picked.has(p.productId)} onChange={() => toggle(p.productId)} />
              <span>{p.name} <span className="text-ink-muted">{p.sku ?? ''}{p.category ? ` · ${p.category}` : ''}</span></span>
            </label>
          </li>
        ))}
      </ul>
      <p className="text-sm">Dipilih: <b>{picked.size}</b> barang</p>
    </div>
  );
}

function CreateDialog({ screen, onClose }: { screen: HelpScreen; onClose: () => void }) {
  const { busy, send } = useSend();
  const [helperId, setHelperId] = useState<number | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const enough = picked.size >= screen.minItems;
  return (
    <Dialog open dismissible={false} onClose={onClose} title="Buat Tugas Hitung Bantuan" footer={
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Batal</Button>
        <Button loading={busy} data-check-required onClick={async () => {
          if (await send({ kind: 'help-create', branchId: screen.branchId, helperId, productIds: [...picked] }, 'Tugas dibuat.')) onClose();
        }}>Simpan tugas</Button>
      </div>
    }>
      <div className="space-y-3 text-sm">
        <p>
          Helper menghitung barang ini lewat HP tanpa melihat stok. Selisihnya tetap tanggungan Anda sebagai kepala gudang.
          Bonus {rupiah(screen.bonusAmount)} cair untuk helper saat semua barang tugas disetujui kantor.
        </p>
        <Field id="help-helper" label="Helper" required>
          <Select id="help-helper" required value={helperId ?? ''} onChange={(e) => setHelperId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">— pilih —</option>
            {screen.helpers.map((h) => <option key={h.id} value={h.id}>{h.name} · {h.position}{h.training ? ' (training)' : ''}</option>)}
          </Select>
        </Field>
        <div data-required data-filled={enough ? 'true' : 'false'} data-required-message={`Pilih paling sedikit ${screen.minItems} barang.`}>
          <ProductPicker screen={screen} picked={picked} setPicked={setPicked} />
        </div>
        {!enough && <Alert tone="warn">Satu tugas paling sedikit {screen.minItems} barang.</Alert>}
      </div>
    </Dialog>
  );
}

function AddDialog({ screen, task, onClose }: { screen: HelpScreen; task: HelpTaskView; onClose: () => void }) {
  const { busy, send } = useSend();
  const [picked, setPicked] = useState<Set<number>>(new Set());
  return (
    <Dialog open dismissible={false} onClose={onClose} title={`Tambah barang ke tugas #${task.id}`} footer={
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Batal</Button>
        <Button loading={busy} data-check-required onClick={async () => {
          if (await send({ kind: 'help-add', taskId: task.id, productIds: [...picked] }, 'Barang ditambahkan.')) onClose();
        }}>Tambahkan</Button>
      </div>
    }>
      <div data-required data-filled={picked.size > 0 ? 'true' : 'false'} data-required-message="Pilih barang yang mau ditambahkan.">
        <ProductPicker screen={screen} picked={picked} setPicked={setPicked} />
      </div>
    </Dialog>
  );
}

function ReasonDialog({ title, note, helpers, task, onClose }: { title: string; note: string; helpers: Helper[] | null; task: HelpTaskView; onClose: () => void }) {
  const { busy, send } = useSend();
  const [reason, setReason] = useState('');
  const [toId, setToId] = useState<number | null>(null);
  const change = helpers != null;
  return (
    <Dialog open dismissible={false} onClose={onClose} title={title} footer={
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Kembali</Button>
        <Button loading={busy} data-check-required variant={change ? undefined : 'danger'} onClick={async () => {
          const ok = change
            ? await send({ kind: 'help-change', taskId: task.id, toEmployeeId: toId, reason }, 'Helper diganti.')
            : await send({ kind: 'help-cancel', taskId: task.id, reason }, 'Tugas dibatalkan.');
          if (ok) onClose();
        }}>{change ? 'Ganti helper' : 'Batalkan tugas'}</Button>
      </div>
    }>
      <div className="space-y-3 text-sm">
        <p>{note}</p>
        {change && (
          <Field id="help-to" label="Helper baru" required>
            <Select id="help-to" required value={toId ?? ''} onChange={(e) => setToId(e.target.value ? Number(e.target.value) : null)}>
              <option value="">— pilih —</option>
              {helpers.filter((h) => h.id !== task.helperId).map((h) => <option key={h.id} value={h.id}>{h.name} · {h.position}</option>)}
            </Select>
          </Field>
        )}
        <Field id="help-reason" label="Alasan (wajib)" required><Textarea id="help-reason" value={reason} onChange={(e) => setReason(e.target.value)} required minLength={5} /></Field>
      </div>
    </Dialog>
  );
}

function TaskRow({ task, actions }: { task: HelpTaskView; actions?: React.ReactNode }) {
  return (
    <li className="border-t border-line py-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          <b>#{task.id}</b> · {task.helperName} · {task.counted} dari {task.items} barang terkirim · bonus {rupiah(task.bonusAmount)}
        </span>
        <span className="flex items-center gap-2"><Badge tone={STATUS_TONE[task.status]}>{task.statusLabel}</Badge>{actions}</span>
      </div>
      {task.bonuses.length > 0 && (
        <p className="text-xs text-ink-muted">Bonus: {task.bonuses.map((b) => `${b.name} ${rupiah(b.amount)}`).join(', ')}</p>
      )}
      {task.moves.map((m, i) => (
        <p key={i} className="text-xs text-ink-muted">Pindah {m.from} → {m.to} ({m.byRole === 'OFFICE' ? 'kantor' : 'kepala gudang'}): {m.reason}</p>
      ))}
    </li>
  );
}

/** Bagian Tugas Bantuan di Hitung SO (kepala gudang). */
export function HelpTasksView({ screens }: { screens: HelpScreen[] }) {
  const [dialog, setDialog] = useState<
    | { kind: 'create'; screen: HelpScreen }
    | { kind: 'add'; screen: HelpScreen; task: HelpTaskView }
    | { kind: 'cancel' | 'change'; screen: HelpScreen; task: HelpTaskView }
    | null
  >(null);
  if (!screens.length) return null;
  return (
    <div className="space-y-4">
      {screens.map((s) => (
        <Card key={s.branchId}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">Tugas Hitung Bantuan — {s.branch} <NewBadge feature="fitur/tugas-hitung-bantuan" /></p>
            {s.open && <Button size="sm" disabled={!s.helpers.length || s.available.length < s.minItems} onClick={() => setDialog({ kind: 'create', screen: s })}>Buat tugas</Button>}
          </div>
          {!s.open ? (
            <p className="mt-2 text-sm text-ink-muted">SO Bulanan periode ini belum dibuka kantor.</p>
          ) : (
            <>
              <p className="mt-1 text-xs text-ink-muted">
                Tugaskan helper menghitung sebagian barang Anda. Barang yang ditugaskan hilang dari daftar hitung Anda. Minimal {s.minItems} barang per tugas;
                bonus {rupiah(s.bonusAmount)} per tugas{s.bonusAmount === 0 ? ' (belum diisi kantor)' : ''}. {s.available.length} barang masih bisa ditugaskan.
              </p>
              {!s.helpers.length && <Alert tone="warn">Belum ada karyawan lain yang ditempatkan di cabang ini.</Alert>}
              <ul className="mt-2">
                {s.tasks.map((t) => (
                  <TaskRow key={t.id} task={t} actions={t.status === 'OPEN' && (
                    <>
                      <Button size="sm" variant="secondary" disabled={!s.available.length} onClick={() => setDialog({ kind: 'add', screen: s, task: t })}>Tambah barang</Button>
                      {t.untouched && <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: 'change', screen: s, task: t })}>Ganti helper</Button>}
                      {t.untouched && <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: 'cancel', screen: s, task: t })}>Batalkan</Button>}
                    </>
                  )} />
                ))}
              </ul>
            </>
          )}
        </Card>
      ))}
      {dialog?.kind === 'create' && <CreateDialog screen={dialog.screen} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'add' && <AddDialog screen={dialog.screen} task={dialog.task} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'cancel' && (
        <ReasonDialog title={`Batalkan tugas #${dialog.task.id}?`} note="Barang tugas ini kembali ke daftar hitung Anda. Hanya bisa selama helper belum mengirim hitungan." helpers={null} task={dialog.task} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'change' && (
        <ReasonDialog title={`Ganti helper tugas #${dialog.task.id}`} note="Hanya bisa selama helper belum mengirim hitungan. Sesudah itu hanya kantor yang bisa memindah." helpers={dialog.screen.helpers} task={dialog.task} onClose={() => setDialog(null)} />
      )}
    </div>
  );
}

/** Kartu kantor di Penjaga Produk: daftar tugas periode berjalan + pindah helper (G5). */
export function OfficeHelpTasksView({ data, canManage }: { data: { tasks: HelpTaskView[]; helpers: Helper[] }; canManage: boolean }) {
  const [move, setMove] = useState<HelpTaskView | null>(null);
  return (
    <Card>
      <p className="font-medium">Tugas Hitung Bantuan (gudang) <NewBadge feature="fitur/tugas-hitung-bantuan" /></p>
      <p className="mt-1 text-xs text-ink-muted">
        Dibuat kepala gudang. Bonus cair otomatis saat semua barang tugas disetujui di Back Office, dibagi sebanding barang yang dihitung tiap helper.
      </p>
      {!data.tasks.length ? <p className="mt-2 text-sm text-ink-muted">Belum ada tugas periode ini.</p> : (
        <ul className="mt-2">
          {data.tasks.map((t) => (
            <TaskRow key={t.id} task={t} actions={canManage && t.status === 'OPEN' && (
              <Button size="sm" variant="secondary" onClick={() => setMove(t)}>Pindah helper</Button>
            )} />
          ))}
        </ul>
      )}
      {move && (
        <ReasonDialog title={`Pindah helper tugas #${move.id}`} note="Barang yang sudah dihitung tetap tercatat atas nama penghitungnya; sisa barang dihitung helper baru. Bonus dibagi sebanding barang yang dihitung." helpers={data.helpers} task={move} onClose={() => setMove(null)} />
      )}
    </Card>
  );
}
