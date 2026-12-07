'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Alert, Badge, Card, EmptyState } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { formatLongDate } from '../rules/dates';
import { GENDER_LABELS } from '../rules/fields';
import { WORK_STATUSES, WORK_STATUS_LABELS, type WorkStatus } from '../rules/history';
import {
  ONBOARDING_FIELD_LABELS, ONBOARDING_REQUIRED_FIELDS, ONBOARDING_STATUS_LABELS, REGISTRATION_BADGE, type OnboardingStatus,
} from '../rules/onboarding';
import { OnboardingFields, payloadOf, type BranchOption, type OnboardingValues } from './onboarding-screen';

export type ReviewRow = {
  id: number; status: OnboardingStatus; values: Record<string, string>; branchId: number; branchName: string; photoFileId: string;
  proposedLoginEmail: string; oldLogin: string; fixNote: string | null; submittedAt: string; decidedAt: string | null;
  needsCompletion: boolean; viaRegistration: boolean;
  /** Dari pelamar kerja Diterima: posisi lamaran, jabatan yang cocok, dan isian yang diubah dari lamaran (beserta isi lamarannya). */
  applicant: { position: string; positionId: number | null; changed: { field: string; before: string }[] } | null;
};
type PositionOption = { id: number; name: string };

const TONE: Record<OnboardingStatus, 'info' | 'warn' | 'ok'> = { PENDING: 'info', NEEDS_FIX: 'warn', APPROVED: 'ok' };

function shown(field: string, value: string): string {
  if (!value) return '—';
  if (field === 'gender') return GENDER_LABELS[value as keyof typeof GENDER_LABELS] ?? value;
  if (field === 'birthDate' || field === 'joinedOn') return formatLongDate(value.slice(0, 10));
  return value;
}

/**
 * Halaman periksa formulir data karyawan (keputusan owner 2026-12-02): data + foto + email usulan dalam satu daftar.
 * Setuju (Owner/GM) → email baru berlaku dan karyawan bisa masuk HRIS. Salah → HR memperbaiki lalu memberi tahu karyawannya.
 */
export function OnboardingReviewScreen({ rows, branches, positions, today, canDecide, canCorrect }: {
  rows: ReviewRow[]; branches: BranchOption[]; positions: PositionOption[]; today: string; canDecide: boolean; canCorrect: boolean;
}) {
  const [filter, setFilter] = useState<'open' | 'APPROVED'>('open');
  const list = rows.filter((r) => (filter === 'open' ? r.status !== 'APPROVED' : r.status === 'APPROVED'));
  const open = rows.filter((r) => r.status !== 'APPROVED').length;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Button variant={filter === 'open' ? 'primary' : 'secondary'} size="sm" onClick={() => setFilter('open')}>Perlu tindakan ({open})</Button>
        <Button variant={filter === 'APPROVED' ? 'primary' : 'secondary'} size="sm" onClick={() => setFilter('APPROVED')}>
          Disetujui ({rows.length - open})
        </Button>
      </div>
      {list.length === 0 && <EmptyState title={filter === 'open' ? 'Tidak ada formulir yang menunggu' : 'Belum ada yang disetujui'} />}
      {list.map((row) => (
        <ReviewCard
          key={row.id} row={row} branches={branches} positions={positions} today={today} canDecide={canDecide} canCorrect={canCorrect}
        />
      ))}
    </div>
  );
}

function ReviewCard({ row, branches, positions, today, canDecide, canCorrect }: {
  row: ReviewRow; branches: BranchOption[]; positions: PositionOption[]; today: string; canDecide: boolean; canCorrect: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [mode, setMode] = useState<'view' | 'approve' | 'fix' | 'correct' | 'reject'>('view');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Tanggal mulai bekerja diisi karyawan di formulir; penyetuju boleh membetulkan.
  // Pelamar Diterima: jabatan sesuai posisi lamaran + status Training sudah terpilih (owner 2026-12-07); boleh diganti.
  const [approval, setApproval] = useState({
    branchId: String(row.branchId), positionId: row.applicant?.positionId ? String(row.applicant.positionId) : '',
    workStatus: (row.applicant ? 'TRAINING' : '') as WorkStatus | '', joinedOn: row.values.joinedOn ?? '',
  });
  const changed = new Map((row.applicant?.changed ?? []).map((c) => [c.field, c.before]));
  const [note, setNote] = useState('');
  const [form, setForm] = useState<OnboardingValues>({ ...(row.values as OnboardingValues), branchId: String(row.branchId) });
  const [photo, setPhoto] = useState<File | null>(null);

  async function send(body: unknown, done: string) {
    setBusy(true);
    setError(null);
    const result = await postJson('/api/onboarding/review', body);
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal disimpan.');
    toast(done, 'ok');
    setMode('view');
    router.refresh();
  }

  async function approve() {
    if (!approval.positionId || !approval.workStatus || !approval.joinedOn) return setError('Isi jabatan, status kerja, dan tanggal masuk.');
    await send({
      kind: 'approve', id: row.id, branchId: Number(approval.branchId), positionId: Number(approval.positionId),
      workStatus: approval.workStatus, joinedOn: approval.joinedOn,
    }, `Disetujui. Email login ${row.proposedLoginEmail} sudah berlaku.`);
  }

  async function correct(event: React.SyntheticEvent) {
    event.preventDefault();
    const body = new FormData();
    body.append('id', String(row.id));
    body.append('data', JSON.stringify(payloadOf(form)));
    if (photo) body.append('photo', photo);
    setBusy(true);
    setError(null);
    const result = await postJson('/api/onboarding/review', body);
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal disimpan.');
    toast(`Diperbaiki. Email usulan: ${String(result.data?.proposedLoginEmail ?? '')}. Beri tahu karyawannya.`, 'ok');
    setMode('view');
    router.refresh();
  }

  return (
    <Card>
      <div className="space-y-4">
        <div className="flex flex-wrap items-start gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- foto terlindungi lewat route HRIS, bukan aset statis */}
          <img
            src={`/api/onboarding/photo/${row.photoFileId}`}
            alt={`Foto ${row.values.name}`}
            className="h-28 w-24 rounded-lg border border-line object-cover"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold">{row.values.name}</h2>
              <Badge tone={TONE[row.status]}>{ONBOARDING_STATUS_LABELS[row.status]}</Badge>
              {row.applicant
                ? <Badge tone="info">Dari pelamar kerja · {row.applicant.position}</Badge>
                : row.viaRegistration && <Badge tone="warn">{REGISTRATION_BADGE}</Badge>}
            </div>
            <p className="text-sm text-ink-muted">Login lama: {row.oldLogin}</p>
            <p className="text-sm">
              Email login {row.status === 'APPROVED' ? 'berlaku' : 'usulan'}: <span className="font-semibold">{row.proposedLoginEmail}</span>
            </p>
            <p className="text-sm text-ink-muted">Cabang pilihan: {row.branchName} · dikirim {formatLongDate(row.submittedAt.slice(0, 10))}</p>
            {row.fixNote && row.status === 'NEEDS_FIX' && <Alert tone="warn" title="Yang perlu diperbaiki">{row.fixNote}</Alert>}
            {row.applicant && row.status !== 'APPROVED' && changed.size > 0 && (
              <Alert tone="warn" title={`${changed.size} isian berbeda dari lamaran`}>
                Ditandai kuning di bawah, beserta isi lamarannya. Pastikan perubahannya benar.
              </Alert>
            )}
          </div>
        </div>

        {mode !== 'correct' && (
          <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
            {ONBOARDING_REQUIRED_FIELDS.map((field) => {
              // Nama sudah tampil di judul; baris nama hanya muncul bila berbeda dari lamaran.
              if (field === 'name' && !changed.has('name')) return null;
              const before = changed.get(field);
              return (
                <div
                  key={field}
                  className={`flex justify-between gap-3 border-b border-line/60 pb-1 ${before !== undefined ? 'rounded bg-warn-bg px-1' : ''}`}
                >
                  <dt className="text-ink-muted">{ONBOARDING_FIELD_LABELS[field]}</dt>
                  <dd className="text-right font-medium">
                    {shown(field, row.values[field] ?? '')}
                    {before !== undefined && (
                      <span className="block text-xs font-normal text-ink-muted">di lamaran: {shown(field, before)}</span>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}

        {mode === 'correct' && (
          <form onSubmit={correct} className="space-y-4">
            <OnboardingFields form={form} setForm={setForm} branches={branches} photoRequired={false} onPhoto={setPhoto} />
            {error && <Alert tone="danger">{error}</Alert>}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setMode('view')}>Batal</Button>
              <Button type="submit" loading={busy}>Simpan & kembalikan ke antrean</Button>
            </div>
          </form>
        )}

        {mode === 'view' && error && <Alert tone="danger">{error}</Alert>}
        {mode === 'view' && (
          <div className="flex flex-wrap justify-end gap-2">
            {row.status === 'PENDING' && canDecide && (
              <>
                <Button variant="secondary" onClick={() => { setError(null); setMode('fix'); }}>Tandai salah</Button>
                <Button onClick={() => { setError(null); setMode('approve'); }}>Setuju…</Button>
              </>
            )}
            {row.viaRegistration && row.status !== 'APPROVED' && canDecide && (
              <Button variant="danger" onClick={() => { setError(null); setMode('reject'); }}>Tolak pendaftaran</Button>
            )}
            {row.status !== 'APPROVED' && (canCorrect || canDecide) && (
              <Button variant="secondary" onClick={() => { setError(null); setMode('correct'); }}>Perbaiki data</Button>
            )}
            {row.status === 'APPROVED' && row.needsCompletion && canDecide && (
              <Button onClick={() => send({ kind: 'complete', id: row.id }, 'Tautan dan email login sudah lengkap.')} loading={busy}>
                Selesaikan tautan akun
              </Button>
            )}
          </div>
        )}
      </div>

      <Dialog
        open={mode === 'approve'}
        onClose={() => setMode('view')}
        title={`Setujui ${row.values.name}`}
        footer={(
          <>
            <Button variant="ghost" onClick={() => setMode('view')}>Batal</Button>
            <Button data-check-required onClick={approve} loading={busy}>Setuju</Button>
          </>
        )}
      >
        <div className="space-y-4">
          <p>
            Data karyawan dibuat, karyawan bisa masuk HRIS, dan email login <span className="font-semibold">{row.proposedLoginEmail}</span> berlaku.
            Login lama tetap bisa dipakai selama sakelar login lama belum dimatikan.
          </p>
          <Field id={`ap-branch-${row.id}`} label="Cabang">
            <Select id={`ap-branch-${row.id}`} value={approval.branchId} onChange={(e) => setApproval({ ...approval, branchId: e.target.value })}>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
          <Field
            id={`ap-position-${row.id}`}
            label="Jabatan"
            required
            hint={row.applicant ? (row.applicant.positionId
              ? `Terpilih sesuai posisi lamaran (${row.applicant.position}). Ganti bila perlu.`
              : `Melamar sebagai ${row.applicant.position}; belum ada jabatan bernama sama, pilih sendiri.`) : undefined}
          >
            <Select id={`ap-position-${row.id}`} value={approval.positionId} onChange={(e) => setApproval({ ...approval, positionId: e.target.value })} required>
              <option value="">— pilih jabatan —</option>
              {positions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          <Field id={`ap-status-${row.id}`} label="Status kerja" required>
            <Select
              id={`ap-status-${row.id}`}
              required
              value={approval.workStatus}
              onChange={(e) => setApproval({ ...approval, workStatus: e.target.value as WorkStatus })}
            >
              <option value="">— pilih —</option>
              {WORK_STATUSES.map((s) => <option key={s} value={s}>{WORK_STATUS_LABELS[s]}</option>)}
            </Select>
          </Field>
          <Field id={`ap-joined-${row.id}`} label="Tanggal masuk" hint={row.values.joinedOn ? 'Diisi karyawan; betulkan bila salah.' : undefined} required>
            <Input
              id={`ap-joined-${row.id}`} type="date" max={today} value={approval.joinedOn} required
              onChange={(e) => setApproval({ ...approval, joinedOn: e.target.value })}
            />
          </Field>
          {error && <Alert tone="danger">{error}</Alert>}
        </div>
      </Dialog>

      <Dialog
        open={mode === 'reject'}
        onClose={() => setMode('view')}
        title="Tolak pendaftaran"
        footer={(
          <>
            <Button variant="ghost" onClick={() => setMode('view')}>Batal</Button>
            <Button variant="danger" data-check-required onClick={() => send({ kind: 'reject', id: row.id, reason: note }, 'Pendaftaran ditolak dan dihapus.')} loading={busy}>
              Tolak & hapus
            </Button>
          </>
        )}
      >
        <div className="space-y-3">
          <p>
            Pendaftaran ini dihapus dan orangnya tidak pernah mendapat akun. Pakai untuk pendaftar yang bukan karyawan atau daftar ganda.
            Bila hanya ada data yang salah, pakai <span className="font-semibold">Tandai salah</span>.
          </p>
          <Field id={`reject-note-${row.id}`} label="Alasan" required>
            <Textarea id={`reject-note-${row.id}`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} required minLength={5} />
          </Field>
          {error && <Alert tone="danger">{error}</Alert>}
        </div>
      </Dialog>

      <Dialog
        open={mode === 'fix'}
        onClose={() => setMode('view')}
        title="Tandai salah"
        footer={(
          <>
            <Button variant="ghost" onClick={() => setMode('view')}>Batal</Button>
            <Button variant="danger" data-check-required onClick={() => send({ kind: 'needs_fix', id: row.id, note }, 'Ditandai salah. HR akan memperbaiki.')} loading={busy}>
              Kirim ke HR
            </Button>
          </>
        )}
      >
        <div className="space-y-3">
          <p>HR akan memperbaiki data ini lalu memberi tahu karyawannya. Tulis apa yang salah.</p>
          <Field id={`fix-note-${row.id}`} label="Yang salah" required>
            <Textarea id={`fix-note-${row.id}`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} required minLength={5} />
          </Field>
          {error && <Alert tone="danger">{error}</Alert>}
        </div>
      </Dialog>
    </Card>
  );
}
