'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { HoldButton } from '@/components/ui/hold-button';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert, Badge, Card, EmptyState } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import {
  COMPARATOR_SIGNS, isUnfavorable, metricOf, RULE_REASON_MIN, ruleProblem, ruleSentence, SPAN_LABELS, valueText,
  type Comparator, type Span,
} from '../rules/measured-bonus';
import type { RuleView, RulesScreen } from '../server/measured-bonus';
import { PerformanceSettingsTabs } from './settings-screens';

type Draft = {
  ruleId: number | null; name: string; metricCode: string; span: Span; comparator: Comparator; threshold: string; streakPeriods: string;
  amount: string; fund: string; positionIds: number[]; branchId: number | null; fromDate: string; reason: string;
};

const num = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(',', '.')));
const rp = (n: number) => `Rp${n.toLocaleString('id-ID')}`;

function blank(screen: RulesScreen): Draft {
  return {
    ruleId: null, name: '', metricCode: '', span: 'PERIOD', comparator: 'LTE', threshold: '', streakPeriods: '3', amount: '', fund: '',
    positionIds: [], branchId: null, fromDate: screen.tomorrow, reason: '',
  };
}

function fromRule(rule: RuleView, screen: RulesScreen): Draft {
  const v = rule.scheduled.at(-1) ?? rule.current;
  if (!v) return { ...blank(screen), ruleId: rule.id, name: rule.name };
  return {
    ruleId: rule.id, name: rule.name, metricCode: v.metricCode, span: v.span, comparator: v.comparator, threshold: String(v.threshold),
    streakPeriods: String(v.streakPeriods ?? 3), amount: String(v.amount), fund: v.fund, positionIds: v.positionIds, branchId: v.branchId,
    fromDate: v.fromDate > screen.tomorrow ? v.fromDate : screen.tomorrow, reason: '',
  };
}

/** KIN-L10 Aturan Bonus Terukur + KIN-L11 Aturan Baru / Ubah (spec F4-4 §5). */
export function BonusRulesView({ screen }: { screen: RulesScreen }) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState<Draft | null>(null);
  const [base, setBase] = useState<RuleView | null>(null);
  const [stopping, setStopping] = useState<RuleView | null>(null);
  const [stopDate, setStopDate] = useState(screen.inSevenDays);
  const [stopReason, setStopReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [draftLink, setDraftLink] = useState<number | null>(null);
  const [showOld, setShowOld] = useState(false);

  const forbidden = new Set<number>();
  const input = editing && {
    name: editing.name, metricCode: editing.metricCode, comparator: editing.comparator, threshold: num(editing.threshold), span: editing.span,
    streakPeriods: editing.span === 'STREAK' ? num(editing.streakPeriods) : null, amount: num(editing.amount), fund: editing.fund,
    positionIds: editing.positionIds, branchId: editing.branchId, reason: editing.reason,
  };
  const problem = input ? ruleProblem(input, forbidden) : null;
  const metric = editing ? metricOf(editing.metricCode) : null;
  const prev = base ? base.scheduled.at(-1) ?? base.current : null;
  const unfavorable = !!(input && prev && !problem && isUnfavorable(prev, { ...input, comparator: input.comparator as Comparator, span: input.span }));
  const minDate = unfavorable ? screen.inSevenDays : screen.tomorrow;
  // Kotak kosong ditunjuk penjaga kotak wajib; tombol Simpan hanya mati untuk isian yang salah (bukan kosong).
  const empty = !!editing && (!editing.name.trim() || !editing.metricCode || editing.threshold === '' || (editing.span === 'STREAK' && editing.streakPeriods === '')
    || editing.amount === '' || !editing.fund || !editing.positionIds.length || !editing.fromDate || editing.reason.trim().length < RULE_REASON_MIN);
  const dateProblem = editing && editing.fromDate < minDate ? `Paling cepat ${minDate}${unfavorable ? ' (perubahan merugikan karyawan: 7 hari)' : ''}.` : null;

  function open(rule?: RuleView) {
    setDraftLink(null);
    setBase(rule ?? null);
    setEditing(rule ? fromRule(rule, screen) : blank(screen));
  }
  async function save() {
    if (!editing || !input) return;
    setBusy(true);
    const result = await postJson('/api/performance', { kind: 'bonus_rule.save', ruleId: editing.ruleId, fromDate: editing.fromDate, ...input });
    setBusy(false);
    if (!result.ok) return toast(result.error ?? 'Gagal menyimpan.', 'danger');
    setEditing(null);
    setDraftLink(typeof result.data?.draftId === 'number' ? result.data.draftId : null);
    toast('Aturan Bonus Terukur disimpan.', 'ok');
    router.refresh();
  }
  async function stop() {
    if (!stopping) return;
    setBusy(true);
    const result = await postJson('/api/performance', { kind: 'bonus_rule.stop', id: stopping.id, fromDate: stopDate, reason: stopReason });
    setBusy(false);
    if (!result.ok) return toast(result.error ?? 'Gagal menyimpan.', 'danger');
    setStopping(null);
    setDraftLink(typeof result.data?.draftId === 'number' ? result.data.draftId : null);
    toast('Aturan dihentikan.', 'ok');
    router.refresh();
  }

  const shown = screen.rules.filter((r) => showOld || !r.stoppedFrom || r.stoppedFrom > screen.today);
  const set = (patch: Partial<Draft>) => editing && setEditing({ ...editing, ...patch });

  return (
    <div className="space-y-4">
      <PerformanceSettingsTabs active="bonus" />
      <p className="text-sm text-ink-muted">
        Aturan berbunyi &ldquo;kalau angka X memenuhi syarat dalam rentang ini, dapat Rp Y&rdquo;. Mesin menilai dari data; tidak ada yang dicentang.
        Perkiraannya terlihat di Kinerja Saya; bonus resmi dinilai saat rapor ditetapkan. Aturan baru atau nominal naik paling cepat besok; nominal turun,
        syarat diperketat, penerima dikurangi, atau aturan dihentikan paling cepat 7 hari lagi.
      </p>
      {draftLink && (
        <Alert tone="info" title="Umumkan perubahannya">
          Draf pengumuman Papan Perubahan Aturan sudah disiapkan. <Link className="underline" href={`/announcements/rules/drafts/${draftLink}`}>Buka draf dan terbitkan</Link>.
        </Alert>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {screen.canEdit && <Button onClick={() => open()}>Aturan baru <NewBadge feature="fitur/bonus-terukur" /></Button>}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showOld} onChange={(e) => setShowOld(e.target.checked)} /> Tampilkan yang dihentikan</label>
      </div>
      {shown.length === 0 ? (
        <EmptyState title="Belum ada aturan Bonus Terukur">Daftar aturan, batas, nominal, dan sumber dananya diisi Pemilik/GM saat menyiapkan tayang.</EmptyState>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {shown.map((r) => {
            const v = r.current ?? r.scheduled[0] ?? null;
            const stopped = r.stoppedFrom && r.stoppedFrom <= screen.today;
            return (
              <Card key={r.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-medium">{r.name}</div>
                  {stopped ? <Badge tone="warn">Dihentikan</Badge> : r.current ? <Badge tone="ok">Berlaku</Badge> : <Badge tone="info">Terjadwal</Badge>}
                </div>
                {v && (
                  <div className="mt-1 space-y-1 text-sm">
                    <div>{v.sentence}</div>
                    <div className="text-xs text-ink-muted">{v.spanLabel} · Penerima: {v.positions} · {v.branch} · Sumber dana {v.fundLabel}</div>
                    <div className="text-xs text-ink-muted">Mulai {v.fromDate}{r.stoppedFrom ? ` · berhenti mulai ${r.stoppedFrom}` : ''}</div>
                  </div>
                )}
                {r.scheduled.filter((s) => s.id !== v?.id).map((s) => (
                  <div key={s.id} className="mt-2 text-xs"><Badge tone="info">Terjadwal {s.fromDate}</Badge> {s.sentence}</div>
                ))}
                {r.noCriteria.length > 0 && !stopped && (
                  <Alert tone="warn">{r.noCriteria.join(', ')} belum punya Kriteria Rapor: orangnya tidak akan dinilai sampai punya kriteria.</Alert>
                )}
                {r.stopReason && <p className="mt-1 text-xs text-ink-muted">Alasan berhenti: {r.stopReason}</p>}
                {r.history.length > 0 && (
                  <details className="mt-2 text-xs">
                    <summary className="cursor-pointer text-brand">Riwayat ({r.history.length})</summary>
                    <ul className="mt-1 space-y-1">{r.history.map((h) => <li key={h.id}>Mulai {h.fromDate}: {h.sentence} · {h.positions} · {h.branch} · {h.fundLabel}. Alasan: {h.reason}</li>)}</ul>
                  </details>
                )}
                {screen.canEdit && !r.stoppedFrom && (
                  <div className="mt-3 flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => open(r)}>Ubah</Button>
                    <Button size="sm" variant="ghost" onClick={() => { setStopping(r); setStopReason(''); setStopDate(screen.inSevenDays); }}>Hentikan mulai…</Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Dialog
        open={editing != null}
        onClose={() => setEditing(null)}
        title={editing?.ruleId ? `Ubah aturan ${editing.name}` : 'Aturan Bonus Terukur baru'}
        footer={(
          <>
            <Button variant="ghost" onClick={() => setEditing(null)}>Batal</Button>
            <HoldButton loading={busy} disabled={(!!problem || !!dateProblem) && !empty} data-check-required onClick={save}>Simpan</HoldButton>
          </>
        )}
      >
        {editing && (
          <div className="space-y-4">
            <div className="text-sm font-medium">1. Nama dan angka yang dinilai</div>
            <Field id="b-name" label="Nama aturan" required>
              <Input id="b-name" required maxLength={80} disabled={editing.ruleId != null} value={editing.name} placeholder="Kasir teliti harian" onChange={(e) => set({ name: e.target.value })} />
            </Field>
            <Field id="b-metric" label="Angka" required>
              <Select id="b-metric" required value={editing.metricCode} onChange={(e) => {
                const m = metricOf(e.target.value);
                set({ metricCode: e.target.value, span: m && !m.spans.includes(editing.span) ? m.spans[0] : editing.span });
              }}>
                <option value="">Pilih angka</option>
                {screen.metrics.map((m) => <option key={m.code} value={m.code}>{m.label}</option>)}
              </Select>
            </Field>
            {metric && <p className="text-xs text-ink-muted">{metric.note}</p>}

            <div className="text-sm font-medium">2. Syarat dan rentang</div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field id="b-span" label="Rentang">
                <Select id="b-span" value={editing.span} onChange={(e) => set({ span: e.target.value as Span })}>
                  {(metric?.spans ?? (['DAY', 'PERIOD', 'STREAK'] as const)).map((s) => <option key={s} value={s}>{SPAN_LABELS[s]}</option>)}
                </Select>
              </Field>
              <Field id="b-cmp" label="Pembanding">
                <Select id="b-cmp" value={editing.comparator} onChange={(e) => set({ comparator: e.target.value as Comparator })}>
                  {(Object.keys(COMPARATOR_SIGNS) as Comparator[]).map((c) => <option key={c} value={c}>{COMPARATOR_SIGNS[c]}</option>)}
                </Select>
              </Field>
              <Field id="b-th" label={`Batas${metric ? ` (${metric.unit === 'RP' ? 'rupiah' : metric.unit === 'MINUTE' ? 'menit' : metric.unit === 'DAY' ? 'hari' : '%'})` : ''}`} required>
                <Input id="b-th" inputMode="decimal" required value={editing.threshold} onChange={(e) => set({ threshold: e.target.value.replace(/[^0-9.,]/g, '') })} />
              </Field>
            </div>
            {editing.span === 'STREAK' && (
              <Field id="b-streak" label="Berapa periode berturut-turut" required>
                <Input id="b-streak" inputMode="numeric" required className="w-24" value={editing.streakPeriods} onChange={(e) => set({ streakPeriods: e.target.value.replace(/[^0-9]/g, '') })} />
              </Field>
            )}
            {editing.span === 'STREAK' && <p className="text-xs text-ink-muted">Bonus di periode ke-N, lalu hitungan mulai dari nol. Periode tidak penuh memutus; pindah tidak memutus selama tempat barunya termasuk penerima.</p>}
            {editing.span === 'PERIOD' && <p className="text-xs text-ink-muted">Hanya untuk periode yang dijalani penuh; penerima dibaca dari tempat paling lama bekerja di periode itu.</p>}
            {editing.span === 'DAY' && <p className="text-xs text-ink-muted">Hanya hari yang punya data bagi orang itu yang dinilai; penerima dibaca dari jabatan dan cabang hari itu.</p>}

            <div className="text-sm font-medium">3. Nominal dan sumber dana</div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="b-amount" label={editing.span === 'DAY' ? 'Nominal per hari terpenuhi' : 'Nominal'} required>
                <Input id="b-amount" inputMode="numeric" required value={editing.amount} onChange={(e) => set({ amount: e.target.value.replace(/[^0-9]/g, '') })} />
              </Field>
              <Field id="b-fund" label="Sumber dana (wajib)" required>
                <Select id="b-fund" required value={editing.fund} onChange={(e) => set({ fund: e.target.value })}>
                  <option value="">Pilih sumber dana</option>
                  <option value="OFFICE">Uang kantor</option>
                  <option value="DISCIPLINE_FUND">Dana Disiplin</option>
                </Select>
              </Field>
            </div>
            {editing.fund === 'DISCIPLINE_FUND' && screen.disciplineAvailable != null && (
              <p className="text-xs text-ink-muted">Tersedia Dana Disiplin sekarang {rp(screen.disciplineAvailable)}. Pengesahan yang melebihi saldo ditolak.</p>
            )}

            <div className="text-sm font-medium">4. Penerima</div>
            <div className="grid gap-1 sm:grid-cols-2" data-required data-filled={editing.positionIds.length > 0 ? 'true' : 'false'} data-required-message="Pilih sedikitnya satu jabatan penerima.">
              {screen.positions.map((p) => (
                <label key={p.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={editing.positionIds.includes(p.id)} onChange={(e) => set({
                    positionIds: e.target.checked ? [...editing.positionIds, p.id] : editing.positionIds.filter((id) => id !== p.id),
                  })} />
                  {p.name}
                </label>
              ))}
            </div>
            <p className="text-xs text-ink-muted">Pemilik dan GM tidak menerima Bonus Terukur. Orang yang jabatannya belum punya Kriteria Rapor tidak dinilai.</p>
            <Field id="b-branch" label="Cabang">
              <Select id="b-branch" value={editing.branchId ?? ''} onChange={(e) => set({ branchId: e.target.value ? Number(e.target.value) : null })}>
                <option value="">Semua cabang</option>
                {screen.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </Field>

            <div className="text-sm font-medium">5. Berlaku mulai</div>
            <Field id="b-from" label="Tanggal mulai berlaku" required>
              <Input id="b-from" type="date" min={minDate} value={editing.fromDate} onChange={(e) => set({ fromDate: e.target.value })} required />
            </Field>
            <Field id="b-reason" label={`Alasan (paling sedikit ${RULE_REASON_MIN} huruf)`} required>
              <Textarea id="b-reason" maxLength={500} value={editing.reason} onChange={(e) => set({ reason: e.target.value })} required minLength={RULE_REASON_MIN} />
            </Field>
            {input && !problem && (
              <Alert tone="info" title="Periksa aturannya">
                {ruleSentence({ ...input, comparator: input.comparator as Comparator, span: input.span })}
                . Mulai {editing.fromDate}.{prev && ` Sebelumnya: ${prev.sentence}.`}
              </Alert>
            )}
            {problem && <Alert tone="warn">{problem}</Alert>}
            {dateProblem && <Alert tone="warn">{dateProblem}</Alert>}
            {metric && input && Number.isFinite(input.threshold) && <p className="text-xs text-ink-muted">Batas: {valueText(metric.unit, input.threshold)}</p>}
            <p className="text-xs text-ink-muted">Sesudah disimpan, draf pengumuman Papan Perubahan Aturan disiapkan untuk jabatan + cabang penerima.</p>
          </div>
        )}
      </Dialog>

      <Dialog
        open={stopping != null}
        onClose={() => setStopping(null)}
        title={`Hentikan ${stopping?.name ?? ''}`}
        footer={(
          <>
            <Button variant="ghost" onClick={() => setStopping(null)}>Batal</Button>
            <HoldButton variant="danger" loading={busy} disabled={!!stopDate && stopDate < screen.inSevenDays} data-check-required onClick={stop}>Hentikan</HoldButton>
          </>
        )}
      >
        {stopping && (
          <div className="space-y-3">
            <p className="text-sm">Mulai tanggal ini aturan tidak berlaku lagi. Paling cepat {screen.inSevenDays} (7 hari, karena merugikan karyawan).</p>
            <Field id="st-date" label="Berhenti mulai" required>
              <Input id="st-date" type="date" min={screen.inSevenDays} value={stopDate} onChange={(e) => setStopDate(e.target.value)} required />
            </Field>
            <Field id="st-reason" label="Alasan (paling sedikit 15 huruf)" required>
              <Textarea id="st-reason" maxLength={500} value={stopReason} onChange={(e) => setStopReason(e.target.value)} required minLength={15} />
            </Field>
          </div>
        )}
      </Dialog>
    </div>
  );
}
