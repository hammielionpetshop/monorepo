import type { UnloadingStatus } from './unloading';

// Slip Upah Bongkaran (spec 2026-12-29): menyusun isi slip dari angka yang sudah dihitung di tempat lain. Tanpa DB, tanpa React,
// dan tanpa rumus upah baru.

export type SlipState = { label: string; tone: 'warn' | 'ok' | 'danger'; note: string | null; /** Tidak dibayar: angka dicoret. */ void: boolean };

export type SlipPerson = { key: string; name: string; casual: boolean; share: number; offset: number; received: number };

export type SlipPayment = {
  topUp: boolean; moneyDate: string; by: string; /** null = tidak boleh dilihat pembaca slip. */ source: string | null; amount: number;
  lines: { key: string; offset: number; received: number }[];
};

export type SlipInput = {
  status: UnloadingStatus; totalPay: number; cancelReason: string | null;
  shares: { key: string; name: string; casual: boolean; amount: number }[];
  /** Rencana bayar (hitungan layar Bayar); hanya terisi saat laporan belum dibayar. */
  plan: { key: string; offset: number; received: number }[];
  /** Hanya pembayaran yang berlaku. */
  payments: SlipPayment[];
  topUps: { status: string; lines: { name: string; amount: number }[] }[];
  overpayments: { name: string; remaining: number }[];
};

export type UnloadingSlip = {
  state: SlipState; people: SlipPerson[];
  /** Uang tunai: yang perlu diserahkan (belum dibayar) atau yang sudah diserahkan. null = belum/tidak ada. */
  cash: { paid: boolean; amount: number } | null;
  payment: { moneyDate: string; by: string; source: string | null } | null;
  topUps: { paid: boolean; amount: number; lines: { name: string; amount: number }[] }[];
  overpaid: { name: string; remaining: number }[];
};

function stateOf(input: SlipInput, handedOver: number): SlipState {
  switch (input.status) {
    case 'ACTIVE': return { label: 'BELUM DIBAYAR', tone: 'warn', note: null, void: false };
    case 'PAID': return { label: 'SUDAH DIBAYAR', tone: 'ok', note: null, void: false };
    case 'PENDING': return { label: 'MENUNGGU PERSETUJUAN', tone: 'warn', note: 'Laporan terlambat. Belum bisa dibayar sebelum disetujui Pemilik atau GM.', void: false };
    case 'REJECTED': return { label: 'DITOLAK', tone: 'danger', note: 'Upah di laporan ini tidak dibayar.', void: true };
    case 'WITHDRAWN': return { label: 'DITARIK', tone: 'danger', note: 'Laporan ditarik pembuatnya. Upah di laporan ini tidak dibayar.', void: true };
    case 'CANCELLED': return {
      label: 'DIBATALKAN', tone: 'danger', void: true,
      note: `${input.cancelReason ? `Alasan: ${input.cancelReason}. ` : ''}${handedOver > 0 ? 'Uang yang sudah diserahkan menjadi lebih bayar.' : 'Upah di laporan ini tidak dibayar.'}`,
    };
  }
}

export function buildUnloadingSlip(input: SlipInput): UnloadingSlip {
  const paidLines = input.payments.flatMap((p) => p.lines);
  const lines = input.status === 'ACTIVE' ? input.plan : paidLines;
  const sum = (rows: { key: string; offset: number; received: number }[], field: 'offset' | 'received') => rows.reduce((s, r) => s + r[field], 0);
  const handedOver = input.payments.reduce((s, p) => s + p.amount, 0);
  const first = input.payments.find((p) => !p.topUp);
  return {
    state: stateOf(input, handedOver),
    people: input.shares.map((s) => {
      const mine = lines.filter((l) => l.key === s.key);
      return { key: s.key, name: s.name, casual: s.casual, share: s.amount, offset: sum(mine, 'offset'), received: lines.length ? sum(mine, 'received') : s.amount };
    }),
    cash: input.status === 'ACTIVE' ? { paid: false, amount: sum(input.plan, 'received') } : input.payments.length ? { paid: true, amount: handedOver } : null,
    payment: first ? { moneyDate: first.moneyDate, by: first.by, source: first.source } : null,
    topUps: input.topUps.filter((t) => t.status !== 'CANCELLED').map((t) => ({ paid: t.status === 'PAID', amount: t.lines.reduce((s, l) => s + l.amount, 0), lines: t.lines })),
    overpaid: input.overpayments.filter((o) => o.remaining > 0),
  };
}
