'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Alert, Badge, Card } from '@/components/ui/surface';
import { postJson } from '@/lib/post-json';
import {
  EDUCATIONS, GENDERS, GENDER_LABELS, GENDER_PREFERENCE_LABELS, MARITAL_STATUSES, MAX_EXPERIENCES, RELIGIONS, formatRupiah, formatWibDateTime,
  type ApplicationStatus, type Posting,
} from '../rules/applications';
import { MathTestScreen, TEST_TOKEN_STORAGE } from './math-test-screen';

type Step = 'choose' | 'info' | 'form' | 'test' | 'sent' | 'status';
type ExperienceInput = { company: string; role: string; years: string; months: string; leaveReason: string };
type StatusView = {
  name: string; position: string; status: ApplicationStatus; statusText: string; submittedAt: string;
  interviewAt: string | null; interviewPlace: string | null; applicantNote: string | null; testToken: string | null;
};

const emptyExperience = (): ExperienceInput => ({ company: '', role: '', years: '', months: '', leaveReason: '' });
const emptyForm = () => ({
  name: '', birthPlace: '', birthDate: '', gender: '', religion: '', maritalStatus: '', education: '', phone: '', address: '', position: '',
});

const STATUS_TONE: Record<ApplicationStatus, 'info' | 'ok' | 'warn' | 'danger'> = {
  NEW: 'info', INTERVIEW: 'warn', ACCEPTED: 'ok', REJECTED: 'danger',
};

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' })
    .format(new Date(`${iso}T00:00:00+07:00`));
}

/** Isi penjelasan lowongan (dipakai juga untuk pratinjau di Pengaturan Lowongan). */
export function PostingDetails({ posting }: { posting: Posting }) {
  return (
    <div className="space-y-4">
      {posting.positions.length > 0 && (
        <section className="space-y-1">
          <h2 className="font-semibold">Posisi yang dibutuhkan</h2>
          <ul className="list-inside list-disc">{posting.positions.map((p) => <li key={p}>{p}</li>)}</ul>
        </section>
      )}
      {posting.genderPreference && posting.genderPreference !== 'ALL' && (
        <section className="space-y-1">
          <h2 className="font-semibold">Dibuka untuk</h2>
          <p>{GENDER_PREFERENCE_LABELS[posting.genderPreference]}</p>
        </section>
      )}
      {posting.operatingHours && (
        <section className="space-y-1">
          <h2 className="font-semibold">Jam operasional toko</h2>
          <p>{posting.operatingHours}</p>
        </section>
      )}
      {posting.trainingMonths > 0 && (
        <section className="space-y-1">
          <h2 className="font-semibold">Training {posting.trainingMonths} bulan</h2>
          <ul className="space-y-0.5">
            {posting.trainingWages.map((wage, i) => (
              <li key={i} className="flex justify-between gap-4 border-b border-line py-1">
                <span>Gaji bulan ke-{i + 1}</span>
                <span className="font-medium">{formatRupiah(wage)}</span>
              </li>
            ))}
          </ul>
          {posting.trainingBonus > 0 && (
            <p className="pt-1">
              Bonus berhasil menjalani training {posting.trainingMonths} bulan: <span className="font-semibold">{formatRupiah(posting.trainingBonus)}</span>
            </p>
          )}
        </section>
      )}
      {posting.notes && (
        <section className="space-y-1">
          <h2 className="font-semibold">Keterangan lain</h2>
          <p className="whitespace-pre-line">{posting.notes}</p>
        </section>
      )}
      {posting.closesOn && <p className="text-sm text-ink-muted">Lamaran diterima sampai {formatDate(posting.closesOn)}.</p>}
    </div>
  );
}

/**
 * Halaman lamaran kerja umum (link/QR, tanpa masuk) — permintaan owner 2026-12-07.
 * Pertama dua pilihan: Cek status lamaran (nomor WA + tanggal lahir) atau Baru melamar (penjelasan → formulir).
 */
export function ApplyScreen({ posting, open }: { posting: Posting; open: boolean }) {
  const [step, setStep] = useState<Step>('choose');
  const [form, setForm] = useState(emptyForm);
  const [noExperience, setNoExperience] = useState(false);
  const [experiences, setExperiences] = useState<ExperienceInput[]>([emptyExperience()]);
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentName, setSentName] = useState('');
  const [testToken, setTestToken] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingToken, setPendingToken] = useState<string | null>(null);

  // Tes yang terputus di HP ini (halaman dimuat ulang/ditutup): tawarkan untuk dilanjutkan.
  useEffect(() => {
    setPendingToken(window.localStorage.getItem(TEST_TOKEN_STORAGE));
  }, []);

  const openTest = (token: string) => {
    setTestToken(token);
    setStep('test');
    window.scrollTo({ top: 0 });
  };
  const [check, setCheck] = useState({ phone: '', birthDate: '' });
  const [statusView, setStatusView] = useState<StatusView | null>(null);

  const go = (next: Step) => {
    setError(null);
    setStep(next);
    window.scrollTo({ top: 0 });
  };
  const set = (field: keyof ReturnType<typeof emptyForm>) => (value: string) => setForm({ ...form, [field]: value });
  const setExperience = (index: number, field: keyof ExperienceInput, value: string) =>
    setExperiences(experiences.map((row, i) => (i === index ? { ...row, [field]: value } : row)));

  async function submit(event: React.SyntheticEvent) {
    event.preventDefault();
    setError(null);
    if (!photo) return setError('Foto diri wajib dilampirkan.');
    setBusy(true);
    const body = new FormData();
    body.append('data', JSON.stringify({ ...form, noExperience, experiences: noExperience ? [] : experiences }));
    body.append('photo', photo);
    const result = await postJson('/api/apply', body);
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Lamaran gagal dikirim.');
    setSentName(String(result.data?.name ?? form.name));
    setNotice(typeof result.data?.genderNotice === 'string' ? result.data.genderNotice : null);
    if (result.data?.testToken) openTest(String(result.data.testToken));
    else go('sent');
  }

  async function checkStatus(event: React.SyntheticEvent) {
    event.preventDefault();
    setError(null);
    setStatusView(null);
    setBusy(true);
    const result = await postJson('/api/apply/status', check);
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Status tidak bisa dibuka.');
    setStatusView(result.data as unknown as StatusView);
  }

  const back = (
    <Button type="button" variant="ghost" size="sm" onClick={() => { setStatusView(null); go('choose'); }}>← Kembali</Button>
  );

  if (step === 'choose') {
    return (
      <div className="space-y-4">
        <div className="text-center">
          <h1 className="text-xl font-semibold">Lowongan Kerja Hammielion Petshop</h1>
          <p className="text-sm text-ink-muted">Pilih salah satu.</p>
        </div>
        {pendingToken && (
          <Alert tone="warn" title="Tes Anda belum selesai">
            <div className="space-y-2">
              <p>Lamaran sudah tersimpan. Lanjutkan tes matematika dari bagian yang terputus.</p>
              <Button type="button" onClick={() => openTest(pendingToken)}>Lanjutkan tes</Button>
            </div>
          </Alert>
        )}
        <button
          type="button" onClick={() => go('info')}
          className="block w-full rounded-xl border-2 border-brand-600 bg-surface p-5 text-left hover:bg-canvas"
        >
          <span className="block text-lg font-semibold text-brand-700">Baru melamar</span>
          <span className="block text-sm text-ink-muted">Belum pernah mengirim lamaran. Baca penjelasan lalu isi formulir.</span>
        </button>
        <button
          type="button" onClick={() => go('status')}
          className="block w-full rounded-xl border-2 border-line bg-surface p-5 text-left hover:bg-canvas"
        >
          <span className="block text-lg font-semibold">Cek status lamaran</span>
          <span className="block text-sm text-ink-muted">Sudah melamar. Masukkan nomor WhatsApp dan tanggal lahir.</span>
        </button>
      </div>
    );
  }

  if (step === 'status') {
    return (
      <div className="space-y-4">
        {back}
        <h1 className="text-xl font-semibold">Cek status lamaran</h1>
        <Card>
          <form onSubmit={checkStatus} className="space-y-4">
            <Field id="st-phone" label="Nomor WhatsApp" hint="Nomor yang Anda tulis saat melamar." required>
              <Input
                id="st-phone" type="tel" inputMode="tel" placeholder="08…" value={check.phone} required
                onChange={(e) => setCheck({ ...check, phone: e.target.value })}
              />
            </Field>
            <Field id="st-birth" label="Tanggal lahir" required>
              <Input
                id="st-birth" type="date" value={check.birthDate} required
                onChange={(e) => setCheck({ ...check, birthDate: e.target.value })}
              />
            </Field>
            {error && <Alert tone="danger">{error}</Alert>}
            <Button type="submit" loading={busy} block>Lihat status</Button>
          </form>
        </Card>
        {statusView && (
          <Card>
            <div className="space-y-3">
              <p className="text-sm text-ink-muted">{statusView.name} · melamar sebagai {statusView.position}</p>
              <Badge tone={STATUS_TONE[statusView.status]}>{statusView.statusText}</Badge>
              {statusView.status === 'INTERVIEW' && statusView.interviewAt && (
                <div className="rounded-lg border border-line p-3">
                  <p className="font-semibold">Jadwal interview</p>
                  <p>{formatWibDateTime(new Date(statusView.interviewAt))}</p>
                  {statusView.interviewPlace && <p>Tempat: {statusView.interviewPlace}</p>}
                </div>
              )}
              {statusView.applicantNote && <p className="whitespace-pre-line">{statusView.applicantNote}</p>}
              {statusView.testToken && (
                <Alert tone="warn" title="Tes matematika Anda belum selesai">
                  <div className="space-y-2">
                    <p>Lanjutkan dari bagian yang terputus. Jawaban yang sudah tersimpan tetap dihitung.</p>
                    <Button type="button" onClick={() => { setSentName(statusView.name); openTest(statusView.testToken!); }}>Lanjutkan tes</Button>
                  </div>
                </Alert>
              )}
            </div>
          </Card>
        )}
      </div>
    );
  }

  if (step === 'test') {
    return <MathTestScreen token={testToken} onDone={() => { setPendingToken(null); go('sent'); }} />;
  }

  if (step === 'sent') {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold">Lamaran dan tes terkirim</h1>
        <Card>
          <div className="space-y-2">
            <p>Terima kasih{sentName ? `, ${sentName}` : ''}. Lamaran dan tes Anda sudah kami terima.</p>
            {notice && <Alert tone="warn">{notice}</Alert>}
            <p>
              Cek status lamaran kapan saja lewat link/QR yang sama: pilih <span className="font-semibold">Cek status lamaran</span>, lalu masukkan
              nomor WhatsApp dan tanggal lahir Anda.
            </p>
            <p className="text-sm text-ink-muted">Bila dipanggil interview, jadwalnya muncul di sana dan kami juga bisa menghubungi lewat WhatsApp.</p>
          </div>
        </Card>
        <Button type="button" variant="secondary" onClick={() => go('choose')}>Kembali ke awal</Button>
      </div>
    );
  }

  if (!open) {
    return (
      <div className="space-y-4">
        {back}
        <Alert tone="warn" title="Lowongan sedang tutup">
          Saat ini kami belum menerima lamaran baru. Bila sudah melamar, pilih Cek status lamaran.
        </Alert>
      </div>
    );
  }

  if (step === 'info') {
    return (
      <div className="space-y-4">
        {back}
        <h1 className="text-xl font-semibold">Penjelasan lowongan</h1>
        <Card><PostingDetails posting={posting} /></Card>
        <Button type="button" block onClick={() => go('form')}>Saya mengerti, lanjut isi formulir</Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Button type="button" variant="ghost" size="sm" onClick={() => go('info')}>← Kembali ke penjelasan</Button>
      <div>
        <h1 className="text-xl font-semibold">Formulir lamaran</h1>
        <p className="text-sm text-ink-muted">Semua isian bertanda * wajib. Sesudah kirim, langsung ada tes singkat matematika dasar 3 menit.</p>
      </div>
      <Card>
        <form onSubmit={submit} className="space-y-6">
          <section className="space-y-4">
            <h2 className="font-semibold">Posisi</h2>
            <Field id="ap-position" label="Posisi yang dilamar" required>
              <Select id="ap-position" value={form.position} onChange={(e) => set('position')(e.target.value)} required>
                <option value="">— pilih posisi —</option>
                {posting.positions.map((p) => <option key={p} value={p}>{p}</option>)}
              </Select>
            </Field>
          </section>

          <section className="space-y-4">
            <h2 className="font-semibold">Data diri</h2>
            <Field id="ap-name" label="Nama lengkap" hint="Sesuai KTP." required>
              <Input id="ap-name" value={form.name} onChange={(e) => set('name')(e.target.value)} autoComplete="name" minLength={2} required />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="ap-birthPlace" label="Tempat lahir" required>
                <Input id="ap-birthPlace" value={form.birthPlace} onChange={(e) => set('birthPlace')(e.target.value)} required />
              </Field>
              <Field id="ap-birthDate" label="Tanggal lahir" hint="Dipakai untuk cek status lamaran." required>
                <Input id="ap-birthDate" type="date" value={form.birthDate} onChange={(e) => set('birthDate')(e.target.value)} required />
              </Field>
              <Field id="ap-gender" label="Jenis kelamin" required>
                <Select id="ap-gender" value={form.gender} onChange={(e) => set('gender')(e.target.value)} required>
                  <option value="">— pilih —</option>
                  {GENDERS.map((g) => <option key={g} value={g}>{GENDER_LABELS[g]}</option>)}
                </Select>
              </Field>
              <Field id="ap-religion" label="Agama" required>
                <Select id="ap-religion" value={form.religion} onChange={(e) => set('religion')(e.target.value)} required>
                  <option value="">— pilih —</option>
                  {RELIGIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                </Select>
              </Field>
              <Field id="ap-marital" label="Status pernikahan" required>
                <Select id="ap-marital" value={form.maritalStatus} onChange={(e) => set('maritalStatus')(e.target.value)} required>
                  <option value="">— pilih —</option>
                  {MARITAL_STATUSES.map((o) => <option key={o} value={o}>{o}</option>)}
                </Select>
              </Field>
              <Field id="ap-education" label="Pendidikan terakhir" required>
                <Select id="ap-education" value={form.education} onChange={(e) => set('education')(e.target.value)} required>
                  <option value="">— pilih —</option>
                  {EDUCATIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                </Select>
              </Field>
              <Field id="ap-phone" label="Nomor WhatsApp" hint="Untuk undangan interview dan cek status lamaran." required>
                <Input
                  id="ap-phone" type="tel" inputMode="tel" placeholder="08…" value={form.phone}
                  onChange={(e) => set('phone')(e.target.value)} required
                />
              </Field>
            </div>
            <Field id="ap-address" label="Alamat" required>
              <Textarea id="ap-address" value={form.address} onChange={(e) => set('address')(e.target.value)} required />
            </Field>
          </section>

          <section className="space-y-4">
            <h2 className="font-semibold">Pengalaman kerja</h2>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={noExperience} onChange={(e) => setNoExperience(e.target.checked)} className="size-5" />
              <span>Saya belum pernah bekerja</span>
            </label>
            {!noExperience && (
              <div className="space-y-4">
                {experiences.map((row, i) => (
                  <div key={i} className="space-y-3 rounded-lg border border-line p-3">
                    <div className="flex items-center justify-between">
                      <p className="font-medium">Pengalaman {i + 1}</p>
                      {experiences.length > 1 && (
                        <Button type="button" variant="ghost" size="sm" onClick={() => setExperiences(experiences.filter((_, j) => j !== i))}>
                          Hapus
                        </Button>
                      )}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field id={`ex-company-${i}`} label="Nama tempat kerja" required>
                        <Input id={`ex-company-${i}`} value={row.company} onChange={(e) => setExperience(i, 'company', e.target.value)} required />
                      </Field>
                      <Field id={`ex-role-${i}`} label="Posisi/jabatan" required>
                        <Input id={`ex-role-${i}`} value={row.role} onChange={(e) => setExperience(i, 'role', e.target.value)} required />
                      </Field>
                      <Field id={`ex-years-${i}`} label="Lama bekerja (tahun)" hint="Isi 0 bila kurang dari 1 tahun." required>
                        <Input
                          id={`ex-years-${i}`} type="number" inputMode="numeric" min={0} max={50} value={row.years}
                          onChange={(e) => setExperience(i, 'years', e.target.value)} required
                        />
                      </Field>
                      <Field id={`ex-months-${i}`} label="Ditambah (bulan)" hint="0–11.">
                        <Input
                          id={`ex-months-${i}`} type="number" inputMode="numeric" min={0} max={11} value={row.months}
                          onChange={(e) => setExperience(i, 'months', e.target.value)}
                        />
                      </Field>
                    </div>
                    <Field id={`ex-reason-${i}`} label="Alasan keluar" required>
                      <Textarea
                        id={`ex-reason-${i}`} value={row.leaveReason} onChange={(e) => setExperience(i, 'leaveReason', e.target.value)}
                        className="min-h-16" required
                      />
                    </Field>
                  </div>
                ))}
                {experiences.length < MAX_EXPERIENCES && (
                  <Button type="button" variant="secondary" size="sm" onClick={() => setExperiences([...experiences, emptyExperience()])}>
                    + Tambah pengalaman
                  </Button>
                )}
              </div>
            )}
          </section>

          <section className="space-y-4">
            <h2 className="font-semibold">Foto diri</h2>
            <Field id="ap-photo" label="Foto diri" hint="Wajah terlihat jelas. Boleh dari kamera atau galeri. JPG, PNG, atau WebP, paling besar 10 MB." required>
              <input
                id="ap-photo" type="file" accept="image/jpeg,image/png,image/webp" required
                onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} className="block w-full text-sm"
              />
            </Field>
          </section>

          {error && <Alert tone="danger">{error}</Alert>}
          <Button type="submit" loading={busy} block>Kirim lamaran</Button>
        </form>
      </Card>
    </div>
  );
}
