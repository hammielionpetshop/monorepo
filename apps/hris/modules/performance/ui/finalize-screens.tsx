'use client';

import { useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Button, buttonClass } from '@/components/ui/button';
import { Field, Select, Textarea } from '@/components/ui/field';
import { HoldButton } from '@/components/ui/hold-button';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert, Badge, Card, EmptyState } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { CORRECTION_REASON_MAX, CORRECTION_REASON_MIN } from '../rules/finalize';
import { percentText } from '../rules/measures';
import type { AchievementRow } from '@/modules/promo';
import type { FinalizeCandidate } from '../server/finalize';
import type { CorrectionScreen, FinalizePageScreen } from '../server/screens';

function byBranch(rows: FinalizeCandidate[]): [string, FinalizeCandidate[]][] {
  const map = new Map<string, FinalizeCandidate[]>();
  for (const row of rows) map.set(row.branch, [...(map.get(row.branch) ?? []), row]);
  return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0], 'id'));
}

function CandidateTable({ rows, period, showReasons }: { rows: FinalizeCandidate[]; period: string; showReasons: boolean }) {
  return (
    <div className="space-y-3">
      {byBranch(rows).map(([branch, list]) => (
        <div key={branch}>
          <div className="text-sm font-medium">{branch} <span className="text-ink-muted">({list.length})</span></div>
          <ul className="mt-1 space-y-1 text-sm">
            {list.map((r) => (
              <li key={r.employeeId} className="flex flex-wrap items-baseline gap-2">
                <Link className="underline" href={`/performance/${r.employeeId}?period=${period}`}>{r.name}</Link>
                <span className="text-ink-muted">{r.position}</span>
                <span>{r.overall == null ? 'Belum ada data' : percentText(r.overall)}</span>
                {showReasons && r.reasons.map((reason) => <Badge key={reason} tone="warn">{reason}</Badge>)}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

const rp = (n: number) => `Rp${n.toLocaleString('id-ID')}`;

/** Pastikan Capaian Promo (spec F4-5 §7): per cabang, ditahan selama ada laporan menunggu. Sekali dipastikan tidak berubah. */
function PromoConfirm({ rows, periodStart, open }: { rows: AchievementRow[]; periodStart: string; open: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const branches = useMemo(() => {
    const map = new Map<number, { branch: string; rows: AchievementRow[] }>();
    for (const r of rows) map.set(r.branchId, { branch: r.branch, rows: [...(map.get(r.branchId)?.rows ?? []), r] });
    return [...map.entries()].map(([branchId, v]) => ({
      branchId, branch: v.branch, rows: v.rows,
      done: v.rows.every((r) => r.confirmed), pending: v.rows.reduce((n, r) => n + (r.confirmed ? 0 : r.pendingCount), 0),
    }));
  }, [rows]);
  const ready = branches.filter((b) => !b.done && !b.pending);
  async function confirm(key: string, branchIds: number[]) {
    setBusy(key);
    setError(null);
    const response = await postJson('/api/performance', { kind: 'promo.confirm', periodStart, branchIds });
    setBusy(null);
    if (!response.ok) return setError(response.error ?? 'Gagal memastikan capaian promo.');
    const data = response.data as { confirmed: number; bonuses: number; skipped: { text: string; reason: string }[] } | undefined;
    toast(`${data?.confirmed ?? 0} capaian dipastikan, ${data?.bonuses ?? 0} baris Bonus Promo masuk Buku Bonus.`, 'ok');
    if (data?.skipped.length) setError(data.skipped.map((s) => `${s.text}: ${s.reason}`).join('; '));
    router.refresh();
  }
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-medium">Capaian Promo <NewBadge feature="fitur/pastikan-capaian-promo" /></div>
        {open && ready.length > 1 && (
          <HoldButton loading={busy === 'all'} onClick={() => confirm('all', ready.map((b) => b.branchId))}>Pastikan {ready.length} cabang yang siap</HoldButton>
        )}
      </div>
      <p className="mt-1 text-sm text-ink-muted">
        Pastikan capaian tiap cabang sebelum rapor orangnya ditetapkan. Sesudah dipastikan, tercapai/belum tidak berubah dan Bonus Promo tiap laporan disetujui masuk Buku Bonus (Disahkan). Laporan yang disetujui sesudahnya menjadi bonus susulan.
      </p>
      {error && <div className="mt-2"><Alert tone="warn">{error}</Alert></div>}
      <div className="mt-3 space-y-3">
        {branches.map((b) => (
          <div key={b.branchId} className="rounded-md border border-line p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-medium">{b.branch}</div>
              {b.done ? <Badge tone="ok">Dipastikan</Badge>
                : b.pending ? <Badge tone="warn">Ditahan: {b.pending} laporan belum diperiksa</Badge>
                  : open ? <HoldButton loading={busy === `b${b.branchId}`} onClick={() => confirm(`b${b.branchId}`, [b.branchId])}>Pastikan</HoldButton>
                    : <Badge tone="info">Belum bisa dipastikan</Badge>}
            </div>
            <ul className="mt-2 space-y-1 text-sm">
              {b.rows.map((r) => (
                <li key={r.productId} className="flex flex-wrap items-baseline gap-2">
                  <span>{r.product}</span>
                  <span className="tabular-nums">{r.approvedPcs} dari {r.targetPcs} {r.unit} ({percentText(r.percent)})</span>
                  {r.met ? <Badge tone="ok">Tercapai · {rp(r.rateMet)}/{r.unit}</Badge> : <Badge tone="info">Belum tercapai · {rp(r.rateUnmet)}/{r.unit}</Badge>}
                  {!r.confirmed && r.pendingCount > 0 && <span className="text-ink-muted">{r.pendingCount} menunggu diperiksa</span>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Card>
  );
}

/** KIN-L04 Tetapkan Rapor: 1 daftar siap + dikeluarkan; 2 jumlah orang, tombol ditahan. */
export function FinalizeView({ page }: { page: FinalizePageScreen }) {
  const { screen } = page;
  const router = useRouter();
  const path = usePathname();
  const [step, setStep] = useState<1 | 2>(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ finalized: number; skipped: { name: string; reason: string }[] } | null>(null);
  function go(period: string, branch: number | null) {
    const query = new URLSearchParams({ period });
    if (branch != null) query.set('branch', String(branch));
    router.push(`${path}?${query}`);
  }
  async function submit() {
    setBusy(true);
    setError(null);
    const response = await postJson('/api/performance', {
      kind: 'report.finalize', periodStart: screen.periodStart, employeeIds: screen.ready.map((r) => r.employeeId), mode: 'READY',
    });
    setBusy(false);
    if (!response.ok) return setError(response.error ?? 'Gagal menetapkan rapor.');
    setResult({ finalized: Number(response.data?.finalized ?? 0), skipped: (response.data?.skipped as { name: string; reason: string }[]) ?? [] });
    setStep(1);
    router.refresh();
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Field id="fin-period" label="Periode">
          <Select id="fin-period" value={screen.periodStart} onChange={(e) => go(e.target.value, screen.branchId)}>
            {page.periods.map((p) => <option key={p.start} value={p.start}>{p.label}</option>)}
          </Select>
        </Field>
        {screen.branches.length > 1 && (
          <Field id="fin-branch" label="Cabang">
            <Select id="fin-branch" value={screen.branchId ?? ''} onChange={(e) => go(screen.periodStart, e.target.value ? Number(e.target.value) : null)}>
              <option value="">Semua cabang</option>
              {screen.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
        )}
        <Link className={buttonClass({ variant: 'ghost', size: 'sm' })} href={`/performance?period=${screen.periodStart}`}>Kembali ke Rapor</Link>
      </div>
      {screen.window.testMode && <Alert tone="info" title="Mode uji staging">Periode berjalan juga bisa ditetapkan untuk dicoba.</Alert>}
      {result && (
        <Alert tone="ok" title={`${result.finalized} rapor ditetapkan`}>
          {result.skipped.map((s) => <div key={s.name}>{s.name}: {s.reason}</div>)}
        </Alert>
      )}
      {screen.promo.length > 0 && <PromoConfirm rows={screen.promo} periodStart={screen.periodStart} open={screen.window.open} />}
      {!screen.window.open ? (
        <Alert tone="info" title="Belum bisa ditetapkan">Tombol Tetapkan aktif mulai {screen.window.opensText}.</Alert>
      ) : step === 1 ? (
        <>
          <p className="text-sm text-ink-muted">{screen.finalized} rapor periode {screen.periodLabel} sudah ditetapkan.</p>
          <Card>
            <div className="font-medium">Siap ditetapkan ({screen.ready.length})</div>
            <div className="mt-2">
              {screen.ready.length ? <CandidateTable rows={screen.ready} period={screen.periodStart} showReasons={false} /> : <p className="text-sm text-ink-muted">Tidak ada.</p>}
            </div>
            {screen.ready.length > 0 && <div className="mt-3"><Button onClick={() => setStep(2)}>Lanjut</Button></div>}
          </Card>
          {screen.flagged.length > 0 && (
            <Card>
              <div className="font-medium">Bertanda — buka dan tetapkan satu per satu ({screen.flagged.length})</div>
              <p className="mt-1 text-sm text-ink-muted">Tidak ikut &quot;Tetapkan semua yang siap&quot;. Putuskan dulu sumbernya, atau tetapkan dari halaman rapor orangnya.</p>
              <div className="mt-2"><CandidateTable rows={screen.flagged} period={screen.periodStart} showReasons /></div>
            </Card>
          )}
          {screen.blocked.length > 0 && (
            <Card>
              <div className="font-medium">Tidak bisa Anda tetapkan ({screen.blocked.length})</div>
              <div className="mt-2"><CandidateTable rows={screen.blocked} period={screen.periodStart} showReasons /></div>
            </Card>
          )}
          {!screen.ready.length && !screen.flagged.length && !screen.blocked.length && (
            <EmptyState title="Tidak ada rapor yang menunggu">Semua rapor periode ini sudah ditetapkan, atau belum ada yang punya kriteria.</EmptyState>
          )}
        </>
      ) : (
        <Card>
          <div className="text-lg font-medium">Tetapkan {screen.ready.length} rapor periode {screen.periodLabel}?</div>
          <p className="mt-1 text-sm text-ink-muted">Angka dihitung ulang lalu disimpan. Sesudahnya tidak berubah walau data sumber berubah; perbaikan lewat Catatan Koreksi. Orangnya diberi tahu.</p>
          {error && <div className="mt-2"><Alert tone="danger">{error}</Alert></div>}
          <div className="mt-3 flex gap-2">
            <HoldButton onClick={submit} disabled={busy}>Tetapkan {screen.ready.length} rapor</HoldButton>
            <Button variant="ghost" onClick={() => setStep(1)}>Kembali</Button>
          </div>
        </Card>
      )}
    </div>
  );
}

const pct = (n: number | null) => (n == null ? 'Belum ada data' : percentText(n));

/** KIN-L05 Catatan Koreksi: 1 sebab + alasan; 2 sebelum → sesudah; 3 simpan (versi baru). */
export function CorrectionView({ screen, reports }: { screen: CorrectionScreen; reports?: ReactNode }) {
  const router = useRouter();
  const toast = useToast();
  const { preview } = screen;
  const employeeId = preview.before.employeeId;
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [cause, setCause] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = useMemo(() => preview.diff.some((d) => d.changed) || preview.overallBefore !== preview.overallAfter, [preview]);
  async function save() {
    setBusy(true);
    setError(null);
    const result = await postJson('/api/performance', { kind: 'correction.save', employeeId, periodStart: screen.period.start, cause, reason: reason.trim() });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan koreksi.');
    toast(`Catatan Koreksi tersimpan (versi ${String(result.data?.version ?? '')}).`, 'ok');
    router.push(`/performance/${employeeId}?period=${screen.period.start}`);
    router.refresh();
  }
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-muted">
        Langkah {step} dari 3 · rapor versi {preview.before.final?.version} ditetapkan. Versi lama tetap bisa dibuka.
      </p>
      {step === 1 && (
        <>
          <Card>
            <div data-required-scope>
            <Field id="cor-cause" label="Sebab koreksi" required>
              <Select id="cor-cause" required value={cause} onChange={(e) => setCause(e.target.value)}>
                <option value="">Pilih sebab</option>
                {screen.causes.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
              </Select>
            </Field>
            <div className="mt-3">
              <Field id="cor-reason" label={`Alasan (paling sedikit ${CORRECTION_REASON_MIN} huruf)`} required>
                <Textarea id="cor-reason" value={reason} maxLength={CORRECTION_REASON_MAX} rows={3} onChange={(e) => setReason(e.target.value)} required minLength={CORRECTION_REASON_MIN} />
              </Field>
            </div>
            <p className="mt-2 text-sm text-ink-muted">Betulkan dulu data sumbernya (absen, minus kas, atau Tidak sah di bawah); langkah 2 menghitung ulang dengan data sekarang.</p>
            <div className="mt-3"><Button data-check-required onClick={() => setStep(2)}>Hitung ulang</Button></div>
            </div>
          </Card>
          {screen.canSetInvalid && (
            <Card>
              <div className="font-medium">Laporan tugas/rak bertanda atau berkeputusan di periode ini</div>
              <p className="mt-1 text-sm text-ink-muted">Dari layar ini Tidak sah boleh diubah walau rapor sudah ditetapkan.</p>
              <div className="mt-2">
                {screen.reports.length ? reports : <p className="text-sm text-ink-muted">Tidak ada.</p>}
              </div>
            </Card>
          )}
        </>
      )}
      {step === 2 && (
        <Card>
          <div className="font-medium">Sebelum → sesudah</div>
          {!preview.after && <div className="mt-2"><Alert tone="danger">Hitungan sekarang tidak menghasilkan rapor; koreksi tidak bisa disimpan.</Alert></div>}
          <table className="mt-2 w-full text-sm">
            <thead><tr className="border-b border-line text-left text-ink-muted"><th className="py-1">Ukuran</th><th className="text-right">Sebelum</th><th className="text-right">Sesudah</th></tr></thead>
            <tbody>
              {preview.diff.map((d) => (
                <tr key={d.code} className={`border-b border-line ${d.changed ? 'font-medium' : ''}`}>
                  <td className="py-1">{d.name}</td><td className="text-right">{pct(d.before)}</td><td className="text-right">{pct(d.after)}</td>
                </tr>
              ))}
              <tr className="font-semibold"><td className="py-1">Nilai keseluruhan</td><td className="text-right">{pct(preview.overallBefore)}</td><td className="text-right">{pct(preview.overallAfter)}</td></tr>
            </tbody>
          </table>
          {!changed && preview.after && <p className="mt-2 text-sm text-ink-muted">Tidak ada angka yang berubah. Koreksi tetap bisa disimpan sebagai catatan.</p>}
          <div className="mt-3 flex gap-2">
            <Button variant="ghost" onClick={() => { setStep(1); router.refresh(); }}>Kembali</Button>
            {preview.after && <Button onClick={() => setStep(3)}>Lanjut</Button>}
          </div>
        </Card>
      )}
      {step === 3 && (
        <Card>
          <div className="text-lg font-medium">Simpan sebagai versi {(preview.before.final?.version ?? 1) + 1}?</div>
          <p className="mt-1 text-sm">{screen.causes.find((c) => c.code === cause)?.label}: {reason.trim()}</p>
          <p className="mt-1 text-sm text-ink-muted">Orangnya diberi tahu. Versi lama tetap tersimpan.</p>
          <p className="mt-1 text-sm text-ink-muted">
            Bonus Terukur periode ini dinilai ulang: yang belum disahkan diganti, yang sudah masuk slip dikoreksi di slip berikutnya.
            Bonus berturut-turut periode sesudahnya memakai hitungan lama — koreksi juga rapor periode itu bila perlu.
          </p>
          {error && <div className="mt-2"><Alert tone="danger">{error}</Alert></div>}
          <div className="mt-3 flex gap-2">
            <HoldButton onClick={save} disabled={busy}>Simpan koreksi</HoldButton>
            <Button variant="ghost" onClick={() => setStep(2)}>Kembali</Button>
          </div>
        </Card>
      )}
    </div>
  );
}
