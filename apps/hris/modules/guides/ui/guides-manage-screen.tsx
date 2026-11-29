'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, buttonClass } from '@/components/ui/button';
import { Alert, Badge, Card, EmptyState } from '@/components/ui/surface';
import { useToast } from '@/components/ui/toast';
import { postJson } from '@/lib/post-json';

type Row = {
  id: number; title: string; audience: string; hidden: boolean; automatic: boolean; version: number | null; updatedAt: string | null;
  history: { what: string; by: string; at: string }[];
};

function when(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
}

/** BER-L26 Ubah Panduan Karyawan: tambah, ubah, urutkan, sembunyikan/tampilkan. Tidak ada hapus. */
export function GuidesManageScreen({ rows, canDraftRule }: { rows: Row[]; canDraftRule: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [busyId, setBusyId] = useState<number | null>(null);
  async function act(id: number, body: Record<string, unknown>, done: string) {
    setBusyId(id);
    const result = await postJson('/api/guides', { id, ...body });
    setBusyId(null);
    if (!result.ok) return toast(result.error ?? 'Gagal menyimpan.', 'danger');
    toast(done, 'ok');
    router.refresh();
  }
  return (
    <div className="space-y-4">
      <Alert tone="info">
        Panduan menjelaskan cara memakai. Aturan yang berubah diumumkan di Papan Perubahan Aturan.{' '}
        {canDraftRule && <Link href="/announcements/rules/new" className="font-medium text-brand-700">Tulis perubahan aturan</Link>}
      </Alert>
      <div className="flex flex-wrap gap-2">
        <Link href="/guides/manage/new" className={buttonClass()}>Tambah halaman</Link>
        <Link href="/guides" className={buttonClass({ variant: 'secondary' })}>Lihat seperti karyawan</Link>
      </div>
      {rows.length === 0 ? (
        <Card><EmptyState title="Panduan belum diisi." /></Card>
      ) : (
        <ul className="space-y-2">
          {rows.map((row, index) => (
            <li key={row.id}>
              <Card className={row.hidden ? 'opacity-70' : undefined}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {row.title}{' '}
                      {row.automatic && <Badge tone="ok">Otomatis dari Pengaturan</Badge>}{' '}
                      {row.hidden && <Badge tone="warn">Tersembunyi</Badge>}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      Untuk: {row.audience}
                      {row.version != null && <> · versi {row.version}</>}
                      {row.updatedAt && <> · diperbarui {when(row.updatedAt)}</>}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Button size="sm" variant="ghost" aria-label="Naikkan" disabled={index === 0 || busyId !== null}
                      onClick={() => act(row.id, { kind: 'move', direction: 'up' }, 'Urutan diubah.')}>↑</Button>
                    <Button size="sm" variant="ghost" aria-label="Turunkan" disabled={index === rows.length - 1 || busyId !== null}
                      onClick={() => act(row.id, { kind: 'move', direction: 'down' }, 'Urutan diubah.')}>↓</Button>
                    {row.automatic ? (
                      <Link href="/guides/deduction-rules" className={buttonClass({ variant: 'secondary', size: 'sm' })}>Buka</Link>
                    ) : (
                      <>
                        <Link href={`/guides/manage/${row.id}`} className={buttonClass({ variant: 'secondary', size: 'sm' })}>Ubah</Link>
                        <Button size="sm" variant="secondary" loading={busyId === row.id}
                          onClick={() => act(row.id, { kind: 'hidden', hidden: !row.hidden }, row.hidden ? 'Halaman ditampilkan.' : 'Halaman disembunyikan.')}>
                          {row.hidden ? 'Tampilkan' : 'Sembunyikan'}
                        </Button>
                      </>
                    )}
                  </div>
                </div>
                {row.history.length > 0 && (
                  <details className="mt-2 text-sm">
                    <summary className="cursor-pointer text-ink-muted">Riwayat tampil &amp; urutan ({row.history.length})</summary>
                    <ul className="mt-1 space-y-1">
                      {row.history.map((h, i) => <li key={i}>{when(h.at)} · {h.by} · {h.what}</li>)}
                    </ul>
                  </details>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
