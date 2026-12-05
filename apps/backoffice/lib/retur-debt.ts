/**
 * Aritmetika pemotongan piutang oleh retur — sengaja murni (tanpa DB) supaya bisa diuji
 * sendiri. Ini bagian yang kalau salah menghasilkan angka tagihan yang salah ke pelanggan,
 * jadi ia tidak boleh ikut terkubur di dalam transaksi database.
 */

export type StatusPiutang = 'UNPAID' | 'PARTIAL' | 'PAID' | 'VOIDED';

export type BarisPiutang = {
  id: number;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  /** Bagian yang sudah diputihkan (migrasi 0081). Kosong = 0. */
  writtenOffAmount?: number;
  /** Bagian yang dibayar dari Deposit Pelanggan (migrasi 0083). Kosong = 0. */
  depositAppliedAmount?: number;
};

export type PotonganPiutang = {
  debtId: number;
  potongan: number;
  totalAmountBaru: number;
  remainingAmountBaru: number;
  /** Bagian potongan yang diambil dari jumlah diputihkan (bukan dari sisa tagihan). */
  writtenOffCut: number;
  writtenOffAmountBaru: number;
  /** Bagian potongan yang kembali ke saldo Deposit Pelanggan (bukan uang tunai). */
  depositCut: number;
  depositAppliedAmountBaru: number;
  statusBaru: StatusPiutang;
};

export type HasilPemotongan = {
  potongan: PotonganPiutang[];
  totalPotongan: number;
  /** Bagian refund yang kembali ke saldo Deposit Pelanggan. */
  totalKeDeposit: number;
  /** Sisa refund yang tidak menemui piutang — uang tunai yang harus dikembalikan manual. */
  refundTunai: number;
};

function statusDari(totalAmount: number, paidAmount: number, remainingAmount: number, depositApplied = 0): StatusPiutang {
  // Hutang habis tanpa pernah dibayar sepeser pun: barangnya kembali, tagihannya tidak
  // pernah jadi apa-apa. Ini keadaan yang sama dengan yang ditulis transaction-edit-service
  // saat nilai hutang jadi nol, jadi statusnya disamakan — bukan 'PAID', karena tidak ada
  // uang yang pernah masuk dan laporan piutang tidak boleh mengklaim sebaliknya.
  if (totalAmount <= 0 && paidAmount <= 0 && depositApplied <= 0) return 'VOIDED';
  if (remainingAmount <= 0) return 'PAID';
  if (paidAmount > 0 || depositApplied > 0) return 'PARTIAL';
  return 'UNPAID';
}

/**
 * Bagi `refundAmount` ke baris-baris piutang aktif transaksi, berurutan, sampai habis.
 *
 * Yang dipotong adalah SISA hutang, bukan totalnya — kalau pelanggan sudah membayar sebagian,
 * uang yang sudah masuk itu miliknya dan harus dikembalikan sebagai tunai, bukan dihapus dari
 * catatan. Batas `min(refund, sisa)` sekaligus menjaga `total` tidak pernah jatuh di bawah
 * `paid`, sehingga invarian `remaining = total - paid - writtenOff` tetap benar untuk semua kasus.
 */
export function hitungPemotonganPiutang(
  debts: BarisPiutang[],
  refundAmount: number,
): HasilPemotongan {
  let sisaRefund = Math.max(0, Math.round(refundAmount));
  const potongan: PotonganPiutang[] = [];

  for (const debt of debts) {
    if (sisaRefund <= 0) break;
    const sisaHutang = Math.max(0, debt.remainingAmount);
    const writtenOff = Math.max(0, debt.writtenOffAmount ?? 0);
    const deposit = Math.max(0, debt.depositAppliedAmount ?? 0);
    if (sisaHutang + writtenOff + deposit <= 0) continue;

    // Keputusan owner 4 Des: sisa tagihan dipotong dulu, lalu bagian yang sudah diputihkan —
    // pelanggan tidak pernah membayar bagian itu, jadi tidak boleh keluar sebagai uang tunai.
    const dariSisa = Math.min(sisaRefund, sisaHutang);
    const writtenOffCut = Math.min(sisaRefund - dariSisa, writtenOff);
    // Sesudah itu bagian yang dibayar dari deposit — kembali ke saldo deposit (keputusan owner 4 Des),
    // baru sisanya (uang yang pernah dibayar) jadi refund tunai.
    const depositCut = Math.min(sisaRefund - dariSisa - writtenOffCut, deposit);
    const dipotong = dariSisa + writtenOffCut + depositCut;
    const totalAmountBaru = debt.totalAmount - dipotong;
    const remainingAmountBaru = sisaHutang - dariSisa;

    potongan.push({
      debtId: debt.id,
      potongan: dipotong,
      totalAmountBaru,
      remainingAmountBaru,
      writtenOffCut,
      writtenOffAmountBaru: writtenOff - writtenOffCut,
      depositCut,
      depositAppliedAmountBaru: deposit - depositCut,
      statusBaru: statusDari(totalAmountBaru, debt.paidAmount, remainingAmountBaru, deposit - depositCut),
    });

    sisaRefund -= dipotong;
  }

  const totalPotongan = potongan.reduce((n, p) => n + p.potongan, 0);
  const totalKeDeposit = potongan.reduce((n, p) => n + p.depositCut, 0);
  return { potongan, totalPotongan, totalKeDeposit, refundTunai: sisaRefund };
}

/**
 * Kebalikannya, untuk pembatalan retur: kembalikan `jumlah` yang dulu dipotong.
 *
 * Tidak ada `min()` di sini — angkanya diambil dari `returns.debt_reduction_amount`, yaitu
 * yang benar-benar dipotong retur itu, jadi mengembalikannya utuh selalu benar.
 */
export function hitungPengembalianPiutang(
  debt: BarisPiutang,
  jumlah: number,
  /** Bagian `jumlah` yang dulu diambil dari jumlah diputihkan — dikembalikan ke sana, bukan ke sisa tagihan. */
  writtenOffPart = 0,
  /**
   * Bagian `jumlah` yang berhasil ditarik lagi dari saldo deposit (Tahap 4b) — dicatat sebagai bagian deposit
   * nota, bukan tagihan. Kekurangannya (saldo sudah terpakai) kembali jadi sisa tagihan.
   */
  depositReapplied = 0,
): Omit<PotonganPiutang, 'potongan' | 'writtenOffCut' | 'depositCut'> & { pengembalian: number } {
  const pengembalian = Math.max(0, Math.round(jumlah));
  const keDiputihkan = Math.min(pengembalian, Math.max(0, Math.round(writtenOffPart)));
  const keDeposit = Math.min(pengembalian - keDiputihkan, Math.max(0, Math.round(depositReapplied)));
  const totalAmountBaru = debt.totalAmount + pengembalian;
  const remainingAmountBaru = debt.remainingAmount + (pengembalian - keDiputihkan - keDeposit);
  const depositAppliedAmountBaru = Math.max(0, debt.depositAppliedAmount ?? 0) + keDeposit;

  return {
    debtId: debt.id,
    pengembalian,
    totalAmountBaru,
    remainingAmountBaru,
    writtenOffAmountBaru: Math.max(0, debt.writtenOffAmount ?? 0) + keDiputihkan,
    depositAppliedAmountBaru,
    statusBaru: statusDari(totalAmountBaru, debt.paidAmount, remainingAmountBaru, depositAppliedAmountBaru),
  };
}
