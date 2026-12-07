'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, buttonClass } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Alert, Badge, Card } from '@/components/ui/surface';
import { postJson } from '@/lib/post-json';
import {
  GENDER_PREFERENCES, GENDER_PREFERENCE_LABELS, MAX_POSITIONS, MAX_TRAINING_MONTHS, cleanPosting, type GenderPreference, type Posting,
} from '../rules/applications';
import { PostingDetails } from './apply-screen';

/** Kotak rupiah dengan pemisah ribuan ("800.000"); yang disimpan tetap angka tanpa titik. */
function RupiahInput({ id, value, onChange, required }: { id: string; value: string; onChange: (digits: string) => void; required?: boolean }) {
  const shown = value === '' ? '' : Number(value).toLocaleString('id-ID');
  return (
    <div className="flex items-center gap-2">
      <span className="text-ink-muted">Rp</span>
      <Input
        id={id} type="text" inputMode="numeric" autoComplete="off" value={shown} required={required} placeholder="0"
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 10))}
      />
    </div>
  );
}

/**
 * Pengaturan Lowongan (Owner/GM, permintaan owner 2026-12-07): semua isi halaman penjelasan diatur di sini,
 * termasuk rentang tanggal lowongan, plus QR/link lamaran untuk dicetak atau dibagikan.
 */
export function PostingScreen({ posting, open, applyUrl, qrSvg }: { posting: Posting; open: boolean; applyUrl: string; qrSvg: string }) {
  const router = useRouter();
  const [opensOn, setOpensOn] = useState(posting.opensOn ?? '');
  const [closesOn, setClosesOn] = useState(posting.closesOn ?? '');
  const [positions, setPositions] = useState<string[]>(posting.positions.length ? posting.positions : ['']);
  const [operatingHours, setOperatingHours] = useState(posting.operatingHours);
  // Belum pernah diatur → bawaan training 3 bulan (owner 2026-12-07), tinggal mengisi gajinya.
  const fresh = posting.trainingMonths === 0 && !posting.opensOn;
  const [months, setMonths] = useState(String(fresh ? 3 : posting.trainingMonths));
  const [wages, setWages] = useState<string[]>(fresh ? ['', '', ''] : posting.trainingWages.map(String));
  const [bonus, setBonus] = useState(posting.trainingBonus ? String(posting.trainingBonus) : '');
  const [notes, setNotes] = useState(posting.notes);
  const [genderPreference, setGenderPreference] = useState<GenderPreference>(posting.genderPreference ?? 'ALL');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  function changeMonths(value: string) {
    setMonths(value);
    const n = Number(value);
    if (Number.isInteger(n) && n >= 0 && n <= MAX_TRAINING_MONTHS) {
      // Bulan baru diisi sama dengan bulan terakhir supaya tidak perlu mengetik ulang.
      setWages(Array.from({ length: n }, (_, i) => wages[i] ?? wages[wages.length - 1] ?? ''));
    }
  }

  const payload = {
    opensOn, closesOn, positions: positions.filter((p) => p.trim()), operatingHours,
    trainingMonths: Number(months), trainingWages: wages, trainingBonus: Number(months) > 0 && bonus !== '' ? bonus : 0, notes, genderPreference,
  };
  const preview = cleanPosting(payload);

  async function save(event: React.SyntheticEvent) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    setBusy(true);
    const result = await postJson('/api/recruitment', { kind: 'posting', ...payload });
    setBusy(false);
    if (!result.ok) return setError(result.error ?? 'Gagal disimpan.');
    setSaved(true);
    router.refresh();
  }

  async function copyLink() {
    await navigator.clipboard?.writeText(applyUrl).catch(() => undefined);
    setCopied(true);
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-start gap-4">
          <div className="w-40 shrink-0 bg-white p-1" dangerouslySetInnerHTML={{ __html: qrSvg }} />
          <div className="min-w-0 space-y-2">
            <div className="flex items-center gap-2">
              <p className="font-semibold">Link & QR lamaran</p>
              <Badge tone={open ? 'ok' : 'warn'}>{open ? 'Dibuka hari ini' : 'Tutup'}</Badge>
            </div>
            <p className="break-all text-sm">{applyUrl}</p>
            <p className="text-sm text-ink-muted">
              QR ini tidak berubah. Di luar rentang tanggal, pelamar baru melihat &quot;Lowongan sedang tutup&quot;; cek status tetap bisa.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="secondary" onClick={copyLink}>{copied ? 'Link tersalin' : 'Salin link'}</Button>
              <a href="/recruitment/posting/print" target="_blank" className={buttonClass({ variant: 'secondary', size: 'sm' })}>Cetak QR</a>
            </div>
          </div>
        </div>
      </Card>

      <Card>
        <form onSubmit={save} className="space-y-6">
          <section className="space-y-3">
            <h2 className="font-semibold">Rentang lowongan</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="ps-opens" label="Tanggal mulai" hint="Kosongkan keduanya untuk menutup lowongan.">
                <Input id="ps-opens" type="date" value={opensOn} onChange={(e) => setOpensOn(e.target.value)} />
              </Field>
              <Field id="ps-closes" label="Tanggal akhir" hint="Masih dibuka sampai akhir hari ini.">
                <Input id="ps-closes" type="date" value={closesOn} onChange={(e) => setClosesOn(e.target.value)} />
              </Field>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="font-semibold">Posisi yang dibutuhkan</h2>
            {positions.map((p, i) => (
              <div key={i} className="flex gap-2">
                <Input
                  id={`ps-position-${i}`} aria-label={`Posisi ${i + 1}`} value={p} placeholder="mis. Kasir"
                  onChange={(e) => setPositions(positions.map((v, j) => (j === i ? e.target.value : v)))}
                />
                <Button type="button" variant="ghost" size="sm" onClick={() => setPositions(positions.filter((_, j) => j !== i))}>Hapus</Button>
              </div>
            ))}
            {positions.length < MAX_POSITIONS && (
              <Button type="button" variant="secondary" size="sm" onClick={() => setPositions([...positions, ''])}>+ Tambah posisi</Button>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="font-semibold">Jenis kelamin</h2>
            <Field
              id="ps-gender" label="Lowongan dibuka untuk"
              hint="Bila hanya satu, pelamar lain tetap boleh melamar; di akhir mereka diberi tahu lamarannya diterima tetapi kemungkinan ditolak."
            >
              <Select id="ps-gender" value={genderPreference} onChange={(e) => setGenderPreference(e.target.value as GenderPreference)}>
                {GENDER_PREFERENCES.map((g) => <option key={g} value={g}>{GENDER_PREFERENCE_LABELS[g]}</option>)}
              </Select>
            </Field>
          </section>

          <section className="space-y-3">
            <h2 className="font-semibold">Jam operasional toko</h2>
            <Field id="ps-hours" label="Jam operasional" hint="Ditulis apa adanya, mis. 08.00 – 21.00 setiap hari.">
              <Input id="ps-hours" value={operatingHours} onChange={(e) => setOperatingHours(e.target.value)} />
            </Field>
          </section>

          <section className="space-y-3">
            <h2 className="font-semibold">Training & gaji</h2>
            <Field id="ps-months" label="Lama training" hint="Jumlah baris gaji di bawah mengikuti pilihan ini. Sama untuk semua posisi.">
              <Select id="ps-months" value={months} onChange={(e) => changeMonths(e.target.value)}>
                {Array.from({ length: MAX_TRAINING_MONTHS + 1 }, (_, n) => (
                  <option key={n} value={n}>{n === 0 ? 'Tanpa training' : `${n} bulan`}</option>
                ))}
              </Select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-3">
              {wages.map((w, i) => (
                <Field key={i} id={`ps-wage-${i}`} label={`Gaji bulan ke-${i + 1}`} required>
                  <RupiahInput
                    id={`ps-wage-${i}`} value={w} required
                    onChange={(digits) => setWages(wages.map((v, j) => (j === i ? digits : v)))}
                  />
                </Field>
              ))}
            </div>
            {Number(months) > 0 && (
              <Field id="ps-bonus" label="Bonus berhasil menjalani training" hint="Kosongkan bila tidak ada bonus.">
                <RupiahInput id="ps-bonus" value={bonus} onChange={setBonus} />
              </Field>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="font-semibold">Keterangan lain</h2>
            <Field id="ps-notes" label="Keterangan tambahan" hint="Tampil di halaman penjelasan, mis. syarat usia atau mess.">
              <Textarea id="ps-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
          </section>

          <Alert tone="info">Angka di sini hanya tampil untuk pelamar. Gaji yang dibayar tetap diatur di menu Gaji.</Alert>
          {error && <Alert tone="danger">{error}</Alert>}
          {saved && <Alert tone="ok">Tersimpan. Pelamar baru langsung melihat penjelasan terbaru.</Alert>}
          <Button type="submit" loading={busy}>Simpan pengaturan</Button>
        </form>
      </Card>

      <Card>
        <div className="space-y-3">
          <p className="font-semibold">Pratinjau yang dilihat pelamar</p>
          {preview.ok ? <PostingDetails posting={preview.value} /> : <p className="text-sm text-ink-muted">{preview.error}</p>}
        </div>
      </Card>
    </div>
  );
}
