'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogoutButton } from '@/components/logout-button';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Alert, Badge, Card } from '@/components/ui/surface';
import { postJson } from '@/lib/post-json';
import { GENDER_LABELS, GENDERS } from '../rules/fields';
import {
  LOGIN_EMAIL_DOMAIN, ONBOARDING_FIELD_LABELS, ONBOARDING_STATUS_LABELS, formatPersonName, loginEmailLocalPart,
  type OnboardingField, type OnboardingStatus,
} from '../rules/onboarding';
import { EmailNoticeDialog } from './email-notice-dialog';

export const RELIGIONS = ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu'];
export const MARITAL_STATUSES = ['Belum menikah', 'Menikah', 'Cerai hidup', 'Cerai mati'];
export const EDUCATIONS = ['SD', 'SMP', 'SMA/SMK', 'D1', 'D2', 'D3', 'D4/S1', 'S2', 'S3'];

export type OnboardingValues = Record<OnboardingField, string> & { branchId: string };
export type BranchOption = { id: number; name: string };

export const emptyOnboarding = (): OnboardingValues => ({
  name: '', birthPlace: '', birthDate: '', gender: '', religion: '', maritalStatus: '', dependents: '', education: '',
  nationalId: '', phone: '', address: '', emergencyContactName: '', emergencyContactPhone: '', emergencyContactRelation: '',
  bankName: '', bankAccountNumber: '', bankAccountHolder: '', joinedOn: '', branchId: '',
});

function Choice({ id, value, options, onChange, labels }: {
  id: string; value: string; options: readonly string[]; onChange: (v: string) => void; labels?: Record<string, string>;
}) {
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)} required>
      <option value="">— pilih —</option>
      {options.map((o) => <option key={o} value={o}>{labels?.[o] ?? o}</option>)}
    </Select>
  );
}

/**
 * Isian formulir data karyawan (dipakai karyawan dan HR saat memperbaiki). SEMUA wajib; foto rekening TIDAK diminta
 * (keputusan owner). Pratinjau nama rapi + email login dihitung di layar; angka unik ditentukan server.
 */
export function OnboardingFields({ form, setForm, branches, photoRequired, onPhoto, photoHint, joinedOnHint }: {
  form: OnboardingValues;
  setForm: (next: OnboardingValues) => void;
  branches: BranchOption[];
  photoRequired: boolean;
  onPhoto: (file: File | null) => void;
  /** Ganti kalimat "Kosongkan bila foto tidak diganti." (mis. pelamar Diterima: foto lamaran dipakai). */
  photoHint?: string;
  joinedOnHint?: string;
}) {
  const set = (field: keyof OnboardingValues) => (value: string) => setForm({ ...form, [field]: value });
  const text = (field: OnboardingField, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field id={`ob-${field}`} label={ONBOARDING_FIELD_LABELS[field]}>
      <Input id={`ob-${field}`} value={form[field]} onChange={(e) => set(field)(e.target.value)} required {...props} />
    </Field>
  );
  const tidyName = formatPersonName(form.name);
  const local = tidyName ? loginEmailLocalPart(tidyName) : null;

  return (
    <div className="space-y-6">
      <section className="space-y-4">
        <h2 className="font-semibold">Data diri</h2>
        <Field
          id="ob-name"
          label="1. Nama lengkap"
          hint={tidyName ? `Ditulis: ${tidyName}${local ? ` · email login: ${local}@${LOGIN_EMAIL_DOMAIN}` : ''}` : 'Tulis nama asli sesuai KTP.'}
        >
          <Input id="ob-name" value={form.name} onChange={(e) => set('name')(e.target.value)} autoComplete="name" required />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          {text('birthPlace')}
          {text('birthDate', { type: 'date' })}
          <Field id="ob-gender" label={ONBOARDING_FIELD_LABELS.gender}>
            <Choice id="ob-gender" value={form.gender} options={GENDERS} labels={GENDER_LABELS} onChange={set('gender')} />
          </Field>
          <Field id="ob-religion" label={ONBOARDING_FIELD_LABELS.religion}>
            <Choice id="ob-religion" value={form.religion} options={RELIGIONS} onChange={set('religion')} />
          </Field>
          <Field id="ob-maritalStatus" label={ONBOARDING_FIELD_LABELS.maritalStatus}>
            <Choice id="ob-maritalStatus" value={form.maritalStatus} options={MARITAL_STATUSES} onChange={set('maritalStatus')} />
          </Field>
          {text('dependents', { type: 'number', min: 0, max: 50, inputMode: 'numeric' })}
          <Field id="ob-education" label={ONBOARDING_FIELD_LABELS.education}>
            <Choice id="ob-education" value={form.education} options={EDUCATIONS} onChange={set('education')} />
          </Field>
          {text('nationalId', { inputMode: 'numeric', maxLength: 16, placeholder: '16 angka' })}
          {text('phone', { type: 'tel', inputMode: 'tel', placeholder: '08…' })}
        </div>
        <Field id="ob-address" label={ONBOARDING_FIELD_LABELS.address}>
          <Textarea id="ob-address" value={form.address} onChange={(e) => set('address')(e.target.value)} required />
        </Field>
      </section>

      <section className="space-y-4">
        <h2 className="font-semibold">Kontak darurat</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {text('emergencyContactName')}
          {text('emergencyContactPhone', { type: 'tel', inputMode: 'tel' })}
          {text('emergencyContactRelation', { placeholder: 'mis. Ibu, Suami' })}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-semibold">Rekening gaji</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {text('bankName', { placeholder: 'mis. BCA' })}
          {text('bankAccountNumber', { inputMode: 'numeric' })}
          {text('bankAccountHolder')}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-semibold">Penempatan & foto</h2>
        <Field
          id="ob-joinedOn"
          label={ONBOARDING_FIELD_LABELS.joinedOn}
          hint={joinedOnHint ?? 'Tanggal pertama kali Anda bekerja di Hammielion. Kalau lupa tanggal pastinya, isi perkiraan; Owner/GM bisa membetulkan.'}
        >
          <Input id="ob-joinedOn" type="date" value={form.joinedOn} onChange={(e) => set('joinedOn')(e.target.value)} required />
        </Field>
        <Field id="ob-branch" label="Cabang penempatan" hint="Cabang tempat Anda bekerja sekarang. Owner/GM bisa memindahkannya nanti.">
          <Select id="ob-branch" value={form.branchId} onChange={(e) => set('branchId')(e.target.value)} required>
            <option value="">— pilih cabang —</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        </Field>
        <Field
          id="ob-photo"
          label="Foto karyawan (wajah)"
          hint={`${photoRequired ? 'Wajib. ' : `${photoHint ?? 'Kosongkan bila foto tidak diganti.'} `}Boleh dari galeri HP. Wajah terlihat jelas. JPG, PNG, atau WebP, paling besar 10 MB.`}
        >
          <input
            id="ob-photo"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => onPhoto(e.target.files?.[0] ?? null)}
            className="block w-full text-sm"
            required={photoRequired}
          />
        </Field>
      </section>
    </div>
  );
}

export function payloadOf(form: OnboardingValues): Record<string, unknown> {
  return {
    ...form,
    name: form.name.trim(),
    dependents: form.dependents.trim() === '' ? null : Number(form.dependents),
    branchId: Number(form.branchId),
  };
}

/**
 * Layar wajib bagi akun yang belum punya data karyawan HRIS: formulir, lalu status "Menunggu persetujuan".
 * HRIS tertutup sampai disetujui (keputusan owner); kasir tetap jalan.
 */
export function OnboardingScreen({ status, proposedLoginEmail, branches }: {
  status: OnboardingStatus | null;
  proposedLoginEmail: string | null;
  branches: BranchOption[];
}) {
  const router = useRouter();
  const [form, setForm] = useState<OnboardingValues>(emptyOnboarding);
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  async function submit(event: React.SyntheticEvent) {
    event.preventDefault();
    setError(null);
    if (!photo) return setError('Foto karyawan (wajah) wajib dilampirkan.');
    setBusy(true);
    const body = new FormData();
    body.append('data', JSON.stringify(payloadOf(form)));
    body.append('photo', photo);
    const result = await postJson('/api/onboarding', body);
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Formulir gagal dikirim.');
    setSent(String(result.data?.proposedLoginEmail ?? ''));
  }

  const header = (
    <div className="flex items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold">Lengkapi data karyawan</h1>
        <p className="text-sm text-ink-muted">Wajib diisi sebelum memakai HRIS. Semua isian wajib.</p>
      </div>
      <LogoutButton />
    </div>
  );

  if (status || sent) {
    const shownStatus: OnboardingStatus = status ?? 'PENDING';
    const email = proposedLoginEmail ?? sent ?? '';
    return (
      <main className="mx-auto max-w-xl space-y-4 p-4">
        {header}
        <Card>
          <div className="space-y-3">
            <Badge tone={shownStatus === 'NEEDS_FIX' ? 'warn' : 'info'}>{ONBOARDING_STATUS_LABELS[shownStatus]}</Badge>
            <p>
              Formulir Anda sudah terkirim.
              {shownStatus === 'NEEDS_FIX'
                ? ' Ada data yang perlu dibetulkan; HR akan memperbaikinya dan memberi tahu Anda.'
                : ' Owner/GM akan memeriksa data Anda. HRIS terbuka setelah disetujui.'}
            </p>
            <p className="text-sm">
              Usulan email login: <span className="font-semibold">{email}</span>
            </p>
            <p className="text-sm text-ink-muted">Selama menunggu, kasir tetap bisa dipakai dengan username/email dan password seperti biasa.</p>
            <Button variant="ghost" onClick={() => router.refresh()}>Periksa lagi</Button>
          </div>
        </Card>
        {sent && <EmailNoticeDialog email={sent} stage="proposed" onClosed={() => router.refresh()} />}
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl space-y-4 p-4">
      {header}
      <Alert tone="info">
        Email login baru Anda dibuat otomatis dari dua kata pertama nama lengkap (contoh: Budi Santoso → budisantoso@{LOGIN_EMAIL_DOMAIN}).
        Email ini hanya untuk masuk ke sistem, bukan kotak email. Berlaku setelah disetujui Owner/GM.
      </Alert>
      <Card>
        <form onSubmit={submit} className="space-y-6">
          <OnboardingFields form={form} setForm={setForm} branches={branches} photoRequired onPhoto={setPhoto} />
          {error && <Alert tone="danger">{error}</Alert>}
          <div className="flex justify-end">
            <Button type="submit" loading={busy}>Kirim formulir</Button>
          </div>
        </form>
      </Card>
    </main>
  );
}
