'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, buttonClass } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Alert, Badge, Card, EmptyState } from '@/components/ui/surface';
import { postJson } from '@/lib/post-json';
import {
  APPLICATION_STATUSES, GENDER_LABELS, HIRE_LINK_DAYS, STATUS_LABELS, durationText, formatWibDateTime, totalExperience, whatsappLinkNumber,
  type ApplicationStatus,
} from '../rules/applications';
import { SECTION_RULES } from '../rules/math-test';
import type { TestResult } from '../server/math-test';
import type { ApplicationRow } from '../server/recruitment';
import { PostingDetails } from './apply-screen';

const STATUS_TONE: Record<ApplicationStatus, 'info' | 'ok' | 'warn' | 'danger'> = {
  NEW: 'info', INTERVIEW: 'warn', ACCEPTED: 'ok', REJECTED: 'danger',
};

function formatDay(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(new Date(iso));
}

function ageOn(birthDate: string, today: string): number {
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

/** Tanggal & jam WIB untuk isian (dari waktu tersimpan). */
function wibParts(iso: string | null): { date: string; time: string } {
  if (!iso) return { date: '', time: '' };
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour') === '24' ? '00' : get('hour')}:${get('minute')}` };
}

function TestSummary({ tests }: { tests: TestResult[] }) {
  if (!tests.length) return <p className="text-sm text-ink-muted">Tes matematika: belum dikerjakan.</p>;
  return (
    <p className="text-sm">
      Tes: {tests.map((t) => `${SECTION_RULES[t.section].label} ${t.finished ? `${t.correct} benar dari ${t.answered}${t.interrupted ? ' (terputus)' : ''}` : 'sedang dikerjakan'}`).join(' · ')}
      {tests.length < 3 && ' · belum lengkap'}
    </p>
  );
}

function TestDetail({ tests }: { tests: TestResult[] }) {
  if (!tests.length) return null;
  return (
    <div className="space-y-2">
      <p className="font-semibold">Tes matematika (kecepatan)</p>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-ink-muted"><th>Bagian</th><th>Waktu</th><th>Dijawab</th><th>Benar</th><th>Salah</th></tr>
        </thead>
        <tbody>
          {tests.map((t) => (
            <tr key={t.section} className="border-t border-line">
              <td>{SECTION_RULES[t.section].label}</td>
              <td>{t.seconds} dtk</td>
              <td>{t.finished ? `${t.answered}${t.interrupted ? ' (terputus)' : ''}` : 'sedang dikerjakan'}</td>
              <td>{t.finished ? t.correct : '—'}</td>
              <td>{t.finished ? t.answered - t.correct : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {tests.map((t) => t.answers.length > 0 && (
        <details key={t.section} className="rounded-lg border border-line p-2 text-sm">
          <summary className="cursor-pointer">Rincian soal {SECTION_RULES[t.section].label}</summary>
          <ol className="list-inside list-decimal pt-2">
            {t.answers.map((a, i) => (
              <li key={i} className={a.correct ? '' : 'text-danger-fg'}>
                {a.a} {SECTION_RULES[t.section].symbol} {a.b} = {a.value} {a.correct ? '✓' : `✗ (benar ${a.expected})`} · detik ke-{Math.floor(a.ms / 1000)}
              </li>
            ))}
          </ol>
        </details>
      ))}
    </div>
  );
}

const HIRE_STATE_TEXT = {
  PENDING: 'Data karyawan sudah dikirim, menunggu persetujuan di Karyawan › Formulir data karyawan.',
  NEEDS_FIX: 'Data karyawan sudah dikirim dan sedang diperbaiki HR.',
  APPROVED: 'Sudah menjadi karyawan',
} as const;

/**
 * Pelamar Diterima → data karyawan (owner 2026-12-07): link pribadi dikirim lewat WA; pelamar melengkapi data karyawan
 * (terisi dari lamaran) di hari pertama kerja, lalu Owner/GM menyetujui seperti formulir karyawan biasa.
 */
function HireLinkPanel({ row, onChanged }: { row: ApplicationRow; onChanged: () => void }) {
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (row.hireSubmission) {
    const { status, employeeCode } = row.hireSubmission;
    return (
      <Alert tone={status === 'APPROVED' ? 'ok' : 'info'}>
        {HIRE_STATE_TEXT[status]}{status === 'APPROVED' && employeeCode ? ` (${employeeCode}).` : ''}
      </Alert>
    );
  }

  async function make() {
    if (row.hireLinkExpiresAt && !window.confirm('Link lama akan mati dan diganti link baru. Lanjutkan?')) return;
    setBusy(true);
    setError(null);
    setCopied(false);
    const result = await postJson('/api/recruitment', { kind: 'hire_link', id: row.id });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Link gagal dibuat.');
    setLink({ url: String(result.data?.url ?? ''), expiresAt: String(result.data?.expiresAt ?? '') });
    onChanged();
  }

  async function copy() {
    if (!link) return;
    await navigator.clipboard?.writeText(link.url).catch(() => undefined);
    setCopied(true);
  }

  const waText = link ? encodeURIComponent(
    `Halo ${row.name}, selamat bergabung di Hammielion Petshop sebagai ${row.position}. `
    + `Pada hari pertama bekerja, lengkapi data karyawan Anda lewat link ini (berlaku ${HIRE_LINK_DAYS} hari, hanya untuk Anda, `
    + `jangan dibagikan):
${link.url}`,
  ) : '';
  return (
    <div className="space-y-2 rounded-lg border border-line p-3">
      <p className="font-semibold">Data karyawan</p>
      <p className="text-sm text-ink-muted">
        Kirim link pribadi lewat WA. Pelamar mengisi NIK, rekening, kontak darurat, cabang, tanggal mulai, dan password di hari pertama
        kerja; data lamarannya sudah terisi. Sesudah itu setujui di Karyawan › Formulir data karyawan.
      </p>
      {!link && row.hireLinkExpiresAt && (
        <p className="text-sm">Link sudah dibuat, berlaku sampai {formatWibDateTime(new Date(row.hireLinkExpiresAt))}. Belum diisi pelamar.</p>
      )}
      {link && (
        <div className="space-y-2">
          <p className="break-all rounded bg-canvas p-2 font-mono text-xs">{link.url}</p>
          <p className="text-sm">Berlaku sampai {formatWibDateTime(new Date(link.expiresAt))}, sekali pakai.</p>
          <div className="flex flex-wrap gap-2">
            <a
              href={`https://wa.me/${whatsappLinkNumber(row.phone)}?text=${waText}`} target="_blank" rel="noreferrer"
              className={buttonClass({ size: 'sm' })}
            >
              Kirim lewat WA {row.phone}
            </a>
            <Button type="button" variant="secondary" size="sm" onClick={copy}>{copied ? 'Tersalin' : 'Salin link'}</Button>
          </div>
        </div>
      )}
      {error && <Alert tone="danger">{error}</Alert>}
      {!link && (
        <Button type="button" variant={row.hireLinkExpiresAt ? 'secondary' : 'primary'} size="sm" loading={busy} onClick={make}>
          {row.hireLinkExpiresAt ? 'Buat link baru' : 'Buat link data karyawan'}
        </Button>
      )}
    </div>
  );
}

function DecisionForm({ row, onSaved }: { row: ApplicationRow; onSaved: () => void }) {
  const initial = wibParts(row.interviewAt);
  const [status, setStatus] = useState<ApplicationStatus>(row.status);
  const [interviewDate, setInterviewDate] = useState(initial.date);
  const [interviewTime, setInterviewTime] = useState(initial.time);
  const [interviewPlace, setInterviewPlace] = useState(row.interviewPlace ?? '');
  const [applicantNote, setApplicantNote] = useState(row.applicantNote ?? '');
  const [internalNote, setInternalNote] = useState(row.internalNote ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save(event: React.SyntheticEvent) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    setBusy(true);
    const result = await postJson('/api/recruitment', {
      kind: 'update', id: row.id, status, interviewDate, interviewTime, interviewPlace, applicantNote, internalNote,
    });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal disimpan.');
    setSaved(true);
    onSaved();
  }

  const interview = status === 'INTERVIEW';
  return (
    <form onSubmit={save} className="space-y-3 rounded-lg border border-line p-3">
      <p className="font-semibold">Keputusan</p>
      <Field id={`dc-status-${row.id}`} label="Status" required>
        <Select id={`dc-status-${row.id}`} value={status} onChange={(e) => setStatus(e.target.value as ApplicationStatus)} required>
          {APPLICATION_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
        </Select>
      </Field>
      {interview && (
        <div className="grid gap-3 sm:grid-cols-3">
          <Field id={`dc-date-${row.id}`} label="Tanggal interview" required>
            <Input id={`dc-date-${row.id}`} type="date" value={interviewDate} onChange={(e) => setInterviewDate(e.target.value)} required />
          </Field>
          <Field id={`dc-time-${row.id}`} label="Jam (WIB)" required>
            <Input id={`dc-time-${row.id}`} type="time" value={interviewTime} onChange={(e) => setInterviewTime(e.target.value)} required />
          </Field>
          <Field id={`dc-place-${row.id}`} label="Tempat" required>
            <Input id={`dc-place-${row.id}`} value={interviewPlace} onChange={(e) => setInterviewPlace(e.target.value)} placeholder="mis. Toko Pusat" required />
          </Field>
        </div>
      )}
      <Field id={`dc-note-${row.id}`} label="Catatan untuk pelamar" hint="Tampil ke pelamar saat cek status, mis. barang yang harus dibawa atau langkah berikutnya bila diterima.">
        <Textarea id={`dc-note-${row.id}`} value={applicantNote} onChange={(e) => setApplicantNote(e.target.value)} className="min-h-16" />
      </Field>
      <Field id={`dc-internal-${row.id}`} label="Catatan internal" hint="Hanya terlihat Owner/GM.">
        <Textarea id={`dc-internal-${row.id}`} value={internalNote} onChange={(e) => setInternalNote(e.target.value)} className="min-h-16" />
      </Field>
      {error && <Alert tone="danger">{error}</Alert>}
      {saved && <Alert tone="ok">Tersimpan. Pelamar melihat status baru saat cek status.</Alert>}
      <Button type="submit" loading={busy}>Simpan</Button>
    </form>
  );
}

function ApplicationCard({ row, today, onSaved }: { row: ApplicationRow; today: string; onSaved: () => void }) {
  const [openDetail, setOpenDetail] = useState(false);
  const waText = encodeURIComponent(`Halo ${row.name}, kami dari Hammielion Petshop terkait lamaran Anda sebagai ${row.position}.`);
  return (
    <Card>
      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <img src={`/api/recruitment/photo/${row.photoFileId}`} alt={`Foto ${row.name}`} className="size-16 rounded-lg object-cover" />
            <div>
              <p className="font-semibold">{row.name}</p>
              <p className="text-sm text-ink-muted">
                {row.position} · {ageOn(row.birthDate, today)} tahun · {totalExperience(row.experiences)}
              </p>
              <p className="text-xs text-ink-muted">Melamar {formatDay(row.submittedAt)}</p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1">
            <Badge tone={STATUS_TONE[row.status]}>{STATUS_LABELS[row.status]}</Badge>
            {row.genderMismatch && <Badge tone="warn">Jenis kelamin tidak sesuai lowongan</Badge>}
            {row.otherApplications > 0 && <Badge tone="warn">Nomor ini sudah melamar {row.otherApplications}× sebelumnya</Badge>}
          </div>
        </div>
        <TestSummary tests={row.tests} />
        {row.status === 'ACCEPTED' && <HireLinkPanel row={row} onChanged={onSaved} />}
        {row.status === 'INTERVIEW' && row.interviewAt && (
          <p className="text-sm">Interview: {formatWibDateTime(new Date(row.interviewAt))}{row.interviewPlace ? ` · ${row.interviewPlace}` : ''}</p>
        )}
        <div className="flex flex-wrap gap-2">
          <a
            href={`https://wa.me/${whatsappLinkNumber(row.phone)}?text=${waText}`} target="_blank" rel="noreferrer"
            className={buttonClass({ variant: 'secondary', size: 'sm' })}
          >
            Chat WA {row.phone}
          </a>
          <Button type="button" variant="ghost" size="sm" onClick={() => setOpenDetail(!openDetail)}>
            {openDetail ? 'Tutup rincian' : 'Lihat rincian & ubah status'}
          </Button>
        </div>
        {openDetail && (
          <div className="space-y-4">
            <img src={`/api/recruitment/photo/${row.photoFileId}`} alt={`Foto ${row.name}`} className="max-h-80 rounded-lg" />
            <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
              <div><dt className="inline text-ink-muted">Tempat, tgl lahir: </dt><dd className="inline">{row.birthPlace}, {row.birthDate}</dd></div>
              <div><dt className="inline text-ink-muted">Jenis kelamin: </dt><dd className="inline">{GENDER_LABELS[row.gender]}</dd></div>
              <div><dt className="inline text-ink-muted">Agama: </dt><dd className="inline">{row.religion}</dd></div>
              <div><dt className="inline text-ink-muted">Status nikah: </dt><dd className="inline">{row.maritalStatus}</dd></div>
              <div><dt className="inline text-ink-muted">Pendidikan: </dt><dd className="inline">{row.education}</dd></div>
              <div><dt className="inline text-ink-muted">WhatsApp: </dt><dd className="inline">{row.phone}</dd></div>
              <div className="sm:col-span-2"><dt className="inline text-ink-muted">Alamat: </dt><dd className="inline">{row.address}</dd></div>
            </dl>
            <div className="space-y-2">
              <p className="font-semibold">Pengalaman kerja ({totalExperience(row.experiences)})</p>
              {row.noExperience ? <p className="text-sm">Belum pernah bekerja.</p> : row.experiences.map((e, i) => (
                <div key={i} className="rounded-lg border border-line p-2 text-sm">
                  <p className="font-medium">{e.company} — {e.role}</p>
                  <p>Lama bekerja: {durationText(e.years, e.months)}</p>
                  <p>Alasan keluar: {e.leaveReason}</p>
                </div>
              ))}
            </div>
            <TestDetail tests={row.tests} />
            <details className="rounded-lg border border-line p-2 text-sm">
              <summary className="cursor-pointer">Penjelasan lowongan yang dibaca pelamar ini</summary>
              <div className="pt-2"><PostingDetails posting={row.postingSnapshot} /></div>
            </details>
            <DecisionForm row={row} onSaved={onSaved} />
          </div>
        )}
      </div>
    </Card>
  );
}

/** Daftar pelamar untuk Owner/GM (permintaan owner 2026-12-07). */
export function ApplicationsScreen({ rows, today }: { rows: ApplicationRow[]; today: string }) {
  const router = useRouter();
  const [status, setStatus] = useState<ApplicationStatus | 'ALL'>('NEW');
  const [position, setPosition] = useState('ALL');
  const positions = useMemo(() => [...new Set(rows.map((r) => r.position))].sort(), [rows]);
  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const r of rows) map[r.status] = (map[r.status] ?? 0) + 1;
    return map;
  }, [rows]);
  const shown = rows.filter((r) => (status === 'ALL' || r.status === status) && (position === 'ALL' || r.position === position));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(['NEW', 'INTERVIEW', 'ACCEPTED', 'REJECTED', 'ALL'] as const).map((s) => (
          <Button key={s} type="button" size="sm" variant={status === s ? 'primary' : 'secondary'} onClick={() => setStatus(s)}>
            {s === 'ALL' ? `Semua (${rows.length})` : `${STATUS_LABELS[s]} (${counts[s] ?? 0})`}
          </Button>
        ))}
      </div>
      {positions.length > 1 && (
        <div className="max-w-xs">
          <Field id="flt-position" label="Posisi">
            <Select id="flt-position" value={position} onChange={(e) => setPosition(e.target.value)}>
              <option value="ALL">Semua posisi</option>
              {positions.map((p) => <option key={p} value={p}>{p}</option>)}
            </Select>
          </Field>
        </div>
      )}
      {shown.length === 0
        ? <EmptyState title="Belum ada pelamar di sini">Pelamar masuk lewat link/QR di Pengaturan Lowongan.</EmptyState>
        : shown.map((row) => <ApplicationCard key={row.id} row={row} today={today} onSaved={() => router.refresh()} />)}
    </div>
  );
}
