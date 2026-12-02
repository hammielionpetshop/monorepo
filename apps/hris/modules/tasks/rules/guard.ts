// Aturan murni penjagaan laporan (spec F4-2 §6–§7, KIN-39, 40, 49, 79, 80). Tanpa DB; dites di guard.test.ts.

export const FLAG_KINDS = ['SAME_PHOTO', 'SIMILAR_PHOTO', 'OUTSIDE_RADIUS', 'NO_LOCATION', 'OUTSIDE_SHIFT'] as const;
export type FlagKind = (typeof FLAG_KINDS)[number];
export const FLAG_LABELS: Record<FlagKind, string> = {
  SAME_PHOTO: 'Foto sama', SIMILAR_PHOTO: 'Foto sangat mirip', OUTSIDE_RADIUS: 'Di luar radius', NO_LOCATION: 'Tanpa lokasi',
  OUTSIDE_SHIFT: 'Di luar jam shift',
};

export type ReportKind = 'TASK' | 'RACK';

export const DECISIONS = ['KEEP', 'PROPOSE_INVALID', 'INVALID', 'REVOKE_INVALID'] as const;
export type Decision = (typeof DECISIONS)[number];
export const DECISION_LABELS: Record<Decision, string> = {
  KEEP: 'Dibiarkan sah', PROPOSE_INVALID: 'Diusulkan Tidak sah', INVALID: 'Ditetapkan Tidak sah', REVOKE_INVALID: 'Dikembalikan sah',
};
export const REASON_MAX = 500;

/** Keadaan keputusan laporan = baris keputusan terakhir. NONE = belum ada keputusan. */
export type DecisionState = 'NONE' | 'KEPT' | 'PROPOSED' | 'INVALID';
export const STATE_LABELS: Record<DecisionState, string> = {
  NONE: 'Perlu diputuskan', KEPT: 'Sah', PROPOSED: 'Diusulkan Tidak sah', INVALID: 'Tidak sah',
};

export function decisionState(decisions: readonly Decision[]): DecisionState {
  const last = decisions.at(-1);
  if (!last) return 'NONE';
  if (last === 'PROPOSE_INVALID') return 'PROPOSED';
  if (last === 'INVALID') return 'INVALID';
  return 'KEPT';
}

// ---- Tanda janggal ----

/** Jarak Hamming dua sidik dHash 16 heksa (64 bit). */
export function hammingHex(a: string, b: string): number {
  let n = 0;
  for (let i = 0; i < 16; i += 4) {
    let x = parseInt(a.slice(i, i + 4), 16) ^ parseInt(b.slice(i, i + 4), 16);
    while (x) {
      n += x & 1;
      x >>>= 1;
    }
  }
  return n;
}

export const DHASH_PATTERN = /^[0-9a-f]{16}$/;

/**
 * dHash dari 72 nilai abu-abu (gambar 9×8, baris demi baris): bit = piksel lebih terang dari tetangga kanannya.
 * Dipakai kamera HP (components/live-camera.tsx) supaya sidik dihitung dengan cara yang sama di mana pun.
 */
export function dhashFromGray(gray: ArrayLike<number>): string {
  let hex = '';
  for (let y = 0; y < 8; y++) {
    let byte = 0;
    for (let x = 0; x < 8; x++) byte = (byte << 1) | (gray[y * 9 + x] > gray[y * 9 + x + 1] ? 1 : 0);
    hex += byte.toString(16).padStart(2, '0');
  }
  return hex;
}

/** Menit di luar shift, atau null bila masih di dalam (± toleransi). Tanpa shift terjadwal = di luar jam shift. */
export function outsideShift(
  sentMinutes: number, shift: { start: string; end: string } | null, toleranceMinutes: number,
): { minutes: number; side: 'BEFORE' | 'AFTER' | 'NO_SHIFT' } | null {
  if (!shift) return { minutes: 0, side: 'NO_SHIFT' };
  const toMinutes = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
  };
  const start = toMinutes(shift.start);
  let end = toMinutes(shift.end);
  // Shift lewat tengah malam: jam pulang esok hari.
  if (end <= start) end += 1440;
  const sent = sentMinutes < start - toleranceMinutes && end > 1440 ? sentMinutes + 1440 : sentMinutes;
  if (sent < start - toleranceMinutes) return { minutes: start - sent, side: 'BEFORE' };
  if (sent > end + toleranceMinutes) return { minutes: sent - end, side: 'AFTER' };
  return null;
}

export type PhotoPrint = { sha256: string; dhash: string | null };
/** Foto laporan lain di cabang yang sama dalam jangka banding. */
export type CandidatePhoto = PhotoPrint & { reportKind: ReportKind; reportId: number; workDate: string; reporter: string };

export type FlagInput = {
  report: { kind: ReportKind; id: number };
  photos: readonly PhotoPrint[];
  candidates: readonly CandidatePhoto[];
  location: { latitude: number; longitude: number } | null;
  /** Jarak lokasi laporan ke titik cabang (m); null bila cabang tanpa titik atau laporan tanpa lokasi. */
  distanceM: number | null;
  radiusM: number | null;
  sentMinutes: number;
  shift: { start: string; end: string } | null;
  similarBits: number;
  outsideShiftMinutes: number;
};

export type FlagResult = { kind: FlagKind; detail: Record<string, unknown> };

const against = (c: CandidatePhoto) => ({ reportKind: c.reportKind, reportId: c.reportId, workDate: c.workDate, reporter: c.reporter });

/**
 * Tanda janggal satu laporan (spec F4-2 §6). Foto dalam laporan yang sama (sebelum–sesudah) tidak dibandingkan.
 * Foto sama persis (sha256) tidak sekaligus dihitung "mirip".
 */
export function evaluateFlags(input: FlagInput): FlagResult[] {
  const out: FlagResult[] = [];
  const others = input.candidates.filter((c) => !(c.reportKind === input.report.kind && c.reportId === input.report.id));
  const same = others.find((c) => input.photos.some((p) => p.sha256 === c.sha256));
  if (same) out.push({ kind: 'SAME_PHOTO', detail: { against: against(same) } });
  let similar: { c: CandidatePhoto; bits: number } | null = null;
  for (const photo of input.photos) {
    if (!photo.dhash) continue;
    for (const c of others) {
      if (!c.dhash || c.sha256 === photo.sha256) continue;
      const bits = hammingHex(photo.dhash, c.dhash);
      if (bits <= input.similarBits && (!similar || bits < similar.bits)) similar = { c, bits };
    }
  }
  if (similar) out.push({ kind: 'SIMILAR_PHOTO', detail: { against: against(similar.c), bits: similar.bits } });
  if (!input.location) out.push({ kind: 'NO_LOCATION', detail: {} });
  else if (input.distanceM != null && input.radiusM != null && input.distanceM > input.radiusM) {
    out.push({ kind: 'OUTSIDE_RADIUS', detail: { distanceM: Math.round(input.distanceM), radiusM: input.radiusM } });
  }
  const shift = outsideShift(input.sentMinutes, input.shift, input.outsideShiftMinutes);
  if (shift) out.push({ kind: 'OUTSIDE_SHIFT', detail: shift });
  return out;
}

/** Kalimat tanda untuk Laporan Bertanda: "Foto mirip laporan 12 Nov Budi", "312 m dari cabang", "47 menit sesudah shift". */
export function flagText(kind: FlagKind, detail: Record<string, unknown>): string {
  const ref = detail.against as { workDate?: string; reporter?: string } | undefined;
  const day = ref?.workDate
    ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${ref.workDate}T00:00:00Z`))
    : '';
  switch (kind) {
    case 'SAME_PHOTO': return `Foto sama dengan laporan ${day} ${ref?.reporter ?? ''}`.trim();
    case 'SIMILAR_PHOTO': return `Foto mirip laporan ${day} ${ref?.reporter ?? ''}`.trim();
    case 'OUTSIDE_RADIUS': return `${detail.distanceM} m dari cabang (radius ${detail.radiusM} m)`;
    case 'NO_LOCATION': return 'HP tidak mengirim lokasi';
    case 'OUTSIDE_SHIFT':
      if (detail.side === 'NO_SHIFT') return 'Tidak ada shift terjadwal hari itu';
      return `${detail.minutes} menit ${detail.side === 'BEFORE' ? 'sebelum' : 'sesudah'} shift`;
  }
}

// ---- Keputusan (KIN-40, 49, 80) ----

export type DecisionRights = { isReporter: boolean; canReview: boolean; canSet: boolean };

/** Keputusan yang boleh diambil pelaku untuk laporan dalam keadaan ini. Pelapor tidak memutuskan laporannya sendiri. */
export function allowedDecisions(state: DecisionState, rights: DecisionRights): Decision[] {
  if (rights.isReporter) return [];
  const out: Decision[] = [];
  if (state === 'NONE' && (rights.canReview || rights.canSet)) out.push('KEEP');
  if ((state === 'NONE' || state === 'KEPT') && rights.canReview && !rights.canSet) out.push('PROPOSE_INVALID');
  if (state !== 'INVALID' && rights.canSet) out.push('INVALID');
  if ((state === 'PROPOSED' || state === 'INVALID') && rights.canSet) out.push('REVOKE_INVALID');
  return out;
}

export function decisionProblem(state: DecisionState, decision: Decision, rights: DecisionRights, reason: string | null): string | null {
  if (rights.isReporter) return 'Anda tidak bisa memutuskan laporan Anda sendiri.';
  if (!allowedDecisions(state, rights).includes(decision)) {
    if ((decision === 'INVALID' || decision === 'REVOKE_INVALID') && !rights.canSet) return 'Hanya HR/Pemilik/GM yang bisa menetapkan atau mencabut Tidak sah.';
    return `Laporan ini sedang "${STATE_LABELS[state]}"; keputusan itu tidak bisa diambil sekarang.`;
  }
  const clean = reason?.trim() ?? '';
  if (decision !== 'KEEP' && clean.length < 3) return 'Alasan wajib diisi.';
  if (clean.length > REASON_MAX) return `Alasan paling panjang ${REASON_MAX} huruf.`;
  return null;
}
