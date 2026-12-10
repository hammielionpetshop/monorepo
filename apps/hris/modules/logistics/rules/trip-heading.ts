// Tujuan berikutnya (Logistik Tahap B, owner 10 Des 2026). Aturan murni: jenis tujuan, label, dan syarat "Menuju ke sini"
// sebelum hasil dicatat. Tanpa DB, tanpa React.

export type HeadingKind = 'VISIT' | 'PICKUP' | 'RETURN' | 'SHOPPING';
export const HEADING_KINDS: readonly HeadingKind[] = ['VISIT', 'PICKUP', 'RETURN', 'SHOPPING'];

/** Kalimat tujuan untuk kantor dan awak, mis. "Toko Maju", "ambil barang di Toko Pusat". */
export function headingLabel(kind: HeadingKind, name: string): string {
  switch (kind) {
    case 'VISIT': return name;
    case 'PICKUP': return `ambil barang di ${name}`;
    case 'RETURN': return `jemput retur di ${name}`;
    case 'SHOPPING': return `belanja ${name}`;
  }
}

/** Pesan saat hasil dicatat tanpa memilih tujuan ini dulu (wajib, keputusan owner 10 Des 2026). */
export const NEED_HEADING = 'Tekan "Menuju ke sini" di tujuan ini dulu, supaya kantor tahu Anda sedang menuju ke mana.';

/** Tujuan yang sedang dibuka di sebuah trip. */
export type HeadingRef = { kind: HeadingKind; targetId: number };

/** Hasil boleh dicatat hanya di tujuan yang sedang dituju. Mengembalikan pesan salah atau null. */
export function headingProblem(active: HeadingRef | null, target: HeadingRef): string | null {
  return active && active.kind === target.kind && active.targetId === target.targetId ? null : NEED_HEADING;
}

/** Cara baris lama ditutup saat awak memilih tujuan lain: pindah sebelum selesai, atau lanjut sesudah selesai. */
export function endKindFor(previousStillOpen: boolean): 'SWITCHED' | 'NEXT' {
  return previousStillOpen ? 'SWITCHED' : 'NEXT';
}
