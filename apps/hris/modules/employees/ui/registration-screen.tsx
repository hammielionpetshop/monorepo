'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { Alert, Badge, Card } from '@/components/ui/surface';
import { postJson } from '@/lib/post-json';
import { APPLICANT_FIELDS, LOGIN_EMAIL_DOMAIN, type ApplicantSnapshot } from '../rules/onboarding';
import { EmailNoticeDialog } from './email-notice-dialog';
import { OnboardingFields, emptyOnboarding, payloadOf, type BranchOption, type OnboardingValues } from './onboarding-screen';

/** Formulir awal dari lamaran (pelamar Diterima): isian lamaran terisi, sisanya kosong. */
function fromApplicant(snapshot: ApplicantSnapshot): OnboardingValues {
  const form = emptyOnboarding();
  for (const field of APPLICANT_FIELDS) form[field] = snapshot[field] ?? '';
  return form;
}

/**
 * Halaman pendaftaran lewat link (tanpa masuk), untuk karyawan tanpa akun kasir (keputusan owner 2026-12-02).
 * Formulir sama dengan karyawan berakun kasir + password pilihan sendiri. Akun baru dibuat setelah Owner/GM menyetujui.
 * `hire` = pelamar Diterima lewat link pribadinya (owner 2026-12-07): data lamaran sudah terisi dan boleh dibetulkan,
 * foto lamaran dipakai bila tidak diganti.
 */
export function RegistrationScreen({ code, hire, branches, loginUrl }: {
  code?: string; hire?: { token: string; snapshot: ApplicantSnapshot }; branches: BranchOption[]; loginUrl: string;
}) {
  const [form, setForm] = useState<OnboardingValues>(() => (hire ? fromApplicant(hire.snapshot) : emptyOnboarding()));
  const [photo, setPhoto] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  async function submit(event: React.SyntheticEvent) {
    event.preventDefault();
    setError(null);
    if (password.length < 8) return setError('Password minimal 8 karakter.');
    if (password !== repeat) return setError('Ulangi password belum sama.');
    if (!photo && !hire) return setError('Foto karyawan (wajah) wajib dilampirkan.');
    setBusy(true);
    const body = new FormData();
    if (hire) body.append('hire', hire.token);
    else body.append('code', code ?? '');
    body.append('data', JSON.stringify(payloadOf(form)));
    body.append('password', password);
    if (photo) body.append('photo', photo);
    const result = await postJson('/api/registration', body);
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Pendaftaran gagal dikirim.');
    setSent(String(result.data?.proposedLoginEmail ?? ''));
  }

  if (sent) {
    return (
      <main className="mx-auto max-w-xl space-y-4 p-4">
        <h1 className="text-xl font-semibold">Pendaftaran terkirim</h1>
        <Card>
          <div className="space-y-3">
            <Badge tone="info">Menunggu persetujuan</Badge>
            <p>Owner/GM akan memeriksa data Anda. Setelah disetujui, akun Anda aktif.</p>
            <p>
              Email login Anda: <span className="font-semibold">{sent}</span>
              <br />
              Password: yang baru saja Anda buat.
            </p>
            <p className="text-sm text-ink-muted">
              Simpan atau screenshot email ini. Setelah disetujui, masuk di <span className="font-semibold">{loginUrl}</span> dengan email
              dan password tersebut. Sebelum disetujui, login belum bisa dipakai.
            </p>
          </div>
        </Card>
        <EmailNoticeDialog email={sent} stage="proposed" />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl space-y-4 p-4">
      {hire ? (
        <>
          <div>
            <h1 className="text-xl font-semibold">Selamat bergabung, {hire.snapshot.name}</h1>
            <p className="text-sm text-ink-muted">Lengkapi data karyawan Anda sebagai {hire.snapshot.position}. Semua isian wajib.</p>
          </div>
          <Alert tone="info" title="Data dari lamaran sudah terisi">
            Periksa lagi. Bila ada yang berubah (misalnya alamat atau nomor HP), betulkan saja. Foto lamaran dipakai sebagai foto
            karyawan; pilih foto baru hanya bila ingin mengganti.
          </Alert>
        </>
      ) : (
        <>
          <div>
            <h1 className="text-xl font-semibold">Pendaftaran karyawan Hammielion</h1>
            <p className="text-sm text-ink-muted">Untuk karyawan yang belum punya akun kasir (POS). Semua isian wajib.</p>
          </div>
          <Alert tone="warn" title="Sudah punya akun kasir?">
            Jangan daftar di sini. <Link href="/login" className="font-semibold underline">Masuk ke HRIS</Link> dengan username dan password
            kasir Anda, formulirnya muncul di sana.
          </Alert>
        </>
      )}
      <Alert tone="info">
        Email login dibuat otomatis dari dua kata pertama nama lengkap (contoh: Budi Santoso → budisantoso@{LOGIN_EMAIL_DOMAIN}).
        Email ini hanya untuk masuk ke sistem, bukan kotak email. Akun aktif setelah disetujui Owner/GM.
      </Alert>
      <Card>
        <form onSubmit={submit} className="space-y-6">
          <OnboardingFields
            form={form} setForm={setForm} branches={branches} photoRequired={!hire} onPhoto={setPhoto}
            photoHint={hire ? 'Kosongkan untuk memakai foto lamaran.' : undefined}
            joinedOnHint={hire ? 'Hari pertama Anda bekerja (training). Isi hari ini bila hari ini hari pertama Anda.' : undefined}
          />
          <section className="space-y-4">
            <h2 className="font-semibold">Password untuk masuk</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="reg-password" label="Password" hint="Minimal 8 karakter. Jangan beri tahu orang lain.">
                <Input
                  id="reg-password" type="password" autoComplete="new-password" minLength={8} value={password}
                  onChange={(e) => setPassword(e.target.value)} required
                />
              </Field>
              <Field id="reg-repeat" label="Ulangi password">
                <Input
                  id="reg-repeat" type="password" autoComplete="new-password" minLength={8} value={repeat}
                  onChange={(e) => setRepeat(e.target.value)} required
                />
              </Field>
            </div>
          </section>
          {error && <Alert tone="danger">{error}</Alert>}
          <div className="flex justify-end">
            <Button type="submit" loading={busy}>Kirim pendaftaran</Button>
          </div>
        </form>
      </Card>
    </main>
  );
}
