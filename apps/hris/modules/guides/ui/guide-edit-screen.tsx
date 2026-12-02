'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { Button, buttonClass } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Alert, Badge, Card } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import {
  GUIDE_CAPTION_MAX, GUIDE_IMAGE_LONGEST_SIDE, GUIDE_IMAGE_QUALITY, GUIDE_NOTE_MAX, GUIDE_TEXT_MAX, GUIDE_TITLE_MAX, type GuideBlock,
} from '../rules/guide-pages';
import { GuideBlocks } from './guide-blocks';

type ViewBlock = GuideBlock & { url?: string };
type EditBlock =
  | { key: number; type: 'heading' | 'paragraph'; text: string }
  | { key: number; type: 'bullets'; text: string }
  | { key: number; type: 'image'; fileId: string; url: string; caption: string };

type Props = {
  id: number | null;
  hidden: boolean;
  current: { version: number; title: string; audiencePositionIds: number[]; blocks: ViewBlock[] } | null;
  versions: { version: number; title: string; note: string | null; by: string; at: string }[];
  viewing: { version: number; title: string; audience: string; blocks: ViewBlock[] } | null;
  positionOptions: { id: number; name: string }[];
};

const BLOCK_LABELS: Record<EditBlock['type'], string> = {
  heading: 'Subjudul', paragraph: 'Paragraf', bullets: 'Daftar butir', image: 'Gambar',
};

let nextKey = 1;
function toEdit(block: ViewBlock): EditBlock {
  const key = nextKey++;
  switch (block.type) {
    case 'bullets': return { key, type: 'bullets', text: block.items.join('\n') };
    case 'image': return { key, type: 'image', fileId: block.fileId, url: block.url ?? '', caption: block.caption };
    default: return { key, type: block.type, text: block.text };
  }
}
function toSend(block: EditBlock): GuideBlock {
  switch (block.type) {
    case 'bullets': return { type: 'bullets', items: block.text.split('\n') };
    case 'image': return { type: 'image', fileId: block.fileId, caption: block.caption };
    default: return { type: block.type, text: block.text };
  }
}

function when(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
}

/** Kompres foto di browser: sisi terpanjang ±1600 px, JPEG 0,8 (spec F3-5 §3.2). */
async function compressImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, GUIDE_IMAGE_LONGEST_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#ffffff'; // PNG transparan jadi latar putih
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('kompres'))), 'image/jpeg', GUIDE_IMAGE_QUALITY));
}

/** BER-L26 layar ubah satu halaman: judul, untuk siapa, daftar blok, catatan ubah; riwayat versi + Kembalikan. */
export function GuideEditScreen({ id, hidden, current, versions, viewing, positionOptions }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [title, setTitle] = useState(current?.title ?? '');
  const [audience, setAudience] = useState<Set<number>>(new Set(current?.audiencePositionIds ?? []));
  const [blocks, setBlocks] = useState<EditBlock[]>(() => (current?.blocks ?? [{ type: 'paragraph', text: '' } as ViewBlock]).map(toEdit));
  const [note, setNote] = useState('');
  const [addType, setAddType] = useState<EditBlock['type']>('paragraph');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [restoring, setRestoring] = useState<number | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  function update(key: number, patch: Partial<EditBlock>) {
    setBlocks((list) => list.map((b) => (b.key === key ? { ...b, ...patch } as EditBlock : b)));
  }
  function move(index: number, delta: number) {
    setBlocks((list) => {
      const next = [...list];
      const target = index + delta;
      if (target < 0 || target >= next.length) return list;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }
  function addBlock() {
    if (addType === 'image') return fileInput.current?.click();
    setBlocks((list) => [...list, addType === 'bullets' ? { key: nextKey++, type: 'bullets', text: '' } : { key: nextKey++, type: addType, text: '' }]);
  }
  async function uploadImage(file: File | null) {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const blob = await compressImage(file);
      const form = new FormData();
      form.append('file', blob, 'panduan.jpg');
      const result = await postJson('/api/guides/images', form);
      if (!result.ok || !result.data) throw new Error(result.error ?? 'Gambar gagal diunggah.');
      const { id: fileId, url } = result.data as { id: string; url: string };
      setBlocks((list) => [...list, { key: nextKey++, type: 'image', fileId, url, caption: '' }]);
    } catch (e) {
      setError(e instanceof Error && e.message !== 'kompres' ? e.message : 'Gambar tidak bisa dibaca. Pilih foto JPG, PNG, atau WebP.');
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  }
  async function save() {
    setBusy(true);
    setError(null);
    const result = await postJson('/api/guides', {
      kind: 'save', id, title, note: note || null, audiencePositionIds: [...audience], blocks: blocks.map(toSend),
    });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan.');
    toast(id ? 'Disimpan sebagai versi baru.' : 'Halaman ditambahkan dan langsung tampil.', 'ok');
    if (!id) return router.push(`/guides/manage/${(result.data as { id: number }).id}`);
    setNote('');
    router.refresh();
  }
  async function restore(version: number) {
    if (!id) return;
    setRestoring(version);
    const result = await postJson('/api/guides', { kind: 'restore', id, version });
    setRestoring(null);
    if (!result.ok) return toast(result.error ?? 'Gagal mengembalikan.', 'danger');
    toast(`Isi versi ${version} disalin menjadi versi baru.`, 'ok');
    window.location.href = `/guides/manage/${id}`; // muat ulang isian dengan isi yang dikembalikan
  }

  return (
    <div className="space-y-4">
      <Alert tone="info">
        Panduan menjelaskan cara memakai. Aturan yang berubah diumumkan di Papan Perubahan Aturan.{' '}
        <Link href="/announcements/rules/new" className="font-medium text-brand-700">Tulis perubahan aturan</Link>
      </Alert>
      {hidden && <Alert tone="warn">Halaman ini tersembunyi. Tampilkan dari daftar Panduan Karyawan bila sudah siap dibaca.</Alert>}

      <Card>
        <div className="space-y-3">
          <Field id="ge-title" label="Judul">
            <Input id="ge-title" maxLength={GUIDE_TITLE_MAX} value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <fieldset>
            <legend className="mb-1 text-sm font-medium">Untuk siapa</legend>
            <p className="mb-2 text-xs text-ink-muted">Semua orang tetap bisa membuka halaman ini; yang dicentang melihatnya di atas daftar. Tidak dicentang = untuk semua.</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {positionOptions.map((p) => (
                <label key={p.id} className="inline-flex items-center gap-1.5 text-sm">
                  <input type="checkbox" checked={audience.has(p.id)} onChange={(e) => setAudience((set) => {
                    const next = new Set(set);
                    if (e.target.checked) next.add(p.id); else next.delete(p.id);
                    return next;
                  })} />
                  {p.name}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </Card>

      <ul className="space-y-2">
        {blocks.map((block, index) => (
          <li key={block.key}>
            <Card>
              <div className="mb-2 flex items-center justify-between gap-2">
                <Badge>{BLOCK_LABELS[block.type]}</Badge>
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" aria-label="Naikkan blok" disabled={index === 0} onClick={() => move(index, -1)}>↑</Button>
                  <Button size="sm" variant="ghost" aria-label="Turunkan blok" disabled={index === blocks.length - 1} onClick={() => move(index, 1)}>↓</Button>
                  <Button size="sm" variant="ghost" onClick={() => setBlocks((list) => list.filter((b) => b.key !== block.key))}>Hapus blok</Button>
                </div>
              </div>
              {block.type === 'heading' && (
                <Input aria-label="Subjudul" maxLength={GUIDE_TEXT_MAX} value={block.text} onChange={(e) => update(block.key, { text: e.target.value })} />
              )}
              {block.type === 'paragraph' && (
                <Textarea aria-label="Paragraf" rows={4} maxLength={GUIDE_TEXT_MAX} value={block.text} onChange={(e) => update(block.key, { text: e.target.value })} />
              )}
              {block.type === 'bullets' && (
                <>
                  <Textarea aria-label="Daftar butir" rows={4} value={block.text} onChange={(e) => update(block.key, { text: e.target.value })} />
                  <p className="mt-1 text-xs text-ink-muted">Satu butir per baris.</p>
                </>
              )}
              {block.type === 'image' && (
                <div className="space-y-2">
                  {/* eslint-disable-next-line @next/next/no-img-element -- berkas terlindungi lewat rute HRIS */}
                  <img src={block.url} alt={block.caption || 'Gambar panduan'} className="max-h-64 w-auto max-w-full rounded-lg border border-line" />
                  <Input aria-label="Keterangan gambar" placeholder="Keterangan (boleh kosong)" maxLength={GUIDE_CAPTION_MAX} value={block.caption}
                    onChange={(e) => update(block.key, { caption: e.target.value })} />
                </div>
              )}
            </Card>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-end gap-2">
        <Field id="ge-add" label="Tambah blok">
          <Select id="ge-add" value={addType} onChange={(e) => setAddType(e.target.value as EditBlock['type'])}>
            {(Object.keys(BLOCK_LABELS) as EditBlock['type'][]).map((type) => <option key={type} value={type}>{BLOCK_LABELS[type]}</option>)}
          </Select>
        </Field>
        <Button variant="secondary" loading={uploading} onClick={addBlock}>{addType === 'image' ? 'Pilih gambar…' : 'Tambah'}</Button>
        <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => uploadImage(e.target.files?.[0] ?? null)} />
      </div>

      <Card>
        <div className="space-y-3">
          {id && (
            <Field id="ge-note" label="Catatan ubah (boleh kosong)" hint="Mis. 'tambah langkah foto absen'. Tampil di riwayat versi.">
              <Input id="ge-note" maxLength={GUIDE_NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
          )}
          {error && <Alert tone="danger">{error}</Alert>}
          <div className="flex flex-wrap gap-2">
            <Button loading={busy} disabled={uploading} onClick={save}>{id ? 'Simpan versi baru' : 'Simpan dan tampilkan'}</Button>
            <Link href="/guides/manage" className={buttonClass({ variant: 'secondary' })}>Kembali ke daftar</Link>
            {id && <Link href={`/guides/${id}`} className={buttonClass({ variant: 'ghost' })}>Lihat halaman</Link>}
          </div>
        </div>
      </Card>

      {id && versions.length > 0 && (
        <Card>
          <h2 className="mb-2 font-semibold">Riwayat versi</h2>
          <ul className="divide-y divide-line text-sm">
            {versions.map((v) => (
              <li key={v.version} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <span className="font-medium">Versi {v.version}</span>
                  {v.version === current?.version && <> <Badge tone="ok">Tampil sekarang</Badge></>}
                  <span className="block text-xs text-ink-muted">{when(v.at)} · {v.by}{v.note ? ` · ${v.note}` : ''}</span>
                </span>
                <span className="flex gap-1">
                  <Link href={`/guides/manage/${id}?version=${v.version}`} className={buttonClass({ variant: 'ghost', size: 'sm' })}>Lihat isi</Link>
                  {v.version !== current?.version && (
                    <Button size="sm" variant="secondary" loading={restoring === v.version} disabled={restoring !== null} onClick={() => restore(v.version)}>
                      Kembalikan ke versi ini
                    </Button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {viewing && (
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Isi versi {viewing.version}: {viewing.title}</h2>
            <Link href={`/guides/manage/${id}`} className={buttonClass({ variant: 'ghost', size: 'sm' })}>Tutup</Link>
          </div>
          <p className="mb-2 text-xs text-ink-muted">Untuk: {viewing.audience}</p>
          <GuideBlocks blocks={viewing.blocks} />
        </Card>
      )}
    </div>
  );
}
