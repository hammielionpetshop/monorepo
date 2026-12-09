'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Alert, Card } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { RETURN_ITEMS_MAX } from '../rules/returned-goods';
import { ITEMS_REQUIRED, cleanReportItems, type NoteItemOption, type ReportItemInput } from '../rules/report-items';
import { REPORT_KINDS, type ReportKind } from '../rules/store-payments';
import { LiveCamera, photoForm } from './capture';

const NOTE_LABELS: Record<ReportKind, string> = {
  WRONG_ITEM: 'Barang yang seharusnya dikirim (wajib)', SHORT: 'Catatan (boleh kosong)', DAMAGED: 'Catatan: rusaknya seperti apa (boleh kosong)',
  RETURN: 'Catatan: alasan retur (boleh kosong)', PRICE: 'Harga yang diminta toko (wajib)', OTHER: 'Ceritakan kendalanya (wajib)',
};
const NOTE_HINTS: Record<ReportKind, string> = {
  WRONG_ITEM: 'Contoh: harusnya Royal Canin 2 kg, yang termuat 1 kg', SHORT: 'Contoh: 1 dus tertinggal di gudang', DAMAGED: 'Contoh: sak sobek di bagian bawah',
  RETURN: 'Contoh: toko tidak jadi pesan', PRICE: 'Contoh: toko minta Rp95.000 per sak', OTHER: 'Contoh: toko tutup, barang dititip ke tetangga',
};
const noteRequired = (kind: ReportKind | null) => kind === 'OTHER' || kind === 'PRICE' || kind === 'WRONG_ITEM';
const emptyRow = () => ({ name: '', quantity: '', unit: '' });

/**
 * Lapor masalah sesudah Terkirim (spec LT1 §13.5 butir 4, §14.1 butir 2, §15.4 butir 3; Logistik Tahap 4): pilih jenis,
 * pilih barang dari isi nota dengan tombol + / − (barang yang tidak ada di nota boleh diketik), catatan, foto kamera langsung.
 * Dipakai Trip Saya (truk) dan Antar Sendiri. `fields` = isian tetap untuk API (aksi, trip, kunjungan/tujuan).
 */
export function ReportForm({ destination, origins, items: noteItems, endpoint, fields, hint, onDone }: {
  destination: string; origins: { id: number; name: string }[]; items: NoteItemOption[]; endpoint: string;
  fields: Record<string, string | number>; hint: string; onDone: (saved: boolean) => void;
}) {
  const toast = useToast();
  const [kind, setKind] = useState<ReportKind | null>(null);
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [typedOpen, setTypedOpen] = useState(noteItems.length === 0);
  const [rows, setRows] = useState([emptyRow()]);
  const [owner, setOwner] = useState<number | null>(origins.length === 1 ? origins[0].id : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const needsItems = !!kind && ITEMS_REQUIRED.includes(kind);
  const pickedCount = Object.values(counts).filter((n) => n > 0).length;
  const typedFilled = typedOpen && rows.some((r) => r.name.trim() || r.quantity.trim() || r.unit.trim());
  const multiNote = new Set(noteItems.map((i) => i.noteNumber)).size > 1;
  const setRow = (index: number, field: 'name' | 'quantity' | 'unit', value: string) =>
    setRows((list) => list.map((row, n) => (n === index ? { ...row, [field]: value } : row)));
  const bump = (item: NoteItemOption, step: number) =>
    setCounts((c) => ({ ...c, [item.ref]: Math.min(item.quantity, Math.max(0, (c[item.ref] ?? 0) + step)) }));

  const input = (): ReportItemInput[] => [
    ...Object.entries(counts).filter(([, n]) => n > 0).map(([ref, n]) => ({ ref, quantity: n })),
    ...(typedOpen ? rows : []),
  ];

  async function send() {
    if (!kind || !photo) return;
    const check = cleanReportItems(kind, input(), noteItems);
    if (!check.ok) return setError(check.error);
    if (kind === 'RETURN' && origins.length > 1 && owner == null) return setError('Pilih barang retur milik cabang mana.');
    setBusy(true);
    setError(null);
    const result = await postJson(endpoint, photoForm({
      ...fields, kind, note, items: JSON.stringify(input()), ownerBranchId: kind === 'RETURN' ? owner : null,
    }, photo));
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan.');
    toast(`Laporan ${destination} terkirim ke kantor.`, 'ok');
    onDone(true);
  }

  return (
    <div className="mx-auto max-w-md" data-required-scope>
    <Card className="space-y-3">
      <h2 className="font-semibold">Lapor masalah: {destination}</h2>
      <p className="text-sm text-ink-muted">{hint}</p>
      {error && <Alert tone="danger">{error}</Alert>}
      <p className="text-sm font-medium">1. Masalahnya apa?</p>
      <div className="grid grid-cols-2 gap-2" data-required data-filled={kind ? 'true' : 'false'} data-required-message="Pilih jenis masalahnya.">
        {REPORT_KINDS.map((k) => (
          <Button key={k.code} className="min-h-11" variant={kind === k.code ? 'primary' : 'secondary'} onClick={() => setKind(k.code)}>{k.label}</Button>
        ))}
      </div>
      {kind && (
        <div className="space-y-2">
          <p className="text-sm font-medium">2. Barang yang mana? {needsItems ? '' : <span className="font-normal text-ink-muted">(boleh dilewati)</span>}</p>
          {noteItems.length > 0 && (
            <div
              className="space-y-1" data-required={needsItems && !typedFilled ? '' : undefined} data-filled={pickedCount > 0 ? 'true' : 'false'}
              data-required-message="Tekan + pada barang yang bermasalah."
            >
              <p className="text-xs text-ink-muted">Tekan + sebanyak barang yang bermasalah.</p>
              {noteItems.map((item, n) => {
                const count = counts[item.ref] ?? 0;
                return (
                  <div key={item.ref}>
                    {multiNote && (n === 0 || noteItems[n - 1].noteNumber !== item.noteNumber) && (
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
              {noteItems.length > 0 && <p className="text-xs text-ink-muted">Barang tidak ada di nota: ketik nama, jumlah, satuan.</p>}
              {rows.map((row, n) => {
                const must = needsItems && pickedCount === 0 && n === 0;
                return (
                  <div key={n} className="grid grid-cols-[1fr_4.5rem_4.5rem] gap-1">
                    <Input aria-label={`Nama barang ${n + 1}`} placeholder="Nama barang" value={row.name} maxLength={120} required={must} minLength={2} onChange={(e) => setRow(n, 'name', e.target.value)} />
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
          <Field id="report-note" label={`3. ${NOTE_LABELS[kind]}`} required={noteRequired(kind)}>
            <Textarea
              id="report-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder={NOTE_HINTS[kind]}
              required={noteRequired(kind)} minLength={noteRequired(kind) ? 5 : undefined}
            />
          </Field>
        </div>
      )}
      <p className="text-sm font-medium">{kind ? '4.' : '2.'} Foto barangnya (wajib)</p>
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
      <Button variant="ghost" block disabled={busy} onClick={() => onDone(false)}>Batal</Button>
    </Card>
    </div>
  );
}
