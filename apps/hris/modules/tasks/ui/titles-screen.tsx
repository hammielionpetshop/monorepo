'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Badge, Card, EmptyState } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { HOW_TO_MAX, PHOTO_NEEDS, PHOTO_NEED_LABELS, TITLE_NAME_MAX, type PhotoNeed } from '../rules/tasks';
import type { TitleRow, TitlesScreen } from '../server/office';

function TitleDialog({ row, onClose }: { row: TitleRow | 'new'; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const initial = row === 'new' ? null : row;
  const [name, setName] = useState(initial?.name ?? '');
  const [photoNeed, setPhotoNeed] = useState<PhotoNeed>(initial?.photoNeed ?? 'BEFORE_AFTER');
  const [howTo, setHowTo] = useState(initial?.howTo ?? '');
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const result = await postJson('/api/tasks', { kind: 'title.save', id: initial?.id ?? null, name, photoNeed, howTo: howTo || null });
    setBusy(false);
    if (!result.ok) return toast(result.error ?? 'Gagal menyimpan.', 'danger');
    toast(initial ? 'Disimpan sebagai versi baru. Tugas yang sudah ada tetap memakai versi lamanya.' : 'Judul ditambahkan.', 'ok');
    onClose();
    router.refresh();
  }
  return (
    <Dialog open onClose={onClose} title={initial ? `Versi baru: ${initial.name}` : 'Judul baru'} footer={
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Batal</Button>
        <Button loading={busy} disabled={!name.trim()} onClick={save}>Simpan</Button>
      </div>
    }>
      <Field id="title-name" label="Judul">
        <Input id="title-name" value={name} maxLength={TITLE_NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder="mis. Bersihkan Area Kasir" />
      </Field>
      <Field id="title-photo" label="Kebutuhan foto bawaan">
        <Select id="title-photo" value={photoNeed} onChange={(e) => setPhotoNeed(e.target.value as PhotoNeed)}>
          {PHOTO_NEEDS.map((need) => <option key={need} value={need}>{PHOTO_NEED_LABELS[need]}</option>)}
        </Select>
      </Field>
      <Field id="title-howto" label="Keterangan cara mengerjakan (pilihan)">
        <Textarea id="title-howto" value={howTo} maxLength={HOW_TO_MAX} onChange={(e) => setHowTo(e.target.value)} />
      </Field>
    </Dialog>
  );
}

/** KIN-L24 Master Judul: HR/Pemilik/GM mengubah; kepala cabang membaca. Tidak ada hapus. */
export function TitlesView({ screen }: { screen: TitlesScreen }) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState<TitleRow | 'new' | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  async function toggle(row: TitleRow) {
    setBusyId(row.id);
    const result = await postJson('/api/tasks', { kind: 'title.active', id: row.id, active: !row.active });
    setBusyId(null);
    if (!result.ok) return toast(result.error ?? 'Gagal menyimpan.', 'danger');
    toast(row.active ? 'Judul dinonaktifkan.' : 'Judul diaktifkan.', 'ok');
    router.refresh();
  }
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-muted">Kepala cabang memilih judul dari daftar ini saat membuat tugas; judul tidak diketik bebas. Mengubah judul = versi baru ke depan.</p>
      {screen.canManage && <Button onClick={() => setEditing('new')}>Judul baru</Button>}
      {screen.rows.length === 0 ? (
        <Card><EmptyState title="Belum ada judul tugas." /></Card>
      ) : (
        <ul className="space-y-2">
          {screen.rows.map((row) => (
            <li key={row.id}>
              <Card className={row.active ? undefined : 'opacity-70'}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{row.name} <Badge>{row.photoNeedLabel}</Badge> {!row.active && <Badge tone="warn">Nonaktif</Badge>}</p>
                    {row.howTo && <p className="mt-1 text-sm">{row.howTo}</p>}
                    <p className="mt-1 text-xs text-ink-muted">Versi {row.version}</p>
                  </div>
                  {screen.canManage && (
                    <div className="flex gap-1">
                      <Button size="sm" variant="secondary" onClick={() => setEditing(row)}>Versi baru</Button>
                      <Button size="sm" variant="secondary" loading={busyId === row.id} onClick={() => toggle(row)}>{row.active ? 'Nonaktifkan' : 'Aktifkan'}</Button>
                    </div>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {editing && <TitleDialog row={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
