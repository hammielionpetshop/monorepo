import Link from 'next/link';
import { buttonClass } from '@/components/ui/button';
import { NewBadge } from '@/components/ui/new-badge';
import { Alert, Card } from '@/components/ui/surface';
import type { UnansweredAbsence } from '../server/clarification';

/** Pengganti tombol Masuk selama ada hari tidak masuk yang belum dijawab. */
export function MustExplainPanel({ days }: { days: UnansweredAbsence[] }) {
  return (
    <div className="mx-auto max-w-md space-y-4">
      <Alert tone="warn">
        <span className="inline-flex items-center gap-2 font-semibold">Kenapa Anda tidak masuk? <NewBadge feature="fitur/wajib-klarifikasi" /></span><br />
        Jawab dulu {days.length > 1 ? `${days.length} hari` : 'hari'} di bawah ini. Setelah terkirim, tombol Masuk langsung terbuka tanpa menunggu keputusan.
      </Alert>
      {days.map((day) => (
        <Card key={day.id}>
          <div className="space-y-2">
            <p className="font-semibold">{day.dateLabel}</p>
            <p className="text-sm text-ink-muted">Tidak ada absen dan tidak ada pengajuan. Bila tidak dijawab sampai {day.deadline}, dihitung alpha.</p>
            <Link className={buttonClass()} href={`/clarifications/${day.id}?seri=1&kembali=absen`}>Jawab</Link>
          </div>
        </Card>
      ))}
    </div>
  );
}
