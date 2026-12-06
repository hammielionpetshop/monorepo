'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { DataList } from '@/components/ui/data-list';
import { Field, Select } from '@/components/ui/field';
import { Alert, Card } from '@/components/ui/surface';
import { rupiah } from '../rules/salary';

type Item = { name: string; qty: number; unit: string | null; value: number };
type Person = { employeeId: number; name: string; plus: number; minus: number; net: number; amount: number; items: Item[] };
type Branch = {
  branchId: number; branchName: string; mode: string; officePercent: number | null; rowCount: number;
  people: Person[];
  officeRows: (Item & { why: string })[];
  office: { unheldMinus: number; share: number } | null;
  lateFine: number;
  late: { employeeId: number; name: string; count: number }[];
};

const itemText = (item: Item) =>
  `${item.name}: ${item.qty > 0 ? 'lebih' : 'kurang'} ${Math.abs(item.qty)}${item.unit ? ` ${item.unit}` : ''} · ${item.value > 0 ? '+' : '−'}${rupiah(Math.abs(item.value))}`;

function ItemList({ items }: { items: Item[] }) {
  if (!items.length) return null;
  return (
    <details className="text-xs text-ink-muted">
      <summary className="cursor-pointer">{items.length} barang</summary>
      <ul className="mt-1 space-y-0.5">{items.map((item, i) => <li key={`${item.name}-${i}`}>{itemText(item)}</li>)}</ul>
    </details>
  );
}

/** SO-4 Selisih SO Bulanan: per cabang per periode (tanggal disetujui kantor), siapa menanggung berapa. Hanya baca. */
export function SoVarianceScreen({ period, periods, periodEnded, baseline, branches }: {
  period: { start: string; label: string };
  periods: { start: string; label: string }[];
  periodEnded: boolean;
  /** Periode SO Dasar (keputusan owner 2026-12-07): tanpa potongan. */
  baseline: boolean;
  branches: Branch[];
}) {
  const missing = branches.filter((b) => b.officePercent == null && b.rowCount > 0);
  return (
    <div className="space-y-4">
      {baseline && (
        <Alert tone="info" title="SO Dasar — tanpa potongan">
          SO Bulanan periode ini adalah SO pertama sesudah barang dibagi ke penjaga. Angka yang disetujui kantor menjadi stok yang
          disepakati; tidak ada potongan kehilangan dan tidak ada denda terlambat, walau disetujui sesudah tanggal 25.
          Potongan mulai SO periode berikutnya.
        </Alert>
      )}
      {!baseline && missing.length > 0 && (
        <Alert tone="danger" title="Persen kantor belum diisi">
          {missing.map((b) => b.branchName).join(', ')} belum punya persen kantor untuk periode ini, jadi selisih SO-nya belum dipotong.{' '}
          <Link className="underline" href="/settings/loss-liabilities">Isi di Tanggungan Kehilangan</Link>
        </Alert>
      )}
      <form className="flex flex-wrap items-end gap-3" method="get">
        <Field id="sv-period" label="Periode (tanggal disetujui kantor)">
          <Select id="sv-period" name="periode" defaultValue={period.start}>{periods.map((p) => <option key={p.start} value={p.start}>{p.label}</option>)}</Select>
        </Field>
        <Button type="submit" variant="secondary">Tampilkan</Button>
      </form>
      <Card>
        <p className="text-sm">
          Barang SO Bulanan yang <strong>disetujui kantor</strong> di periode {period.label} masuk slip periode ini (harga modal). Per orang:
          lebih − kurang; hasil lebih atau nol = Rp0. Barang penjaga training, tanpa penjaga, atau Pemilik/GM ditanggung kantor.
          {!periodEnded && ' Periode belum selesai: angka masih bisa bertambah.'}
        </p>
      </Card>
      {branches.map((b) => (
        <Card key={b.branchId}>
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-base font-semibold">{b.branchName}</h2>
              <p className="text-sm text-ink-muted">
                {b.mode} · kantor {b.officePercent == null ? 'belum diisi' : `${b.officePercent}%`} · {b.rowCount} barang selisih
                {b.lateFine > 0 ? ` · denda terlambat ${rupiah(b.lateFine)}` : ' · denda terlambat mati (Rp0)'}
              </p>
            </div>
            <DataList
              rows={b.people}
              rowKey={(p) => p.employeeId}
              empty="Belum ada selisih yang ditanggung karyawan."
              columns={[
                { key: 'name', header: 'Nama', primary: true, render: (p) => p.name },
                { key: 'plus', header: 'Lebih', render: (p) => <span className="tabular-nums">{rupiah(p.plus)}</span> },
                { key: 'minus', header: 'Kurang', render: (p) => <span className="tabular-nums">{rupiah(p.minus)}</span> },
                { key: 'net', header: 'Bersih', render: (p) => <span className="tabular-nums">{rupiah(p.net)}</span> },
                { key: 'amount', header: 'Dipotong', render: (p) => <span className="font-medium tabular-nums">{rupiah(p.amount)}</span> },
                { key: 'items', header: 'Rincian', render: (p) => <ItemList items={p.items} /> },
              ]}
            />
            {b.office && (
              <p className="text-sm">
                Ditanggung kantor: persen kantor dan pembulatan {rupiah(b.office.share)}
                {b.office.unheldMinus > 0 ? `; barang tanpa penanggung (kurang) ${rupiah(b.office.unheldMinus)}` : ''}.
              </p>
            )}
            {b.officeRows.length > 0 && (
              <details className="text-sm">
                <summary className="cursor-pointer">{b.officeRows.length} barang ditanggung kantor</summary>
                <ul className="mt-1 space-y-0.5 text-xs text-ink-muted">{b.officeRows.map((r, i) => <li key={`${r.name}-${i}`}>{itemText(r)} ({r.why})</li>)}</ul>
              </details>
            )}
            {b.late.length > 0 && (
              <Alert tone="warn" title="Terlambat menghitung">
                {b.late.map((l) => `${l.name} (${l.count} barang)`).join(', ')}.{b.lateFine > 0 ? ` Denda ${rupiah(b.lateFine)} per orang masuk slip.` : ' Denda masih Rp0 (mati).'}
              </Alert>
            )}
          </div>
        </Card>
      ))}
      <p className="text-sm text-ink-muted">
        Cara menanggung dan denda terlambat diatur di <Link className="underline" href="/settings">Pengaturan › Gaji</Link>; persen kantor di{' '}
        <Link className="underline" href="/settings/loss-liabilities">Tanggungan Kehilangan</Link>.
      </p>
    </div>
  );
}
