import Link from 'next/link';
import { Alert, EmptyState, PageHeader } from '@/components/ui/surface';
import { requirePageAnyAction } from '@/lib/authz';
import { NewBadge } from '@/components/ui/new-badge';
import { NoAccess } from '@/modules/access';
import { AttendanceScreen, EndOfDayPanel, LateReasonCard, MustExplainPanel, attendanceScreen, endOfDayScreen, lateTodayScreen, qrStatus } from '@/modules/attendance';

export const dynamic = 'force-dynamic';

// KEH-L06 s.d. L09 Absen, ditambah Laporan Pulang, jendela serah terima, dan Sudah Pindah Cabang (spec L3d §4).
// QR cetakan membuka alamat ini dengan kode: langkah pindai terlewati. Tanpa kode, cabang dikenali dari GPS (owner 2 Des 2026).
export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ c?: string; laporan?: string }> }) {
  const actor = await requirePageAnyAction(['attendance.self.check']);
  if (!actor) return <NoAccess />;
  const { c, laporan } = await searchParams;
  const data = await attendanceScreen(actor);
  if (!data.tracked) {
    return (
      <>
        <PageHeader title="Absen" />
        <EmptyState title="Jabatan Anda tidak absen di cabang.">Tidak ada yang perlu dilakukan di sini.</EmptyState>
      </>
    );
  }
  // Kunci absen 7 hari tidak masuk (owner 12 Des 2026): tombol absen tidak tampil sampai dibuka Pemilik/GM.
  if (data.lockNote) {
    return (
      <>
        <PageHeader title="Absen" />
        <Alert tone="danger"><span className="inline-flex items-center gap-2">Absen dikunci <NewBadge feature="fitur/kunci-absen" /></span><br />{data.lockNote}</Alert>
      </>
    );
  }
  // Hari tidak masuk yang belum dijawab menahan absen Masuk (permintaan 1 Jan 2027).
  if (data.mustExplain.length && laporan !== '1') {
    return (
      <>
        <PageHeader title="Absen" />
        <MustExplainPanel days={data.mustExplain} />
      </>
    );
  }
  const status = c ? await qrStatus(c) : null;
  const extra = await endOfDayScreen(actor);
  const lateToday = await lateTodayScreen(actor);
  // Jendela serah terima muncul sesudah absen Masuk berhasil (KEH-92).
  const showHandovers = data.state.status === 'IN' || data.state.status === 'ON_BREAK';
  return (
    <>
      <PageHeader title="Absen" />
      {status === 'DEAD' && <Alert tone="danger">QR ini sudah tidak berlaku, minta yang baru ke kepala cabang.</Alert>}
      {status === 'UNKNOWN' && <Alert tone="warn">QR tidak dikenal. Pindai QR yang ditempel di cabang.</Alert>}
      {data.requestedToWork && data.state.status === 'NOT_IN' && (
        <Alert tone="info">Hari ini jadwal libur Anda, tetapi Anda diminta masuk. Tombol Masuk aktif; sesudah masuk, pilih libur pengganti di Pilih Libur.</Alert>
      )}
      {data.missedOutDate && (
        <Alert tone="danger">
          Kemarin ({data.missedOutDate}) Anda belum absen pulang. Anda berpotensi terkena teguran. Jelaskan di{' '}
          <Link className="underline" href="/clarifications">Perlu Dijelaskan</Link>.
        </Alert>
      )}
      {data.absenceNote && data.state.status === 'NOT_IN' && <Alert tone="info">{data.absenceNote}</Alert>}
      {data.state.status === 'DAY_OFF' && (
        <Alert tone="info">Hari ini jadwal libur Anda. Lihat <Link className="underline" href="/days-off">Pilih Libur</Link>.</Alert>
      )}
      <div className="space-y-4">
        {lateToday && laporan !== '1' && <div className="mx-auto max-w-md"><LateReasonCard late={lateToday} /></div>}
        <EndOfDayPanel
          pending={extra.pending} relocation={extra.relocation} overtime={extra.overtime} autoOpen={laporan === '1'}
          handovers={showHandovers ? extra.handovers : []}
        />
        {!(laporan === '1' && extra.pending) && (
          <AttendanceScreen
            branchName={data.branchName} shiftName={data.shiftName} hours={data.hours} state={data.state} times={data.times}
            breakUntil={data.breakUntil} aloneNoBreak={data.aloneNoBreak} breakApplies={data.breakApplies}
            breakWindow={data.breakWindow} breakEndsAt={data.breakEndsAt} breakOverMinutes={data.breakOverMinutes} presetCode={status === 'ALIVE' ? c! : null}
            swap={data.swap}
          />
        )}
      </div>
    </>
  );
}
