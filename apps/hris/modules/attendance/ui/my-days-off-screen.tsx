'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Select, Textarea } from '@/components/ui/field';
import { PeriodCalendar, type CalendarCell } from '@/components/ui/period-calendar';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert, Badge, Card } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';
import { cn } from '@/lib/cn';
import { closeDates, monopolyOf, tooManyInRow, weekendCounts, weekendDayOf } from '../rules/days-off';

type Day = {
  date: string; weekend: boolean; mine: { origin: string; replacement: boolean; approved: boolean; waiting: boolean } | null; block: string | null; friends: string[]; closed: boolean;
  sudden: boolean;
};

type Props = {
  today: string; periodStart: string; periodEnd: string; periods: string[]; phase: 'BEFORE' | 'OPEN' | 'LATE' | 'OVER';
  window: { opens: string; closes: string }; quota: number; picked: number; editable: boolean; late: boolean; earliest: string;
  weekendMax: number; minGap: number; history: string[]; myDates: string[]; lockedDates: string[]; approvedDates: string[]; neighbours: string[]; marked: boolean;
  monopoly: Record<string, string[]>; days: Day[]; suddenFine: number; closeFine: number; checkedInToday: boolean;
  requests: { id: number; workDate: string; label: string; status: string; statusLabel: string; by: string; reason: string }[];
  replacements: {
    id: number; workDate: string; chooseBy: string; status: string; statusLabel: string; chosenDate: string | null; movable: boolean;
    options: { date: string; label: string; block: string | null }[];
  }[];
};

const rp = (amount: number) => `Rp${amount.toLocaleString('id-ID')}`;

function shortDate(date: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** KEH-L26 Pilih Libur: pilih tanggal → periksa akibat tiap tanggal → simpan. Aturan diperiksa server; layar hanya membantu. */
export function MyDaysOffScreen(props: Props) {
  const router = useRouter();
  const toast = useToast();
  const [selected, setSelected] = useState<string[]>(props.myDates);
  // Sesudah Simpan halaman dimuat ulang: pilihan ikut data server tanpa memasang ulang layar,
  // supaya jendela "Sebagian tanggal ditolak" tetap terbuka (sebelumnya langsung hilang).
  const savedKey = props.myDates.join();
  const [syncedKey, setSyncedKey] = useState(savedKey);
  if (syncedKey !== savedKey) {
    setSyncedKey(savedKey);
    setSelected(props.myDates);
  }
  const [step, setStep] = useState<1 | 2>(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ rejected: { date: string; reason: string }[] } | null>(null);
  const [replacementChoice, setReplacementChoice] = useState<Record<number, string>>({});
  const [reason, setReason] = useState('');
  const replacementDates = props.days.filter((day) => day.mine?.replacement).map((day) => day.date);

  async function send(body: Record<string, unknown>) {
    setBusy(true);
    const response = await postJson('/api/attendance/days-off', body);
    setBusy(false);
    if (!response.ok) {
      setError(response.error ?? 'Gagal menyimpan.');
      return null;
    }
    return response.data ?? {};
  }

  /** Tanda tanggal dari server ditambah aturan berturut-turut & akhir pekan terhadap pilihan yang sedang dicentang. */
  function liveBlock(day: Day, current: string[]): string | null {
    if (day.block) return day.block;
    if (current.includes(day.date)) return null;
    if (tooManyInRow(day.date, [...current, ...props.neighbours, ...replacementDates])) return 'Paling banyak 2 hari berturut-turut';
    const weekendDay = weekendDayOf(day.date);
    if (weekendDay && weekendCounts(current)[weekendDay] >= props.weekendMax) return weekendDay === 'SAT' ? 'Jatah Sabtu terpakai' : 'Jatah Minggu terpakai';
    return null;
  }

  // Sesudah jendela tutup, libur yang sudah di-ACC (belum tiba) boleh dilepas untuk diganti libur dadakan (owner 8 Des 2026).
  const locked = props.lockedDates.filter((date) => !(props.late && props.approvedDates.includes(date) && date > props.today));

  function toggle(date: string) {
    if (locked.includes(date)) return;
    const day = props.days.find((item) => item.date === date);
    setSelected((current) => current.includes(date) ? current.filter((item) => item !== date)
      : current.length >= props.quota || !day || liveBlock(day, current) ? current : [...current, date].sort());
  }

  async function save() {
    const data = await send({ action: 'save', periodStart: props.periodStart, dates: selected, sudden: suddenNew.length > 0, reason });
    if (!data) return;
    const rejected = (data.rejected as { date: string; reason: string }[]) ?? [];
    setResult({ rejected });
    toast(rejected.length ? 'Sebagian tanggal tersimpan.' : suddenNew.length ? 'Tersimpan. Libur dadakan BELUM berlaku sampai di-ACC kepala cabang.' : 'Libur Anda tersimpan.', rejected.length ? 'info' : 'ok');
    setStep(1);
    setReason('');
    router.refresh();
  }

  // Peringatan monopoli (owner 8 Des 2026): hanya tanggal BARU yang dipilih sekarang; tidak menolak, orangnya boleh tetap simpan.
  const monopolyHits = selected.filter((date) => !props.myDates.includes(date))
    .flatMap((date) => monopolyOf(date, [...props.history, ...selected]));
  const changed = selected.join() !== props.myDates.join();
  const suddenNew = selected.filter((date) => !props.myDates.includes(date) && props.days.find((day) => day.date === date)?.sudden);
  const approvedReleased = props.approvedDates.filter((date) => !selected.includes(date));
  const added = selected.filter((date) => !props.myDates.includes(date));
  // Libur berdekatan (owner 15 Des 2026): boleh, satu denda per kejadian; hitungan yang sama dengan server.
  const closeNew = closeDates(added, [...selected.filter((date) => props.myDates.includes(date)), ...props.neighbours], props.minGap);
  const fineOf = (date: string) => (suddenNew.includes(date) ? props.suddenFine : 0) + (closeNew.some((hit) => hit.date === date) ? props.closeFine : 0);
  const totalFine = added.reduce((sum, date) => sum + fineOf(date), 0);

  const cells: CalendarCell[] = props.days.map((day) => {
    const chosen = selected.includes(day.date);
    const replacement = day.mine?.replacement;
    const block = liveBlock(day, selected);
    const pickable = props.editable && !replacement && (chosen || (!block && selected.length < props.quota)) && !locked.includes(day.date);
    return {
      date: day.date,
      label: replacement ? 'Pengganti' : chosen ? (props.approvedDates.includes(day.date) ? 'Libur · ACC' : day.sudden || day.mine?.waiting ? 'Tunggu ACC' : 'Libur')
        : day.closed ? 'Hari tutup' : block ?? (day.sudden ? 'Perlu ACC' : null),
      tone: chosen || replacement ? 'selected' : block ? 'muted' : day.sudden ? 'warn' : undefined,
      names: day.friends,
      disabled: !pickable,
    };
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {props.periods.map((start) => (
          <Link
            key={start}
            href={`/days-off?period=${start}`}
            className={cn('rounded-full border px-3 py-1 text-sm', start === props.periodStart ? 'border-brand-600 text-brand-700' : 'border-line text-ink-muted')}
          >
            Periode {shortDate(start)}
          </Link>
        ))}
      </div>

      {props.requests.map((request) => (
        <Card key={request.id} className="space-y-2 border-l-4 border-l-brand-600">
          <p className="font-medium">Anda diminta masuk {request.label} oleh {request.by}</p>
          <p className="text-sm text-ink-muted">{request.reason}</p>
          {request.status === 'REQUESTED' ? (
            <Button loading={busy} onClick={async () => {
              if (await send({ action: 'work_ready', id: request.id })) { toast('Tercatat siap masuk. Tombol Masuk aktif pada tanggal itu.', 'ok'); router.refresh(); }
            }}>Siap masuk</Button>
          ) : <Badge tone="ok">{request.statusLabel}</Badge>}
          <p className="text-xs text-ink-muted">Tidak bisa? Hubungi peminta; ia yang membatalkan permintaan.</p>
        </Card>
      ))}

      {props.replacements.filter((row) => row.movable || row.status === 'CHOSEN').map((row) => (
        <Card key={row.id} className="space-y-2">
          <p className="font-medium">Libur pengganti untuk masuk {shortDate(row.workDate)}</p>
          <p className="text-sm text-ink-muted">
            {row.chosenDate ? `Dipilih ${shortDate(row.chosenDate)}.` : `Paling lambat ${shortDate(row.chooseBy)}; lewat itu hangus.`} Boleh jatuh di periode berikutnya.
          </p>
          {row.movable && (
            <div className="flex flex-wrap items-end gap-2" data-required-scope>
              <Field id={`rep-${row.id}`} label={row.chosenDate ? 'Geser ke tanggal' : 'Pilih tanggal'} required>
                <Select id={`rep-${row.id}`} value={replacementChoice[row.id] ?? ''} onChange={(e) => setReplacementChoice({ ...replacementChoice, [row.id]: e.target.value })} required>
                  <option value="">Pilih</option>
                  {row.options.map((option) => (
                    <option key={option.date} value={option.date} disabled={Boolean(option.block)}>{option.label}{option.block ? ` · ${option.block}` : ''}</option>
                  ))}
                </Select>
              </Field>
              <Button loading={busy} data-check-required onClick={async () => {
                if (await send({ action: 'replacement', id: row.id, date: replacementChoice[row.id] })) { toast('Libur pengganti tersimpan.', 'ok'); router.refresh(); }
              }}>Simpan</Button>
            </div>
          )}
        </Card>
      ))}

      <Card className="space-y-1">
        <p className="font-semibold">Libur periode {shortDate(props.periodStart)} – {shortDate(props.periodEnd)}</p>
        <p className="text-sm">Terisi {props.picked} dari {props.quota}{props.quota < 4 ? ` (jatah Anda periode ini ${props.quota} hari)` : ''}</p>
        <p className="text-sm text-ink-muted">
          {props.phase === 'BEFORE' && `Jendela memilih dibuka ${shortDate(props.window.opens)}.`}
          {props.phase === 'OPEN' && `Ditutup ${shortDate(props.window.closes)} pukul 23.59. Libur yang belum di-ACC kantor bebas digeser.`}
          {props.phase === 'LATE' && `Jendela sudah ditutup. Libur yang belum di-ACC kantor masih bisa digeser; tanggal baru paling cepat ${shortDate(props.earliest)}.`}
          {props.phase === 'LATE' && (
            <span className="mt-1 flex flex-wrap items-center gap-2">
              Tanggal kuning &quot;Perlu ACC&quot; = libur dadakan{props.suddenFine > 0 ? `, denda ${rp(props.suddenFine)}` : ''}.
              {props.checkedInToday ? ' Hari ini tidak bisa karena Anda sudah absen masuk.' : ''}
            </span>
          )}
          {props.phase === 'OVER' && 'Periode ini sudah lewat.'}
        </p>
        {props.myDates.length > 0 && (
          <div className="space-y-1 pt-1 text-sm" data-testid="day-off-approval">
            <p className="flex items-center gap-2 font-medium">Status ACC kantor <NewBadge feature="fitur/libur-acc" /></p>
            <ul className="space-y-0.5">
              {props.myDates.map((date) => (
                <li key={date} className="flex flex-wrap items-center gap-2">
                  <span className="w-28">{shortDate(date)}</span>
                  {props.days.find((day) => day.date === date)?.mine?.waiting
                    ? <Badge tone="danger">Belum libur · tunggu ACC</Badge>
                    : props.approvedDates.includes(date)
                    ? <Badge tone="ok">Sudah ACC · terkunci</Badge>
                    : props.lockedDates.includes(date)
                      ? <Badge tone="info">Menunggu ACC · sudah berjalan</Badge>
                      : <Badge tone="warn">Menunggu ACC · masih bisa digeser</Badge>}
                  {props.monopoly[date] && <span className="text-xs text-warn-fg">⚠️ {props.monopoly[date].join('; ')}</span>}
                </li>
              ))}
            </ul>
            {props.approvedDates.length > 0 && (
              <p className="text-xs text-ink-muted">Libur yang sudah di-ACC hanya bisa digeser lewat Tukar dengan teman, minta kepala cabang, atau diganti libur dadakan.</p>
            )}
          </div>
        )}
        {props.late && props.picked < props.quota && (
          <Alert tone="warn">
            Jatah libur Anda belum lengkap.{props.marked ? ' Tanda tidak memilih libur sudah dicatat.' : ''} Pilih tanggal paling cepat {shortDate(props.earliest)}.
          </Alert>
        )}
      </Card>

      <Card className="text-sm">
        <details open>
          <summary className="cursor-pointer font-semibold">Aturan libur <NewBadge feature="fitur/libur-berdekatan" /></summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li><b>Boleh libur 2 hari berturut-turut.</b> {props.closeFine > 0 ? `Dendanya ${rp(props.closeFine)}` : 'Mulai 26 Desember ada dendanya'}, juga bila jaraknya kurang dari {props.minGap} hari dari libur lain. Tidak boleh 3 hari berturut-turut.</li>
            <li><b>Libur hari ini atau besok harus di-ACC dulu.</b> Belum di-ACC berarti Anda tetap masuk kerja.</li>
            <li><b>Sakit? Ajukan Sakit, bukan libur.</b> Tanggal yang pernah diajukan sakit tidak bisa diganti libur. <Link className="text-brand-700 underline" href="/absence/submit?jenis=SICK">Ajukan sakit</Link></li>
          </ol>
        </details>
      </Card>

      {step === 1 && (
        <>
          <p className="text-sm text-ink-muted">
            Ketuk tanggal untuk memilih (sampai {props.quota}); ketuk lagi untuk melepas selama belum di-ACC kantor. Nama di bawah tanggal = teman satu cabang yang libur.
          </p>
          <PeriodCalendar cells={cells} onPick={props.editable ? toggle : undefined} today={props.today} />
          <div className="flex flex-wrap gap-2">
            {props.editable && <Button disabled={!changed} onClick={() => { setError(null); setStep(2); }}>Lanjut periksa</Button>}
            {changed && <Button variant="secondary" onClick={() => setSelected(props.myDates)}>Ulangi dari awal</Button>}
            <Link href="/swaps" className="inline-flex min-h-11 items-center rounded-lg border border-line px-4 text-sm">Tukar dengan teman</Link>
          </div>
        </>
      )}

      {step === 2 && (
        <Card>
          <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void save(); }}>
            <p className="font-semibold">Periksa dulu</p>
            <ul className="space-y-2 text-sm">
              {selected.map((date) => {
                const near = closeNew.find((hit) => hit.date === date);
                const monopoly = monopolyHits.filter((hit) => hit.date === date);
                return (
                  <li key={date} className="rounded-lg border border-line px-3 py-2">
                    <p className="flex justify-between gap-2 font-medium"><span>{shortDate(date)}{added.includes(date) ? ' · baru' : ''}</span>{fineOf(date) > 0 && <span className="text-warn-fg">Denda {rp(fineOf(date))}</span>}</p>
                    {suddenNew.includes(date) && <p className="text-warn-fg">Libur dadakan: <b>belum berlaku sampai di-ACC</b>. Belum di-ACC = tetap masuk kerja.</p>}
                    {near && <p className="text-ink-muted">Dekat dengan libur {shortDate(near.with)}.</p>}
                    {monopoly.map((hit) => <p key={hit.with} className="text-ink-muted">Perhatian: {hit.text}. Kepala cabang melihat tanda ini.</p>)}
                  </li>
                );
              })}
              {!selected.length && <li>Tidak ada tanggal (semua dilepas).</li>}
            </ul>
            {totalFine > 0 && <Alert tone="warn">Jumlah denda <b>{rp(totalFine)}</b>, dipotong di slip gaji. Tidak mau kena denda? Tekan Ganti tanggal.</Alert>}
            {approvedReleased.length > 0 && suddenNew.length > 0 && <Alert tone="warn">Libur {approvedReleased.map(shortDate).join(', ')} dilepas dan diganti libur dadakan ini.</Alert>}
            {approvedReleased.length > suddenNew.length && (
              <Alert tone="warn">Libur yang sudah di-ACC hanya bisa dilepas bila diganti libur dadakan. Pilih tanggal kuning atau kembalikan libur itu.</Alert>
            )}
            {suddenNew.length > 0 && (
              <Field id="do-reason" label="Kenapa libur mendadak?" hint="Dibaca kepala cabang sebelum ACC. Kalau sakit, ajukan Sakit, bukan libur." required>
                <Textarea id="do-reason" value={reason} onChange={(event) => setReason(event.target.value)} required />
              </Field>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" onClick={() => setStep(1)}>Ganti tanggal</Button>
              <Button type="submit" loading={busy}>{suddenNew.length ? 'Kirim, minta ACC' : 'Ya, simpan'}</Button>
            </div>
          </form>
        </Card>
      )}

      <Dialog open={result != null && result.rejected.length > 0} onClose={() => setResult(null)} title="Sebagian tanggal ditolak"
        footer={<Button onClick={() => setResult(null)}>OK, paham</Button>}>
        <ul className="list-disc pl-5">
          {result?.rejected.map((row) => <li key={row.date}>{shortDate(row.date)}: {row.reason}</li>)}
        </ul>
        <p className="mt-2">Tanggal lain tetap tersimpan.</p>
      </Dialog>
      <Dialog open={error != null} onClose={() => setError(null)} title="Belum bisa disimpan" footer={<Button onClick={() => setError(null)}>OK, paham</Button>}>
        {error}
      </Dialog>
    </div>
  );
}
