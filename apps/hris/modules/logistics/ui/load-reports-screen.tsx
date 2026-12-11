'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button, buttonClass } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert, Badge, Card, EmptyState } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { usePhotoDraft } from '@/lib/photo-drafts';
import { LOAD_MAX_PHOTOS, LOAD_STATUS_TONES, PREP_TAB_LABELS, type LoadPhotoKind, type PrepTab } from '../rules/load-reports';
import { rupiah } from '../rules/rates';
import type { CandidateNote, LoadPhotoView, loadReportDetail, prepScreen } from '../server/load-reports';
import { LiveCamera } from './capture';
import { PhotoLink, PhotoPopup } from './photo-popup';
import { useHoldBack } from './hold-back';

const selectClass = 'min-h-9 rounded-lg border border-line bg-surface px-3 text-sm';
const TABS: PrepTab[] = ['WAITING', 'DRAFT', 'DONE', 'CANCELLED'];

type Data = NonNullable<Awaited<ReturnType<typeof prepScreen>>>;
type Filter = { tab: PrepTab; branchId: number | null; from: string; to: string; q: string };

function tabHref(filter: Filter, tab: PrepTab, branchId = filter.branchId) {
  const params = new URLSearchParams({ tab, dari: filter.from, sampai: filter.to });
  if (branchId) params.set('cabang', String(branchId));
  if (filter.q) params.set('cari', filter.q);
  return `/logistics/load-reports?${params}`;
}

/** Jendela alasan wajib (Batal siapkan, Tutup tanpa foto). */
function ReasonDialog({ open, title, note, confirm, danger, busy, onClose, onConfirm }: {
  open: boolean; title: string; note: string; confirm: string; danger?: boolean; busy: boolean; onClose: () => void; onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');
  useEffect(() => {
    if (open) setReason('');
  }, [open]);
  return (
    <Dialog
      open={open} onClose={onClose} title={title}
      footer={<><Button variant="secondary" disabled={busy} onClick={onClose}>Kembali</Button><Button variant={danger ? 'danger' : 'primary'} loading={busy} data-check-required onClick={() => reason.trim().length >= 5 && onConfirm(reason)}>{confirm}</Button></>}
    >
      <Field id="prep-reason" label="Alasan" required>
        <Textarea id="prep-reason" required minLength={5} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Contoh: barang sudah dimuat driver sebelum sempat difoto" />
      </Field>
      <p className="mt-2 text-sm text-ink-muted">{note}</p>
    </Dialog>
  );
}

/** Kotak Perbantuan (owner 11 Des 2026): karyawan cabang lain membantu menyiapkan kiriman cabang yang menyala. */
function HelpCard({ data, send, busy }: { data: Data; send: (body: unknown, done?: string) => Promise<boolean>; busy: boolean }) {
  const [open, setOpen] = useState(false);
  const [branchId, setBranchId] = useState<number | null>(null);
  if (!data.help && !data.helpable.length) return null;
  return (
    <Card className="space-y-2">
      <p className="inline-flex flex-wrap items-center gap-1 font-medium">Perbantuan <NewBadge feature="fitur/perbantuan-siapkan-kiriman" /></p>
      {data.help ? (
        <>
          <p className="text-sm">Anda sedang membantu <b>{data.help.branch}</b> sejak {data.help.since}. Berakhir sendiri saat absen Pulang atau pukul 23.59.</p>
          <Button variant="secondary" disabled={busy} onClick={() => send({ action: 'help_end' }, 'Perbantuan selesai.')}>Selesai bantu</Button>
        </>
      ) : (
        <>
          <p className="text-sm text-ink-muted">Membantu menyiapkan kiriman di cabang lain hari ini? Tekan Perbantuan, pilih cabangnya.</p>
          {!data.onDuty && <p className="text-sm text-ink-muted">Absen Masuk dulu hari ini, baru bisa Perbantuan.</p>}
          <Button variant="secondary" disabled={busy || !data.onDuty} onClick={() => { setBranchId(null); setOpen(true); }}>Perbantuan</Button>
        </>
      )}
      <Dialog
        open={open} onClose={() => setOpen(false)} title="Perbantuan: pilih cabang yang dibantu"
        footer={<><Button variant="secondary" disabled={busy} onClick={() => setOpen(false)}>Batal</Button><Button loading={busy} data-check-required onClick={async () => { if (branchId && await send({ action: 'help_start', branchId }, 'Perbantuan dimulai.')) setOpen(false); }}>OK</Button></>}
      >
        <Field id="help-branch" label="Cabang yang dibantu" required>
          <Select id="help-branch" required value={branchId ?? ''} onChange={(e) => setBranchId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">Pilih cabang</option>
            {data.helpable.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        </Field>
        <p className="mt-2 text-sm text-ink-muted">Daftar Siapkan Kiriman cabang itu muncul di HP Anda sampai absen Pulang atau pukul 23.59. Nama Anda tampil dengan keterangan &quot;bantuan dari&quot; cabang Anda. Tanpa persetujuan, tanpa uang.</p>
      </Dialog>
    </Card>
  );
}

/** Siapkan Kiriman (owner 11 Des 2026): daftar nota Truk otomatis + status 3 tingkat + Perbantuan. */
export function PrepScreen({ data, filter }: { data: Data; filter: Filter }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closing, setClosing] = useState<CandidateNote | null>(null);

  async function send(body: unknown, done?: string) {
    setBusy(true);
    setError(null);
    const sent = await postJson('/api/logistics/load-reports', body);
    setBusy(false);
    if (!sent.ok) {
      setError(sent.error ?? 'Gagal menyimpan.');
      return false;
    }
    if (done) toast(done, 'ok');
    router.refresh();
    return true;
  }

  async function start(note: CandidateNote) {
    setBusy(true);
    setError(null);
    const sent = await postJson('/api/logistics/load-reports', { action: 'start', transactionId: note.transactionId });
    setBusy(false);
    if (!sent.ok) return setError(sent.error ?? 'Gagal menyimpan.');
    router.push(`/logistics/load-reports/${sent.data?.id}`);
  }

  const branch = data.branch;
  return (
    <div className="space-y-4">
      {error && <Alert tone="danger">{error}</Alert>}
      <HelpCard data={data} send={send} busy={busy} />
      {!branch ? (
        <EmptyState title="Belum ada cabang Siapkan Kiriman untuk Anda.">
          Karyawan cabang yang memakai Siapkan Kiriman langsung melihat daftarnya. Karyawan cabang lain tekan Perbantuan dulu.
        </EmptyState>
      ) : (
        <>
          {data.branches.length > 1 && (
            <nav className="flex flex-wrap gap-1" aria-label="Cabang">
              {data.branches.map((b) => (
                <Link key={b.id} href={tabHref(filter, filter.tab, b.id)} className={buttonClass({ variant: b.id === branch.id ? 'primary' : 'secondary', size: 'sm' })}>{b.name}</Link>
              ))}
            </nav>
          )}
          {!data.start && <Alert tone="warn">Tanggal mulai Siapkan Kiriman belum diatur di Pengaturan; daftar Belum disiapkan kosong.</Alert>}
          {!data.canWork && (
            <p className="text-sm text-ink-muted">
              {data.waiting.some((n) => n.canStart) ? <>Di {branch.name} Anda hanya menyiapkan nota yang Anda antar (Diantar kurir cabang).</> : <>Anda hanya melihat {branch.name}.</>}
              {' '}Untuk ikut menyiapkan nota Truk, tekan Perbantuan.
            </p>
          )}
          <nav className="flex flex-wrap gap-1" aria-label="Tab Siapkan Kiriman">
            {TABS.map((t) => {
              const count = t === 'WAITING' ? data.counts?.WAITING : t === 'DRAFT' ? data.counts?.DRAFT : null;
              return (
                <Link key={t} href={tabHref(filter, t)} className={buttonClass({ variant: t === filter.tab ? 'primary' : 'secondary', size: 'sm' })}>
                  {PREP_TAB_LABELS[t]}{count ? ` (${count})` : ''}
                </Link>
              );
            })}
          </nav>
          <form action="/logistics/load-reports" className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="tab" value={filter.tab} />
            <input type="hidden" name="cabang" value={branch.id} />
            {(filter.tab === 'DONE' || filter.tab === 'CANCELLED') && (
              <>
                <label className="text-sm">Dari <input type="date" name="dari" defaultValue={filter.from} className={selectClass} /></label>
                <label className="text-sm">Sampai <input type="date" name="sampai" defaultValue={filter.to} className={selectClass} /></label>
              </>
            )}
            <input name="cari" defaultValue={filter.q} placeholder="Nomor nota atau toko" className={`${selectClass} w-60`} />
            <button type="submit" className={buttonClass({ variant: 'secondary', size: 'sm' })}>Tampilkan</button>
          </form>

          {filter.tab === 'WAITING' ? (
            !data.waiting.length ? <EmptyState title="Semua nota sudah disiapkan." /> : (
              <ul className="space-y-2">
                {data.waiting.map((n) => (
                  <li key={n.transactionId}>
                    <Card className="space-y-2">
                      <p className="inline-flex flex-wrap items-center gap-1">
                        <Badge tone="warn">Belum disiapkan</Badge>
                        <span className="font-medium">{n.store}</span>
                        {n.courier && (
                          <span className="inline-flex items-center gap-1">
                            <Badge tone="info">Diantar kurir cabang · {n.courier}</Badge>
                            <NewBadge feature="fitur/siapkan-kiriman-kurir" />
                          </span>
                        )}
                      </p>
                      <p className="text-sm text-ink-muted">{n.trxNumber} · {n.trxOn} {n.at} · <span className="tabular-nums">{rupiah(n.amount)}</span></p>
                      <div className="flex flex-wrap gap-2">
                        {n.canStart && <Button className="min-h-12" disabled={busy} onClick={() => start(n)}>Mulai siapkan</Button>}
                        {data.canClose && <Button variant="secondary" disabled={busy} onClick={() => setClosing(n)}>Tutup tanpa foto</Button>}
                      </div>
                    </Card>
                  </li>
                ))}
              </ul>
            )
          ) : !data.reports.length ? <EmptyState title={`Tidak ada kiriman ${PREP_TAB_LABELS[filter.tab].toLowerCase()}.`} /> : (
            <ul className="space-y-2">
              {data.reports.map((r) => (
                <li key={r.id}>
                  <Link href={`/logistics/load-reports/${r.id}`} className="block">
                    <Card className="space-y-1 hover:border-primary">
                      <p className="inline-flex flex-wrap items-center gap-1">
                        <Badge tone={LOAD_STATUS_TONES[r.status]}>{r.statusLabel}</Badge>
                        <span className="font-medium">{r.store}</span>
                      </p>
                      <p className="text-sm text-ink-muted">{r.notes.join(', ') || '—'}</p>
                      <p className="text-sm">
                        {r.holder}{r.helpFrom && <span className="text-ink-muted"> (bantuan dari {r.helpFrom})</span>}
                        <span className="text-ink-muted"> · mulai {r.on} {r.at}</span>
                      </p>
                      <p className="text-sm text-ink-muted">
                        {r.noPhotoReason ? <>Tutup tanpa foto oleh {r.doneBy}: {r.noPhotoReason}</> : <>foto nota {r.photos.NOTE}, foto barang {r.photos.GOODS}</>}
                        {r.doneAt && !r.noPhotoReason && <> · siap {r.doneAt}</>}
                        {r.cancelReason && <> · batal: {r.cancelReason}</>}
                      </p>
                    </Card>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {data.reports.length >= 200 && <Alert tone="warn">Hanya 200 kiriman yang ditampilkan. Persempit tanggal atau pencarian.</Alert>}
        </>
      )}
      <ReasonDialog
        open={!!closing} title={`Tutup tanpa foto: ${closing?.trxNumber ?? ''}`} confirm="Tutup tanpa foto" busy={busy}
        note="Nota langsung Sudah siap tanpa foto dan keluar dari daftar. Pakai hanya bila barang sudah dikirim tanpa disiapkan di sistem."
        onClose={() => setClosing(null)}
        onConfirm={async (reason) => { if (closing && await send({ action: 'close_no_photo', transactionId: closing.transactionId, reason }, 'Ditutup tanpa foto.')) setClosing(null); }}
      />
    </div>
  );
}

/** Cari dan pilih nota toko yang sama yang belum disiapkan (Tambah nota toko ini): Truk, atau kurir cabang pengantar yang sama. */
function NotePicker({ branchId, customerId, reportId, chosen, onChange }: {
  branchId: number; customerId: number; reportId: number; chosen: CandidateNote[]; onChange: (notes: CandidateNote[]) => void;
}) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<CandidateNote[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let stop = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      const params = new URLSearchParams({ branch: String(branchId), customer: String(customerId), report: String(reportId) });
      if (q.trim()) params.set('q', q.trim());
      try {
        const res = await fetch(`/api/logistics/load-reports?${params}`, { cache: 'no-store' });
        const data = await res.json();
        if (stop) return;
        if (!res.ok) setError(data.error ?? 'Gagal memuat nota.');
        else {
          setError(null);
          setRows(data.rows);
        }
      } catch {
        if (!stop) setError('Terjadi kesalahan jaringan, silakan coba lagi.');
      } finally {
        if (!stop) setLoading(false);
      }
    }, 300);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [branchId, q, customerId, reportId]);
  const picked = new Set(chosen.map((n) => n.transactionId));
  function toggle(note: CandidateNote) {
    onChange(picked.has(note.transactionId) ? chosen.filter((n) => n.transactionId !== note.transactionId) : [...chosen, note]);
  }
  return (
    <div className="space-y-2">
      <Field id="load-note-search" label="Cari nomor nota">
        <Input id="load-note-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Contoh: TRX-20261212" />
      </Field>
      {error && <Alert tone="danger">{error}</Alert>}
      {loading && !rows.length ? <p className="text-sm text-ink-muted">Memuat nota…</p> : !rows.length ? (
        <EmptyState title="Tidak ada nota lain toko ini yang belum disiapkan." />
      ) : (
        <ul className="max-h-80 space-y-1 overflow-y-auto" data-required data-filled={chosen.length ? 'true' : 'false'}>
          {rows.map((n) => (
            <li key={n.transactionId}>
              <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-line p-2">
                <input type="checkbox" className="mt-1" checked={picked.has(n.transactionId)} onChange={() => toggle(n)} />
                <span className="text-sm">
                  <b>{n.trxNumber}</b><br />
                  <span className="text-ink-muted">{n.trxOn} {n.at} · <span className="tabular-nums">{rupiah(n.amount)}</span></span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type Detail = NonNullable<Awaited<ReturnType<typeof loadReportDetail>>>;

function PhotoGrid({ photos, onRemove }: { photos: LoadPhotoView[]; onRemove?: (photo: LoadPhotoView) => void }) {
  if (!photos.length) return <p className="text-sm text-ink-muted">Belum ada foto.</p>;
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {photos.map((p) => (
        <li key={p.id} className="space-y-1">
          <PhotoPopup src={p.url} alt={p.label} className="block w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.url} alt={p.label} loading="lazy" className="aspect-[4/3] w-full rounded-lg bg-black object-cover" />
          </PhotoPopup>
          <p className="text-xs text-ink-muted">{p.by} · {p.at}{p.late && <> · <Badge tone="warn">susulan</Badge></>}</p>
          {onRemove && <Button size="sm" variant="secondary" onClick={() => onRemove(p)}>Buang</Button>}
        </li>
      ))}
    </ul>
  );
}

/** Rincian Siapkan Kiriman (spec LT1 §15.1 butir 3–5, 8; owner 11 Des 2026). */
export function LoadReportDetailScreen({ report }: { report: Detail }) {
  const router = useRouter();
  const toast = useToast();
  const [camera, setCamera] = useState<LoadPhotoKind | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addNotes, setAddNotes] = useState(false);
  const [extra, setExtra] = useState<CandidateNote[]>([]);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);

  async function send(body: unknown, done?: string) {
    setBusy(true);
    setError(null);
    const sent = await postJson('/api/logistics/load-reports', body);
    setBusy(false);
    if (!sent.ok) {
      setError(sent.error ?? 'Gagal menyimpan.');
      return false;
    }
    if (done) toast(done, 'ok');
    router.refresh();
    return true;
  }

  // Siapkan Kiriman Tahap 2 (owner 11 Des 2026): kamera tetap terbuka, foto berkali-kali. Tiap foto masuk antrean yang
  // tersimpan di HP lalu dikirim satu per satu; gagal kirim / keluar aplikasi → foto tetap di HP dan dikirim saat dibuka lagi.
  const queue = usePhotoDraft(report.canWork ? `prep:${report.id}` : null);
  const pending = { NOTE: queue.list('NOTE').length, GOODS: queue.list('GOODS').length };
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    if (sending || failed) return;
    const kind: LoadPhotoKind | null = queue.list('NOTE').length ? 'NOTE' : queue.list('GOODS').length ? 'GOODS' : null;
    if (!kind) return;
    const photo = queue.list(kind)[0];
    setSending(true);
    void (async () => {
      const form = new FormData();
      form.append('reportId', String(report.id));
      form.append('kind', kind);
      form.append('photo', photo, 'foto.jpg');
      const sent = await postJson('/api/logistics/load-reports', form);
      setSending(false);
      if (!sent.ok) return setFailed(sent.error ?? 'Foto gagal terkirim.');
      queue.set(kind, (list) => list.filter((p) => p !== photo));
      router.refresh();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue.total, sending, failed]);
  const waiting = pending.NOTE + pending.GOODS;
  const holdBack = useHoldBack(camera !== null || waiting > 0, () => router.push('/logistics/load-reports'));

  function shoot(photo: Blob) {
    if (!camera) return;
    queue.set(camera, (list) => [...list, photo]);
  }

  const notePhotos = report.photos.filter((p) => p.kind === 'NOTE');
  const goodsPhotos = report.photos.filter((p) => p.kind === 'GOODS');
  const late = report.status === 'DONE';
  const remove = report.canEditDraft ? (p: LoadPhotoView) => send({ action: 'remove_photo', reportId: report.id, photoId: p.id }, 'Foto dibuang.') : undefined;
  const notes = report.counts.NOTE + pending.NOTE;
  const canNote = report.canWork && notes < LOAD_MAX_PHOTOS.NOTE;
  const canGoods = report.canWork && notes > 0 && report.counts.GOODS + pending.GOODS < LOAD_MAX_PHOTOS.GOODS;

  return (
    <div className="space-y-4">
      {holdBack}
      {error && <Alert tone="danger">{error}</Alert>}
      <Card className="space-y-1">
        <p className="inline-flex flex-wrap items-center gap-1">
          <Badge tone={LOAD_STATUS_TONES[report.status]}>{report.statusLabel}</Badge>
          <span className="font-semibold">{report.store}</span>
          <span className="text-sm text-ink-muted">· {report.branch}</span>
        </p>
        {(report.address || report.phone) && <p className="text-sm text-ink-muted">{[report.address, report.phone].filter(Boolean).join(' · ')}</p>}
        {report.courier && <p className="text-sm"><Badge tone="info">Diantar kurir cabang · {report.courier}</Badge></p>}
        <p className="text-sm">
          Penanggung jawab: <b>{report.holder}</b>{report.holderHelpFrom && <> (bantuan dari {report.holderHelpFrom})</>}
          {report.holderSince && <span className="text-ink-muted"> · sejak {report.holderSince}</span>}
        </p>
        {report.doneAt && <p className="text-sm text-ink-muted">Sudah siap · {report.doneBy} · {report.doneAt}</p>}
        {report.noPhotoReason && <p className="text-sm text-warn">Ditutup tanpa foto: {report.noPhotoReason}</p>}
        {report.cancelledAt && <p className="text-sm text-danger">Batal {report.cancelledBy} · {report.cancelledAt} · {report.cancelReason}</p>}
      </Card>

      {report.status === 'DRAFT' && report.canWork && !report.isHolder && (
        <Alert tone="info">
          Anda boleh membantu memfoto. Bila {report.holder} tidak melanjutkan, tekan <b>Ambil alih</b> supaya Anda yang menjadi penanggung jawab.
          <div className="mt-2"><Button variant="secondary" disabled={busy} onClick={() => send({ action: 'take_over', reportId: report.id }, 'Kiriman diambil alih.')}>Ambil alih</Button></div>
        </Alert>
      )}

      <section className="space-y-2">
        <h2 className="font-semibold">Nota kasir</h2>
        <ul className="space-y-1">
          {report.notes.map((n) => (
            <li key={n.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-2 text-sm">
              <span>
                <b>{n.trxNumber}</b> · <span className="tabular-nums">{rupiah(n.amount)}</span>
                {n.kasirAmount != null && n.kasirAmount !== n.amount && <> · <Badge tone="warn">kasir sekarang {rupiah(n.kasirAmount)}</Badge></>}
                {n.voided && <> · <Badge tone="danger">batal di kasir</Badge></>}
                {n.notTruck && !n.voided && <> · <Badge tone="warn">cara kirim di kasir sudah diubah</Badge></>}
              </span>
              {report.canEditDraft && report.notes.length > 1 && (
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => send({ action: 'release_note', reportId: report.id, noteId: n.id }, 'Nota dilepas.')}>Lepas</Button>
              )}
            </li>
          ))}
        </ul>
        {report.notes.some((n) => n.voided || n.notTruck) && report.status === 'DRAFT' && (
          <p className="text-sm text-ink-muted">Nota batal atau cara kirimnya diubah di kasir: tekan Batal siapkan (alasan) atau Lepas nota itu.</p>
        )}
        {report.canEditDraft && <Button size="sm" variant="secondary" onClick={() => { setExtra([]); setAddNotes(true); }}>Tambah nota toko ini</Button>}
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">1. Foto nota ({report.counts.NOTE}/{LOAD_MAX_PHOTOS.NOTE})</h2>
        <PhotoGrid photos={notePhotos} onRemove={remove} />
        {canNote && camera !== 'NOTE' && <Button variant={notes ? 'secondary' : 'primary'} className="min-h-12" onClick={() => setCamera('NOTE')}>{late ? 'Tambah foto nota susulan' : 'Foto nota'}</Button>}
        {camera === 'NOTE' && (canNote ? <LiveCamera onPhoto={shoot} onError={setError} label="Ambil foto nota" /> : <p className="text-sm text-ink-muted">Foto nota sudah {LOAD_MAX_PHOTOS.NOTE}, batasnya.</p>)}
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">2. Foto barang ({report.counts.GOODS}/{LOAD_MAX_PHOTOS.GOODS})</h2>
        {notes === 0 && report.status === 'DRAFT' ? <p className="text-sm text-ink-muted">Foto nota dulu, baru foto barang.</p> : <PhotoGrid photos={goodsPhotos} onRemove={remove} />}
        {canGoods && camera !== 'GOODS' && <Button variant={report.counts.GOODS + pending.GOODS ? 'secondary' : 'primary'} className="min-h-12" onClick={() => setCamera('GOODS')}>{late ? 'Tambah foto barang susulan' : 'Foto barang'}</Button>}
        {camera === 'GOODS' && (canGoods ? <LiveCamera onPhoto={shoot} onError={setError} label="Ambil foto barang" /> : <p className="text-sm text-ink-muted">Foto barang sudah {LOAD_MAX_PHOTOS.GOODS}, batasnya.</p>)}
      </section>

      {waiting > 0 && (
        <Alert tone={failed ? 'danger' : 'info'} title={failed ? `${waiting} foto belum terkirim` : `Mengirim ${waiting} foto…`}>
          <span className="block">
            {failed ? <>Terakhir gagal: {failed} Foto tetap tersimpan di HP ini.</> : 'Kamera boleh terus dipakai. Foto tersimpan di HP sampai terkirim.'}
          </span>
          {failed && (
            <span className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => setFailed(null)}>Coba kirim lagi</Button>
              <Button size="sm" variant="secondary" onClick={() => { queue.clear(); setFailed(null); }}>Buang foto belum terkirim</Button>
            </span>
          )}
        </Alert>
      )}
      {camera && <Button variant="secondary" onClick={() => setCamera(null)}>Tutup kamera</Button>}

      {(report.canEditDraft || report.canClose) && (
        <div className="flex flex-wrap gap-2">
          {report.canEditDraft && (
            <Button className="min-h-12" loading={busy} disabled={!report.counts.NOTE || !report.counts.GOODS || waiting > 0} onClick={() => send({ action: 'finish', reportId: report.id }, 'Kiriman sudah siap.')}>Sudah siap</Button>
          )}
          {report.canEditDraft && <Button variant="danger" disabled={busy} onClick={() => setCancelOpen(true)}>Batal siapkan</Button>}
          {report.canClose && <Button variant="secondary" disabled={busy} onClick={() => setCloseOpen(true)}>Tutup tanpa foto</Button>}
        </div>
      )}
      {report.status === 'DRAFT' && <p className="text-sm text-ink-muted">Kamera tetap terbuka: jepret berkali-kali, tiap foto langsung dikirim. Kiriman boleh ditinggal dan dilanjutkan. Sesudah Sudah siap, foto terkunci (hanya bisa menambah foto susulan).</p>}

      {report.events.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm text-ink-muted">Riwayat ({report.events.length})</summary>
          <ul className="mt-2 space-y-1 text-sm text-ink-muted">
            {report.events.map((e) => <li key={e.id}>{e.at} · {e.label} · {e.by}{e.helpFrom && <> (bantuan dari {e.helpFrom})</>}{e.reason && <> · {e.reason}</>}</li>)}
          </ul>
        </details>
      )}
      {report.removedPhotos.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm text-ink-muted">Foto yang dibuang ({report.removedPhotos.length})</summary>
          <ul className="mt-2 space-y-1 text-sm text-ink-muted">
            {report.removedPhotos.map((p) => <li key={p.id}>{p.label} · {p.by} · {p.at} · dibuang {p.removed} · <PhotoLink href={p.url} label="Lihat" /></li>)}
          </ul>
        </details>
      )}

      <Dialog
        open={addNotes} onClose={() => setAddNotes(false)} title={`Tambah nota ${report.store}`}
        footer={<><Button variant="secondary" disabled={busy} onClick={() => setAddNotes(false)}>Batal</Button><Button loading={busy} data-check-required onClick={async () => { if (extra.length && await send({ action: 'add_notes', reportId: report.id, transactionIds: extra.map((n) => n.transactionId) }, 'Nota ditambahkan.')) setAddNotes(false); }}>Tambah</Button></>}
      >
        <NotePicker branchId={report.branchId} customerId={report.customerId} reportId={report.id} chosen={extra} onChange={setExtra} />
      </Dialog>
      <ReasonDialog
        open={cancelOpen} title="Batal siapkan" confirm="Batal siapkan" danger busy={busy}
        note="Nota kembali ke daftar Belum disiapkan dan bisa disiapkan lagi. Riwayat dan fotonya tetap tersimpan."
        onClose={() => setCancelOpen(false)}
        onConfirm={async (reason) => { if (await send({ action: 'cancel', reportId: report.id, reason }, 'Batal disiapkan.')) setCancelOpen(false); }}
      />
      <ReasonDialog
        open={closeOpen} title="Tutup tanpa foto" confirm="Tutup tanpa foto" busy={busy}
        note="Kiriman langsung Sudah siap. Foto yang sudah ada tetap tersimpan. Pakai bila barang sudah dikirim tanpa sempat difoto."
        onClose={() => setCloseOpen(false)}
        onConfirm={async (reason) => { if (await send({ action: 'close_no_photo', reportId: report.id, reason }, 'Ditutup tanpa foto.')) setCloseOpen(false); }}
      />
    </div>
  );
}
