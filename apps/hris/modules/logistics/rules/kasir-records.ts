// Tahap 3a "catat kasir otomatis" (owner 2026-12-09, rencana D:\Kasir\LANJUT-logistik.md bagian TAHAP 3). Daftar
// "Perlu dicatat di kasir" dicentang sendiri bila catatan kasirnya sudah ada:
//   Potong nota  → Putihkan Piutang (WRITE_OFF) nota itu, nominal sama; atau nota kasir dikurangi tepat sebesar potongannya
//                  (nominal nota kasir turun dari nominal saat dikirim, di luar potongan lain yang sudah tercatat);
//   Retur BO     → Retur Penjualan nota itu (nilai dari kasir, tidak dibandingkan);
//   Pakai titipan → Pelunasan Piutang nota itu, nominal sama.
// Catatan kasir harus dibuat SESUDAH keputusan / pemakaian, belum dibatalkan, dan belum dipakai baris lain. Satu calon
// = dicentang; dua calon atau nominal beda = tidak dicentang, hanya diberi tanda "Cocokkan" (Finance memilih manual).

export type WantKind = 'CUT' | 'RETURN_BO' | 'USE';
export type KasirEntryKind = 'WRITE_OFF' | 'RETURN' | 'PAYMENT';

/**
 * Baris HRIS yang menunggu dicatat di kasir. `amount` null = tidak dibandingkan (Retur BO). `drop` (hanya Potong nota):
 * nominal nota kasir sekarang lebih kecil berapa dari saat dikirim, sesudah dikurangi potongan lain yang dicatat lewat
 * pengurangan nota; null = tidak diketahui.
 */
export type RecordWant = { id: number; kind: WantKind; transactionId: number; amount: number | null; since: Date; drop?: number | null; number?: string };

/** Catatan kasir yang masih berlaku (belum dibatalkan). `key` unik lintas jenis, mis. `PAY:12`, `WO:3`, `RET:R-001`. */
export type KasirEntry = { key: string; kind: KasirEntryKind; transactionId: number; amount: number; at: Date; number: string };

export type RecordMatch = { id: number; kind: WantKind; key: string; ref: string };
export type RecordHint = { id: number; kind: WantKind; text: string };

const ENTRY_OF: Record<WantKind, KasirEntryKind> = { CUT: 'WRITE_OFF', RETURN_BO: 'RETURN', USE: 'PAYMENT' };
const ENTRY_LABEL: Record<KasirEntryKind, string> = { WRITE_OFF: 'putihkan piutang', RETURN: 'retur', PAYMENT: 'pelunasan piutang' };

/**
 * Cocokkan baris yang menunggu dengan catatan kasir. Paling lama diproses lebih dulu; catatan yang sudah dipakai
 * (`used`, atau oleh baris sebelumnya di panggilan ini) tidak dipakai lagi.
 */
export function matchKasirRecords(
  wants: RecordWant[], entries: KasirEntry[], used: ReadonlySet<string>, rupiah: (n: number) => string,
): { matches: RecordMatch[]; hints: RecordHint[] } {
  const taken = new Set(used);
  const matches: RecordMatch[] = [];
  const hints: RecordHint[] = [];
  const dropUsed = new Map<number, number>();
  const ordered = [...wants].sort((a, b) => a.since.getTime() - b.since.getTime() || a.id - b.id);
  for (const want of ordered) {
    const kind = ENTRY_OF[want.kind];
    const open = entries.filter((e) => e.kind === kind && e.transactionId === want.transactionId && !taken.has(e.key)
      && e.at.getTime() >= want.since.getTime());
    const exact = want.amount == null ? open : open.filter((e) => e.amount === want.amount);
    if (exact.length === 1) {
      taken.add(exact[0].key);
      matches.push({ id: want.id, kind: want.kind, key: exact[0].key, ref: refOf(want.kind, exact[0], rupiah) });
      continue;
    }
    // Potong nota lewat pengurangan nota kasir: sisa penurunan nota harus tepat sebesar potongan ini.
    if (want.kind === 'CUT' && !open.length && want.drop != null && want.amount != null) {
      const left = want.drop - (dropUsed.get(want.transactionId) ?? 0);
      if (left === want.amount) {
        dropUsed.set(want.transactionId, (dropUsed.get(want.transactionId) ?? 0) + want.amount);
        matches.push({
          id: want.id, kind: want.kind, key: `EDIT:${want.id}`,
          ref: `Otomatis: nota ${want.number ?? want.transactionId} dikurangi ${rupiah(want.amount)} di kasir`,
        });
        continue;
      }
      if (left > 0) {
        hints.push({ id: want.id, kind: want.kind, text: `Cocokkan: nota kasir turun ${rupiah(left)}, tidak sama dengan potongan ini. Periksa lalu tandai Sudah dicatat.` });
      }
      continue;
    }
    if (!open.length) continue;
    const list = open.map((e) => `${e.number} ${rupiah(e.amount)}`).join(', ');
    hints.push({
      id: want.id, kind: want.kind,
      text: exact.length > 1
        ? `Cocokkan: di kasir ada ${exact.length} ${ENTRY_LABEL[kind]} yang sama (${list}). Pilih sendiri lalu tandai Sudah dicatat.`
        : `Cocokkan: di kasir ada ${ENTRY_LABEL[kind]} ${list}, nominal tidak sama. Periksa lalu tandai Sudah dicatat.`,
    });
  }
  return { matches, hints };
}

/** Teks "Sudah dicatat" otomatis. Retur BO memakai nomor retur apa adanya (pemeriksa retur B1 membaca nomor ini). */
function refOf(kind: WantKind, entry: KasirEntry, rupiah: (n: number) => string): string {
  if (kind === 'RETURN_BO') return entry.number;
  const what = kind === 'CUT' ? 'Putihkan piutang' : 'Pelunasan piutang';
  return `Otomatis: ${what} ${entry.number} ${rupiah(entry.amount)}`;
}

// Tahap 3b (owner 2026-12-09): titipan toko yang sudah diperiksa Finance dicatat sebagai Isi Deposit Pelanggan di kasir.
// Satu Isi Deposit kasir bisa menjadi beberapa baris (pelunasan nota terbuka cabang itu dulu, sisanya TOPUP), semuanya
// oleh orang yang sama pada jam transaksi DB yang sama → dikelompokkan jadi satu "uang masuk".

/** Baris uang masuk kasir milik satu pelanggan: Pelunasan Piutang (PAY) atau sisa Isi Deposit (TOPUP). */
export type KasirMoneyRow = { key: string; kind: 'PAY' | 'TOPUP'; customerId: number; createdBy: number | null; at: Date; amount: number; note: string | null };
/** Satu uang masuk kasir (satu kali simpan). `deposit` = ada TOPUP atau pelunasan bercatatan bawaan Isi Deposit. */
export type KasirMoneyIn = { key: string; customerId: number; at: Date; amount: number; members: string[]; deposit: boolean };
/** Titipan masuk yang sudah diperiksa (nominal = uang diterima Finance), menunggu dicatat di kasir. */
export type DepositInWant = { id: number; customerId: number; amount: number; since: Date };

export const DEPOSIT_PAYMENT_NOTE = 'Dari isi deposit';

export function groupMoneyIns(rows: KasirMoneyRow[]): KasirMoneyIn[] {
  const groups = new Map<string, KasirMoneyIn>();
  for (const row of rows) {
    const key = `DEPIN:${row.customerId}:${row.createdBy ?? 0}:${row.at.getTime()}`;
    const group = groups.get(key) ?? { key, customerId: row.customerId, at: row.at, amount: 0, members: [], deposit: false };
    group.amount += row.amount;
    group.members.push(row.key);
    if (row.kind === 'TOPUP' || row.note?.trim() === DEPOSIT_PAYMENT_NOTE) group.deposit = true;
    groups.set(key, group);
  }
  return [...groups.values()];
}

/**
 * Cocokkan titipan masuk dengan uang masuk kasir toko itu yang dibuat sesudah diperiksa. Dicentang hanya bila tepat satu
 * Isi Deposit bernominal sama. Selain itu tanda "Cocokkan": pelunasan biasa bernominal sama (bisa uang tagihan), atau Isi
 * Deposit bernominal lain (mis. digabung dengan uang tagihan).
 */
export function matchDepositIns(
  wants: DepositInWant[], groups: KasirMoneyIn[], used: ReadonlySet<string>, rupiah: (n: number) => string,
): { matches: { id: number; key: string; ref: string }[]; hints: { id: number; text: string }[] } {
  const taken = new Set(used);
  const free = (g: KasirMoneyIn) => !taken.has(g.key) && !g.members.some((m) => taken.has(m));
  const matches: { id: number; key: string; ref: string }[] = [];
  const hints: { id: number; text: string }[] = [];
  const ordered = [...wants].sort((a, b) => a.since.getTime() - b.since.getTime() || a.id - b.id);
  for (const want of ordered) {
    const open = groups.filter((g) => g.customerId === want.customerId && g.at.getTime() >= want.since.getTime() && free(g));
    const exact = open.filter((g) => g.amount === want.amount);
    const deposits = exact.filter((g) => g.deposit);
    if (deposits.length === 1) {
      taken.add(deposits[0].key);
      matches.push({ id: want.id, key: deposits[0].key, ref: `Otomatis: Isi Deposit ${rupiah(deposits[0].amount)} di kasir` });
      continue;
    }
    const list = (items: KasirMoneyIn[]) => items.map((g) => rupiah(g.amount)).join(', ');
    if (deposits.length > 1) {
      hints.push({ id: want.id, text: `Cocokkan: di kasir ada ${deposits.length} Isi Deposit yang sama (${list(deposits)}). Pilih sendiri lalu tandai Sudah dicatat.` });
    } else if (exact.length) {
      hints.push({ id: want.id, text: `Cocokkan: di kasir ada pelunasan ${list(exact)} untuk toko ini, bukan Isi Deposit. Periksa lalu tandai Sudah dicatat.` });
    } else if (open.some((g) => g.deposit)) {
      hints.push({ id: want.id, text: `Cocokkan: di kasir ada Isi Deposit ${list(open.filter((g) => g.deposit))}, nominal tidak sama. Periksa lalu tandai Sudah dicatat.` });
    }
  }
  return { matches, hints };
}
