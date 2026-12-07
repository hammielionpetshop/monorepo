'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Button, buttonClass } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { HoldButton } from '@/components/ui/hold-button';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert, Badge, Card, EmptyState } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { percentText, periodLabel, weightsProblem } from '../rules/measures';
import type { MeasureInfo } from '../server/compute';
import type { CriteriaGroupView, CriteriaScreen, TargetRow, TargetsScreen } from '../server/screens';

const REASON_MAX = 500;

export function PerformanceSettingsTabs({ active }: { active: 'criteria' | 'targets' | 'measures' | 'bonus' }) {
  const tabs = [
    { key: 'criteria', href: '/settings/performance', label: 'Kriteria Rapor' },
    { key: 'targets', href: '/settings/performance/targets', label: 'Target Omzet' },
    { key: 'measures', href: '/settings/performance/measures', label: 'Daftar Ukuran' },
    { key: 'bonus', href: '/settings/performance/bonus', label: 'Bonus Terukur' },
  ] as const;
  return (
    <div className="flex flex-wrap gap-2">
      {tabs.map((t) => (
        <Link key={t.key} href={t.href} className={buttonClass({ variant: t.key === active ? 'primary' : 'secondary', size: 'sm' })}>{t.label}</Link>
      ))}
    </div>
  );
}

const STATE: Record<CriteriaGroupView['state'], { label: string; tone: 'ok' | 'info' | 'warn' }> = {
  CURRENT: { label: 'Berlaku', tone: 'ok' }, SCHEDULED: { label: 'Terjadwal', tone: 'info' }, REPLACED: { label: 'Diganti', tone: 'warn' }, STOPPED: { label: 'Nonaktif', tone: 'warn' },
};

type Draft = { positionId: number | null; branchId: number | null; weights: Record<string, string>; fromPeriod: string; reason: string };

/** KIN-L06 Kriteria Rapor + KIN-L07 Ubah Kriteria. */
export function CriteriaView({ screen }: { screen: CriteriaScreen }) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState<Draft | null>(null);
  const [stopping, setStopping] = useState<CriteriaGroupView | null>(null);
  const [stopPeriod, setStopPeriod] = useState(screen.nextPeriod);
  const [stopReason, setStopReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [showOld, setShowOld] = useState(false);
  const [draftLink, setDraftLink] = useState<number | null>(null);

  const used = new Set(screen.usedScopes);
  const scopeUsed = (d: Draft) => d.positionId != null && used.has(`${d.positionId}|${d.branchId ?? 'ALL'}`);
  const items = (d: Draft) => Object.entries(d.weights).filter(([, w]) => w.trim() !== '').map(([measureCode, w]) => ({ measureCode, weight: Number(w) }));
  const total = editing ? items(editing).reduce((n, i) => n + (Number.isFinite(i.weight) ? i.weight : 0), 0) : 0;
  const problem = editing ? weightsProblem(items(editing)) : null;
  const periodOptions = editing ? screen.periods.filter((p) => !scopeUsed(editing) || p.start > screen.currentPeriod) : [];

  function startEdit(group?: CriteriaGroupView) {
    setDraftLink(null);
    const weights: Record<string, string> = {};
    for (const item of group?.items ?? []) weights[item.code] = String(item.weight);
    const d: Draft = { positionId: group?.positionId ?? null, branchId: group?.branchId ?? null, weights, fromPeriod: '', reason: '' };
    d.fromPeriod = scopeUsed(d) ? screen.nextPeriod : screen.currentPeriod;
    setEditing(d);
  }
  async function save() {
    if (!editing || editing.positionId == null) return;
    setBusy(true);
    const result = await postJson('/api/performance', {
      kind: 'criteria.save', positionId: editing.positionId, branchId: editing.branchId, fromPeriod: editing.fromPeriod, items: items(editing), reason: editing.reason || null,
    });
    setBusy(false);
    if (!result.ok) return toast(result.error ?? 'Gagal menyimpan.', 'danger');
    setEditing(null);
    const draftId = typeof result.data?.draftId === 'number' ? result.data.draftId : null;
    setDraftLink(draftId);
    toast('Kriteria rapor disimpan.', 'ok');
    router.refresh();
  }
  async function stop() {
    if (!stopping) return;
    setBusy(true);
    const result = await postJson('/api/performance', { kind: 'criteria.stop', id: stopping.id, fromPeriod: stopPeriod, reason: stopReason });
    setBusy(false);
    if (!result.ok) return toast(result.error ?? 'Gagal menyimpan.', 'danger');
    setStopping(null);
    toast('Kriteria dinonaktifkan.', 'ok');
    router.refresh();
  }

  const shown = screen.groups.filter((g) => showOld || g.state === 'CURRENT' || g.state === 'SCHEDULED');
  return (
    <div className="space-y-4">
      <PerformanceSettingsTabs active="criteria" />
      <p className="text-sm text-ink-muted">
        Kriteria per jabatan per cabang (atau semua cabang; yang khusus cabang menang). Jumlah bobot 100. Perubahan berlaku mulai periode berikutnya;
        kriteria pertama untuk jabatan + cabang boleh mulai periode berjalan ({screen.currentLabel}). Jabatan tanpa kriteria tidak punya rapor.
      </p>
      {draftLink && (
        <Alert tone="info" title="Umumkan perubahannya">
          Draf pengumuman Papan Perubahan Aturan sudah disiapkan. <Link className="underline" href={`/announcements/rules/drafts/${draftLink}`}>Buka draf dan terbitkan</Link>.
        </Alert>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {screen.canEdit && <Button onClick={() => startEdit()}>Kriteria baru <NewBadge feature="/settings/performance" /></Button>}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showOld} onChange={(e) => setShowOld(e.target.checked)} /> Tampilkan yang diganti / nonaktif</label>
      </div>
      {shown.length === 0 ? (
        <EmptyState title="Belum ada kriteria rapor">Semua jabatan belum punya rapor. Kriteria dan bobot diisi saat menyiapkan tayang.</EmptyState>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {shown.map((g) => (
            <Card key={g.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-medium">{g.position} · {g.branch}</div>
                <Badge tone={STATE[g.state].tone}>{STATE[g.state].label}</Badge>
              </div>
              <div className="mt-1 text-xs text-ink-muted">
                Mulai periode {g.fromLabel}{g.stoppedLabel ? ` · nonaktif mulai ${g.stoppedLabel}` : ''}
              </div>
              <ul className="mt-2 text-sm">
                {g.items.map((i) => <li key={i.code} className="flex justify-between"><span>{i.name}</span><span>{i.weight}</span></li>)}
              </ul>
              {g.reason && <p className="mt-2 text-xs text-ink-muted">Alasan: {g.reason}</p>}
              {g.stopReason && <p className="mt-1 text-xs text-ink-muted">Alasan nonaktif: {g.stopReason}</p>}
              {g.announcementDraftId && <Link className="mt-1 inline-block text-xs underline" href={`/announcements/rules/drafts/${g.announcementDraftId}`}>Draf pengumuman</Link>}
              {screen.canEdit && (g.state === 'CURRENT' || g.state === 'SCHEDULED') && (
                <div className="mt-3 flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => startEdit(g)}>Ubah</Button>
                  {!g.stoppedFromPeriod && <Button size="sm" variant="ghost" onClick={() => { setStopping(g); setStopReason(''); setStopPeriod(g.fromPeriod >= screen.nextPeriod ? '' : screen.nextPeriod); }}>Nonaktifkan</Button>}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={editing != null}
        onClose={() => setEditing(null)}
        title="Ubah kriteria rapor"
        footer={(
          <>
            <Button variant="ghost" onClick={() => setEditing(null)}>Batal</Button>
            {editing && <HoldButton key={`${editing.positionId}-${total}-${editing.fromPeriod}`} loading={busy} disabled={!!problem && editing.positionId != null} data-check-required onClick={save}>Simpan</HoldButton>}
          </>
        )}
      >
        {editing && (
          <div className="space-y-4">
            <div className="text-sm font-medium">1. Jabatan dan cabang</div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="c-pos" label="Jabatan" required>
                <Select id="c-pos" required value={editing.positionId ?? ''} onChange={(e) => {
                  const d = { ...editing, positionId: e.target.value ? Number(e.target.value) : null };
                  setEditing({ ...d, fromPeriod: scopeUsed(d) ? screen.nextPeriod : screen.currentPeriod });
                }}>
                  <option value="">Pilih jabatan</option>
                  {screen.positions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              </Field>
              <Field id="c-branch" label="Cabang">
                <Select id="c-branch" value={editing.branchId ?? ''} onChange={(e) => {
                  const d = { ...editing, branchId: e.target.value ? Number(e.target.value) : null };
                  setEditing({ ...d, fromPeriod: scopeUsed(d) ? screen.nextPeriod : screen.currentPeriod });
                }}>
                  <option value="">Semua cabang</option>
                  {screen.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </Select>
              </Field>
            </div>
            <div className="text-sm font-medium">2. Ukuran dan bobot</div>
            <div className="space-y-2">
              {screen.measures.map((m) => (
                <div key={m.code} className="flex items-center justify-between gap-3">
                  <label htmlFor={`w-${m.code}`} className={`text-sm ${m.active ? '' : 'text-ink-muted'}`}>
                    {m.name}{!m.active && <span className="block text-xs">{m.note}</span>}
                  </label>
                  <Input
                    id={`w-${m.code}`} className="w-24 text-right" inputMode="numeric" disabled={!m.active} placeholder="-"
                    value={editing.weights[m.code] ?? ''}
                    onChange={(e) => setEditing({ ...editing, weights: { ...editing.weights, [m.code]: e.target.value.replace(/[^0-9]/g, '') } })}
                  />
                </div>
              ))}
              <div className={`text-sm font-medium ${total === 100 ? 'text-ok' : 'text-danger'}`}>
                Jumlah bobot {total}{total !== 100 && ` — ${total < 100 ? `kurang ${100 - total}` : `lebih ${total - 100}`}`}
              </div>
            </div>
            <div className="text-sm font-medium">3. Berlaku mulai</div>
            <Field id="c-from" label="Periode" required>
              <Select id="c-from" required value={editing.fromPeriod} onChange={(e) => setEditing({ ...editing, fromPeriod: e.target.value })}>
                {periodOptions.map((p) => <option key={p.start} value={p.start}>{p.label}</option>)}
              </Select>
            </Field>
            {scopeUsed(editing) && <p className="text-xs text-ink-muted">Jabatan + cabang ini sudah punya kriteria, jadi perubahan paling cepat berlaku periode berikutnya.</p>}
            <Field id="c-reason" label={scopeUsed(editing) ? 'Alasan perubahan' : 'Catatan (boleh kosong)'} required={scopeUsed(editing)}>
              <Textarea id="c-reason" maxLength={REASON_MAX} value={editing.reason} onChange={(e) => setEditing({ ...editing, reason: e.target.value })} required={scopeUsed(editing)} />
            </Field>
            {problem && editing.positionId != null && <Alert tone="warn">{problem}</Alert>}
            <p className="text-xs text-ink-muted">Sesudah disimpan, draf pengumuman Papan Perubahan Aturan disiapkan untuk jabatan + cabang ini.</p>
          </div>
        )}
      </Dialog>

      <Dialog
        open={stopping != null}
        onClose={() => setStopping(null)}
        title="Nonaktifkan kriteria"
        footer={(
          <>
            <Button variant="ghost" onClick={() => setStopping(null)}>Batal</Button>
            <HoldButton variant="danger" loading={busy} data-check-required onClick={stop}>Nonaktifkan</HoldButton>
          </>
        )}
      >
        {stopping && (
          <div className="space-y-3">
            <p className="text-sm">{stopping.position} · {stopping.branch}. Mulai periode yang dipilih jabatan ini tidak punya rapor (kecuali ada kriteria semua cabang).</p>
            <Field id="s-from" label="Nonaktif mulai periode" required>
              <Select id="s-from" required value={stopPeriod} onChange={(e) => setStopPeriod(e.target.value)}>
                <option value="">Pilih periode</option>
                {screen.periods.filter((p) => p.start >= screen.nextPeriod && p.start > stopping.fromPeriod).map((p) => <option key={p.start} value={p.start}>{p.label}</option>)}
              </Select>
            </Field>
            <Field id="s-reason" label="Alasan" required>
              <Textarea id="s-reason" maxLength={REASON_MAX} value={stopReason} onChange={(e) => setStopReason(e.target.value)} required />
            </Field>
          </div>
        )}
      </Dialog>
    </div>
  );
}

const rp = (n: number) => `Rp${n.toLocaleString('id-ID')}`;

/** KIN-L08 Target Omzet Cabang. */
export function TargetsView({ screen }: { screen: TargetsScreen }) {
  const router = useRouter();
  const path = usePathname();
  const toast = useToast();
  const [editing, setEditing] = useState<TargetRow | null>(null);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [draftLink, setDraftLink] = useState<number | null>(null);
  const isCurrent = screen.period.start === screen.currentPeriod;
  const isPast = screen.period.start < screen.currentPeriod;
  const value = useMemo(() => Number(amount.replace(/[^0-9]/g, '')), [amount]);
  async function save() {
    if (!editing) return;
    setBusy(true);
    const result = await postJson('/api/performance', { kind: 'target.save', branchId: editing.branchId, periodStart: screen.period.start, amount: value, reason: reason || null });
    setBusy(false);
    if (!result.ok) return toast(result.error ?? 'Gagal menyimpan.', 'danger');
    setEditing(null);
    setDraftLink(typeof result.data?.draftId === 'number' ? result.data.draftId : null);
    toast('Target omzet disimpan.', 'ok');
    router.refresh();
  }
  return (
    <div className="space-y-4">
      <PerformanceSettingsTabs active="targets" />
      <div className="flex flex-wrap items-end gap-3">
        <Field id="t-period" label="Periode">
          <Select id="t-period" value={screen.period.start} onChange={(e) => router.push(`${path}?period=${e.target.value}`)}>
            {screen.periods.map((p) => <option key={p.start} value={p.start}>{p.label}</option>)}
          </Select>
        </Field>
      </div>
      <p className="text-sm text-ink-muted">
        Omzet bersih = penjualan nota selesai dikurangi retur dan revisi harga beli internal, sama dengan Laporan Laba Rugi Back Office, tanggal 26–25.
        Target periode berjalan boleh diisi bila belum ada; mengubahnya berlaku mulai periode berikutnya.
      </p>
      {draftLink && (
        <Alert tone="info" title="Umumkan perubahannya">
          Draf pengumuman sudah disiapkan. <Link className="underline" href={`/announcements/rules/drafts/${draftLink}`}>Buka draf dan terbitkan</Link>.
        </Alert>
      )}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-ink-muted">
                <th className="py-2 pr-2">Cabang</th><th className="pr-2 text-right">Target</th><th className="pr-2 text-right">Omzet</th><th className="pr-2 text-right">Capaian</th><th />
              </tr>
            </thead>
            <tbody>
              {screen.rows.map((row) => (
                <tr key={row.branchId} className="border-b border-line align-top">
                  <td className="py-2 pr-2">{row.branch}{!row.linked && <div className="text-xs text-ink-muted">Tidak tersambung ke cabang kasir — tidak bisa diukur</div>}</td>
                  <td className="pr-2 text-right">
                    {row.target == null ? <span className="text-ink-muted">belum diisi</span> : rp(row.target)}
                    {row.history.length > 1 && <div className="text-xs text-ink-muted">{row.history.length - 1} perubahan sebelumnya</div>}
                  </td>
                  <td className="pr-2 text-right">{row.omzet == null ? '-' : rp(row.omzet)}</td>
                  <td className="pr-2 text-right">{percentText(row.percent)}</td>
                  <td className="pr-2 text-right">
                    {screen.canEdit && row.linked && !isPast && !(isCurrent && row.target != null) && (
                      <Button size="sm" variant="secondary" onClick={() => { setEditing(row); setAmount(row.target ? String(row.target) : ''); setReason(''); setDraftLink(null); }}>
                        {row.target == null ? 'Isi' : 'Ubah'}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Dialog
        open={editing != null}
        onClose={() => setEditing(null)}
        title={`Target omzet ${editing?.branch ?? ''}`}
        footer={(
          <>
            <Button variant="ghost" onClick={() => setEditing(null)}>Batal</Button>
            <HoldButton loading={busy} disabled={amount !== '' && !value} data-check-required onClick={save}>Simpan</HoldButton>
          </>
        )}
      >
        {editing && (
          <div className="space-y-3">
            <p className="text-sm">Periode {periodLabel(screen.period.start)}</p>
            <Field id="t-amount" label="Target (rupiah)" required>
              <Input id="t-amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ''))} required />
            </Field>
            {value > 0 && <p className="text-sm text-ink-muted">{rp(value)}</p>}
            {editing.target != null && (
              <Field id="t-reason" label="Alasan perubahan" required>
                <Textarea id="t-reason" maxLength={REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)} required />
              </Field>
            )}
          </div>
        )}
      </Dialog>
    </div>
  );
}

/** KIN-L09 Daftar Ukuran (baca saja). */
export function MeasuresView({ measures }: { measures: MeasureInfo[] }) {
  return (
    <div className="space-y-4">
      <PerformanceSettingsTabs active="measures" />
      <p className="text-sm text-ink-muted">Semua ukuran dihitung dari data yang sudah tercatat; tidak ada nilai yang diketik orang. Ukuran baru ditambah lewat pembangunan.</p>
      <div className="grid gap-3 md:grid-cols-2">
        {measures.map((m) => (
          <Card key={m.code}>
            <div className="flex items-center justify-between gap-2">
              <div className="font-medium">{m.name}</div>
              {m.state === 'ACTIVE' ? <Badge tone="ok">Menyala</Badge> : <Badge tone="info">Menunggu</Badge>}
            </div>
            <p className="mt-2 text-sm">{m.formula}</p>
            <p className="mt-2 text-xs text-ink-muted">Angka mentah: {m.rawFields}</p>
            <p className="text-xs text-ink-muted">Sumber: {m.source}</p>
            {m.waitingNote && <p className="mt-1 text-xs text-ink-muted">{m.waitingNote}</p>}
          </Card>
        ))}
      </div>
    </div>
  );
}
