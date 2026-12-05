'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { NewBadge } from '@/components/ui/new-badge';
import { DataList } from '@/components/ui/data-list';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { HoldButton } from '@/components/ui/hold-button';
import { Alert, Badge, Card } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
// Komponen klien langkah Pengumuman; pintu modul announcements memuat kode server.
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { MustAnnounceStep, loadSettingAnnounce, useMustAnnounce } from '@/modules/announcements/ui/must-announce-step';
import { addPeriods, longDate, rupiah } from '../rules/salary';
import { LossSplitTable } from './loss-split-table';

type Branch = {
  id: number; name: string; current: number | null; latestId: number | null; firstFill: boolean;
  scheduled: { id: number; value: number; effectiveFrom: string }[];
  example: { shares: { name: string; weight: number; days: number; amount: number }[]; office: { total: number; percentPart: number; dayRemainder: number; rounding: number } } | null;
};

/** GAJ-L14 Tanggungan Kehilangan: persen kantor per cabang (bertanggal 26) dan tanda/bobot per jabatan. */
type SoSettings = { mode: 'PER_GUARD' | 'SHARED'; fine: number; helpBonus: number; helpMin: number; scheduled: { id: number; label: string; value: string; effectiveFrom: string }[] };
const SO_MODES = { PER_GUARD: 'Per penjaga', SHARED: 'Dibagi rata' } as const;

export function LossSettingsScreen({ today, period, nextStart, firstFillStart, sample, branches, positions, so, canEdit }: {
  today: string; period: { start: string; end: string; days: number }; nextStart: string; firstFillStart: string; sample: number;
  branches: Branch[]; positions: { id: number; name: string; sharing: boolean; weight: number; owner: boolean }[]; so: SoSettings; canEdit: boolean;
}) {
  const [tab, setTab] = useState<'branch' | 'position' | 'so'>('branch');
  const [editing, setEditing] = useState<Branch | null>(null);
  const [editingSo, setEditingSo] = useState(false);
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Button variant={tab === 'branch' ? 'primary' : 'secondary'} size="sm" onClick={() => setTab('branch')}>Persen kantor per cabang</Button>
        <Button variant={tab === 'position' ? 'primary' : 'secondary'} size="sm" onClick={() => setTab('position')}>Tanda &amp; bobot per jabatan</Button>
        <Button variant={tab === 'so' ? 'primary' : 'secondary'} size="sm" onClick={() => setTab('so')}>Selisih SO Bulanan <NewBadge feature="fitur/selisih-so-pengaturan" /></Button>
      </div>
      {tab === 'branch' && (
        <div className="space-y-3">
          {!canEdit && <Alert tone="info">Hanya Pemilik atau GM yang mengubah persen kantor.</Alert>}
          {branches.map((b) => (
            <Card key={b.id} className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <b>{b.name}</b>
                {b.current == null ? <Badge tone="danger">Belum diisi</Badge> : <span>Persen kantor <b>{b.current}%</b></span>}
                {b.scheduled.map((s) => <Badge key={s.id} tone="info">Mulai {longDate(s.effectiveFrom)}: {s.value}%</Badge>)}
                {canEdit && <Button size="sm" variant="secondary" onClick={() => setEditing(b)}>{b.firstFill ? 'Isi' : 'Ubah'}</Button>}
              </div>
              {b.example && (
                <details className="text-sm">
                  <summary className="cursor-pointer">Dengan angka ini, kehilangan {rupiah(sample)} di cabang ini periode berjalan dibagi…</summary>
                  <LossSplitTable split={b.example} amount={sample} />
                </details>
              )}
            </Card>
          ))}
        </div>
      )}
      {tab === 'position' && (
        <div className="space-y-3">
          <Alert tone="info">Tanda dan bobot diubah di <Link className="underline" href="/settings/positions">Pengaturan Jabatan</Link> (kolom &quot;Ikut menanggung kehilangan barang&quot; dan &quot;Bobot tanggungan kehilangan&quot;), berlaku mulai tanggal 26. Pemilik dan GM tidak pernah ikut.</Alert>
          <DataList
            rows={positions}
            rowKey={(p) => String(p.id)}
            empty="Belum ada jabatan."
            columns={[
              { key: 'name', header: 'Jabatan', primary: true, render: (p) => p.name },
              { key: 'sharing', header: 'Ikut menanggung', render: (p) => (p.owner ? 'Tidak (Pemilik/GM)' : p.sharing ? <Badge tone="ok">Ya</Badge> : 'Tidak') },
              { key: 'weight', header: 'Bobot', render: (p) => (p.sharing ? p.weight : '—') },
            ]}
          />
        </div>
      )}
      {tab === 'so' && (
        <div className="space-y-3">
          <Alert tone="info">
            Selisih SO Bulanan yang disetujui kantor dipotong dari slip dengan harga modal: lebih − kurang per orang per periode; hasil lebih atau nol = Rp0.
            Persen kantor memakai angka per cabang di tab pertama. Barang penjaga training ditanggung kantor.{' '}
            <Link className="underline" href="/deductions/so-variance">Lihat Selisih SO</Link>
          </Alert>
          <Card className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span>Cara menanggung <b>{SO_MODES[so.mode]}</b></span>
              <span>· Denda terlambat <b>{so.fine > 0 ? rupiah(so.fine) : 'mati (Rp0)'}</b> per orang per periode</span>
              <span>· Bonus Hitung SO gudang <b>{so.helpBonus > 0 ? rupiah(so.helpBonus) : 'mati (Rp0)'}</b> per tugas, minimal <b>{so.helpMin}</b> barang</span>
              {so.scheduled.map((s) => <Badge key={s.id} tone="info">Mulai {longDate(s.effectiveFrom)}: {s.label} {s.value}</Badge>)}
              {canEdit && <Button size="sm" variant="secondary" onClick={() => setEditingSo(true)}>Ubah</Button>}
            </div>
            <p className="text-sm text-ink-muted">
              Per penjaga: tiap orang menanggung selisih barang jagaannya sendiri. Dibagi rata: selisih bersih cabang dibagi seperti kehilangan barang
              (bobot jabatan × hari). Berlaku untuk semua cabang.
            </p>
          </Card>
        </div>
      )}
      {editingSo && <SoSettingsDialog so={so} onClose={() => setEditingSo(false)} today={today} nextStart={nextStart} />}
      <OfficePercentDialog branch={editing} onClose={() => setEditing(null)} today={today} period={period} nextStart={nextStart} firstFillStart={firstFillStart} />
    </div>
  );
}

function OfficePercentDialog({ branch, onClose, today, period, nextStart, firstFillStart }: {
  branch: Branch | null; onClose: () => void; today: string; period: { start: string }; nextStart: string; firstFillStart: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [value, setValue] = useState('');
  const [from, setFrom] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const announce = useMustAnnounce();
  if (!branch) return null;
  // Isi pertama boleh mulai awal periode berjalan (tak ada nilai lama yang tertimpa); perubahan mulai tanggal 26 depan.
  const choices = branch.firstFill ? [firstFillStart, nextStart, addPeriods(nextStart, 1)] : [nextStart, addPeriods(nextStart, 1), addPeriods(nextStart, 2)];
  const chosen = from || choices[0];

  function close() { setValue(''); setFrom(''); setReason(''); setError(null); announce.reset(); onClose(); }

  // Persen kantor wajib diumumkan (spec F3-3 §4.1): Simpan pertama menyiapkan langkah Pengumuman.
  async function save() {
    if (!branch) return;
    const percent = Number(value);
    if (value === '' || !Number.isInteger(percent) || percent < 0 || percent > 100) return setError('Persen kantor bilangan bulat 0 sampai 100.');
    setError(null);
    if (!announce.active) {
      const next = await announce.prepare(() => loadSettingAnnounce({
        values: { 'payroll.loss_office_percent': percent }, targetKind: 'BRANCH', targetId: branch.id, effectiveFrom: chosen,
      }));
      if (next === 'step') return;
      if (next !== 'save') return setError(next.error);
    }
    const extra = announce.payload();
    if (extra.error) return setError(extra.error);
    setBusy(true);
    const result = await postJson('/api/payroll', {
      kind: 'office_percent_save', branchId: branch.id, value: percent, effectiveFrom: chosen, reason,
      expectedLatestId: branch.latestId, firstFill: branch.firstFill && chosen === firstFillStart, ...extra,
    });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan.');
    toast(`Persen kantor ${branch.name} ${percent}% mulai ${longDate(chosen)}.`, 'ok');
    close();
    router.refresh();
  }

  return (
    <Dialog open onClose={close} title={`Persen kantor ${branch.name}`}
      footer={<>
        <Button variant="secondary" onClick={announce.active ? announce.reset : close}>Kembali</Button>
        <HoldButton loading={busy || announce.loading} disabled={!reason.trim() || value === ''} onClick={save}>Simpan</HoldButton>
      </>}>
      {announce.active && announce.data && announce.value ? (
        <div className="space-y-3">
          <MustAnnounceStep data={announce.data} value={announce.value} onChange={announce.setValue} />
          {error && <Alert tone="danger">{error}</Alert>}
        </div>
      ) : (
      <div className="space-y-3">
        <Field id="op-value" label="Persen kantor (0–100)"><Input id="op-value" inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value.replace(/\D/g, ''))} /></Field>
        <Field id="op-from" label="Berlaku mulai" hint={branch.firstFill ? 'Isi pertama boleh mulai awal periode berjalan.' : 'Angka gaji hanya berubah tanggal 26.'}>
          <Select id="op-from" value={chosen} onChange={(e) => setFrom(e.target.value)}>
            {choices.map((c) => <option key={c} value={c}>{longDate(c)}{c === period.start ? ' (periode berjalan)' : ''}</option>)}
          </Select>
        </Field>
        <Field id="op-reason" label="Alasan"><Textarea id="op-reason" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <p className="text-xs text-ink-muted">Hari ini {longDate(today)}. Pemilik lain diberi tahu.</p>
        {error && <Alert tone="danger">{error}</Alert>}
      </div>
      )}
    </Dialog>
  );
}

function SoSettingsDialog({ so, onClose, today, nextStart }: { so: SoSettings; onClose: () => void; today: string; nextStart: string }) {
  const router = useRouter();
  const toast = useToast();
  const [mode, setMode] = useState<SoSettings['mode']>(so.mode);
  const [fine, setFine] = useState(String(so.fine));
  const [helpBonus, setHelpBonus] = useState(String(so.helpBonus));
  const [helpMin, setHelpMin] = useState(String(so.helpMin));
  const [from, setFrom] = useState(nextStart);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const announce = useMustAnnounce();
  const choices = [nextStart, addPeriods(nextStart, 1), addPeriods(nextStart, 2)];

  async function save() {
    const amount = Number(fine);
    if (fine === '' || !Number.isInteger(amount) || amount < 0 || amount > 1_000_000) return setError('Denda rupiah bulat 0 sampai 1.000.000.');
    const bonus = Number(helpBonus);
    if (helpBonus === '' || !Number.isInteger(bonus) || bonus < 0 || bonus > 1_000_000) return setError('Bonus Hitung SO rupiah bulat 0 sampai 1.000.000.');
    const min = Number(helpMin);
    if (helpMin === '' || !Number.isInteger(min) || min < 1 || min > 1000) return setError('Minimal barang 1 sampai 1.000.');
    setError(null);
    const values = { 'payroll.so_loss_mode': mode, 'payroll.so_late_fine': amount, 'payroll.so_help_bonus': bonus, 'payroll.so_help_min_items': min };
    if (!announce.active) {
      const next = await announce.prepare(() => loadSettingAnnounce({ values, targetKind: 'ALL', targetId: null, effectiveFrom: from }));
      if (next === 'step') return;
      if (next !== 'save') return setError(next.error);
    }
    const extra = announce.payload();
    if (extra.error) return setError(extra.error);
    setBusy(true);
    const result = await postJson('/api/payroll', { kind: 'so_settings_save', mode, fine: amount, helpBonus: bonus, helpMin: min, effectiveFrom: from, reason, ...extra });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan.');
    toast(`Pengaturan Selisih SO berlaku mulai ${longDate(from)}.`, 'ok');
    announce.reset();
    onClose();
    router.refresh();
  }

  return (
    <Dialog open onClose={onClose} title="Selisih SO Bulanan"
      footer={<>
        <Button variant="secondary" onClick={announce.active ? announce.reset : onClose}>Kembali</Button>
        <HoldButton loading={busy || announce.loading} disabled={!reason.trim() || fine === '' || helpBonus === '' || helpMin === ''} onClick={save}>Simpan</HoldButton>
      </>}>
      {announce.active && announce.data && announce.value ? (
        <div className="space-y-3">
          <MustAnnounceStep data={announce.data} value={announce.value} onChange={announce.setValue} />
          {error && <Alert tone="danger">{error}</Alert>}
        </div>
      ) : (
      <div className="space-y-3">
        <Field id="so-mode" label="Cara menanggung">
          <Select id="so-mode" value={mode} onChange={(e) => setMode(e.target.value === 'SHARED' ? 'SHARED' : 'PER_GUARD')}>
            <option value="PER_GUARD">{SO_MODES.PER_GUARD}</option>
            <option value="SHARED">{SO_MODES.SHARED}</option>
          </Select>
        </Field>
        <Field id="so-fine" label="Denda terlambat per orang per periode (rupiah, 0 = mati)">
          <Input id="so-fine" inputMode="numeric" value={fine} onChange={(e) => setFine(e.target.value.replace(/\D/g, ''))} />
        </Field>
        <Field id="so-help-bonus" label="Bonus Hitung SO per Tugas Hitung Bantuan gudang (rupiah, 0 = mati)">
          <Input id="so-help-bonus" inputMode="numeric" value={helpBonus} onChange={(e) => setHelpBonus(e.target.value.replace(/\D/g, ''))} />
        </Field>
        <Field id="so-help-min" label="Minimal barang per Tugas Hitung Bantuan">
          <Input id="so-help-min" inputMode="numeric" value={helpMin} onChange={(e) => setHelpMin(e.target.value.replace(/\D/g, ''))} />
        </Field>
        <Field id="so-from" label="Berlaku mulai" hint="Angka gaji hanya berubah tanggal 26.">
          <Select id="so-from" value={from} onChange={(e) => setFrom(e.target.value)}>
            {choices.map((c) => <option key={c} value={c}>{longDate(c)}</option>)}
          </Select>
        </Field>
        <Field id="so-reason" label="Alasan"><Textarea id="so-reason" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <p className="text-xs text-ink-muted">Hari ini {longDate(today)}. Pemilik lain diberi tahu.</p>
        {error && <Alert tone="danger">{error}</Alert>}
      </div>
      )}
    </Dialog>
  );
}
