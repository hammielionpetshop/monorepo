'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { DataList } from '@/components/ui/data-list';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Alert, Badge, Card } from '@/components/ui/surface';
import { NewBadge } from '@/components/ui/new-badge';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { TabNav } from './tab-nav';

type Person = {
  pickId: number; employeeId: number; name: string; origin: string; editable: boolean; work: string | null; approved: boolean; approvable: boolean;
  warnings: string[]; waiting: boolean; sickable: boolean;
};
type Props = {
  branches: { id: number; name: string }[]; branchId: number | null; periods: string[]; periodStart: string; today: string;
  days: { date: string; weekend: boolean; closed: boolean; cap: number; people: Person[] }[];
  missing: { employeeId: number; name: string; quota: number; picked: number; marked: boolean }[];
  swaps: { id: number; kind: string; from: string; to: string; fromDate: string; toDate: string; at: string }[];
  swapCounts: { name: string; count: number }[];
  canChange: boolean; canRevoke: boolean; canRequestWork: boolean; selfId: number; pendingIds: number[];
  tab: 'calendar' | 'missing' | 'swaps' | 'absent';
  absent: { date: string; label: string; people: { name: string; status: string; kind: string | null; requestId: number | null }[] }[];
};

function shortDate(date: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** KEH-L27 Libur Cabang: kalender, belum memilih, laporan tukar; ACC libur, ubah langsung, cabut, minta masuk. */
export function BranchDaysOffScreen(props: Props) {
  const router = useRouter();
  const toast = useToast();
  const [target, setTarget] = useState<{ person: Person; date: string } | null>(null);
  const [mode, setMode] = useState<'menu' | 'change' | 'revoke' | 'reject' | 'approve' | 'sick'>('menu');
  const [step, setStep] = useState(1);
  const [newDate, setNewDate] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [approveAll, setApproveAll] = useState(false);

  const query = (patch: Record<string, string | number | null>) => {
    const params = new URLSearchParams();
    const next = { branch: props.branchId, period: props.periodStart, tab: props.tab, ...patch };
    for (const [key, value] of Object.entries(next)) if (value != null) params.set(key, String(value));
    return `/attendance/days-off?${params}`;
  };

  function open(person: Person, date: string) {
    setTarget({ person, date });
    setMode('menu');
    setStep(1);
    setNewDate('');
    setReason('');
    setError(null);
  }

  async function submit(body: Record<string, unknown>, message: string) {
    setBusy(true);
    const result = await postJson('/api/attendance/days-off', body);
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal menyimpan.');
    toast(result.data?.note ? `${message} Catatan: ${String(result.data.note)}.` : message, 'ok');
    setTarget(null);
    setApproveAll(false);
    router.refresh();
  }

  // Libur Menunggu ACC yang melanggar aturan (pola monopoli dll.): ditanyakan dulu saat ACC (owner 8 Des 2026).
  const pendingPeople = props.days.flatMap((day) => day.people.filter((person) => props.pendingIds.includes(person.pickId)).map((person) => ({ ...person, date: day.date })));
  const warned = pendingPeople.filter((person) => person.warnings.length > 0);
  const cleanIds = pendingPeople.filter((person) => !person.warnings.length).map((person) => person.pickId);

  const nearOther = target && newDate ? props.days.find((day) => day.date !== target.date && day.date !== newDate
    && Math.abs(Date.parse(day.date) - Date.parse(newDate)) < 5 * 86_400_000 && day.people.some((person) => person.employeeId === target.person.employeeId))?.date ?? null : null;

  if (!props.branchId) return <Alert tone="info">Belum ada cabang yang bisa Anda lihat.</Alert>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Field id="dl-branch" label="Cabang">
          <Select id="dl-branch" value={props.branchId} onChange={(e) => router.push(query({ branch: e.target.value }))}>
            {props.branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
          </Select>
        </Field>
        <Field id="dl-period" label="Periode">
          <Select id="dl-period" value={props.periodStart} onChange={(e) => router.push(query({ period: e.target.value }))}>
            {props.periods.map((start) => <option key={start} value={start}>Mulai {shortDate(start)}</option>)}
          </Select>
        </Field>
      </div>
      <TabNav label="Libur Cabang" active={props.tab} tabs={[
        { key: 'calendar', label: 'Kalender', href: query({ tab: 'calendar' }) },
        { key: 'missing', label: `Belum memilih (${props.missing.length})`, href: query({ tab: 'missing' }) },
        { key: 'swaps', label: 'Tukar', href: query({ tab: 'swaps' }) },
        { key: 'absent', label: 'Tidak masuk', href: query({ tab: 'absent' }) },
      ]} />

      {props.tab === 'calendar' && props.pendingIds.length > 0 && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-l-4 border-l-warn-fg">
          <div className="space-y-0.5">
            <p className="flex items-center gap-2 font-semibold">Menunggu ACC: {props.pendingIds.length} libur <NewBadge feature="fitur/libur-acc" /></p>
            <p className="text-sm text-ink-muted">Sebelum di-ACC, karyawan masih bisa menggeser liburnya sendiri. Sesudah di-ACC, libur terkunci. <b>Libur dadakan belum berlaku sebelum Anda ACC</b> (paling lambat 3 hari sesudah tanggalnya).</p>
          </div>
          <Button onClick={() => { setError(null); setApproveAll(true); }}>ACC semua ({props.pendingIds.length})</Button>
        </Card>
      )}

      {props.tab === 'calendar' && (
        props.days.every((day) => !day.people.length) && !props.days.some((day) => day.closed)
          ? <Alert tone="info">Belum ada libur yang dipilih pada periode ini.</Alert>
          : (
            <ul className="divide-y divide-line rounded-card border border-line bg-surface">
              {props.days.map((day) => (
                <li key={day.date} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                  <span className={`w-28 font-medium ${day.weekend ? 'text-warn-fg' : ''}`}>{shortDate(day.date)}</span>
                  {day.closed && <Badge tone="info">Hari tutup</Badge>}
                  <span className="text-xs text-ink-muted">{day.people.length}/{day.cap}</span>
                  {day.people.length >= day.cap && <Badge tone="warn">Penuh</Badge>}
                  {day.people.map((person) => (
                    <button
                      key={person.pickId}
                      type="button"
                      disabled={!person.approvable && !person.sickable && (!person.editable || !(props.canChange || props.canRevoke || props.canRequestWork))}
                      onClick={() => open(person, day.date)}
                      className={`rounded-full border px-2 py-0.5 text-xs enabled:hover:border-brand-600 ${person.approved ? 'border-ok-fg' : 'border-dashed border-warn-fg'}`}
                      title={`${person.origin} · ${person.approved ? 'Sudah ACC' : 'Menunggu ACC'}${person.warnings.length ? ` · ${person.warnings.join('; ')}` : ''}`}
                    >
                      {person.warnings.length > 0 ? '⚠️ ' : ''}{person.approved ? '✓ ' : ''}{person.name}{person.approved ? '' : person.waiting ? ' · dadakan, belum libur' : ' · tunggu ACC'}{person.work ? ` · ${person.work}` : ''}
                    </button>
                  ))}
                </li>
              ))}
            </ul>
          )
      )}

      {props.tab === 'missing' && (
        <DataList
          rows={props.missing}
          rowKey={(row) => row.employeeId}
          empty="Semua orang sudah memilih jatah liburnya."
          columns={[
            { key: 'name', header: 'Nama', primary: true, render: (row) => row.name },
            { key: 'count', header: 'Terisi', render: (row) => `${row.picked} dari ${row.quota}` },
            { key: 'mark', header: 'Tanda tidak memilih', render: (row) => (row.marked ? <Badge tone="warn">Sudah dicatat</Badge> : '-') },
          ]}
        />
      )}

      {props.tab === 'absent' && (
        <div className="space-y-3">
          <p className="flex items-center gap-2 text-sm text-ink-muted">
            Izin, sakit, dan cuti yang menunggu atau disetujui. Jenisnya hanya terlihat oleh HR, Pemilik, dan GM.
            <NewBadge feature="fitur/libur-cabang-tidak-masuk" />
          </p>
          {props.absent.length === 0 ? <p className="text-sm text-ink-muted">Tidak ada yang tidak masuk pada periode ini.</p> : props.absent.map((day) => (
            <Card key={day.date}>
              <p className="mb-1 font-semibold">{day.label} · {day.people.length} orang tidak masuk</p>
              <ul className="space-y-0.5 text-sm">
                {day.people.map((person, index) => (
                  <li key={index}>
                    {person.name} · {person.kind ?? 'Tidak masuk'} · <span className="text-ink-muted">{person.status}</span>
                    {person.requestId && <> · <Link className="text-brand-700" href={`/approvals/${person.requestId}`}>PJ-{person.requestId}</Link></>}
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}

      {props.tab === 'swaps' && (
        <div className="space-y-3">
          {props.swapCounts.length > 0 && (
            <Card>
              <p className="mb-2 font-semibold">Jumlah tukar per orang</p>
              <p className="text-sm">{props.swapCounts.map((row) => `${row.name}: ${row.count}`).join(' · ')}</p>
            </Card>
          )}
          <DataList
            rows={props.swaps}
            rowKey={(row) => row.id}
            empty="Belum ada tukar pada periode ini."
            columns={[
              { key: 'kind', header: 'Jenis', primary: true, render: (row) => row.kind },
              { key: 'who', header: 'Orang', render: (row) => `${row.from} ↔ ${row.to}` },
              { key: 'dates', header: 'Tanggal', render: (row) => (row.fromDate === row.toDate ? shortDate(row.fromDate) : `${shortDate(row.fromDate)} ↔ ${shortDate(row.toDate)}`) },
            ]}
          />
        </div>
      )}

      <Dialog
        open={target != null}
        onClose={() => setTarget(null)}
        title={target ? `${target.person.name} · libur ${shortDate(target.date)}` : ''}
        footer={mode === 'menu' ? <Button variant="secondary" onClick={() => setTarget(null)}>Tutup</Button> : (
          <>
            {step > 1 ? <Button variant="secondary" onClick={() => setStep(step - 1)}>Kembali</Button> : <Button variant="secondary" onClick={() => setMode('menu')}>Kembali</Button>}
            {mode === 'change' && step < 3 && <Button data-check-required onClick={() => setStep(step + 1)}>Lanjut</Button>}
            {mode === 'change' && step === 3 && (
              <Button loading={busy} onClick={() => target && submit({ action: 'change', pickId: target.person.pickId, date: newDate, reason }, 'Libur dipindah. Orangnya diberi tahu.')}>Simpan</Button>
            )}
            {mode === 'approve' && (
              <Button loading={busy} onClick={() => target && submit({ action: 'approve', pickIds: [target.person.pickId] }, 'Libur di-ACC. Orangnya diberi tahu.')}>Tetap ACC</Button>
            )}
            {mode === 'reject' && (
              <Button variant="danger" loading={busy} data-check-required onClick={() => target && submit({ action: 'reject', pickId: target.person.pickId, reason }, 'Libur ditolak. Orangnya diberi tahu untuk memilih tanggal lain.')}>Tolak libur</Button>
            )}
            {mode === 'sick' && (
              <Button loading={busy} data-check-required onClick={() => target && submit({ action: 'to_sick', pickId: target.person.pickId, reason }, 'Dicatat sakit. Orangnya diberi tahu.')}>Ubah jadi sakit</Button>
            )}
            {mode === 'revoke' && (
              <Button variant="danger" loading={busy} data-check-required onClick={() => target && submit({ action: 'revoke', pickId: target.person.pickId, reason }, 'Libur dicabut. Orangnya diberi tahu.')}>Cabut libur</Button>
            )}
          </>
        )}
      >
        {target && mode === 'menu' && (
          <div className="space-y-2">
            <p className="text-ink-muted">{target.person.origin} · {target.person.approved ? 'Sudah ACC (terkunci)' : target.person.waiting ? 'Belum berlaku sebelum di-ACC' : 'Menunggu ACC (orangnya masih bisa menggeser sendiri)'}</p>
            {target.person.warnings.length > 0 && (
              <Alert tone="warn">
                <ul className="list-disc pl-5">{target.person.warnings.map((text) => <li key={text}>{text}</li>)}</ul>
              </Alert>
            )}
            <div className="flex flex-wrap gap-2">
              {target.person.approvable && (
                <Button loading={busy} onClick={() => (target.person.warnings.length
                  ? setMode('approve')
                  : submit({ action: 'approve', pickIds: [target.person.pickId] }, 'Libur di-ACC. Orangnya diberi tahu.'))}>ACC</Button>
              )}
              {target.person.approvable && (
                <Button variant="secondary" onClick={() => { setError(null); setMode('reject'); }}>Tolak <NewBadge feature="fitur/libur-tolak-monopoli" /></Button>
              )}
              {props.canChange && target.person.editable && <Button onClick={() => setMode('change')}>Ubah langsung</Button>}
              {props.canRevoke && target.person.editable && <Button variant="secondary" onClick={() => setMode('revoke')}>Cabut</Button>}
              {target.person.sickable && <Button variant="secondary" onClick={() => { setError(null); setMode('sick'); }}>Ubah jadi sakit <NewBadge feature="fitur/libur-jadi-sakit" /></Button>}
              {props.canRequestWork && target.person.editable && !target.person.waiting && !target.person.work && (
                <Link href={`/attendance/work-requests?branch=${props.branchId}&pick=${target.person.pickId}`} className="inline-flex min-h-11 items-center rounded-lg border border-line px-4 text-sm">
                  Minta masuk
                </Link>
              )}
            </div>
          </div>
        )}
        {mode === 'change' && step === 1 && (
          <Field id="dl-date" label="Tanggal libur baru" hint="Untuk keadaan mendadak. Hanya diperiksa batas libur bersamaan per cabang." required>
            <Input id="dl-date" type="date" min={props.today} value={newDate} onChange={(e) => setNewDate(e.target.value)} required />
          </Field>
        )}
        {mode === 'change' && step === 2 && <Field id="dl-reason" label="Alasan" required><Textarea id="dl-reason" value={reason} onChange={(e) => setReason(e.target.value)} required /></Field>}
        {mode === 'change' && step === 3 && target && (
          <div className="space-y-2">
            <p>Libur <b>{target.person.name}</b> pindah dari <b>{shortDate(target.date)}</b> ke <b>{newDate ? shortDate(newDate) : '-'}</b>.</p>
            {nearOther && <Alert tone="warn">Berdekatan dengan liburnya {shortDate(nearOther)}. Boleh, dan tidak didenda karena kantor yang memindahkan. Tetap lanjut?</Alert>}
            <p className="text-ink-muted">Orangnya diberi tahu dan perubahan tercatat. Tidak berakibat apa pun baginya.</p>
          </div>
        )}
        {mode === 'approve' && target && (
          <div className="space-y-2">
            <p className="font-medium">Baca dulu, tetap ACC?</p>
            <ul className="list-disc pl-5">{target.person.warnings.map((text) => <li key={text}>{text}</li>)}</ul>
            <p className="text-ink-muted">Sesudah di-ACC libur terkunci. Bila tidak boleh, kembali lalu pilih Tolak.</p>
          </div>
        )}
        {mode === 'reject' && (
          <div className="space-y-2">
            <Field id="dl-reject" label="Alasan menolak" required><Textarea id="dl-reject" value={reason} onChange={(e) => setReason(e.target.value)} required /></Field>
            <p className="text-ink-muted">Status menjadi Ditolak; tidak dihapus. Orangnya diberi tahu dan memilih tanggal lain di Pilih Libur.</p>
          </div>
        )}
        {mode === 'sick' && target && (
          <div className="space-y-2">
            <p>Libur <b>{target.person.name}</b> {shortDate(target.date)} dicatat <b>sakit tanpa surat</b> dan dipotong sesuai aturan. Jatah liburnya kembali 1 hari.</p>
            <Field id="dl-sick" label="Alasan" hint="Misalnya: hari itu ternyata sakit." required><Textarea id="dl-sick" value={reason} onChange={(e) => setReason(e.target.value)} required /></Field>
          </div>
        )}
        {mode === 'revoke' && (
          <div className="space-y-2">
            <Field id="dl-revoke" label="Alasan mencabut" required><Textarea id="dl-revoke" value={reason} onChange={(e) => setReason(e.target.value)} required /></Field>
            <p className="text-ink-muted">Status menjadi Dicabut; tidak dihapus. Orangnya bisa memilih lagi lewat jalur terlambat.</p>
          </div>
        )}
        {error && <div className="mt-3"><Alert tone="danger">{error}</Alert></div>}
      </Dialog>

      <Dialog
        open={approveAll}
        onClose={() => setApproveAll(false)}
        dismissible={false}
        title={`ACC ${props.pendingIds.length} libur?`}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setApproveAll(false)}>Batal</Button>
            {warned.length > 0 && cleanIds.length > 0 && (
              <Button variant="secondary" loading={busy} onClick={() => submit({ action: 'approve', pickIds: cleanIds }, 'Libur yang tanpa catatan di-ACC. Orangnya diberi tahu.')}>
                ACC yang tanpa catatan saja ({cleanIds.length})
              </Button>
            )}
            <Button loading={busy} onClick={() => submit({ action: 'approve', pickIds: props.pendingIds }, 'Libur di-ACC. Orangnya diberi tahu.')}>
              {warned.length ? `ACC semua (${props.pendingIds.length})` : 'Ya, ACC semua'}
            </Button>
          </>
        )}
      >
        <p>Semua libur yang menunggu ACC di cabang dan periode ini akan dikunci. Karyawan tidak bisa lagi menggeser sendiri; bila perlu, pakai Ubah langsung.</p>
        {warned.length > 0 && (
          <div className="mt-3">
            <Alert tone="warn">
              <p className="font-medium">{warned.length} libur perlu dibaca dulu, tetap ACC?</p>
              <ul className="list-disc pl-5">
                {warned.map((person) => <li key={person.pickId}>{person.name} · {shortDate(person.date)}: {person.warnings.join('; ')}</li>)}
              </ul>
            </Alert>
          </div>
        )}
        {error && <div className="mt-3"><Alert tone="danger">{error}</Alert></div>}
      </Dialog>
    </div>
  );
}
