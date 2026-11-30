import Link from 'next/link';
import { Badge, Card, EmptyState } from '@/components/ui/surface';
import type { MyNoteRow } from '../server/screens';
import { dateText } from './shared';

/** Saya › Catatan Rapat: catatan yang ditujukan kepada saya, terbaru di atas. */
export function MyNotesView({ rows }: { rows: MyNoteRow[] }) {
  if (!rows.length) return <EmptyState title="Belum ada catatan rapat untukmu.">Catatan yang ditujukan kepadamu muncul di sini.</EmptyState>;
  return (
    <ul className="mx-auto max-w-2xl space-y-2">
      {rows.map((row) => (
        <li key={row.id}>
          <Link href={`/meeting-notes/${row.id}`} prefetch={false}>
            <Card className="space-y-1">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="font-medium">{row.title}</p>
                {row.reason != null ? <Badge tone="danger">Ditarik</Badge> : row.mark === 'NEW' ? <Badge tone="ok">Baru</Badge> : row.mark === 'CHANGED' ? <Badge tone="warn">Diubah</Badge> : null}
              </div>
              <p className="text-sm text-ink-muted">Rapat {dateText(row.metOn)}</p>
              {row.changeSummary && <p className="text-sm">Yang berubah: {row.changeSummary}</p>}
              {row.reason && <p className="text-sm">Alasan ditarik: {row.reason}</p>}
            </Card>
          </Link>
        </li>
      ))}
    </ul>
  );
}
