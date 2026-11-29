import { Alert, Card } from '@/components/ui/surface';
import { GuideBlocks } from './guide-blocks';
import type { GuideView } from '../server/guide-pages';

function day(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'long' }).format(new Date(iso));
}

/** Satu halaman panduan: blok teks & gambar, "Diperbarui tanggal …". */
export function GuidePageScreen({ view }: { view: GuideView }) {
  return (
    <div className="space-y-3">
      {view.hidden && <Alert tone="warn">Halaman ini disembunyikan; hanya pengubah panduan yang bisa melihatnya.</Alert>}
      <Card>
        <GuideBlocks blocks={view.blocks} />
      </Card>
      <p className="text-xs text-ink-muted">Untuk: {view.audience} · Diperbarui {day(view.updatedAt)}</p>
    </div>
  );
}
