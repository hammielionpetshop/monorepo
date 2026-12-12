'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Alert, Card } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { usePhotoDraft } from '@/lib/photo-drafts';
import { RETURN_ITEMS_MAX } from '../rules/returned-goods';
import {
  ITEMS_REQUIRED, PRODUCT_SEARCH_MIN, cleanReportItems, type NoteItemOption, type ProductSuggestion, type ReportItemInput,
} from '../rules/report-items';
import { REPORT_KINDS, type ReportKind } from '../rules/store-payments';
import { LiveCamera, photoForm } from './capture';
import { StepHeader } from './step-header';
import { StepError } from './way-outs';

const NOTE_LABELS: Record<ReportKind, string> = {
  WRONG_ITEM: 'Barang yang seharusnya dikirim (wajib)', WRONG_NOTE: 'Barang yang sebenarnya dipesan toko (wajib)',
  SHORT: 'Catatan (boleh kosong)', DAMAGED: 'Catatan: rusaknya seperti apa (boleh kosong)',
  RETURN: 'Catatan: alasan retur (boleh kosong)', PRICE: 'Harga yang diminta toko (wajib)', OTHER: 'Ceritakan kendalanya (wajib)',
};
const NOTE_HINTS: Record<ReportKind, string> = {
  WRONG_ITEM: 'Contoh: harusnya Royal Canin 2 kg, yang termuat 1 kg', WRONG_NOTE: 'Contoh: toko pesan Whiskas Tuna 1,2 kg 2 sak',
  SHORT: 'Contoh: 1 dus tertinggal di gudang', DAMAGED: 'Contoh: sak sobek di bagian bawah',
  RETURN: 'Contoh: toko tidak jadi pesan', PRICE: 'Contoh: toko minta Rp95.000 per sak', OTHER: 'Contoh: toko tutup, barang dititip ke tetangga',
};
/** Judul langkah pilih barang per jenis: Salah nota = barang di nota yang tidak dipesan toko. */
const ITEMS_TITLES: Partial<Record<ReportKind, string>> = { WRONG_NOTE: 'Barang di nota yang TIDAK dipesan toko' };
const noteRequired = (kind: ReportKind | null) => kind === 'OTHER' || kind === 'PRICE' || kind === 'WRONG_ITEM' || kind === 'WRONG_NOTE';
const emptyRow = () => ({ name: '', quantity: '', unit: '' });
/** Daftar barang nota sepanjang ini atau lebih diberi kotak cari. */
const NOTE_SEARCH_FROM = 6;
const folded = (text: string) => text.toLocaleLowerCase('id-ID');

/**
 * Nama barang di luar nota: saran dari daftar produk kasir (≥ 2 huruf) supaya nama sama dengan Master Produk; menekan satuan
 * mengisi nama dan satuan. Tetap boleh diketik bebas bila barangnya tidak ada di daftar.
 */
function ProductNameInput({ index, value, required, onPick, onChange }: {
  index: number; value: string; required: boolean; onPick: (p: ProductSuggestion) => void; onChange: (value: string) => void;
}) {
  const [results, setResults] = useState<ProductSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    const q = value.trim();
    if (!open || q.length < PRODUCT_SEARCH_MIN) { setResults([]); return; }
    let live = true;
    const timer = setTimeout(async () => {
      setSearching(true);
      const res = await fetch(`/api/logistics/products?q=${encodeURIComponent(q)}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => null);
      if (!live) return;
      setSearching(false);
      setResults(Array.isArray(res?.products) ? res.products : []);
    }, 300);
    return () => { live = false; clearTimeout(timer); };
  }, [value, open]);
  const grouped = [...results.reduce((map, p) => map.set(p.productId, [...(map.get(p.productId) ?? []), p]), new Map<number, ProductSuggestion[]>()).values()];
  return (
    <div className="col-span-3 space-y-1">
      <Input
        aria-label={`Nama barang ${index + 1}`} placeholder="Ketik nama barang, lalu pilih dari daftar" value={value} maxLength={120} required={required}
        minLength={2} onChange={(e) => { onChange(e.target.value); setOpen(true); }}
      />
      {open && searching && <p className="text-xs text-ink-muted">Mencari…</p>}
      {open && grouped.length > 0 && (
        <ul className="divide-y divide-line rounded-lg border border-line text-sm">
          {grouped.map((units) => (
            <li key={units[0].productId} className="space-y-1 p-2">
              <p className="font-medium leading-tight">{units[0].name}</p>
              <div className="flex flex-wrap gap-1">
                {units.map((u) => (
                  <Button key={u.unit} size="sm" variant="secondary" onClick={() => { onPick(u); setOpen(false); setResults([]); }}>{u.unit}</Button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
      {open && !searching && value.trim().length >= PRODUCT_SEARCH_MIN && grouped.length === 0 && (
        <p className="text-xs text-ink-muted">Tidak ada di daftar produk. Boleh ditulis apa adanya.</p>
      )}
    </div>
  );
}

export type ReportDraft = ReturnType<typeof useReportDraft>;
/** Isian laporan masalah sebelum dikirim (jenis, barang, catatan, cabang pemilik retur). Dipakai ReportForm dan alur Terkirim. */
export function useReportDraft(noteItems: NoteItemOption[], origins: { id: number; name: string }[]) {
  const [kind, setKind] = useState<ReportKind | null>(null);
  const [note, setNote] = useState('');
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [typedOpen, setTypedOpen] = useState(noteItems.length === 0);
  const [rows, setRows] = useState([emptyRow()]);
  const [owner, setOwner] = useState<number | null>(origins.length === 1 ? origins[0].id : null);
  const input = (): ReportItemInput[] => [
    ...Object.entries(counts).filter(([, n]) => n > 0).map(([ref, n]) => ({ ref, quantity: n })),
    ...(typedOpen ? rows : []),
  ];
  /** Pemeriksaan sebelum kirim; `null` = siap. Server memeriksa ulang. */
  const problem = (): string | null => {
    if (!kind) return 'Pilih jenis masalahnya.';
    const check = cleanReportItems(kind, input(), noteItems);
    if (!check.ok) return check.error;
    if (noteRequired(kind) && note.trim().length < 5) return `${NOTE_LABELS[kind].replace(' (wajib)', '')}: tulis paling sedikit 5 huruf.`;
    if (kind === 'RETURN' && origins.length > 1 && owner == null) return 'Pilih barang retur milik cabang mana.';
    return null;
  };
  /** Isian API laporan (tanpa foto). */
  const fields = () => ({ kind, note, items: JSON.stringify(input()), ownerBranchId: kind === 'RETURN' ? owner : null });
  return {
    noteItems, origins, kind, setKind, note, setNote, counts, setCounts, typedOpen, setTypedOpen, rows, setRows, owner, setOwner,
    input, problem, fields,
  };
}

/**
 * Isian laporan masalah: 1. jenis → 2. barang dari nota (tombol + / −; barang tidak ada di nota boleh diketik) → 3. catatan.
 * `start` = nomor butir pertama (alur Terkirim memulai dari butir lain).
 */
export function ReportFields({ draft, start = 1 }: { draft: ReportDraft; start?: number }) {
  const { noteItems, origins, kind, setKind, note, setNote, counts, setCounts, typedOpen, setTypedOpen, rows, setRows, owner, setOwner } = draft;
  const needsItems = !!kind && ITEMS_REQUIRED.includes(kind);
  const pickedCount = Object.values(counts).filter((n) => n > 0).length;
  const typedFilled = typedOpen && rows.some((r) => r.name.trim() || r.quantity.trim() || r.unit.trim());
  const multiNote = new Set(noteItems.map((i) => i.noteNumber)).size > 1;
  const [search, setSearch] = useState('');
  const term = folded(search.trim());
  // Barang yang sudah ditekan + tetap tampil walau tidak cocok dengan pencarian.
  const shown = term ? noteItems.filter((i) => folded(i.name).includes(term) || (counts[i.ref] ?? 0) > 0) : noteItems;
  const setRow = (index: number, field: 'name' | 'quantity' | 'unit', value: string) =>
    setRows((list) => list.map((row, n) => (n === index ? { ...row, [field]: value } : row)));
  const bump = (item: NoteItemOption, step: number) =>
    setCounts((c) => ({ ...c, [item.ref]: Math.min(item.quantity, Math.max(0, (c[item.ref] ?? 0) + step)) }));

  return (
    <>
      <p className="text-sm font-medium">{start}. Masalahnya apa?</p>
      <div className="grid grid-cols-2 gap-2" data-required data-filled={kind ? 'true' : 'false'} data-required-message="Pilih jenis masalahnya.">
        {REPORT_KINDS.map((k) => (
          <Button key={k.code} className="h-auto min-h-14 flex-col py-1" variant={kind === k.code ? 'primary' : 'secondary'} onClick={() => setKind(k.code)}>
            <span>{k.label}</span>
            <span className="text-xs font-normal opacity-80">{k.hint}</span>
          </Button>
        ))}
      </div>
      {kind && (
        <div className="space-y-2">
          <p className="text-sm font-medium">
            {start + 1}. {ITEMS_TITLES[kind] ?? 'Barang yang mana?'} {needsItems ? '' : <span className="font-normal text-ink-muted">(boleh dilewati)</span>}
          </p>
          {noteItems.length > 0 && (
            <div
              className="space-y-1" data-required={needsItems && !typedFilled ? '' : undefined} data-filled={pickedCount > 0 ? 'true' : 'false'}
              data-required-message="Tekan + pada barang yang bermasalah."
            >
              <p className="text-xs text-ink-muted">Barang di bawah ini sesuai isi nota. Tekan + sebanyak barang yang bermasalah.</p>
              {noteItems.length >= NOTE_SEARCH_FROM && (
                <Input aria-label="Cari barang di nota" placeholder="Cari barang di nota…" value={search} onChange={(e) => setSearch(e.target.value)} />
              )}
              {term && shown.length === 0 && <p className="text-xs text-ink-muted">Tidak ada barang di nota yang cocok. Barang di luar nota: tekan tombol di bawah.</p>}
              {shown.map((item, n) => {
                const count = counts[item.ref] ?? 0;
                return (
                  <div key={item.ref}>
                    {multiNote && (n === 0 || shown[n - 1].noteNumber !== item.noteNumber) && (
                      <p className="pt-1 text-xs font-semibold text-ink-muted">Nota {item.noteNumber}</p>
                    )}
                    <div className={`flex items-center gap-2 rounded-lg border p-2 ${count > 0 ? 'border-brand-600 bg-brand-50' : 'border-line'}`}>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium leading-tight">{item.name}</p>
                        <p className="text-xs text-ink-muted">di nota: {item.quantity} {item.unit}</p>
                      </div>
                      <Button className="min-h-11 min-w-11" variant="secondary" aria-label={`Kurangi ${item.name}`} disabled={count === 0} onClick={() => bump(item, -1)}>−</Button>
                      <span className="w-8 text-center text-lg font-semibold" aria-live="polite">{count}</span>
                      <Button className="min-h-11 min-w-11" variant="secondary" aria-label={`Tambah ${item.name}`} disabled={count >= item.quantity} onClick={() => bump(item, 1)}>+</Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {noteItems.length > 0 && !typedOpen && (
            <Button size="sm" variant="ghost" onClick={() => setTypedOpen(true)}>+ Barang tidak ada di nota</Button>
          )}
          {typedOpen && (
            <div className="space-y-2">
              <p className="text-xs text-ink-muted">
                {noteItems.length > 0 ? 'Barang tidak ada di nota: ketik' : 'Ketik'} nama lalu pilih dari daftar produk (satuan ikut terisi), lalu isi jumlah.
              </p>
              {rows.map((row, n) => {
                const must = needsItems && pickedCount === 0 && n === 0;
                return (
                  <div key={n} className="grid grid-cols-2 gap-1">
                    <ProductNameInput
                      index={n} value={row.name} required={must} onChange={(value) => setRow(n, 'name', value)}
                      onPick={(p) => setRows((list) => list.map((r, i) => (i === n ? { ...r, name: p.name.slice(0, 120), unit: p.unit } : r)))}
                    />
                    <Input aria-label={`Jumlah ${n + 1}`} placeholder="Jml" inputMode="decimal" value={row.quantity} maxLength={10} required={must} onChange={(e) => setRow(n, 'quantity', e.target.value)} />
                    <Input aria-label={`Satuan ${n + 1}`} placeholder="pcs" value={row.unit} maxLength={20} required={must} onChange={(e) => setRow(n, 'unit', e.target.value)} />
                  </div>
                );
              })}
              <div className="flex gap-2">
                {rows.length < RETURN_ITEMS_MAX && <Button size="sm" variant="secondary" onClick={() => setRows((list) => [...list, emptyRow()])}>+ Baris</Button>}
                {rows.length > 1 && <Button size="sm" variant="ghost" onClick={() => setRows((list) => list.slice(0, -1))}>Hapus baris terakhir</Button>}
              </div>
            </div>
          )}
          {kind === 'RETURN' && origins.length > 1 && (
            <div className="space-y-1" data-required data-filled={owner != null ? 'true' : 'false'} data-required-message="Pilih cabang pemilik barang retur.">
              <p className="text-sm font-medium">Barang retur ini milik cabang</p>
              <div className="flex flex-wrap gap-2">
                {origins.map((o) => <Button key={o.id} size="sm" variant={owner === o.id ? 'primary' : 'secondary'} onClick={() => setOwner(o.id)}>{o.name}</Button>)}
              </div>
            </div>
          )}
          <Field id="report-note" label={`${start + 2}. ${NOTE_LABELS[kind]}`} required={noteRequired(kind)}>
            <Textarea
              id="report-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder={NOTE_HINTS[kind]}
              required={noteRequired(kind)} minLength={noteRequired(kind) ? 5 : undefined}
            />
          </Field>
        </div>
      )}
    </>
  );
}

/**
 * Lapor masalah sesudah Terkirim (spec LT1 §13.5 butir 4, §14.1 butir 2, §15.4 butir 3; Logistik Tahap 4): pilih jenis,
 * pilih barang dari isi nota dengan tombol + / − (barang yang tidak ada di nota boleh diketik), catatan, foto kamera langsung.
 * Dipakai Trip Saya (truk, masalah tambahan sesudah Terkirim) dan Antar Sendiri. `fields` = isian tetap untuk API.
 */
export function ReportForm({ destination, origins, items: noteItems, endpoint, fields, hint, onDone, wayOutTripId }: {
  destination: string; origins: { id: number; name: string }[]; items: NoteItemOption[]; endpoint: string;
  fields: Record<string, string | number>; hint: string; onDone: (saved: boolean) => void;
  /** Trip truk (bukan Antar Sendiri): kotak salah diberi "Lanjut tanpa sistem" (Perbaikan Logistik Tahap 7). */
  wayOutTripId?: number;
}) {
  const toast = useToast();
  const draft = useReportDraft(noteItems, origins);
  // Foto tersimpan di HP begitu dijepret (Siapkan Kiriman Tahap 2); kunci = isian tetap API (trip + tujuan).
  const shots = usePhotoDraft(`report:${JSON.stringify(fields)}`);
  const photo = shots.one('photo');
  const setPhoto = (p: Blob | null) => shots.setOne('photo', p);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!photo) return;
    const problem = draft.problem();
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    const result = await postJson(endpoint, photoForm({ ...fields, ...draft.fields() }, photo));
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan.');
    toast(`Laporan ${destination} terkirim ke kantor.`, 'ok');
    shots.clear();
    onDone(true);
  }

  return (
    <div className="mx-auto max-w-md" data-required-scope>
    <Card className="space-y-3">
      <StepHeader place={`Lapor masalah · ${destination}`} title="Isi masalahnya, lalu foto barangnya" shoot="barang yang bermasalah (salah, kurang, rusak, retur), label atau isinya terlihat jelas." />
      <p className="text-sm text-ink-muted">{hint}</p>
      {wayOutTripId != null
        ? <StepError error={error} step={`Lapor masalah · ${destination}`} tripId={wayOutTripId} onLeave={() => onDone(false)} />
        : error && <Alert tone="danger">{error}</Alert>}
      <ReportFields draft={draft} />
      <p className="text-sm font-medium">{draft.kind ? '4.' : '2.'} Foto barangnya (wajib)</p>
      {photo ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={URL.createObjectURL(photo)} alt="Foto masalah" className="w-full rounded-lg" />
          <div className="flex gap-2">
            <Button block className="min-h-12" loading={busy} data-check-required onClick={send}>Kirim laporan</Button>
            <Button variant="secondary" className="min-h-12" disabled={busy} onClick={() => setPhoto(null)}>Ulangi</Button>
          </div>
        </>
      ) : <LiveCamera onPhoto={setPhoto} onError={setError} label="Foto barangnya" />}
      <Button variant="ghost" block disabled={busy} onClick={() => { shots.clear(); onDone(false); }}>Batal</Button>
    </Card>
    </div>
  );
}
